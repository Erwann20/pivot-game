// A figurine employee built from rounded shapes: 3.4 heads tall, mitten hands, a real outfit and a face that shows a
// mood. A small procedural rig plays two poses: seated and typing, or standing with something in the right hand.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { M, cap, cyl, rbox, shell, sph, tint, torus, useStyle, type V3 } from './kit';
import type { StyleDef } from './styles';

export interface PersonLook {
  skin: string; hair: string; hairKind: 'short' | 'long' | 'beard' | 'bun';
  outfit: 'hoodie' | 'tee' | 'shirt'; top: string; pants: string; shoes: string;
  mood: 'happy' | 'focus' | 'wow'; glasses?: boolean;
}

/** Seated typing pose: upper arm slightly forward, forearm folded up to the keyboard (radians) */
const SIT = { shoulder: 0.2, elbow: 1.5 };

export function dims(st: StyleDef) {
  const H = st.height;
  const headD = H / st.heads;
  const headR = headD * 0.52;
  const legs = H * 0.31;
  const neck = H * 0.02;
  const torso = H - headD - legs - neck;
  const sw = H * 0.26;
  const limb = H * 0.031 * st.limb;
  const thigh = legs * 0.5, shin = legs * 0.46;
  const upper = torso * 0.5, fore = torso * 0.46;
  // seated: feet flat on the floor, thighs level, hands on the keyboard
  const hipsY = shin + limb * 0.85;
  const standY = thigh + shin + limb * 0.85;
  const seatY = hipsY - limb * 1.25;
  const shoulderY = torso - limb * 1.3;
  const reach = fore + limb * 0.2;
  const total = SIT.shoulder + SIT.elbow;
  const handY = shoulderY - upper * Math.cos(SIT.shoulder) - reach * Math.cos(total);
  const handZ = upper * Math.sin(SIT.shoulder) + reach * Math.sin(total);
  const deskY = hipsY + handY - limb * 1.15 - 0.025;
  const headLocal = torso + neck + headR * 0.96;
  return { H, headD, headR, legs, neck, torso, sw, limb, thigh, shin, upper, fore, hipsY, standY, seatY, shoulderY, handZ, deskY, headLocal, headY: hipsY + headLocal, standHeadY: standY + headLocal };
}

function Hair({ r, look }: { r: number; look: PersonLook }) {
  const seg = useStyle().seg;
  const R = r * 1.07;
  const c = look.hair;
  const PI = Math.PI;
  const top = <M g={shell(R, seg, 0, PI * 2, 0, PI * 0.42)} c={c} double p={[0, r * 0.04, -r * 0.03]} />;
  if (look.hairKind === 'long') {
    return (
      <group>
        {top}
        <M g={shell(R * 1.02, seg, PI, PI, 0, PI * 0.9)} c={c} double p={[0, r * 0.02, -r * 0.04]} />
        <M g={sph(r * 0.78, seg, 1.12, 1.3, 0.62)} c={c} p={[0, -r * 0.62, -r * 0.5]} />
        {[-1, 1].map((s) => <M key={s} g={sph(r * 0.34, seg, 0.5, 1.7, 0.85)} c={c} p={[s * r * 0.95, -r * 0.38, -r * 0.2]} />)}
        <M g={sph(R * 0.74, seg, 1, 0.42, 0.62)} c={c} p={[r * 0.14, r * 0.6, r * 0.46]} r={[0.35, 0, -0.28]} />
      </group>
    );
  }
  if (look.hairKind === 'bun') {
    return (
      <group>
        {top}
        <M g={shell(R, seg, PI, PI, 0, PI * 0.68)} c={c} double p={[0, r * 0.02, -r * 0.05]} />
        <M g={sph(r * 0.4, seg)} c={c} p={[0, r * 1.0, -r * 0.5]} />
        <M g={torus(r * 0.2, r * 0.045, 16)} c={tint(c, 0.3)} p={[0, r * 0.82, -r * 0.4]} r={[-0.9, 0, 0]} shadow={false} />
        <M g={sph(R * 0.74, seg, 1, 0.42, 0.62)} c={c} p={[-r * 0.14, r * 0.6, r * 0.46]} r={[0.35, 0, 0.28]} />
      </group>
    );
  }
  const low = look.hairKind === 'beard';
  return (
    <group>
      <M g={shell(R, seg, 0, PI * 2, 0, PI * (low ? 0.36 : 0.4))} c={c} double p={[0, r * 0.04, -r * 0.03]} />
      <M g={shell(R, seg, PI, PI, 0, PI * (low ? 0.6 : 0.7))} c={c} double p={[0, r * 0.02, -r * 0.05]} />
      {!low && <M g={sph(R * 0.7, seg, 1, 0.4, 0.6)} c={c} p={[0, r * 0.6, r * 0.48]} r={[0.35, 0, 0]} />}
      {!low && <M g={sph(r * 0.3, seg, 1, 0.7, 1)} c={c} p={[r * 0.3, r * 0.93, r * 0.2]} r={[0, 0, -0.5]} />}
      {low && <M g={shell(r * 1.045, seg, PI * 0.07, PI * 0.86, PI * 0.6, PI * 0.33)} c={c} double />}
    </group>
  );
}

