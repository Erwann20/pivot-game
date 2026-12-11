// The server room in the office, when the company has one (infrastructure, site of kind « room »): its racks, air
// conditioners and UPS in a corner of the room, small, with LEDs that blink faster as the machines work harder and a
// red light over a rack with a broken machine. Touching it opens the room in the Infrastructure screen.
// Light: one merged mesh for the cabinets, one instanced mesh for all the LEDs, a few red beacons.
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { InfraSite } from '../engine/core/infraTypes';
import type { GameState } from '../engine/core/types';
import { DATA } from '../engine/data';
import { infraOf, placed, siteAllocation, siteMetrics } from '../engine/systems/infra';
import { store, useStore } from '../game/store';
import { Builder, box, rbox, sph, staticMesh } from './geo';
import type { Layout } from './layouts';

/** where the room's equipment stands in each office: first cell, direction of the row, facing, most cells shown */
interface Corner { x: number; z: number; dx: number; dz: number; yaw: number; max: number }

const CORNERS: Record<string, Corner> = {
  garage: { x: 2.62, z: -2.3, dx: -1, dz: 0, yaw: 0, max: 4 },
  'small-office': { x: -4.22, z: -0.55, dx: 0, dz: 1, yaw: Math.PI / 2, max: 3 },
  floor: { x: 6.98, z: -3.4, dx: 0, dz: 1, yaw: -Math.PI / 2, max: 5 },
};

function cornerOf(layout: Layout): Corner {
  return CORNERS[layout.id] ?? { x: layout.room.W / 2 - 0.5, z: -layout.room.D / 2 + 0.5, dx: -1, dz: 0, yaw: 0, max: 6 };
}

const SCALE = 0.62;
const STEP = 0.45;
/** LEDs on the front of each rack */
const LEDS = 6;
const LED_GEO = sph(0.016, 6);
const LED_MAT = new THREE.MeshBasicMaterial({ toneMapped: false });
const BEACON_GEO = sph(0.05, 10);
const BEACON_MAT = new THREE.MeshBasicMaterial({ color: '#ff3b3b', toneMapped: false, transparent: true });
const GREEN = new THREE.Color('#5dff8f');
const AMBER = new THREE.Color('#ffb23f');
const RED = new THREE.Color('#ff3b3b');
const OFF = new THREE.Color('#2b2840');

interface RackState { load: number; broken: boolean }

/** the room site and what each shown rack is doing */
function roomView(g: GameState | null): { site: InfraSite; kinds: string; racks: RackState[] } | null {
  if (!g?.infra) return null;
  const site = infraOf(g).sites.find((x) => x.kind === 'room');
  if (!site) return null;
  const cells = placed(site).sort((a, b) => a.y * 100 + a.x - (b.y * 100 + b.x));
  const usage = siteAllocation(g, DATA, site, siteMetrics(g, site)).usage;
  const machines = infraOf(g).machines.filter((m) => m.siteId === site.id);
  const racks: RackState[] = [];
  for (const c of cells) {
    if (c.kind !== 'rack') continue;
    const ms = machines.filter((m) => m.rackId === c.id);
    const load = ms.length ? ms.reduce((a, m) => a + Math.min(1.5, usage[m.id] ?? 0), 0) / ms.length : 0;
    racks.push({ load: ms.some((m) => !m.broken && !m.job) ? load : -1, broken: ms.some((m) => m.broken) });
  }
  return { site, kinds: cells.map((c) => c.kind[0]).join(''), racks };
}

export function ServerRoom({ layout }: { layout: Layout }) {
  const g = useStore().game;
  const view = roomView(g);
  if (!view || !view.kinds) return null;
  return <RoomCorner layout={layout} siteId={view.site.id} kinds={view.kinds} racks={view.racks} />;
}

