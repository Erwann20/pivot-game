// Models of the way-of-life catalogue (systems/wealth, LIFESTYLE): every home, car, pleasure and trip drawn in rounded
// primitives, « Figurine douce » style (matte pastel shapes, no outline). Each model sits on y = 0, faces +z, and is
// roughly one to two units wide; the showroom frames it, the diorama scales it to its slot. One merged geometry per id.
import * as THREE from 'three';
import { Builder, box, cap, cyl, rbox, sph, torus, type V3 } from '../geo';
import { P } from '../style';

const C = {
  cream: '#fff3e6', white: '#fbf7f2', stone: '#f3e2c8', peach: '#ffd2b0', pink: '#ffb3b8', lilac: '#c9b8f0',
  terracotta: '#e98b6d', slate: '#7f87b8', slateDark: '#6a6f9c', brick: '#e7a07f', brickDark: '#cf8466',
  glass: '#cfeeff', lit: '#ffe6a3', glassDark: '#45506f', grass: '#8fd49a', grassDark: '#6cc283', hedge: '#5fb877',
  water: '#8fdcf2', waterDeep: '#6cc6e8', sand: '#f6deb0', gold: '#f2c14e', goldDark: '#d9a531', chrome: '#dfe3ee',
  dark: '#3a3448', tire: '#403a52', red: '#ef6a6a', blue: '#6f8fe8', teal: '#4fc1b0', yellow: '#ffcf4a', navy: '#4a5a9c',
  leather: '#b9795a', wine: '#8e2f4a', bottle: '#2f6b55',
};

// ——— shapes missing from the kit (cached here) ———

const GEO = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = GEO.get(key);
  if (!g) { g = make(); GEO.set(key, g); }
  return g;
}
const k = (...n: number[]) => n.map((x) => x.toFixed(3)).join('|');

/** a flat shape extruded and softly bevelled: depth along +z, centred on z */
function extrude(key: string, shape: () => THREE.Shape, depth: number, bevel: number): THREE.BufferGeometry {
  return cached(key, () => {
    const g = new THREE.ExtrudeGeometry(shape(), { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 16 });
    g.translate(0, 0, -(depth - bevel * 2) / 2);
    g.computeVertexNormals();
    return g;
  });
}

/** triangular gable: base w on y = 0, apex at h, thickness d (along z) */
const gable = (w: number, h: number, d: number) =>
  extrude('gable' + k(w, h, d), () => new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), d, Math.min(0.02, d * 0.3));

/** a sail: right triangle along the mast (x = 0), foot w, height h */
const sail = (w: number, h: number) =>
  extrude('sail' + k(w, h), () => new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)]), 0.03, 0.01);

/** top view of a hull (bow towards +x), extruded upwards by h, standing on y = 0 */
const hull = (len: number, w: number, h: number) =>
  cached('hull' + k(len, w, h), () => {
    const s = new THREE.Shape();
    const L = len / 2, W = w / 2;
    s.moveTo(-L, -W * 0.8);
    s.quadraticCurveTo(-L, -W, -L * 0.7, -W);
    s.lineTo(L * 0.2, -W);
    s.quadraticCurveTo(L * 0.8, -W * 0.85, L, 0);
    s.quadraticCurveTo(L * 0.8, W * 0.85, L * 0.2, W);
    s.lineTo(-L * 0.7, W);
    s.quadraticCurveTo(-L, W, -L, W * 0.8);
    s.closePath();
    const bev = Math.min(0.05, h * 0.25);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 20 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, bev, 0);
    g.computeVertexNormals();
    return g;
  });

/** a solid of revolution around y from a closed profile (x = radius, y = height) */
const lathe = (key: string, pts: [number, number][], seg = 40) =>
  cached('lathe' + key, () => {
    const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    g.computeVertexNormals();
    return g;
  });

/** a cone (roofs of towers, rocket nose) */
const cone = (r: number, h: number, seg = 20) => cached('cone' + k(r, h, seg), () => new THREE.ConeGeometry(r, h, seg));

// ——— small pieces ———

function tree(b: Builder, p: V3, k = 1, c = C.grassDark) {
  b.group(p, undefined, () => {
    b.add(cyl(0.05, 0.07, 0.4, 8), P.woodDark, { p: [0, 0.2, 0] });
    b.add(sph(0.3, 14), c, { p: [0, 0.55, 0] });
    b.add(sph(0.22, 12), C.grass, { p: [0.14, 0.7, 0.06] });
    b.add(sph(0.18, 12), c, { p: [-0.13, 0.66, -0.05] });
  }, k);
}

function bush(b: Builder, p: V3, k = 1) {
  b.group(p, undefined, () => {
    b.add(sph(0.16, 12, 1, 0.8, 1), C.hedge, { p: [0, 0.1, 0] });
    b.add(sph(0.12, 10, 1, 0.8, 1), C.grass, { p: [0.12, 0.08, 0.04] });
  }, k);
}

