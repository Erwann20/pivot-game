// Camera of the office: frames the whole room on arrival (and after a move or a resize), lets the player turn and zoom
// within bounds (mouse, one finger to turn, two fingers to zoom and slide), and slides the picture so the room stays in
// the part of the screen left free by an open panel (right, wide screens) or a sheet (bottom, phones).
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type ComponentRef } from 'react';
import * as THREE from 'three';
import type { Layout } from './layouts';

/** horizontal angle of the default view (from +z towards +x), as in the art direction captures */
const AZIMUTH = 0.73;
export const FOV = 30;

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;

interface Fit { target: THREE.Vector3; dist: number }

/** camera distance and target that frame the room for a view direction and a screen aspect */
export function fitRoom(layout: Layout, polar: number, azimuth: number, aspect: number, mx = 0.9, my = 0.84): Fit {
  const { W, D, H } = layout.room;
  const xs = [-W / 2 - 0.35, W / 2 + 0.2], ys = [-0.55, H], zs = [-D / 2 - 0.35, D / 2 + 0.2];
  // unit vector from the target to the camera, and the camera axes
  const back = new THREE.Vector3(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth));
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const tanH = tanV * aspect;
  const target = new THREE.Vector3(-0.1, 0.4, -0.1);
  let dist = 10;
  const c = new THREE.Vector3();
  for (let pass = 0; pass < 4; pass++) {
    dist = 0;
    for (const x of xs) for (const y of ys) for (const z of zs) {
      c.set(x, y, z).sub(target);
      const depthOff = -c.dot(back);
      dist = Math.max(dist, Math.abs(c.dot(right)) / (tanH * mx) - depthOff, Math.abs(c.dot(up)) / (tanV * my) - depthOff);
    }
    // recentre the target on the projected room
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const x of xs) for (const y of ys) for (const z of zs) {
      c.set(x, y, z).sub(target);
      const depth = dist - c.dot(back);
      const sx = c.dot(right) / depth, sy = c.dot(up) / depth;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    target.addScaledVector(right, ((x0 + x1) / 2) * dist).addScaledVector(up, ((y0 + y1) / 2) * dist);
    target.y = Math.max(-0.2, target.y);
  }
  return { target, dist };
}

interface Props {
  layout: Layout;
  inset: { right: number; bottom: number };
  /** called when the size of the room on screen changes enough to change how much the labels say (see Detail) */
  onDetail: (detail: Detail) => void;
}

/** how much the labels say: 3 name and task, 2 name and short task, 1 first name, 0 nothing (selected excepted) */
export type Detail = 0 | 1 | 2 | 3;

/** label detail for a number of screen pixels per metre at the target; crowded rooms need more room per label */
function detailFor(ppm: number, crowded: boolean): Detail {
  const k = crowded ? 1.5 : 1;
  return ppm >= 88 * k ? 3 : ppm >= 44 * k ? 2 : ppm >= 26 * k ? 1 : 0;
}

/** last measured screen pixels per metre at the target (read by the test page) */
export const cameraInfo = { ppm: 0 };

