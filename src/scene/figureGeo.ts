// A figurine built from rounded shapes (ported from src/proto/Person.tsx): 3.4 heads tall, mitten hands, a real outfit,
// a face with several moods. Everything is merged into one skinned geometry per look: each part rides a joint of a
// small rig (hips, legs, torso, arms, head, eyes, brows, mouths...), so the whole figurine draws in two calls and the
// moods are switched by showing or hiding a joint, without rebuilding anything.
import type * as THREE from 'three';
import type { Look } from '../engine/core/types';
import { Builder, cap, cyl, rbox, shell, sph, tint, torus, type BoneDef, type V3 } from './geo';
import { D, P } from './style';

/** segments of the round parts: body, head and hair (bigger), small parts; at full detail, light detail (crowded
 *  offices) and shadow detail (an invisible copy that only casts the shadow) */
const LOD = [{ body: 16, head: 24, small: 10 }, { body: 11, head: 16, small: 7 }, { body: 7, head: 9, small: 4 }];
let SEG = 16;
let HEAD = 24;
/** small round parts: eyes, cheeks, hands, joints */
let SMALL = 10;

export interface Joints {
  hips: number;
  thigh: [number, number];
  knee: [number, number];
  torso: number;
  sh: [number, number];
  el: [number, number];
  head: number;
  eye: [number, number];
  brow: [number, number];
  mouth: { happy: number; focus: number; wow: number; sad: number };
  bags: number;
  /** the mug held upright in the right hand (standing) */
  mug: number;
}

export interface FigureGeo {
  geometry: THREE.BufferGeometry;
  bones: BoneDef[];
  J: Joints;
}

export function mug(b: Builder, c: string) {
  b.add(cyl(0.042, 0.036, 0.09, 14), c, { p: [0, 0.045, 0] });
  b.add(cyl(0.034, 0.034, 0.004, 14), '#6e4522', { p: [0, 0.089, 0], matte: true });
  b.add(torus(0.026, 0.008, 10), c, { p: [0.046, 0.045, 0] });
}

function hair(b: Builder, r: number, look: Look) {
  const R = r * 1.07;
  const c = look.hair;
  const PI = Math.PI;
  const top = () => b.add(shell(R, HEAD, 0, PI * 2, 0, PI * 0.42), c, { double: true, p: [0, r * 0.04, -r * 0.03] });
  if (look.hairKind === 'long') {
    top();
    b.add(shell(R * 1.02, HEAD, PI, PI, 0, PI * 0.9), c, { double: true, p: [0, r * 0.02, -r * 0.04] });
    b.add(sph(r * 0.78, SEG, 1.12, 1.3, 0.62), c, { p: [0, -r * 0.62, -r * 0.5] });
    for (const s of [-1, 1]) b.add(sph(r * 0.34, SMALL, 0.5, 1.7, 0.85), c, { p: [s * r * 0.95, -r * 0.38, -r * 0.2] });
    b.add(sph(R * 0.74, SEG, 1, 0.42, 0.62), c, { p: [r * 0.14, r * 0.6, r * 0.46], r: [0.35, 0, -0.28] });
    return;
  }
  if (look.hairKind === 'bun') {
    top();
    b.add(shell(R, HEAD, PI, PI, 0, PI * 0.68), c, { double: true, p: [0, r * 0.02, -r * 0.05] });
    b.add(sph(r * 0.4, SMALL), c, { p: [0, r * 1.0, -r * 0.5] });
    b.add(torus(r * 0.2, r * 0.045, 14), tint(c, 0.3), { p: [0, r * 0.82, -r * 0.4], r: [-0.9, 0, 0] });
    b.add(sph(R * 0.74, SEG, 1, 0.42, 0.62), c, { p: [-r * 0.14, r * 0.6, r * 0.46], r: [0.35, 0, 0.28] });
    return;
  }
  const low = look.hairKind === 'beard';
  b.add(shell(R, HEAD, 0, PI * 2, 0, PI * (low ? 0.36 : 0.4)), c, { double: true, p: [0, r * 0.04, -r * 0.03] });
  b.add(shell(R, HEAD, PI, PI, 0, PI * (low ? 0.6 : 0.7)), c, { double: true, p: [0, r * 0.02, -r * 0.05] });
  if (!low) {
    b.add(sph(R * 0.7, SEG, 1, 0.4, 0.6), c, { p: [0, r * 0.6, r * 0.48], r: [0.35, 0, 0] });
    b.add(sph(r * 0.3, SMALL, 1, 0.7, 1), c, { p: [r * 0.3, r * 0.93, r * 0.2], r: [0, 0, -0.5] });
  } else {
    b.add(shell(r * 1.045, HEAD, PI * 0.07, PI * 0.86, PI * 0.6, PI * 0.33), c, { double: true });
  }
}