function palm(b: Builder, p: V3, k = 1, lean = 0.25) {
  b.group(p, [0, 0, lean], () => {
    for (let i = 0; i < 6; i++) b.add(cyl(0.05 - i * 0.003, 0.06 - i * 0.003, 0.17, 8), i % 2 ? '#c99a6a' : '#b8865a', { p: [Math.sin(i * 0.18) * 0.06 * i * 0.3, 0.085 + i * 0.16, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.add(sph(0.26, 10, 1, 0.12, 0.38), i % 2 ? C.grassDark : C.grass, { p: [Math.cos(a) * 0.2, 0.98, Math.sin(a) * 0.2], r: [0, -a, -0.45] });
    }
    b.add(sph(0.05, 8), '#8a6a4a', { p: [0.04, 0.95, 0.04] });
    b.add(sph(0.05, 8), '#8a6a4a', { p: [-0.04, 0.94, 0.02] });
  }, k);
}

/** a window facing +z: frame, pane (one in three lit warm) */
function win(b: Builder, p: V3, w: number, h: number, lit = false, frame = C.white) {
  b.add(rbox(w + 0.05, h + 0.05, 0.03, 0.012), frame, { p });
  b.add(box(w, h, 0.01), lit ? C.lit : C.glass, { glow: true, p: [p[0], p[1], p[2] + 0.017] });
}

function door(b: Builder, p: V3, w = 0.2, h = 0.34, c = C.terracotta) {
  b.add(rbox(w, h, 0.03, 0.02), c, { p: [p[0], p[1] + h / 2, p[2]] });
  b.add(sph(0.012, 6), C.gold, { p: [p[0] + w * 0.3, p[1] + h * 0.48, p[2] + 0.02] });
}

function lawn(b: Builder, w: number, d: number, p: V3 = [0, 0, 0]) {
  b.add(rbox(w, 0.06, d, 0.03), C.grass, { p: [p[0], p[1] + 0.03, p[2]], matte: true });
}

/** a wheel turning around z (cars), at p */
function wheel(b: Builder, p: V3, r: number, w: number, hub = C.chrome) {
  b.add(cyl(r, r, w, 20), C.tire, { p, r: [Math.PI / 2, 0, 0], matte: true });
  b.add(cyl(r * 0.55, r * 0.55, w + 0.01, 16), hub, { p, r: [Math.PI / 2, 0, 0] });
}

// ——— homes ———

function flat(b: Builder) {
  b.add(rbox(1.0, 1.5, 0.8, 0.06), C.peach, { p: [0, 0.75, 0] });
  b.add(rbox(1.06, 0.08, 0.86, 0.03), C.cream, { p: [0, 1.52, 0] });
  for (let f = 0; f < 3; f++) for (const x of [-0.24, 0.24]) win(b, [x, 0.42 + f * 0.38, 0.41], 0.22, 0.2, f === 1 && x > 0);
  door(b, [0, 0, 0.41], 0.22, 0.28, C.slate);
  b.add(rbox(0.3, 0.04, 0.12, 0.015), C.cream, { p: [0, 0.31, 0.46] });
  bush(b, [-0.42, 0, 0.5], 0.9);
  bush(b, [0.44, 0, 0.48], 0.8);
}

function bigflat(b: Builder) {
  b.add(rbox(1.4, 2.0, 0.9, 0.05), C.stone, { p: [0, 1.0, 0] });
  // slate mansard roof
  b.add(rbox(1.36, 0.36, 0.86, 0.12), C.slate, { p: [0, 2.16, 0] });
  b.add(rbox(0.12, 0.2, 0.12, 0.03), C.brick, { p: [0.45, 2.38, -0.1] });
  for (const x of [-0.42, 0, 0.42]) b.add(rbox(0.2, 0.18, 0.1, 0.04), C.slateDark, { p: [x, 2.16, 0.42] });
  for (const x of [-0.42, 0, 0.42]) win(b, [x, 2.16, 0.48], 0.1, 0.1, x === 0);
  for (let f = 0; f < 4; f++) {
    for (const x of [-0.42, 0, 0.42]) win(b, [x, 0.62 + f * 0.36, 0.46], 0.2, 0.24, (f + Math.round(x * 3)) % 3 === 0);
    if (f > 0) b.add(rbox(1.3, 0.03, 0.1, 0.012), C.dark, { p: [0, 0.48 + f * 0.36, 0.5] });
  }
  b.add(rbox(1.42, 0.3, 0.92, 0.04), C.cream, { p: [0, 0.15, 0] });
  door(b, [0, 0.02, 0.47], 0.26, 0.36, C.navy);
}

function house(b: Builder) {
  lawn(b, 2.2, 1.7, [0, 0, 0.1]);
  b.group([0, 0.06, -0.15], undefined, () => {
    b.add(rbox(1.3, 0.8, 0.9, 0.05), C.cream, { p: [0, 0.4, 0] });
    // gable roof: two slopes and the gables
    b.add(gable(1.3, 0.5, 0.9), C.cream, { p: [0, 0.8, 0] });
    for (const sx of [-1, 1]) b.add(rbox(0.98, 0.07, 1.06, 0.03), C.terracotta, { p: [sx * 0.33, 1.05, 0], r: [0, 0, -sx * 0.66] });
    b.add(rbox(0.14, 0.32, 0.14, 0.03), C.brick, { p: [0.36, 1.2, -0.2] });
    win(b, [-0.36, 0.44, 0.46], 0.24, 0.22, true);
    win(b, [0.36, 0.44, 0.46], 0.24, 0.22);
    win(b, [0, 0.98, 0.46], 0.16, 0.16);
    door(b, [0, 0, 0.46], 0.2, 0.34, C.blue);
  });
  // path, fence and garden
  b.add(box(0.22, 0.012, 0.55), C.sand, { p: [0, 0.066, 0.6], matte: true });
  for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) b.add(rbox(0.04, 0.16, 0.04, 0.012), C.white, { p: [sx * (0.25 + i * 0.12), 0.14, 0.88] });
  for (const sx of [-1, 1]) b.add(rbox(0.8, 0.03, 0.025, 0.01), C.white, { p: [sx * 0.61, 0.17, 0.88] });
  tree(b, [-0.8, 0.06, -0.4], 1.1);
  bush(b, [0.75, 0.06, 0.4]);
  bush(b, [-0.55, 0.06, 0.5], 0.8);
  for (const [x, z, c] of [[0.55, 0.62, C.pink], [0.68, 0.58, C.yellow], [-0.45, 0.66, C.lilac]] as const) b.add(sph(0.04, 8), c, { p: [x, 0.1, z] });
}

function loft(b: Builder) {
  lawn(b, 2.1, 1.4, [0, 0, 0.1]);
  b.group([0, 0.06, -0.1], undefined, () => {
    b.add(rbox(1.7, 0.95, 1.0, 0.04), C.brick, { p: [0, 0.475, 0] });
    for (let i = 0; i < 4; i++) b.add(box(1.7, 0.02, 0.01), C.brickDark, { p: [0, 0.18 + i * 0.22, 0.505] });
    // sawtooth roof with skylights
    for (let i = 0; i < 3; i++) {
      const x = -0.56 + i * 0.56;
      b.add(rbox(0.56, 0.05, 1.0, 0.02), C.slateDark, { p: [x - 0.04, 1.08, 0], r: [0, 0, 0.5] });
      b.add(box(0.012, 0.24, 0.94), C.glass, { glow: true, p: [x + 0.22, 1.07, 0] });
    }
    // the big glass front (« verrière ») with its black frame
    b.add(rbox(1.2, 0.72, 0.03, 0.01), C.dark, { p: [0.1, 0.42, 0.51] });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) b.add(box(0.21, 0.2, 0.01), (r + c) % 4 === 1 ? C.lit : C.glass, { glow: true, p: [-0.36 + c * 0.23, 0.2 + r * 0.22, 0.53] });
    door(b, [-0.66, 0, 0.51], 0.18, 0.36, C.dark);
  });
  b.add(rbox(0.5, 0.04, 0.3, 0.02), P.wood, { p: [0.3, 0.08, 0.6] });
  tree(b, [0.85, 0.06, 0.55], 0.8);
  bush(b, [-0.8, 0.06, 0.6], 0.9);
}

