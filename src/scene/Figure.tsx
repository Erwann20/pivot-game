// A living figurine: the skinned mesh of its look, and a procedural animation for each posture. Seated and typing
// (working on a task), seated idle (no task), leaning back with the hands behind the head (break), standing with a mug
// (candidates, people without a desk). The face follows the mood; tiredness slows everything down and droops the eyes.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Look } from '../engine/core/types';
import { figureGeo, retainFigure, type Joints } from './figureGeo';
import { MAT, MATERIALS, SHADOW_LAYER } from './geo';
import { D, SIT } from './style';

export type Pose = 'type' | 'idle' | 'rest' | 'stand';
export type Mood = 'happy' | 'focus' | 'wow' | 'sad';

export interface FigureProps {
  look: Look;
  pose: Pose;
  mood: Mood;
  /** 0 (fresh) .. 1 (exhausted) */
  tired: number;
  /** animation offset so people do not move in sync */
  phase: number;
  /** 1 = lighter geometry (crowded offices) */
  lod?: number;
}

export function Figure(props: FigureProps) {
  const fg = figureGeo(props.look, props.lod ?? 0);
  const shadowGeo = figureGeo(props.look, 2).geometry;
  const rig = useMemo(() => {
    const bones = fg.bones.map((def) => {
      const b = new THREE.Bone();
      b.position.set(def.pos[0], def.pos[1], def.pos[2]);
      return b;
    });
    fg.bones.forEach((def, i) => { if (def.parent >= 0) bones[def.parent].add(bones[i]); });
    const mesh = new THREE.SkinnedMesh(fg.geometry, MATERIALS);
    mesh.add(bones[0]);
    mesh.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    mesh.bind(skeleton);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    // picking goes through a simple invisible capsule (see ActorView), never through the skinned triangles
    mesh.raycast = () => {};
    // the shadow is cast by a much lighter copy on the same skeleton, drawn only by the shadow pass (layer 1)
    const shadow = new THREE.SkinnedMesh(shadowGeo, MAT.solid);
    shadow.bind(skeleton, mesh.bindMatrix);
    shadow.castShadow = true;
    shadow.frustumCulled = false;
    shadow.layers.set(SHADOW_LAYER);
    shadow.raycast = () => {};
    return { mesh, shadow, bones, rest: fg.bones };
  }, [fg, shadowGeo]);
  useEffect(() => () => rig.mesh.skeleton.dispose(), [rig]);
  const lod = props.lod ?? 0;
  useEffect(() => retainFigure(props.look, lod), [fg, props.look, lod]);
  useEffect(() => retainFigure(props.look, 2), [shadowGeo, props.look]);
  const state = useRef(props);
  state.current = props;
  useFrame(({ clock }) => animate(rig.bones, fg.J, rig.rest, state.current, clock.elapsedTime));
  return (
    <>
      <primitive object={rig.mesh} />
      <primitive object={rig.shadow} />
    </>
  );
}

const BROW: Record<Mood, { y: number; tilt: number }> = {
  happy: { y: 0.17, tilt: -0.1 },
  focus: { y: 0.13, tilt: 0.22 },
  wow: { y: 0.22, tilt: -0.1 },
  sad: { y: 0.19, tilt: -0.38 },
};