function RoomCorner({ layout, siteId, kinds, racks }: { layout: Layout; siteId: string; kinds: string; racks: RackState[] }) {
  const c = cornerOf(layout);
  const shown = kinds.slice(0, c.max);
  const rackSpots = useMemo(() => {
    const out: THREE.Vector3[] = [];
    shown.split('').forEach((k, i) => { if (k === 'r') out.push(new THREE.Vector3(c.x + c.dx * STEP * i, 0, c.z + c.dz * STEP * i)); });
    return out;
  }, [shown, c]);

  // cabinets: rebuilt only when the equipment changes
  const mesh = useMemo(() => {
    const b = new Builder();
    shown.split('').forEach((k, i) => {
      b.group([c.x + c.dx * STEP * i, 0, c.z + c.dz * STEP * i], [0, c.yaw, 0], () => {
        if (k === 'r') {
          b.add(rbox(0.62, 1.9, 0.7, 0.03), '#5b5680', { p: [0, 0.95, 0] });
          for (let j = 0; j < 7; j++) b.add(box(0.52, 0.18, 0.01), '#7a73a0', { p: [0, 0.35 + j * 0.21, 0.352] });
        } else if (k === 'c') {
          b.add(rbox(0.6, 1.5, 0.6, 0.06), '#eef6ff', { p: [0, 0.75, 0] });
          for (let j = 0; j < 5; j++) b.add(box(0.46, 0.03, 0.01), '#b9d4ea', { p: [0, 0.9 + j * 0.1, 0.302] });
        } else {
          b.add(rbox(0.5, 0.8, 0.6, 0.05), '#3d3a52', { p: [0, 0.4, 0] });
          b.add(box(0.2, 0.06, 0.01), '#ffcf4a', { glow: true, p: [0, 0.62, 0.302] });
        }
      }, SCALE);
    });
    return staticMesh(b.build());
  }, [shown, c]);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);

  // LEDs: one instanced mesh, coloured every few frames from the racks' load
  const leds = useMemo(() => {
    const n = Math.max(1, rackSpots.length * LEDS);
    const im = new THREE.InstancedMesh(LED_GEO, LED_MAT, n);
    im.raycast = () => {};
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.yaw, 0));
    const front = new THREE.Vector3(0, 0, 0.36 * SCALE).applyQuaternion(q);
    const side = new THREE.Vector3(-0.2 * SCALE, 0, 0).applyQuaternion(q);
    rackSpots.forEach((p, i) => {
      for (let j = 0; j < LEDS; j++) {
        const at = p.clone().add(front).add(side).setY((0.35 + j * 0.21 + 0.02) * SCALE + 0.0);
        m.makeTranslation(at.x, at.y, at.z);
        im.setMatrixAt(i * LEDS + j, m);
        im.setColorAt(i * LEDS + j, OFF);
      }
    });
    im.count = rackSpots.length * LEDS;
    return im;
  }, [rackSpots, c]);
  useEffect(() => () => leds.dispose(), [leds]);

  const state = useRef(racks);
  state.current = racks;
  const beacons = useRef<THREE.Group>(null);
  const last = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (beacons.current) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 6);
      BEACON_MAT.opacity = pulse;
    }
    if (t - last.current < 0.12) return;
    last.current = t;
    const rs = state.current;
    for (let i = 0; i < rackSpots.length; i++) {
      const r = rs[i];
      for (let j = 0; j < LEDS; j++) {
        let col = OFF;
        if (r && r.load >= 0) {
          // busier racks blink faster; each LED has its own rhythm
          const speed = 1.5 + r.load * 9;
          const on = Math.sin(t * speed + j * 1.7 + i * 0.9) > 0.15 - r.load * 0.5;
          col = on ? (r.load > 0.85 ? AMBER : GREEN) : OFF;
        }
        if (r?.broken && j === 0) col = Math.sin(t * 6) > 0 ? RED : OFF;
        leds.setColorAt(i * LEDS + j, col);
      }
    }
    if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
  });

  // touching the corner opens the room
  const dom = useThree((s) => s.gl.domElement);
  const hit = useMemo(() => {
    const n = shown.length;
    const len = STEP * (n - 1) + 0.5;
    const mid = new THREE.Vector3(c.x + c.dx * STEP * (n - 1) / 2, 0.65, c.z + c.dz * STEP * (n - 1) / 2);
    return { pos: mid, size: [c.dx ? len : 0.6, 1.3, c.dz ? len : 0.6] as [number, number, number] };
  }, [shown, c]);
  const handlers = useMemo(() => ({
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta <= 8) store.open('produits', `infra:site:${siteId}`); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); dom.style.cursor = 'pointer'; },
    onPointerOut: () => { dom.style.cursor = ''; },
  }), [siteId, dom]);

  return (
    <group>
      <primitive object={mesh} />
      <primitive object={leds} />
      <group ref={beacons}>
        {rackSpots.map((p, i) => racks[i]?.broken && <mesh key={i} geometry={BEACON_GEO} material={BEACON_MAT} position={[p.x, 1.9 * SCALE + 0.08, p.z]} raycast={() => {}} />)}
      </group>
      <mesh visible={false} position={hit.pos} {...handlers}>
        <boxGeometry args={hit.size} />
      </mesh>
    </group>
  );
}