/** face on the head sphere of radius r; returns the joints of the moving parts */
function face(b: Builder, r: number, look: Look) {
  const on = (x: number, y: number, lift = 0.01): V3 => [x, y, Math.sqrt(Math.max(0, r * r - x * x - y * y)) + lift];
  const yaw = (x: number): V3 => [0, Math.asin(x / r), 0];
  const eye: number[] = [];
  const brow: number[] = [];
  for (const s of [-1, 1]) {
    const x = s * r * 0.34;
    eye.push(b.joint(on(x, -r * 0.08, -r * 0.03), () => b.group(undefined, yaw(x), () => {
      b.add(sph(r * 0.1, SMALL, 1, 1.28, 0.45), P.eye);
      b.add(sph(r * 0.03, 8), '#ffffff', { glow: true, p: [-r * 0.028, r * 0.055, r * 0.04] });
    })));
    brow.push(b.joint(on(x, r * 0.17, -r * 0.005), () => b.group(undefined, yaw(x), () => {
      b.add(cap(r * 0.028, r * 0.17, 8), tint(look.hair, -0.04), { r: [0, 0, Math.PI / 2], matte: true });
    })));
    const bx = s * r * 0.6, by = -r * 0.36;
    b.group(on(bx, by, -r * 0.03), yaw(bx), () => b.add(sph(r * 0.13, SMALL, 1.25, 0.75, 0.22), P.blush, { matte: true }));
  }
  // tiredness: bluish shadows under the eyes
  const bags = b.joint([0, 0, 0], () => {
    for (const s of [-1, 1]) {
      const x = s * r * 0.34;
      b.group(on(x, -r * 0.23, -r * 0.035), yaw(x), () => b.add(sph(r * 0.1, SMALL, 1.2, 0.42, 0.25), P.bags, { matte: true }));
    }
  });
  b.group(on(0, -r * 0.22, -r * 0.035), undefined, () => b.add(sph(r * 0.075, 10, 1, 0.8, 0.9), look.skin, { skin: true }));
  const beard = look.hairKind === 'beard';
  const lip = beard ? '#f3c9b0' : '#8a4a4a';
  const lift = (v: number) => (beard ? r * 0.055 : v);
  const happy = b.joint(on(0, -r * 0.45, lift(-r * 0.012)), () => b.group(undefined, [0.42, 0, Math.PI * 1.14], () => b.add(torus(r * 0.17, r * 0.022, 14, Math.PI * 0.72), lip, { matte: true })));
  const focus = b.joint(on(0, -r * 0.45, lift(r * 0.004)), () => b.group(undefined, [0.42, 0, 0], () => b.add(cap(r * 0.024, r * 0.13, 8), lip, { p: [r * 0.03, 0, 0], r: [0, 0, Math.PI / 2 + 0.1], matte: true })));
  const wow = b.joint(on(0, -r * 0.45, lift(r * 0.004)), () => b.group(undefined, [0.42, 0, 0], () => b.add(sph(r * 0.075, 12, 1, 1.15, 0.4), lip, { matte: true })));
  const sad = b.joint(on(0, -r * 0.56, lift(-r * 0.006)), () => b.group(undefined, [0.42, 0, Math.PI * 0.18], () => b.add(torus(r * 0.13, r * 0.022, 14, Math.PI * 0.64), lip, { matte: true })));
  if (look.glasses) {
    for (const s of [-1, 1]) {
      const x = s * r * 0.34;
      b.group(on(x, -r * 0.08, r * 0.06), yaw(x), () => b.add(torus(r * 0.2, r * 0.026, 18), '#20222e'));
      b.add(rbox(r * 0.03, r * 0.035, r * 0.75, r * 0.012), '#20222e', { p: [s * r * 0.97, -r * 0.05, r * 0.42], r: [0, s * 0.2, 0] });
    }
    b.add(rbox(r * 0.2, r * 0.04, r * 0.03, r * 0.012), '#20222e', { p: [0, -r * 0.06, r * 1.03] });
  }
  return { eye: eye as [number, number], brow: brow as [number, number], bags, mouth: { happy, focus, wow, sad } };
}