function villa(b: Builder) {
  lawn(b, 2.4, 1.9, [0, 0, 0.1]);
  b.group([0, 0.06, -0.35], undefined, () => {
    b.add(rbox(1.7, 0.6, 0.85, 0.04), C.white, { p: [0, 0.3, 0] });
    b.add(rbox(1.0, 0.5, 0.7, 0.04), C.white, { p: [-0.3, 0.85, -0.08] });
    b.add(rbox(1.8, 0.05, 0.95, 0.02), C.stone, { p: [0, 0.62, 0.02] });
    b.add(rbox(1.1, 0.05, 0.8, 0.02), C.stone, { p: [-0.3, 1.12, -0.06] });
    b.add(box(1.3, 0.36, 0.01), C.glass, { glow: true, p: [0.1, 0.3, 0.43] });
    for (let i = 0; i < 5; i++) b.add(box(0.02, 0.38, 0.02), C.dark, { p: [-0.55 + i * 0.32, 0.3, 0.44] });
    b.add(box(0.7, 0.3, 0.01), C.lit, { glow: true, p: [-0.3, 0.86, 0.28] });
    b.add(rbox(0.8, 0.03, 0.06, 0.01), C.glassDark, { p: [-0.3, 0.75, 0.34] });
  });
  // pool, deck and parasol
  b.add(rbox(1.3, 0.05, 0.6, 0.02), P.wood, { p: [0.15, 0.085, 0.55] });
  b.add(rbox(1.0, 0.03, 0.4, 0.06), C.water, { glow: true, p: [0.15, 0.115, 0.55] });
  b.add(rbox(0.3, 0.04, 0.12, 0.02), C.white, { p: [-0.72, 0.1, 0.7] });
  b.add(cyl(0.012, 0.012, 0.45, 6), C.white, { p: [0.88, 0.32, 0.7] });
  b.add(cone(0.22, 0.1, 12), C.pink, { p: [0.88, 0.58, 0.7] });
  palm(b, [-1.0, 0.06, 0.2], 0.85, 0.2);
  palm(b, [1.0, 0.06, -0.3], 0.95, -0.25);
}

function estate(b: Builder) {
  lawn(b, 2.8, 2.0, [0, 0, 0.1]);
  b.group([0, 0.06, -0.3], undefined, () => {
    // main body and steep slate roof
    b.add(rbox(1.2, 0.9, 0.7, 0.04), C.stone, { p: [0, 0.45, 0] });
    b.add(gable(1.2, 0.5, 0.7), C.slate, { p: [0, 0.9, 0], r: [0, 0, 0] });
    b.add(rbox(1.25, 0.06, 0.76, 0.02), C.cream, { p: [0, 0.92, 0] });
    // wings
    for (const sx of [-1, 1]) {
      b.add(rbox(0.55, 0.65, 0.6, 0.04), C.stone, { p: [sx * 0.86, 0.325, 0.05] });
      b.add(rbox(0.6, 0.12, 0.64, 0.06), C.slate, { p: [sx * 0.86, 0.71, 0.05] });
      // round towers with pointed roofs
      b.add(cyl(0.2, 0.2, 1.05, 20), C.stone, { p: [sx * 1.18, 0.525, 0.3] });
      b.add(cone(0.26, 0.5, 20), C.slate, { p: [sx * 1.18, 1.3, 0.3] });
      win(b, [sx * 1.18, 0.7, 0.5], 0.1, 0.16, sx > 0);
      for (const x of [0.72, 1.0]) win(b, [sx * x, 0.32, 0.36], 0.14, 0.2, false);
    }
    for (const x of [-0.36, 0, 0.36]) win(b, [x, 0.62, 0.36], 0.16, 0.2, x === 0);
    for (const x of [-0.36, 0.36]) win(b, [x, 0.24, 0.36], 0.16, 0.2);
    door(b, [0, 0, 0.36], 0.2, 0.34, C.navy);
    b.add(rbox(0.3, 0.06, 0.16, 0.02), C.cream, { p: [0, 0.03, 0.44] });
  });
  // gravel path, round pond, hedges and trees
  b.add(box(0.26, 0.012, 1.0), C.sand, { p: [0, 0.066, 0.62], matte: true });
  b.add(cyl(0.24, 0.24, 0.03, 24), C.white, { p: [0, 0.08, 0.62] });
  b.add(cyl(0.2, 0.2, 0.03, 24), C.water, { glow: true, p: [0, 0.09, 0.62] });
  for (const sx of [-1, 1]) {
    b.add(rbox(0.7, 0.16, 0.14, 0.06), C.hedge, { p: [sx * 0.55, 0.14, 0.95] });
    tree(b, [sx * 1.15, 0.06, 0.75], 0.9);
    tree(b, [sx * 1.25, 0.06, -0.75], 1.1, C.hedge);
  }
}

// ——— cars (length along x, front towards +x) ———

interface CarSpec { len: number; w: number; body: number; cabin: [number, number, number]; cabinX: number; color: string; r: number; wheelX: number; low?: boolean }

function car(b: Builder, s: CarSpec) {
  const y0 = s.r * 0.9;
  b.add(rbox(s.len, s.body, s.w, Math.min(0.12, s.body * 0.45)), s.color, { p: [0, y0 + s.body / 2, 0] });
  const [cl, ch, cw] = s.cabin;
  b.add(rbox(cl, ch, cw, Math.min(0.1, ch * 0.45)), s.color, { p: [s.cabinX, y0 + s.body + ch / 2 - 0.02, 0] });
  // glass all around the cabin
  b.add(rbox(cl * 0.9, ch * 0.62, cw + 0.012, 0.03), C.glassDark, { p: [s.cabinX, y0 + s.body + ch * 0.48, 0] });
  b.add(rbox(cl + 0.012, ch * 0.62, cw * 0.86, 0.03), C.glassDark, { p: [s.cabinX, y0 + s.body + ch * 0.48, 0] });
  for (const sz of [-1, 1]) {
    for (const x of [-s.wheelX, s.wheelX]) wheel(b, [x, s.r, sz * (s.w / 2 - 0.04)], s.r, 0.12);
    b.add(sph(0.045, 10, 1, 0.8, 1), '#fff6d6', { glow: true, p: [s.len / 2 - 0.02, y0 + s.body * 0.62, sz * (s.w / 2 - 0.11)] });
    b.add(sph(0.04, 10, 1, 0.7, 1), '#ff7a7a', { glow: true, p: [-s.len / 2 + 0.01, y0 + s.body * 0.66, sz * (s.w / 2 - 0.1)] });
  }
  b.add(rbox(0.05, s.body * 0.3, s.w * 0.5, 0.02), C.dark, { p: [s.len / 2 - 0.005, y0 + s.body * 0.35, 0] });
}

