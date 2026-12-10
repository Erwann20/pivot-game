// Light of the office, following the hour of the game: a pinkish low sun in the morning, the warm white of the art
// direction during the day, a warmer and dimmer light in the evening with the lamps on. Kept discreet on purpose.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { hourProgress } from '../game/store';
import { MAT, SHADOW_LAYER } from './geo';
import type { Layout } from './layouts';
import { STYLE } from './style';

interface Key { h: number; sun: string; power: number; sky: string; ambient: number; turn: number; window: string; lamp: string }
const KEYS: Key[] = [
  { h: 7, sun: '#ffd4bf', power: 2.1, sky: '#ffe8e6', ambient: 0.5, turn: 0.55, window: '#ffdfe6', lamp: '#fff4dc' },
  { h: 10, sun: '#ffeedc', power: 2.6, sky: '#fff3ea', ambient: 0.5, turn: 0.25, window: '#cfeeff', lamp: '#d8ccb2' },
  { h: 15, sun: '#fff1dc', power: 2.7, sky: '#fff3ea', ambient: 0.5, turn: -0.1, window: '#cfeeff', lamp: '#d8ccb2' },
  { h: 17.5, sun: '#ffdcb4', power: 2.4, sky: '#ffeede', ambient: 0.48, turn: -0.4, window: '#ffe2c4', lamp: '#f4e8cc' },
  { h: 20, sun: '#ffb88c', power: 1.75, sky: '#ffe0cf', ambient: 0.44, turn: -0.7, window: '#ffb48c', lamp: '#ffffff' },
];

const ca = new THREE.Color(), cb = new THREE.Color();
function mixColor(out: THREE.Color, a: string, b: string, t: number) {
  return out.copy(ca.set(a)).lerp(cb.set(b), t);
}

/** how far into the evening (0 by day, 1 at night): the page background can follow it */
export function eveningOf(hour: number): number {
  return THREE.MathUtils.clamp((hour - 17) / 2.5, 0, 1);
}

export function Lights({ hour, layout, shadowSize }: { hour: number; layout: Layout; shadowSize: number }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const hourRef = useRef(hour);
  hourRef.current = hour;

  // soft studio reflections, generated locally (no file to download)
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = env;
    scene.environmentIntensity = STYLE.env;
    return () => { env.dispose(); scene.environment = null; };
  }, [scene, gl]);

  const span = Math.max(layout.room.W, layout.room.D) / 2 + 1.2;
  const dist = 14 + span;
  const shadowCam = useMemo(() => ({ left: -span, right: span, top: span, bottom: -span, near: 1, far: dist * 2 }), [span, dist]);
  useEffect(() => {
    const l = sun.current;
    if (!l) return;
    Object.assign(l.shadow.camera, shadowCam);
    l.shadow.camera.layers.enable(SHADOW_LAYER);
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.mapSize.set(shadowSize, shadowSize);
    l.shadow.map?.dispose();
    l.shadow.map = null;
    l.shadow.needsUpdate = true;
  }, [shadowCam, shadowSize]);

  useFrame(() => {
    const h = THREE.MathUtils.clamp(hourRef.current + hourProgress(), KEYS[0].h, KEYS[KEYS.length - 1].h);
    let i = 0;
    while (i < KEYS.length - 2 && h > KEYS[i + 1].h) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = THREE.MathUtils.smoothstep(h, a.h, b.h);
    const l = sun.current, f = fill.current, hs = hemi.current;
    if (!l || !f || !hs) return;
    mixColor(l.color, a.sun, b.sun, t);
    l.intensity = THREE.MathUtils.lerp(a.power, b.power, t);
    // the sun turns a little around the room during the day (base direction of the art direction: (-3, 12, 8))
    const turn = THREE.MathUtils.lerp(a.turn, b.turn, t);
    const base = new THREE.Vector3(-3, 12, 8).normalize().multiplyScalar(dist);
    base.applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
    l.position.copy(base);
    l.target.position.set(0, 0, 0);
    l.target.updateMatrixWorld();
    mixColor(hs.color, a.sky, b.sky, t);
    hs.intensity = THREE.MathUtils.lerp(a.ambient, b.ambient, t);
    mixColor(f.color, a.sky, b.sky, t);
    f.intensity = l.intensity * 0.36;
    mixColor(MAT.window.color, a.window, b.window, t);
    mixColor(MAT.lamp.color, a.lamp, b.lamp, t);
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#fff3ea', '#c9b2ea', 0.5]} />
      {/* fill light from the open side, so the walls and faces turned away from the sun do not go grey */}
      <directionalLight ref={fill} position={[8, 4, 1]} intensity={1} />
      <directionalLight ref={sun} castShadow shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={4} />
    </>
  );
}