function animate(b: THREE.Bone[], J: Joints, rest: { pos: [number, number, number] }[], s: FigureProps, time: number) {
  const t = time + s.phase;
  const sin = Math.sin;
  const sit = s.pose !== 'stand';
  const tired = s.tired;
  const hips = b[J.hips];
  hips.position.set(0, sit ? D.hipsY : D.standY, 0);
  hips.rotation.set(0, 0, 0);
  for (const i of [0, 1] as const) {
    const sgn = i === 0 ? 1 : -1;
    b[J.thigh[i]].rotation.set(sit ? -Math.PI / 2 : 0, 0, sit ? 0 : sgn * 0.03);
    b[J.knee[i]].rotation.set(sit ? Math.PI / 2 : 0, 0, 0);
  }
  const torso = b[J.torso], head = b[J.head];
  const sh = [b[J.sh[0]], b[J.sh[1]]], el = [b[J.el[0]], b[J.el[1]]];
  let open = 1 - 0.5 * tired;
  let mouth: Mood = s.mood;
  if (s.pose === 'type') {
    // typing in bursts: fast alternating taps, short pauses to read the screen; slower when tired
    const burst = (t % 5.5) < 4.2 - tired * 1.5 ? 1 : 0.15;
    const speed = 17 - tired * 7;
    for (const i of [0, 1] as const) {
      const tap = sin(t * speed + i * Math.PI) * 0.045 * burst;
      sh[i].rotation.set(-SIT.shoulder + sin(t * 1.3 + i) * 0.015, 0, (i === 0 ? -1 : 1) * 0.12);
      el[i].rotation.set(-SIT.elbow + tap, 0, 0);
    }
    torso.rotation.set(0.05 + sin(t * 1.1) * 0.012 + tired * 0.07, 0, 0);
    head.rotation.set(0.1 + sin(t * 0.7) * 0.03 + tired * 0.14, sin(t * 0.31) * 0.14 * (1 - tired * 0.6), sin(t * 0.53) * 0.03);
  } else if (s.pose === 'idle') {
    // nothing to do: hands on the edge of the desk, looking around the room
    for (const i of [0, 1] as const) {
      sh[i].rotation.set(-0.34 + sin(t * 0.9 + i) * 0.02, 0, (i === 0 ? -1 : 1) * 0.06);
      el[i].rotation.set(-1.05, 0, 0);
    }
    torso.rotation.set(-0.03 + sin(t * 1.1) * 0.012 + tired * 0.06, sin(t * 0.23) * 0.08, 0);
    head.rotation.set(0.02 + sin(t * 0.5) * 0.05 + tired * 0.12, sin(t * 0.27) * 0.55, sin(t * 0.4) * 0.04);
  } else if (s.pose === 'rest') {
    // break: leaning back, hands behind the head, eyes half closed
    for (const i of [0, 1] as const) {
      sh[i].rotation.set(-2.55 + sin(t * 0.8 + i) * 0.02, 0, (i === 0 ? 1 : -1) * 0.75);
      el[i].rotation.set(-2.5, 0, 0);
    }
    torso.rotation.set(-0.17 + sin(t * 0.8) * 0.015, 0, 0);
    head.rotation.set(-0.12, sin(t * 0.2) * 0.12, sin(t * 0.3) * 0.05);
    open = 0.3;
    if (mouth !== 'sad') mouth = 'happy';
  } else {
    // standing: weight shifts from one foot to the other, a sip now and then, eyes wandering around the room
    const sway = sin(t * 0.6);
    const sip = sin(Math.PI * Math.min(1, Math.max(0, ((t % 9) - 6) / 2.2))) ** 2;
    hips.position.x = sway * 0.012;
    hips.rotation.z = sway * 0.012;
    sh[0].rotation.set(-0.05 + sway * 0.03, 0, 0.1);
    el[0].rotation.set(-0.18, 0, 0);
    sh[1].rotation.set(-0.5 - sip * 0.4, 0, 0.2);
    el[1].rotation.set(-1.5 - sip * 0.55, 0, 0);
    torso.rotation.set(0.02 + sin(t * 1.1) * 0.01, sway * 0.04, 0);
    head.rotation.set(-sip * 0.16 + Math.sin(t * 0.7) * 0.03, sin(t * 0.37) * 0.38 * (1 - sip), sin(t * 0.53) * 0.03);
  }
  const mugB = b[J.mug];
  if (s.pose === 'stand') {
    mugB.scale.setScalar(1);
    mugB.rotation.x = -(sh[1].rotation.x + el[1].rotation.x);
  } else mugB.scale.setScalar(0);

  // a yawn now and then when tired
  if (tired > 0.3 && s.pose !== 'rest' && (t % 11) < 1.3) { mouth = 'wow'; open *= 0.6; }
  const blink = (t % 3.7) < 0.11 ? 0.12 : 1;
  const eyeY = Math.min(blink, open) * (s.mood === 'wow' && s.pose === 'stand' ? 1.1 : 1);
  for (const e of J.eye) b[e].scale.set(1, eyeY, 1);
  const brow = BROW[s.mood];
  for (const i of [0, 1] as const) {
    const bone = b[J.brow[i]];
    const r0 = rest[J.brow[i]].pos;
    bone.position.set(r0[0], r0[1] + (brow.y - 0.17 - tired * 0.03) * D.headR, r0[2]);
    bone.rotation.z = (i === 0 ? -1 : 1) * brow.tilt;
  }
  for (const m of ['happy', 'focus', 'wow', 'sad'] as const) b[J.mouth[m]].scale.setScalar(m === mouth ? 1 : 0);
  b[J.bags].scale.setScalar(tired > 0.15 ? 1 : 0);
}