export function CameraRig({ layout, inset, onDetail }: Props) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<OrbitControlsImpl>(null);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; snap: boolean } | null>(null);
  /** true until the player moves the camera: resizes and panels then reframe the room */
  const auto = useRef(true);
  const fitDist = useRef(10);
  const lastLayout = useRef<string | null>(null);
  const detail = useRef<Detail | null>(null);

  useEffect(() => {
    const freeW = Math.max(160, size.width - inset.right);
    const freeH = Math.max(160, size.height - inset.bottom);
    const fresh = lastLayout.current !== layout.id;
    if (fresh) auto.current = true;
    // upright screens: look a little more from above and let the far corners of the slab touch the edges
    const portrait = freeW / freeH < 0.8;
    const polar = layout.polar - (portrait ? 0.1 : 0);
    const fit = fitRoom(layout, polar, AZIMUTH, freeW / freeH, portrait ? 1.0 : 0.9);
    // the free area is smaller than the canvas: the same framing needs a wider field, i.e. more distance
    const dist = fit.dist * Math.max(1, size.height / freeH);
    fitDist.current = dist;
    const c = controls.current;
    if (c) {
      c.minDistance = 2.5;
      c.maxDistance = dist * 1.3;
    }
    if (auto.current) {
      const back = new THREE.Vector3(Math.sin(polar) * Math.sin(AZIMUTH), Math.cos(polar), Math.sin(polar) * Math.cos(AZIMUTH));
      goal.current = { pos: fit.target.clone().addScaledVector(back, dist), target: fit.target, snap: lastLayout.current === null };
    }
    lastLayout.current = layout.id;
    invalidate();
  }, [layout, size.width, size.height, inset.right, inset.bottom, invalidate]);

  // development only: lets the test page place the camera (close-ups for screenshots)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __sceneLook?: (pos: number[], target: number[]) => void };
    w.__sceneLook = (pos, target) => {
      auto.current = false;
      if (controls.current) controls.current.minDistance = 0.5;
      goal.current = { pos: new THREE.Vector3(pos[0], pos[1], pos[2]), target: new THREE.Vector3(target[0], target[1], target[2]), snap: true };
      invalidate();
    };
    const p = window as unknown as { __sceneProject?: (x: number, y: number, z: number) => [number, number] };
    p.__sceneProject = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
    };
    return () => { delete w.__sceneLook; delete p.__sceneProject; };
  }, [invalidate, camera, size]);

  // slide the picture towards the free area (smoothly) and glide to the framing goal
  const shift = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useFrame((_s, dt) => {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 7);
    const gx = inset.right / 2, gy = inset.bottom / 2;
    const cur = shift.current ?? { x: gx, y: gy, w: 0, h: 0 };
    const x = Math.abs(gx - cur.x) < 0.5 ? gx : cur.x + (gx - cur.x) * k;
    const y = Math.abs(gy - cur.y) < 0.5 ? gy : cur.y + (gy - cur.y) * k;
    if (x !== cur.x || y !== cur.y || cur.w !== size.width || cur.h !== size.height || !shift.current) {
      shift.current = { x, y, w: size.width, h: size.height };
      if (x === 0 && y === 0) camera.clearViewOffset();
      else camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
      if (x !== gx || y !== gy) invalidate();
    }
    const g = goal.current;
    const c = controls.current;
    if (g && c) {
      const kk = g.snap ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5);
      camera.position.lerp(g.pos, kk);
      c.target.lerp(g.target, kk);
      c.update();
      if (camera.position.distanceTo(g.pos) < 0.01 && c.target.distanceTo(g.target) < 0.01) goal.current = null;
      else invalidate();
    }
    if (c) {
      const ppm = size.height / (2 * camera.position.distanceTo(c.target) * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
      cameraInfo.ppm = Math.round(ppm);
      const d = detailFor(ppm, layout.desks.length > 8);
      if (d !== detail.current) {
        detail.current = d;
        onDetail(d);
      }
    }
  });

  // keep the target over the room when the player slides the view
  const clamp = () => {
    const c = controls.current;
    if (!c) return;
    const { W, D } = layout.room;
    const t = c.target;
    const nx = THREE.MathUtils.clamp(t.x, -W / 2, W / 2), ny = THREE.MathUtils.clamp(t.y, -0.2, 1.4), nz = THREE.MathUtils.clamp(t.z, -D / 2, D / 2);
    if (nx !== t.x || ny !== t.y || nz !== t.z) {
      const d = new THREE.Vector3(nx - t.x, ny - t.y, nz - t.z);
      t.add(d);
      camera.position.add(d);
    }
  };

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.14}
      enablePan
      screenSpacePanning={false}
      minPolarAngle={0.3}
      maxPolarAngle={1.22}
      minAzimuthAngle={-0.08}
      maxAzimuthAngle={Math.PI / 2 + 0.08}
      zoomSpeed={0.8}
      rotateSpeed={0.6}
      onStart={() => { auto.current = false; goal.current = null; }}
      onChange={clamp}
    />
  );
}