function Face({ r, look, eyes }: { r: number; look: PersonLook; eyes: Array<React.RefObject<THREE.Group | null>> }) {
  const st = useStyle();
  const seg = st.seg;
  const on = (x: number, y: number, lift = 0.01): V3 => [x, y, Math.sqrt(Math.max(0, r * r - x * x - y * y)) + lift];
  const yaw = (x: number): V3 => [0, Math.asin(x / r), 0];
  const dark = st.palette.eye;
  const beard = look.hairKind === 'beard';
  const browTilt = look.mood === 'focus' ? 0.22 : -0.1;
  const browY = r * (look.mood === 'wow' ? 0.22 : look.mood === 'focus' ? 0.13 : 0.17);
  const els: React.ReactNode[] = [];
  for (const [i, s] of [-1, 1].entries()) {
    const x = s * r * 0.34;
    els.push(<group key={'e' + s} ref={eyes[i]} position={on(x, -r * 0.08, -r * 0.03)} rotation={yaw(x)}>
      <M g={sph(r * 0.1, seg, 1, look.mood === 'wow' ? 1.4 : 1.28, 0.45)} c={dark} shadow={false} />
      <M g={sph(r * 0.03, 10)} c="#ffffff" glow p={[-r * 0.028, r * 0.055, r * 0.04]} />
    </group>);
    els.push(<group key={'w' + s} position={on(x, browY, -r * 0.005)} rotation={yaw(x)}>
      <M g={cap(r * 0.028, r * 0.17, 8)} c={tint(look.hair, -0.04)} r={[0, 0, Math.PI / 2 + s * browTilt]} shadow={false} matte />
    </group>);
    const bx = s * r * 0.6, by = -r * 0.36;
    els.push(<group key={'b' + s} position={on(bx, by, -r * 0.03)} rotation={yaw(bx)}>
      <M g={sph(r * 0.13, seg, 1.25, 0.75, 0.22)} c={st.palette.blush} shadow={false} matte />
    </group>);
  }
  els.push(<group key="n" position={on(0, -r * 0.22, -r * 0.035)}><M g={sph(r * 0.075, 12, 1, 0.8, 0.9)} c={look.skin} shadow={false} skin /></group>);
  const lip = beard ? '#f3c9b0' : '#8a4a4a';
  const mouth = on(0, -r * 0.45, beard ? r * 0.055 : look.mood === 'happy' ? -r * 0.012 : r * 0.004);
  if (look.mood === 'happy') {
    // smile: lower part of a small ring
    els.push(<group key="m" position={mouth} rotation={[0.42, 0, Math.PI * 1.14]}><M g={torus(r * 0.17, r * 0.022, 16, Math.PI * 0.72)} c={lip} shadow={false} matte /></group>);
  } else if (look.mood === 'focus') {
    els.push(<group key="m" position={mouth} rotation={[0.42, 0, 0]}><M g={cap(r * 0.024, r * 0.13, 8)} c={lip} p={[r * 0.03, 0, 0]} r={[0, 0, Math.PI / 2 + 0.1]} shadow={false} matte /></group>);
  } else {
    els.push(<group key="m" position={mouth} rotation={[0.42, 0, 0]}><M g={sph(r * 0.075, 14, 1, 1.15, 0.4)} c={lip} shadow={false} matte /></group>);
  }
  if (look.glasses) {
    for (const s of [-1, 1]) {
      const x = s * r * 0.34;
      els.push(<group key={'g' + s} position={on(x, -r * 0.08, r * 0.06)} rotation={yaw(x)}><M g={torus(r * 0.2, r * 0.026, 20)} c="#20222e" shadow={false} /></group>);
      els.push(<M key={'t' + s} g={rbox(r * 0.03, r * 0.035, r * 0.75, r * 0.012)} c="#20222e" p={[s * r * 0.97, -r * 0.05, r * 0.42]} r={[0, s * 0.2, 0]} shadow={false} />);
    }
    els.push(<M key="gb" g={rbox(r * 0.2, r * 0.04, r * 0.03, r * 0.012)} c="#20222e" p={[0, -r * 0.06, r * 1.03]} shadow={false} />);
  }
  return <>{els}</>;
}