function buildFigure(look: Look, lod: number): FigureGeo {
  SEG = LOD[lod].body;
  HEAD = LOD[lod].head;
  SMALL = LOD[lod].small;
  const b = new Builder();
  const d = D;
  const L = d.limb;
  const hipW = d.sw * 0.25;
  const thigh: number[] = [], knee: number[] = [], sh: number[] = [], el: number[] = [];
  let torsoJ = 0, headJ = 0, mugJ = 0;
  let faceJ = null as ReturnType<typeof face> | null;

  // front surface of the torso (two overlapping ellipsoids), to lay pockets and buttons on it
  const frontZ = (x: number, y: number) => {
    const e = (a: number, bb: number, c: number, cy: number) => { const q = 1 - (x / a) ** 2 - ((y - cy) / bb) ** 2; return q > 0 ? c * Math.sqrt(q) : 0; };
    return Math.max(e(d.sw * 0.52, d.torso * 0.4, d.sw * 0.34, d.torso * 0.64), e(d.sw * 0.45, d.torso * 0.42, d.sw * 0.31, d.torso * 0.33));
  };
  const onChest = (x: number, fy: number, lift = 0): V3 => [x, d.torso * fy, frontZ(x, d.torso * fy) + lift];

  const arm = (i: 0 | 1) => {
    const s = i === 0 ? 1 : -1;
    const long = look.outfit === 'hoodie';
    const tee = look.outfit === 'tee';
    sh[i] = b.joint([s * d.sw * 0.47, d.shoulderY, 0], () => {
      b.add(sph(L * 1.15, SMALL), look.top);
      b.add(cap(L, d.upper - L * 2, SEG), tee ? look.skin : look.top, { p: [0, -d.upper / 2, 0], skin: tee });
      if (tee) b.add(cyl(L * 1.12, L * 1.22, d.upper * 0.5, SEG), look.top, { p: [0, -d.upper * 0.27, 0] });
      el[i] = b.joint([0, -d.upper, 0], () => {
        if (look.outfit === 'shirt') b.add(sph(L * 1.14, SMALL, 1, 0.72, 1), tint(look.top, 0.07));
        b.add(cap(L * 0.92, d.fore - L * 2, SEG), long ? look.top : look.skin, { p: [0, -d.fore / 2, 0], skin: !long });
        if (long) b.add(cyl(L * 1.03, L * 1.03, L * 0.7, SMALL), tint(look.top, -0.07), { p: [0, -d.fore + L * 0.55, 0] });
        b.group([0, -d.fore - L * 0.25, 0], undefined, () => {
          b.add(sph(L * 1.1, SMALL, 1.02, 1.15, 0.74), look.skin, { skin: true });
          b.add(sph(L * 0.5, 10, 1, 1.25, 1), look.skin, { p: [-s * L * 0.85, L * 0.3, 0], skin: true });
          if (i === 1) mugJ = b.joint([0, 0, 0], () => b.group([-s * L * 0.9, -L * 0.5, L * 0.9], undefined, () => mug(b, '#ff9db0')));
        });
      });
    });
  };

  const leg = (i: 0 | 1) => {
    const s = i === 0 ? 1 : -1;
    thigh[i] = b.joint([s * hipW, 0, 0], () => {
      b.add(cap(L * 1.25, d.thigh - L * 2.2, SEG), look.pants, { p: [0, -d.thigh / 2, 0] });
      knee[i] = b.joint([0, -d.thigh, 0], () => {
        b.add(cap(L * 1.05, d.shin - L * 1.8, SEG), look.pants, { p: [0, -d.shin / 2, 0] });
        // sneaker: white sole, coloured upper, white toe cap
        b.add(rbox(L * 2.5, L * 0.5, L * 4.5, L * 0.22), '#ffffff', { p: [0, -d.shin - L * 0.6, L * 1.05] });
        b.add(rbox(L * 2.3, L * 1.05, L * 4.1, L * 0.5), look.shoes, { p: [0, -d.shin + L * 0.02, L * 0.95] });
        b.add(sph(L * 1.02, SMALL, 1.08, 0.62, 1), '#ffffff', { p: [0, -d.shin - L * 0.12, L * 2.3] });
      });
    });
  };

  const hips = b.joint([0, d.standY, 0], () => {
    b.add(sph(1, SEG, d.sw * 0.47, L * 1.9, d.sw * 0.36), look.pants);
    leg(0);
    leg(1);
    torsoJ = b.joint([0, 0, 0], () => {
      b.add(sph(1, SEG, d.sw * 0.52, d.torso * 0.4, d.sw * 0.34), look.top, { p: [0, d.torso * 0.64, 0] });
      b.add(sph(1, SEG, d.sw * 0.45, d.torso * 0.42, d.sw * 0.31), look.top, { p: [0, d.torso * 0.33, 0] });
      const trim = tint(look.top, -0.07);
      if (look.outfit === 'hoodie') {
        b.add(sph(1, SEG, d.sw * 0.36, d.torso * 0.17, d.sw * 0.2), look.top, { p: [0, d.torso * 0.9, -d.sw * 0.3] });
        b.add(torus(d.sw * 0.25, L * 0.42, 20), trim, { p: [0, d.torso * 0.985, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.72, 1] });
        b.add(sph(1, SEG, d.sw * 0.46, L * 0.75, d.sw * 0.33), trim, { p: [0, d.torso * 0.07, 0] });
        b.add(rbox(d.sw * 0.6, d.torso * 0.2, 0.03, 0.014), trim, { p: onChest(0, 0.3, -0.006) });
        for (const s of [-1, 1]) b.add(cap(0.007, d.torso * 0.13, 6), '#ffffff', { p: onChest(s * d.sw * 0.1, 0.78, 0.004), r: [0.12, 0, s * 0.08] });
      }
      if (look.outfit === 'tee') {
        b.add(torus(d.sw * 0.25, L * 0.24, 20), tint(look.top, 0.14), { p: [0, d.torso * 0.99, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.68, 1] });
        b.add(sph(0.034, 14, 1, 1, 0.22), tint(look.top, 0.2), { p: onChest(d.sw * 0.17, 0.68), r: [-0.15, 0.3, 0] });
      }
      if (look.outfit === 'shirt') {
        for (const s of [-1, 1]) b.add(rbox(L * 1.5, L * 0.5, L * 1.1, 0.008), tint(look.top, 0.1), { p: [s * L * 0.95, d.torso * 0.985, d.sw * 0.14], r: [0.5, 0, s * -0.5] });
        for (const f of [0.84, 0.66, 0.48, 0.3]) b.add(sph(0.012, 8, 1, 1, 0.5), '#ffffff', { p: onChest(0, f, 0.002) });
      }
      arm(0);
      arm(1);
      b.add(cyl(L * 1.05, L * 1.2, d.neck + L * 1.6, SEG), look.skin, { p: [0, d.torso + d.neck / 2, 0], skin: true });
      headJ = b.joint([0, d.headLocal, 0], () => {
        const r = d.headR;
        b.add(sph(r, HEAD, 1, 1.04, 1), look.skin, { skin: true });
        for (const s of [-1, 1]) b.add(sph(r * 0.17, 10, 0.6, 1, 1), look.skin, { p: [s * r * 0.98, -r * 0.12, 0], skin: true });
        faceJ = face(b, r, look);
        hair(b, r, look);
      });
    });
  });

  const f = faceJ!;
  return {
    geometry: b.build(),
    bones: b.bones,
    J: {
      hips, thigh: thigh as [number, number], knee: knee as [number, number], torso: torsoJ,
      sh: sh as [number, number], el: el as [number, number], head: headJ,
      eye: f.eye, brow: f.brow, mouth: f.mouth, bags: f.bags, mug: mugJ,
    },
  };
}

const CACHE = new Map<string, { geo: FigureGeo; users: number }>();
export function lookKey(look: Look): string {
  return [look.skin, look.hair, look.hairKind, look.outfit, look.top, look.pants, look.shoes, look.glasses ? 1 : 0].join('|');
}
/** the merged geometry of a look, shared by everyone who looks the same; lod 1 = lighter (crowded offices), 2 = shadow */
export function figureGeo(look: Look, lod = 0): FigureGeo {
  const key = lookKey(look) + '|' + lod;
  let e = CACHE.get(key);
  if (!e) {
    e = { geo: buildFigure(look, lod), users: 0 };
    CACHE.set(key, e);
  }
  return e.geo;
}

/** counts the figurines using a geometry; unused ones are freed a little later (people who left, other offices) */
export function retainFigure(look: Look, lod: number): () => void {
  const key = lookKey(look) + '|' + lod;
  const e = CACHE.get(key);
  if (!e) return () => {};
  e.users++;
  return () => {
    e.users--;
    setTimeout(() => {
      if (e.users > 0 || CACHE.get(key) !== e) return;
      CACHE.delete(key);
      e.geo.geometry.dispose();
    }, 10000);
  };
}