const CARS: Record<string, (b: Builder) => void> = {
  city: (b) => car(b, { len: 1.05, w: 0.62, body: 0.3, cabin: [0.62, 0.32, 0.56], cabinX: -0.08, color: C.yellow, r: 0.13, wheelX: 0.34 }),
  sedan: (b) => {
    car(b, { len: 1.5, w: 0.66, body: 0.28, cabin: [0.78, 0.26, 0.58], cabinX: -0.08, color: C.blue, r: 0.13, wheelX: 0.5 });
  },
  coupe: (b) => {
    car(b, { len: 1.55, w: 0.7, body: 0.22, cabin: [0.6, 0.2, 0.56], cabinX: -0.18, color: C.red, r: 0.13, wheelX: 0.5 });
    b.add(rbox(0.1, 0.03, 0.66, 0.012), C.dark, { p: [-0.72, 0.53, 0] });
    for (const sz of [-1, 1]) b.add(box(0.03, 0.1, 0.03), C.dark, { p: [-0.7, 0.46, sz * 0.24] });
    b.add(box(0.5, 0.012, 0.06), '#ffffff', { p: [0.4, 0.46, 0], matte: true });
  },
  electric: (b) => {
    car(b, { len: 1.55, w: 0.68, body: 0.25, cabin: [0.92, 0.24, 0.6], cabinX: -0.05, color: '#f4f6fb', r: 0.13, wheelX: 0.52 });
    b.add(box(0.02, 0.02, 0.5), '#9fe9ff', { glow: true, p: [0.77, 0.32, 0] });
    b.add(rbox(0.8, 0.02, 0.5, 0.01), C.glassDark, { p: [-0.05, 0.63, 0] });
  },
  classic: (b) => {
    // long bonnet, round wings, open top, chrome
    const y = 0.13;
    b.add(rbox(1.5, 0.22, 0.56, 0.1), C.teal, { p: [0, y + 0.16, 0] });
    for (const sz of [-1, 1]) for (const x of [-0.46, 0.5]) {
      b.add(sph(0.2, 16, 1.3, 0.8, 0.7), C.teal, { p: [x, y + 0.1, sz * 0.27] });
      wheel(b, [x, 0.14, sz * 0.3], 0.14, 0.1, C.cream);
    }
    b.add(rbox(0.42, 0.14, 0.5, 0.05), P.woodDark, { p: [-0.25, y + 0.32, 0] });
    b.add(rbox(0.36, 0.18, 0.08, 0.04), C.leather, { p: [-0.38, y + 0.38, 0] });
    b.add(rbox(0.03, 0.12, 0.46, 0.01), C.glass, { p: [0.0, y + 0.36, 0], r: [0, 0, -0.35] });
    b.add(rbox(0.06, 0.16, 0.34, 0.03), C.chrome, { p: [0.76, y + 0.16, 0] });
    for (const sz of [-1, 1]) b.add(cyl(0.06, 0.06, 0.06, 14), C.chrome, { p: [0.72, y + 0.3, sz * 0.18], r: [0, 0, Math.PI / 2] });
    for (const sz of [-1, 1]) b.add(sph(0.05, 10), '#fff6d6', { glow: true, p: [0.755, y + 0.3, sz * 0.18] });
    b.add(torus(0.07, 0.012, 16), C.dark, { p: [-0.12, y + 0.42, 0.12], r: [0, Math.PI / 2, 0.4] });
  },
};

// ——— pleasures ———

function stand(b: Builder, w: number, d: number, c = C.cream) {
  b.add(rbox(w, 0.08, d, 0.04), c, { p: [0, 0.04, 0] });
}