interface PersonProps { look: PersonLook; offset?: number; pose?: 'sit' | 'stand'; /** carried upright in the right hand (standing) */ held?: React.ReactNode }
export function Person({ look, offset = 0, pose = 'sit', held }: PersonProps) {
  const st = useStyle();
  const d = useMemo(() => dims(st), [st]);
  const seg = st.seg;
  const sit = pose === 'sit';
  const root = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const grip = useRef<THREE.Group>(null);
  const sh = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const el = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const eyes = [useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const hipW = d.sw * 0.25;
  const L = d.limb;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + offset;
    if (sit) {
      // typing in bursts: fast alternating taps, short pauses to read the screen
      const burst = (t % 5.5) < 4.2 ? 1 : 0.15;
      for (const i of [0, 1]) {
        const tap = Math.sin(t * 17 + i * Math.PI) * 0.045 * burst;
        sh[i].current!.rotation.set(-SIT.shoulder + Math.sin(t * 1.3 + i) * 0.015, 0, (i === 0 ? -1 : 1) * 0.12);
        el[i].current!.rotation.set(-SIT.elbow + tap, 0, 0);
      }
      torso.current!.rotation.set(0.05 + Math.sin(t * 1.1) * 0.012, 0, 0);
      head.current!.rotation.set(0.1 + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.31) * 0.14, Math.sin(t * 0.53) * 0.03);
    } else {
      // standing: weight shifts from one foot to the other, a sip now and then, eyes wandering around the room
      const sway = Math.sin(t * 0.6);
      const sip = Math.sin(Math.PI * Math.min(1, Math.max(0, ((t % 9) - 6) / 2.2))) ** 2;
      root.current!.position.x = sway * 0.012;
      root.current!.rotation.z = sway * 0.012;
      sh[0].current!.rotation.set(-0.05 + sway * 0.03, 0, 0.1);
      el[0].current!.rotation.set(-0.18, 0, 0);
      sh[1].current!.rotation.set(-0.5 - sip * 0.4, 0, 0.2);
      el[1].current!.rotation.set(-1.5 - sip * 0.55, 0, 0);
      if (grip.current) grip.current.rotation.x = -(sh[1].current!.rotation.x + el[1].current!.rotation.x);
      torso.current!.rotation.set(0.02 + Math.sin(t * 1.1) * 0.01, sway * 0.04, 0);
      head.current!.rotation.set(-sip * 0.16 + Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.37) * 0.38 * (1 - sip), Math.sin(t * 0.53) * 0.03);
    }
    const blink = (t % 3.7) < 0.11 ? 0.12 : 1;
    for (const e of eyes) if (e.current) e.current.scale.y = blink;
  });

  // front surface of the torso (two overlapping ellipsoids), to lay pockets and buttons on it
  const frontZ = (x: number, y: number) => {
    const e = (a: number, b: number, c: number, cy: number) => { const q = 1 - (x / a) ** 2 - ((y - cy) / b) ** 2; return q > 0 ? c * Math.sqrt(q) : 0; };
    return Math.max(e(d.sw * 0.52, d.torso * 0.4, d.sw * 0.34, d.torso * 0.64), e(d.sw * 0.45, d.torso * 0.42, d.sw * 0.31, d.torso * 0.33));
  };
  const onChest = (x: number, fy: number, lift = 0): V3 => [x, d.torso * fy, frontZ(x, d.torso * fy) + lift];

  const arm = (i: 0 | 1) => {
    const s = i === 0 ? 1 : -1;
    const long = look.outfit === 'hoodie';
    const tee = look.outfit === 'tee';
    return (
      <group key={i} ref={sh[i]} position={[s * d.sw * 0.47, d.shoulderY, 0]}>
        <M g={sph(L * 1.15, seg)} c={look.top} />
        <M g={cap(L, d.upper - L * 2, seg)} c={tee ? look.skin : look.top} p={[0, -d.upper / 2, 0]} skin={tee} />
        {tee && <M g={cyl(L * 1.12, L * 1.22, d.upper * 0.5, seg)} c={look.top} p={[0, -d.upper * 0.27, 0]} />}
        <group ref={el[i]} position={[0, -d.upper, 0]}>
          {look.outfit === 'shirt' && <M g={sph(L * 1.14, seg, 1, 0.72, 1)} c={tint(look.top, 0.07)} />}
          <M g={cap(L * 0.92, d.fore - L * 2, seg)} c={long ? look.top : look.skin} p={[0, -d.fore / 2, 0]} skin={!long} />
          {long && <M g={cyl(L * 1.03, L * 1.03, L * 0.7, seg)} c={tint(look.top, -0.07)} p={[0, -d.fore + L * 0.55, 0]} />}
          <group position={[0, -d.fore - L * 0.25, 0]}>
            <M g={sph(L * 1.1, seg, 1.02, 1.15, 0.74)} c={look.skin} skin />
            <M g={sph(L * 0.5, 12, 1, 1.25, 1)} c={look.skin} p={[-s * L * 0.85, L * 0.3, 0]} skin />
            {i === 1 && held && <group ref={grip}><group position={[-s * L * 0.9, -L * 0.5, L * 0.9]}>{held}</group></group>}
          </group>
        </group>
      </group>
    );
  };
  const leg = (i: 0 | 1) => {
    const s = i === 0 ? 1 : -1;
    return (
      <group key={i} position={[s * hipW, 0, 0]} rotation={sit ? [-Math.PI / 2, 0, 0] : [0, 0, s * 0.03]}>
        <M g={cap(L * 1.25, d.thigh - L * 2.2, seg)} c={look.pants} p={[0, -d.thigh / 2, 0]} />
        <group position={[0, -d.thigh, 0]} rotation={sit ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
          <M g={cap(L * 1.05, d.shin - L * 1.8, seg)} c={look.pants} p={[0, -d.shin / 2, 0]} />
          {/* sneaker: white sole, coloured upper, white toe cap */}
          <M g={rbox(L * 2.5, L * 0.5, L * 4.5, L * 0.22)} c="#ffffff" p={[0, -d.shin - L * 0.6, L * 1.05]} />
          <M g={rbox(L * 2.3, L * 1.05, L * 4.1, L * 0.5)} c={look.shoes} p={[0, -d.shin + L * 0.02, L * 0.95]} />
          <M g={sph(L * 1.02, seg, 1.08, 0.62, 1)} c="#ffffff" p={[0, -d.shin - L * 0.12, L * 2.3]} shadow={false} />
        </group>
      </group>
    );
  };
  const trim = tint(look.top, -0.07);
  return (
    <group ref={root} position={[0, sit ? d.hipsY : d.standY, 0]}>
      <M g={sph(1, seg, d.sw * 0.47, L * 1.9, d.sw * 0.36)} c={look.pants} />
      {leg(0)}{leg(1)}
      <group ref={torso}>
        <M g={sph(1, seg, d.sw * 0.52, d.torso * 0.4, d.sw * 0.34)} c={look.top} p={[0, d.torso * 0.64, 0]} />
        <M g={sph(1, seg, d.sw * 0.45, d.torso * 0.42, d.sw * 0.31)} c={look.top} p={[0, d.torso * 0.33, 0]} />
        {look.outfit === 'hoodie' && (
          <>
            <M g={sph(1, seg, d.sw * 0.36, d.torso * 0.17, d.sw * 0.2)} c={look.top} p={[0, d.torso * 0.9, -d.sw * 0.3]} />
            <M g={torus(d.sw * 0.25, L * 0.42, 24)} c={trim} p={[0, d.torso * 0.985, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 0.72, 1]} />
            <M g={sph(1, seg, d.sw * 0.46, L * 0.75, d.sw * 0.33)} c={trim} p={[0, d.torso * 0.07, 0]} />
            <M g={rbox(d.sw * 0.6, d.torso * 0.2, 0.03, 0.014)} c={trim} p={onChest(0, 0.3, -0.006)} />
            {[-1, 1].map((s) => <M key={s} g={cap(0.007, d.torso * 0.13, 8)} c="#ffffff" p={onChest(s * d.sw * 0.1, 0.78, 0.004)} r={[0.12, 0, s * 0.08]} shadow={false} />)}
          </>
        )}
        {look.outfit === 'tee' && (
          <>
            <M g={torus(d.sw * 0.25, L * 0.24, 24)} c={tint(look.top, 0.14)} p={[0, d.torso * 0.99, 0]} r={[Math.PI / 2, 0, 0]} s={[1, 0.68, 1]} />
            <M g={sph(0.034, 16, 1, 1, 0.22)} c={tint(look.top, 0.2)} p={onChest(d.sw * 0.17, 0.68)} r={[-0.15, 0.3, 0]} shadow={false} />
          </>
        )}
        {look.outfit === 'shirt' && (
          <>
            {[-1, 1].map((s) => <M key={s} g={rbox(L * 1.5, L * 0.5, L * 1.1, 0.008)} c={tint(look.top, 0.1)} p={[s * L * 0.95, d.torso * 0.985, d.sw * 0.14]} r={[0.5, 0, s * -0.5]} />)}
            {[0.84, 0.66, 0.48, 0.3].map((f) => <M key={f} g={sph(0.012, 10, 1, 1, 0.5)} c="#ffffff" p={onChest(0, f, 0.002)} shadow={false} />)}
          </>
        )}
        {arm(0)}{arm(1)}
        <M g={cyl(L * 1.05, L * 1.2, d.neck + L * 1.6, seg)} c={look.skin} p={[0, d.torso + d.neck / 2, 0]} skin />
        <group ref={head} position={[0, d.headLocal, 0]}>
          <M g={sph(d.headR, seg, 1, 1.04, 1)} c={look.skin} skin />
          {[-1, 1].map((s) => <M key={s} g={sph(d.headR * 0.17, 12, 0.6, 1, 1)} c={look.skin} p={[s * d.headR * 0.98, -d.headR * 0.12, 0]} skin />)}
          <Face r={d.headR} look={look} eyes={eyes} />
          <Hair r={d.headR} look={look} />
        </group>
      </group>
    </group>
  );
}