const LUX: Record<string, (b: Builder) => void> = {
  watch: (b) => {
    // a watch standing on a little cushion
    b.add(rbox(0.7, 0.16, 0.5, 0.08), C.lilac, { p: [0, 0.08, 0] });
    b.group([0, 0.5, 0], [0.12, 0, 0], () => {
      b.add(rbox(0.16, 0.62, 0.06, 0.03), C.leather, { p: [0, 0.0, -0.08] });
      b.add(rbox(0.16, 0.14, 0.2, 0.05), C.leather, { p: [0, -0.3, -0.02] });
      b.add(cyl(0.22, 0.22, 0.08, 32), C.gold, { r: [Math.PI / 2, 0, 0] });
      b.add(cyl(0.185, 0.185, 0.02, 32), '#fffaf0', { p: [0, 0, 0.045], r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.add(box(0.016, i % 3 ? 0.025 : 0.045, 0.006), C.dark, { p: [Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.057], r: [0, 0, -a] });
      }
      b.add(box(0.016, 0.1, 0.006), C.dark, { p: [0.025, 0.04, 0.062], r: [0, 0, -0.6] });
      b.add(box(0.012, 0.14, 0.006), C.dark, { p: [-0.035, 0.055, 0.064], r: [0, 0, 0.55] });
      b.add(sph(0.016, 8), C.goldDark, { p: [0, 0, 0.066] });
      b.add(cyl(0.035, 0.035, 0.05, 12), C.gold, { p: [0.24, 0, 0], r: [0, 0, Math.PI / 2] });
    });
  },
  cinema: (b) => {
    b.add(rbox(1.3, 0.22, 0.36, 0.04), P.woodDark, { p: [0, 0.11, 0] });
    b.add(rbox(1.2, 0.68, 0.06, 0.03), C.dark, { p: [0, 0.62, 0] });
    b.add(box(1.12, 0.6, 0.01), '#9fdcff', { glow: true, p: [0, 0.62, 0.034] });
    b.add(sph(0.12, 16), '#ffe08a', { glow: true, p: [0.3, 0.72, 0.035], s: [1, 1, 0.05] });
    b.add(box(1.12, 0.2, 0.01), '#8fd49a', { glow: true, p: [0, 0.42, 0.036] });
    b.add(sph(0.2, 16), '#b6f5c8', { glow: true, p: [-0.3, 0.42, 0.037], s: [1.4, 0.6, 0.05] });
    for (const sx of [-1, 1]) {
      b.add(rbox(0.2, 0.9, 0.2, 0.05), C.dark, { p: [sx * 0.82, 0.45, 0.05] });
      for (const y of [0.3, 0.62]) b.add(cyl(0.065, 0.065, 0.02, 16), '#6b6480', { p: [sx * 0.82, y, 0.16], r: [Math.PI / 2, 0, 0] });
    }
  },
  wine: (b) => {
    // wooden rack of bottle ends, a bottle and a glass in front
    b.add(rbox(1.1, 1.0, 0.36, 0.04), P.wood, { p: [0, 0.5, -0.1] });
    for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
      b.add(cyl(0.075, 0.075, 0.02, 14), P.woodDark, { p: [-0.4 + c * 0.2, 0.15 + r * 0.22, 0.085], r: [Math.PI / 2, 0, 0] });
      b.add(cyl(0.055, 0.055, 0.03, 14), (r + c) % 3 ? C.bottle : C.wine, { p: [-0.4 + c * 0.2, 0.15 + r * 0.22, 0.095], r: [Math.PI / 2, 0, 0] });
    }
    b.group([0.3, 0, 0.32], undefined, () => {
      b.add(cyl(0.07, 0.07, 0.34, 16), C.wine, { p: [0, 0.17, 0] });
      b.add(sph(0.07, 14), C.wine, { p: [0, 0.34, 0], s: [1, 0.6, 1] });
      b.add(cyl(0.025, 0.03, 0.14, 10), C.wine, { p: [0, 0.42, 0] });
      b.add(cyl(0.072, 0.072, 0.1, 16), '#fff3d6', { p: [0, 0.18, 0], matte: true });
    });
    b.group([0.05, 0, 0.38], undefined, () => {
      b.add(cyl(0.06, 0.06, 0.01, 14), '#eef6ff', { p: [0, 0.005, 0] });
      b.add(cyl(0.008, 0.008, 0.12, 8), '#eef6ff', { p: [0, 0.07, 0] });
      b.add(sph(0.07, 14, 1, 1.1, 1), '#eef6ff', { p: [0, 0.18, 0] });
      b.add(sph(0.06, 12, 1, 0.6, 1), C.wine, { p: [0, 0.16, 0] });
    });
  },
  moto: (b) => {
    const c = C.teal;
    for (const x of [-0.42, 0.42]) {
      b.add(torus(0.17, 0.05, 24), C.tire, { p: [x, 0.22, 0], matte: true });
      b.add(cyl(0.11, 0.11, 0.04, 16), C.chrome, { p: [x, 0.22, 0], r: [Math.PI / 2, 0, 0] });
    }
    b.add(rbox(0.5, 0.18, 0.2, 0.06), C.chrome, { p: [0, 0.32, 0] });
    b.add(sph(0.2, 16, 1.4, 0.75, 0.8), c, { p: [0.08, 0.52, 0] });
    b.add(rbox(0.38, 0.08, 0.2, 0.04), C.dark, { p: [-0.22, 0.52, 0] });
    b.add(rbox(0.22, 0.12, 0.2, 0.04), c, { p: [-0.42, 0.44, 0], r: [0, 0, -0.3] });
    b.add(cyl(0.025, 0.025, 0.5, 8), C.chrome, { p: [0.36, 0.42, 0], r: [0, 0, -0.45] });
    b.add(cyl(0.02, 0.02, 0.42, 8), C.dark, { p: [0.3, 0.68, 0], r: [Math.PI / 2, 0, 0] });
    b.add(sph(0.06, 12), '#fff6d6', { glow: true, p: [0.42, 0.6, 0] });
    b.add(cyl(0.035, 0.045, 0.45, 10), C.chrome, { p: [-0.2, 0.22, 0.12], r: [0, 0, Math.PI / 2 - 0.1] });
  },
  gym: (b) => {
    // treadmill, a rack of dumbbells and a ball
    b.group([-0.2, 0, -0.05], undefined, () => {
      b.add(rbox(1.0, 0.1, 0.42, 0.04), C.dark, { p: [0, 0.06, 0] });
      b.add(box(0.88, 0.012, 0.34), '#5a5370', { p: [0, 0.115, 0], matte: true });
      for (const sz of [-1, 1]) b.add(rbox(0.05, 0.7, 0.05, 0.02), C.chrome, { p: [0.42, 0.45, sz * 0.18], r: [0, 0, 0.15] });
      b.add(rbox(0.18, 0.12, 0.44, 0.04), C.dark, { p: [0.36, 0.82, 0] });
      b.add(box(0.12, 0.07, 0.01), '#9fe9ff', { glow: true, p: [0.3, 0.84, 0.0], r: [0, -Math.PI / 2, 0], s: [3, 1, 1] });
    });
    b.group([0.55, 0, 0.1], undefined, () => {
      b.add(rbox(0.24, 0.4, 0.4, 0.03), C.chrome, { p: [0, 0.2, 0] });
      for (let i = 0; i < 3; i++) {
        const c = [C.pink, C.teal, C.lilac][i];
        b.add(cyl(0.012, 0.012, 0.26, 8), C.dark, { p: [0.0, 0.14 + i * 0.12, 0.0 + (i - 1) * 0.02], r: [Math.PI / 2, 0, 0] });
        for (const sz of [-1, 1]) b.add(cyl(0.045, 0.045, 0.05, 12), c, { p: [0, 0.14 + i * 0.12, sz * 0.12], r: [Math.PI / 2, 0, 0] });
      }
    });
    b.add(sph(0.18, 18), C.peach, { p: [0.15, 0.18, 0.42] });
  },
  art: (b) => {
    // a big canvas on an easel
    b.add(rbox(0.05, 1.3, 0.05, 0.02), P.woodDark, { p: [-0.32, 0.6, 0], r: [0.12, 0, 0.12] });
    b.add(rbox(0.05, 1.3, 0.05, 0.02), P.woodDark, { p: [0.32, 0.6, 0], r: [0.12, 0, -0.12] });
    b.add(rbox(0.05, 1.2, 0.05, 0.02), P.woodDark, { p: [0, 0.55, -0.3], r: [-0.3, 0, 0] });
    b.add(rbox(0.9, 0.05, 0.12, 0.02), P.woodDark, { p: [0, 0.42, 0.06] });
    b.group([0, 0.86, 0.07], [-0.12, 0, 0], () => {
      b.add(rbox(0.96, 0.78, 0.06, 0.02), C.gold, {});
      b.add(box(0.84, 0.66, 0.02), '#fff8ee', { p: [0, 0, 0.03], matte: true });
      b.add(cyl(0.16, 0.16, 0.012, 28), C.red, { p: [-0.16, 0.1, 0.04], r: [Math.PI / 2, 0, 0], matte: true });
      b.add(box(0.42, 0.16, 0.012), C.blue, { p: [0.12, -0.14, 0.042], r: [0, 0, 0.25], matte: true });
      b.add(box(0.06, 0.44, 0.012), C.yellow, { p: [0.24, 0.06, 0.044], matte: true });
      b.add(sph(0.08, 14), C.teal, { p: [0.05, 0.18, 0.04], s: [1, 1, 0.15] });
      b.add(box(0.3, 0.05, 0.012), C.dark, { p: [-0.18, -0.2, 0.043], r: [0, 0, -0.4], matte: true });
    });
  },
  phone: (b) => {
    stand(b, 0.6, 0.4);
    b.group([0, 0.5, 0.02], [-0.18, 0, 0], () => {
      b.add(rbox(0.42, 0.82, 0.05, 0.08), C.dark, {});
      b.add(rbox(0.38, 0.74, 0.01, 0.06), '#9fb7ff', { glow: true, p: [0, 0, 0.027] });
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) b.add(rbox(0.07, 0.07, 0.01, 0.02), ['#ffcf4a', '#ff9db0', '#8ed8c4', '#ffffff', '#b6a6ff'][(r * 3 + c) % 5], { glow: true, p: [-0.11 + c * 0.11, 0.24 - r * 0.12, 0.034] });
      b.add(cyl(0.03, 0.03, 0.01, 14), '#5a5370', { p: [0, -0.34, 0.03], r: [Math.PI / 2, 0, 0] });
    });
  },
  drone: (b) => {
    b.group([0, 0.35, 0], undefined, () => {
      b.add(rbox(0.36, 0.12, 0.36, 0.05), C.white, {});
      b.add(sph(0.07, 12), C.dark, { p: [0.12, -0.1, 0] });
      b.add(sph(0.03, 8), '#9fe9ff', { glow: true, p: [0.18, -0.1, 0] });
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const x = Math.cos(a) * 0.36, z = Math.sin(a) * 0.36;
        b.add(rbox(0.36, 0.04, 0.05, 0.02), C.white, { p: [x / 2, 0, z / 2], r: [0, -a, 0] });
        b.add(cyl(0.04, 0.04, 0.08, 10), C.dark, { p: [x, 0.04, z] });
        b.add(cyl(0.2, 0.2, 0.01, 24), '#d8f0ff', { p: [x, 0.09, z] });
        b.add(sph(0.012, 6), i < 2 ? '#ff7a7a' : '#7affa0', { glow: true, p: [x, -0.02, z] });
      }
      for (const sz of [-1, 1]) b.add(rbox(0.3, 0.025, 0.025, 0.01), C.dark, { p: [0, -0.22, sz * 0.14] });
      for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.add(box(0.02, 0.16, 0.02), C.dark, { p: [sx * 0.08, -0.14, sz * 0.14] });
    });
  },
  vr: (b) => {
    stand(b, 0.6, 0.45);
    b.add(cyl(0.04, 0.05, 0.4, 10), C.cream, { p: [0, 0.28, 0] });
    b.group([0, 0.6, 0], undefined, () => {
      b.add(rbox(0.5, 0.26, 0.24, 0.1), C.white, { p: [0, 0, 0.04] });
      b.add(rbox(0.46, 0.2, 0.04, 0.08), C.dark, { p: [0, 0, 0.17] });
      b.add(box(0.3, 0.03, 0.01), '#b6a6ff', { glow: true, p: [0, 0, 0.192] });
      b.add(torus(0.24, 0.03, 28), C.lilac, { p: [0, 0, -0.1], r: [Math.PI / 2, 0, 0], s: [1.05, 1, 1] });
    });
  },
  robot: (b) => {
    b.add(cyl(0.26, 0.3, 0.12, 24), C.dark, { p: [0, 0.06, 0] });
    b.add(rbox(0.5, 0.5, 0.42, 0.18), C.white, { p: [0, 0.4, 0] });
    b.add(rbox(0.2, 0.16, 0.02, 0.05), '#9fe9ff', { glow: true, p: [0, 0.42, 0.21] });
    b.add(cyl(0.04, 0.04, 0.08, 10), C.chrome, { p: [0, 0.69, 0] });
    b.add(rbox(0.5, 0.36, 0.4, 0.16), C.white, { p: [0, 0.88, 0] });
    b.add(rbox(0.42, 0.24, 0.02, 0.1), C.dark, { p: [0, 0.88, 0.2] });
    for (const sx of [-1, 1]) b.add(cap(0.035, 0.04, 10), '#9fe9ff', { glow: true, p: [sx * 0.09, 0.9, 0.215], r: [0, 0, Math.PI / 2] });
    b.add(torus(0.05, 0.012, 12, Math.PI), '#9fe9ff', { glow: true, p: [0, 0.83, 0.215], r: [0, 0, Math.PI] });
    b.add(cyl(0.012, 0.012, 0.14, 6), C.chrome, { p: [0, 1.12, 0] });
    b.add(sph(0.035, 10), C.pink, { glow: true, p: [0, 1.2, 0] });
    for (const sx of [-1, 1]) b.add(cap(0.06, 0.24, 12), C.lilac, { p: [sx * 0.32, 0.38, 0.02], r: [0, 0, sx * 0.25] });
  },
  sailboat: (b) => {
    b.add(hull(1.5, 0.5, 0.22), C.white, { p: [0, 0.06, 0] });
    b.add(hull(1.2, 0.34, 0.1), C.navy, { p: [-0.04, 0, 0] });
    b.add(hull(1.36, 0.4, 0.02), P.wood, { p: [0, 0.27, 0] });
    b.add(rbox(0.36, 0.12, 0.26, 0.04), C.white, { p: [-0.15, 0.34, 0] });
    b.add(box(0.2, 0.04, 0.01), C.glass, { glow: true, p: [-0.15, 0.36, 0.13] });
    b.add(cyl(0.02, 0.025, 1.5, 8), C.cream, { p: [0.05, 1.02, 0] });
    b.add(sail(0.62, 1.28), C.white, { p: [0.03, 0.4, 0], r: [0, Math.PI, 0], matte: true });
    b.add(sail(0.46, 1.1), '#ffe1d6', { p: [0.08, 0.4, 0], matte: true });
    b.add(cyl(0.015, 0.015, 0.66, 6), C.cream, { p: [-0.28, 0.42, 0], r: [0, 0, Math.PI / 2] });
    b.add(box(0.12, 0.08, 0.01), C.red, { p: [0.1, 1.72, 0], matte: true });
  },
  helicopter: (b) => {
    for (const sz of [-1, 1]) {
      b.add(rbox(0.9, 0.04, 0.04, 0.02), C.dark, { p: [0.0, 0.03, sz * 0.24] });
      for (const x of [-0.22, 0.22]) b.add(box(0.03, 0.14, 0.03), C.dark, { p: [x, 0.1, sz * 0.2], r: [sz * 0.25, 0, 0] });
    }
    b.add(sph(0.36, 24, 1.35, 0.95, 0.9), C.yellow, { p: [0, 0.42, 0] });
    b.add(sph(0.3, 22, 1.1, 0.85, 0.82), C.glassDark, { p: [0.18, 0.46, 0] });
    b.add(cap(0.07, 0.8, 12), C.yellow, { p: [-0.75, 0.5, 0], r: [0, 0, Math.PI / 2 - 0.1] });
    b.add(rbox(0.2, 0.26, 0.04, 0.04), C.yellow, { p: [-1.15, 0.62, 0] });
    b.add(cyl(0.12, 0.12, 0.02, 16), C.dark, { p: [-1.15, 0.62, 0.05], r: [Math.PI / 2, 0, 0] });
    b.add(cyl(0.05, 0.05, 0.12, 10), C.dark, { p: [0, 0.82, 0] });
    for (const a of [0.3, 0.3 + Math.PI / 2]) b.add(rbox(2.1, 0.02, 0.09, 0.01), C.dark, { p: [0, 0.89, 0], r: [0, a, 0] });
    b.add(box(0.3, 0.03, 0.01), C.white, { p: [-0.2, 0.42, 0.33], matte: true });
  },
  motoryacht: (b) => {
    b.add(hull(2.2, 0.62, 0.3), C.white, { p: [0, 0, 0] });
    b.add(hull(2.24, 0.64, 0.05), C.navy, { p: [0, 0.12, 0] });
    b.add(hull(1.95, 0.52, 0.03), P.wood, { p: [-0.05, 0.3, 0] });
    b.add(rbox(1.2, 0.24, 0.48, 0.08), C.white, { p: [-0.2, 0.44, 0] });
    b.add(rbox(1.1, 0.08, 0.5, 0.02), C.glassDark, { p: [-0.18, 0.46, 0] });
    b.add(rbox(0.8, 0.2, 0.4, 0.08), C.white, { p: [-0.32, 0.66, 0] });
    b.add(rbox(0.7, 0.07, 0.42, 0.02), C.glassDark, { p: [-0.3, 0.68, 0] });
    b.add(rbox(0.36, 0.14, 0.3, 0.06), C.white, { p: [-0.42, 0.83, 0] });
    b.add(cyl(0.015, 0.015, 0.3, 6), C.chrome, { p: [-0.36, 1.04, 0] });
    b.add(sph(0.05, 12), C.white, { p: [-0.36, 1.2, 0] });
    for (const sz of [-1, 1]) b.add(torus(0.05, 0.016, 12), C.red, { p: [0.3, 0.42, sz * 0.27], r: [0, 0, 0] });
  },
  island: (b) => {
    b.add(cyl(1.0, 1.05, 0.06, 40), C.water, { p: [0, 0.03, 0], matte: true });
    b.add(sph(0.75, 28, 1, 0.22, 0.85), C.sand, { p: [0, 0.06, 0] });
    b.add(sph(0.45, 24, 1, 0.25, 0.8), C.grass, { p: [-0.1, 0.16, -0.1] });
    palm(b, [-0.25, 0.14, -0.15], 0.9, 0.2);
    palm(b, [0.1, 0.12, -0.25], 0.75, -0.3);
    b.group([0.3, 0.12, 0.15], [0, -0.5, 0], () => {
      b.add(rbox(0.3, 0.2, 0.24, 0.03), C.cream, { p: [0, 0.1, 0] });
      b.add(cone(0.26, 0.2, 4), '#e8c37a', { p: [0, 0.3, 0], r: [0, Math.PI / 4, 0] });
      door(b, [0, 0, 0.12], 0.08, 0.13, P.woodDark);
    });
    b.add(rbox(0.12, 0.02, 0.4, 0.01), P.wood, { p: [0.55, 0.08, 0.5], r: [0, -0.6, 0] });
  },
  jet: (b) => {
    b.add(cap(0.2, 1.6, 20), C.white, { p: [0, 0.5, 0], r: [0, 0, Math.PI / 2] });
    b.add(sph(0.2, 20, 1.5, 1, 1), C.white, { p: [1.0, 0.5, 0] });
    b.add(sph(0.12, 16, 1.2, 0.6, 1.2), C.glassDark, { p: [1.1, 0.58, 0] });
    for (let i = 0; i < 6; i++) for (const sz of [-1, 1]) b.add(sph(0.03, 8, 1, 1, 0.4), C.glassDark, { p: [0.6 - i * 0.18, 0.56, sz * 0.19] });
    b.add(box(1.4, 0.015, 0.05), C.lilac, { p: [0.05, 0.43, 0.2], matte: true });
    b.add(box(1.4, 0.015, 0.05), C.lilac, { p: [0.05, 0.43, -0.2], matte: true });
    // swept wings
    for (const sz of [-1, 1]) {
      b.add(rbox(0.5, 0.04, 1.0, 0.02), C.white, { p: [0.0, 0.38, sz * 0.62], r: [0, sz * 0.5, 0] });
      b.add(rbox(0.12, 0.1, 0.04, 0.02), C.lilac, { p: [-0.2, 0.44, sz * 1.08] });
      b.add(cap(0.09, 0.26, 14), C.cream, { p: [-0.7, 0.66, sz * 0.27], r: [0, 0, Math.PI / 2] });
      b.add(rbox(0.3, 0.03, 0.35, 0.01), C.white, { p: [-1.02, 1.0, sz * 0.16], r: [0, sz * 0.4, 0] });
    }
    b.add(rbox(0.46, 0.5, 0.04, 0.02), C.lilac, { p: [-0.98, 0.78, 0], r: [0, 0, 0.45] });
    for (const x of [-0.1, 0.8]) {
      b.add(box(0.03, 0.3, 0.03), C.chrome, { p: [x, 0.17, 0] });
      wheel(b, [x, 0.06, 0], 0.06, 0.06, C.chrome);
    }
  },
  club: (b) => {
    // an oval stadium: green pitch, sloped stands in two colours, four floodlights
    b.group([0, 0, 0], undefined, () => {
      b.add(lathe('stand1', [[0.72, 0], [1.0, 0], [1.0, 0.18], [0.72, 0.06], [0.72, 0]]), C.teal, {});
      b.add(lathe('stand2', [[0.98, 0.16], [1.12, 0.16], [1.12, 0.38], [0.98, 0.3], [0.98, 0.16]]), C.white, {});
      b.add(torus(1.12, 0.03, 48), C.teal, { p: [0, 0.38, 0], r: [Math.PI / 2, 0, 0] });
    }, [1, 1, 0.66]);
    b.group([0, 0, 0], undefined, () => {
      b.add(cyl(0.74, 0.74, 0.05, 40), C.grass, { p: [0, 0.025, 0], matte: true });
      b.add(cyl(0.6, 0.6, 0.051, 40), C.grassDark, { p: [0, 0.026, 0], matte: true });
    }, [1, 1, 0.66]);
    b.add(box(0.02, 0.012, 0.7), '#ffffff', { p: [0, 0.058, 0], matte: true });
    b.add(torus(0.1, 0.01, 24), '#ffffff', { p: [0, 0.058, 0], r: [Math.PI / 2, 0, 0], matte: true });
    for (const sx of [-1, 1]) b.add(box(0.012, 0.06, 0.16), '#ffffff', { p: [sx * 0.58, 0.08, 0] });
    for (const [x, z] of [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.5], [0.95, 0.5]]) {
      b.add(cyl(0.025, 0.03, 0.8, 8), C.chrome, { p: [x, 0.4, z] });
      b.add(rbox(0.2, 0.12, 0.05, 0.02), C.dark, { p: [x, 0.84, z], r: [0, Math.atan2(x, z), 0] });
      b.add(box(0.16, 0.08, 0.01), '#fffbe0', { glow: true, p: [x - Math.sign(x) * 0.02, 0.84, z - Math.sign(z) * 0.03], r: [0, Math.atan2(x, z), 0] });
    }
  },
};

// ——— trips (an object stands for each) ———

const TRIPS: Record<string, (b: Builder) => void> = {
  weekend: (b) => {
    lawn(b, 1.6, 1.2);
    // a tent, a campfire and a tree
    b.group([-0.1, 0.06, -0.1], [0, 0.3, 0], () => {
      b.add(cone(0.5, 0.6, 4), C.yellow, { p: [0, 0.3, 0], r: [0, Math.PI / 4, 0] });
      b.add(gable(0.2, 0.28, 0.02), C.dark, { p: [0, 0, 0.36] });
    });
    b.group([0.45, 0.06, 0.3], undefined, () => {
      for (let i = 0; i < 6; i++) b.add(sph(0.05, 8), '#b9b0c8', { p: [Math.cos(i) * 0.13, 0.03, Math.sin(i) * 0.13] });
      for (const a of [0.4, 2.0]) b.add(cyl(0.025, 0.025, 0.22, 8), P.woodDark, { p: [0, 0.04, 0], r: [Math.PI / 2, a, 0] });
      b.add(cone(0.07, 0.18, 10), '#ffb24a', { glow: true, p: [0, 0.13, 0] });
      b.add(cone(0.04, 0.12, 10), '#fff0a0', { glow: true, p: [0, 0.12, 0.01] });
    });
    tree(b, [0.5, 0.06, -0.35], 1.0);
    bush(b, [-0.6, 0.06, 0.4], 0.8);
  },
  sun: (b) => {
    // suitcase with stickers, a striped parasol and a beach towel
    b.add(rbox(1.5, 0.05, 1.1, 0.03), C.sand, { p: [0, 0.025, 0], matte: true });
    b.group([-0.2, 0.05, 0.05], [0, 0.35, 0], () => {
      b.add(rbox(0.6, 0.46, 0.24, 0.06), C.pink, { p: [0, 0.27, 0] });
      for (const x of [-0.18, 0.18]) b.add(box(0.03, 0.46, 0.25), '#ff8f9a', { p: [x, 0.27, 0] });
      b.add(torus(0.07, 0.02, 12, Math.PI), C.dark, { p: [0, 0.5, 0] });
      b.add(cyl(0.07, 0.07, 0.01, 14), C.yellow, { p: [-0.02, 0.32, 0.125], r: [Math.PI / 2, 0, 0], matte: true });
      b.add(rbox(0.12, 0.08, 0.01, 0.02), C.teal, { p: [0.08, 0.2, 0.125], matte: true });
      for (const x of [-0.2, 0.2]) b.add(cyl(0.03, 0.03, 0.03, 10), C.dark, { p: [x, 0.03, 0.06], r: [Math.PI / 2, 0, 0] });
    });
    b.group([0.42, 0.05, -0.2], [0, 0, -0.1], () => {
      b.add(cyl(0.015, 0.015, 1.0, 8), C.white, { p: [0, 0.5, 0] });
      b.add(cone(0.46, 0.18, 16), C.red, { p: [0, 0.98, 0] });
      // white stripes along the slope of the canopy
      for (let i = 0; i < 8; i += 2) b.group([0, 0, 0], [0, (i * Math.PI) / 4, 0], () => b.add(box(0.47, 0.02, 0.16), C.white, { p: [0.23, 0.992, 0], r: [0, 0, -0.37] }));
      b.add(sph(0.03, 8), C.white, { p: [0, 1.08, 0] });
    });
    b.add(rbox(0.36, 0.02, 0.7, 0.01), C.blue, { p: [0.4, 0.06, 0.25], r: [0, 0.4, 0], matte: true });
    b.add(box(0.36, 0.022, 0.08), C.white, { p: [0.4, 0.061, 0.25], r: [0, 0.4, 0], matte: true });
  },
  world: (b) => {
    // a globe on its stand, with a plane going around
    b.add(cyl(0.3, 0.36, 0.08, 24), P.woodDark, { p: [0, 0.04, 0] });
    b.add(cyl(0.03, 0.04, 0.3, 10), C.gold, { p: [0, 0.22, 0] });
    b.group([0, 0.78, 0], [0, 0, 0.4], () => {
      b.add(sph(0.42, 32), C.waterDeep, {});
      for (const [lat, lon, s] of [[0.5, 0.3, 0.2], [0.2, 1.4, 0.26], [-0.4, 1.2, 0.16], [0.6, 2.8, 0.22], [-0.2, 3.6, 0.18], [0.3, 4.6, 0.24], [-0.6, 5.4, 0.14]]) {
        const y = Math.sin(lat) * 0.4, rr = Math.cos(lat) * 0.4;
        b.add(sph(s, 14, 1, 0.75, 0.32), C.grass, { p: [Math.cos(lon) * rr, y, Math.sin(lon) * rr], r: [0, -lon + Math.PI / 2, 0], s: [1, 1, 1] });
      }
      b.add(torus(0.48, 0.02, 40, Math.PI * 1.3), C.gold, { r: [0, Math.PI / 2, -Math.PI * 0.65] });
    });
    b.group([0.42, 1.2, 0.2], [0, -0.6, -0.15], () => {
      b.add(cap(0.035, 0.18, 10), C.white, { r: [0, 0, Math.PI / 2] });
      b.add(rbox(0.06, 0.012, 0.28, 0.005), C.white, {});
      b.add(rbox(0.04, 0.06, 0.012, 0.005), C.red, { p: [-0.11, 0.04, 0] });
    });
  },
  yacht: (b) => {
    LUX.sailboat(b);
    b.add(torus(0.07, 0.025, 14), C.red, { p: [-0.5, 0.25, 0.26] });
    b.add(cyl(0.6, 0.6, 0.012, 32), C.water, { p: [0, 0.004, 0], s: [1.6, 1, 0.9], matte: true });
  },
  space: (b) => {
    b.add(cyl(0.5, 0.6, 0.12, 6), C.chrome, { p: [0, 0.06, 0] });
    b.group([0, 0.12, 0], undefined, () => {
      b.add(cyl(0.2, 0.22, 1.0, 24), C.white, { p: [0, 0.6, 0] });
      b.add(cone(0.2, 0.42, 24), C.red, { p: [0, 1.31, 0] });
      b.add(cyl(0.21, 0.21, 0.08, 24), C.red, { p: [0, 0.98, 0] });
      b.add(cyl(0.09, 0.09, 0.04, 20), C.chrome, { p: [0, 0.78, 0.19], r: [Math.PI / 2, 0, 0] });
      b.add(cyl(0.07, 0.07, 0.04, 20), '#9fe9ff', { glow: true, p: [0, 0.78, 0.205], r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        b.add(rbox(0.04, 0.36, 0.24, 0.015), C.red, { p: [Math.sin(a) * 0.26, 0.22, Math.cos(a) * 0.26], r: [0, a + Math.PI / 2, 0] });
      }
      b.add(cyl(0.14, 0.18, 0.12, 20), C.chrome, { p: [0, 0.06, 0] });
      b.add(cone(0.14, 0.34, 16), '#ffb24a', { glow: true, p: [0, -0.06, 0], r: [Math.PI, 0, 0] });
    });
    for (let i = 0; i < 5; i++) b.add(sph(0.06 + (i % 2) * 0.03, 10), '#f4eff8', { p: [Math.cos(i * 1.3) * 0.38, 0.12 + (i % 3) * 0.04, Math.sin(i * 1.3) * 0.32] });
  },
};

// ——— the default flat (no change) and nothing ———

const ALL: Record<string, (b: Builder) => void> = { flat, bigflat, house, loft, villa, estate, ...CARS, ...LUX, ...TRIPS };

export function hasModel(id: string): boolean {
  return id in ALL;
}

const BUILT = new Map<string, THREE.BufferGeometry>();

/** the merged geometry of a catalogue item (cached for the whole session) */
export function modelGeometry(id: string): THREE.BufferGeometry {
  let g = BUILT.get(id);
  if (!g) {
    const b = new Builder();
    (ALL[id] ?? flat)(b);
    g = b.build();
    BUILT.set(id, g);
  }
  return g;
}
