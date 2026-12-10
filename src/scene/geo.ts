// Geometry kit of the scene. Shapes are cached primitives; a Builder collects many of them (with colour, roughness and
// an optional bone) and merges them into ONE indexed geometry with vertex colours, so a whole room or a whole figurine
// draws in two or three calls. Shared materials read the colour and the roughness from the vertices.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = [number, number, number];

// ——— cached primitives ———

const GEO = new Map<string, THREE.BufferGeometry>();
const k = (...n: number[]) => n.map((x) => x.toFixed(4)).join('|');
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = GEO.get(key);
  if (!g) { g = make(); GEO.set(key, g); }
  return g;
}
export const box = (w: number, h: number, d: number) => cached('b' + k(w, h, d), () => new THREE.BoxGeometry(w, h, d));
let light = false;
/** builds with lighter rounded boxes (crowded offices, seen from further away) */
export function lightDetail<T>(fn: () => T): T {
  light = true;
  try { return fn(); } finally { light = false; }
}
/** box with rounded edges (radius clamped to the thinnest side) */
export const rbox = (w: number, h: number, d: number, r: number) => {
  const seg = r >= 0.03 && !light ? 2 : 1;
  return cached('r' + seg + k(w, h, d, r), () => (r <= 0.002 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w * 0.49, h * 0.49, d * 0.49))));
};
export const sph = (r: number, seg: number, sx = 1, sy = 1, sz = 1) =>
  cached('s' + k(r, seg, sx, sy, sz), () => new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.75))).scale(sx, sy, sz));
/** part of a sphere (hair caps, beard): longitude range then latitude range, in radians */
export const shell = (r: number, seg: number, phiStart: number, phiLength: number, thetaStart: number, thetaLength: number) =>
  cached('h' + k(r, seg, phiStart, phiLength, thetaStart, thetaLength), () => new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.75)), phiStart, phiLength, thetaStart, thetaLength));
export const cap = (r: number, len: number, seg: number) =>
  cached('c' + k(r, len, seg), () => new THREE.CapsuleGeometry(r, Math.max(0.001, len), Math.max(2, Math.round(seg / 4)), Math.max(5, seg)));
export const cyl = (rt: number, rb: number, h: number, seg: number) => cached('y' + k(rt, rb, h, seg), () => new THREE.CylinderGeometry(rt, rb, h, Math.max(5, seg)));
export const torus = (r: number, tube: number, seg: number, arc = Math.PI * 2) => cached('t' + k(r, tube, seg, arc), () => new THREE.TorusGeometry(r, tube, 6, Math.max(8, seg), arc));
/** flat disc lying on the floor (y up) */
export const ring = (r0: number, r1: number, seg = 48) => cached('g' + k(r0, r1, seg), () => new THREE.RingGeometry(r0, r1, seg).rotateX(-Math.PI / 2));

// ——— colours ———

const TINTS = new Map<string, string>();
/** the same colour, lighter (dl > 0) or darker (dl < 0): hems, cuffs, soles */
export function tint(color: string, dl: number): string {
  const key = color + dl;
  let t = TINTS.get(key);
  if (!t) { t = '#' + new THREE.Color(color).offsetHSL(0, 0, dl).getHexString(); TINTS.set(key, t); }
  return t;
}

// ——— materials (shared by every mesh of the scene) ———

/** material slots of a built geometry, in this order */
export const SOLID = 0, GLOW = 1, WINDOW = 2, LAMP = 3;
type Slot = typeof SOLID | typeof GLOW | typeof WINDOW | typeof LAMP;

export const ROUGH = { std: 0.86, matte: 0.95, skin: 0.62 };

function solidMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: ROUGH.std, metalness: 0 });
  // roughness per vertex: skin is a little silkier than clothes, walls are chalky
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float rough;\nvarying float vRough;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRough = rough;');
    sh.fragmentShader = 'varying float vRough;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;');
  };
  m.customProgramCacheKey = () => 'pivot-solid';
  return m;
}

export const MAT = {
  solid: solidMaterial(),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  /** window panes: tinted by the time of day */
  window: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: '#cfeeff' }),
  /** lamp shades: brighter in the evening */
  lamp: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: '#ffffff' }),
  accent: new THREE.MeshBasicMaterial({ color: '#6247d9', toneMapped: false }),
  accentSoft: new THREE.MeshBasicMaterial({ color: '#6247d9', toneMapped: false, transparent: true, opacity: 0.45, depthWrite: false }),
};
export const MATERIALS: THREE.Material[] = [MAT.solid, MAT.glow, MAT.window, MAT.lamp];

/** objects only seen by the shadow pass (the sun's shadow camera enables it, the main camera does not) */
export const SHADOW_LAYER = 1;

// ——— builder ———

export interface AddOpts {
  p?: V3;
  r?: V3;
  s?: V3 | number;
  /** unlit (screens, lights, eye sparkles) */
  glow?: boolean;
  matte?: boolean;
  skin?: boolean;
  /** render both faces (open shells such as hair) */
  double?: boolean;
  slot?: Slot;
}

interface Chunk { g: THREE.BufferGeometry; m: THREE.Matrix4; color: THREE.Color; rough: number; slot: number; bone: number; double: boolean }

const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();
function compose(p?: V3, r?: V3, s?: V3 | number): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  tmpQ.setFromEuler(tmpE.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0));
  tmpV.set(p?.[0] ?? 0, p?.[1] ?? 0, p?.[2] ?? 0);
  if (typeof s === 'number') tmpS.set(s, s, s);
  else tmpS.set(s?.[0] ?? 1, s?.[1] ?? 1, s?.[2] ?? 1);
  return m.compose(tmpV, tmpQ, tmpS);
}

export interface BoneDef { parent: number; pos: V3 }

export class Builder {
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private chunks: Chunk[] = [];
  private bone = -1;
  /** rest position of each bone in the frame of its parent (bones never carry a rest rotation) */
  readonly bones: BoneDef[] = [];
  private boneWorld: THREE.Vector3[] = [];

  /** shapes added inside fn are moved / turned / scaled together */
  group(p: V3 | undefined, r: V3 | undefined, fn: () => void, s?: V3 | number) {
    this.stack.push(this.top.clone().multiply(compose(p, r, s)));
    fn();
    this.stack.pop();
  }

  /** a joint of the rig at `p` (translation only, relative to the current frame); shapes added inside fn follow it */
  joint(p: V3, fn: () => void): number {
    const world = this.top.clone().multiply(compose(p));
    const at = new THREE.Vector3().setFromMatrixPosition(world);
    const parent = this.bone;
    const from = parent >= 0 ? this.boneWorld[parent] : new THREE.Vector3();
    const idx = this.bones.push({ parent, pos: [at.x - from.x, at.y - from.y, at.z - from.z] }) - 1;
    this.boneWorld.push(at);
    this.bone = idx;
    this.stack.push(world);
    fn();
    this.stack.pop();
    this.bone = parent;
    return idx;
  }

  private get top() { return this.stack[this.stack.length - 1]; }

  add(g: THREE.BufferGeometry, color: string, o: AddOpts = {}) {
    const slot = o.slot ?? (o.glow ? GLOW : SOLID);
    this.chunks.push({
      g,
      m: this.top.clone().multiply(compose(o.p, o.r, o.s)),
      color: new THREE.Color(color),
      rough: o.skin ? ROUGH.skin : o.matte ? ROUGH.matte : ROUGH.std,
      slot,
      bone: Math.max(0, this.bone),
      double: !!o.double,
    });
  }

  get count() { return this.chunks.length; }

  /** merges everything: one geometry, one draw group per material slot used (see MATERIALS) */
  build(): THREE.BufferGeometry {
    const skinned = this.bones.length > 0;
    const chunks = [...this.chunks].sort((a, b) => a.slot - b.slot);
    let nv = 0, ni = 0;
    for (const c of chunks) {
      const v = c.g.attributes.position.count;
      const i = c.g.index ? c.g.index.count : v;
      nv += v * (c.double ? 2 : 1);
      ni += i * (c.double ? 2 : 1);
    }
    const pos = new Float32Array(nv * 3);
    const nor = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    const rou = new Float32Array(nv);
    // rigid skinning: one bone per vertex, weight 1 (bytes are enough: fewer than 256 bones)
    const skI = skinned ? new Uint8Array(nv * 4) : null;
    const skW = skinned ? new Uint8Array(nv * 4) : null;
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const out = new THREE.BufferGeometry();
    const nm = new THREE.Matrix3();
    const v = new THREE.Vector3();
    let vo = 0, io = 0, groupStart = 0, groupSlot = -1;
    const flush = (end: number) => { if (groupSlot >= 0 && end > groupStart) out.addGroup(groupStart, end - groupStart, groupSlot); };
    for (const c of chunks) {
      if (c.slot !== groupSlot) { flush(io); groupStart = io; groupSlot = c.slot; }
      const P = c.g.attributes.position;
      const N = c.g.attributes.normal;
      const I = c.g.index;
      nm.getNormalMatrix(c.m);
      const flipped = c.m.determinant() < 0;
      for (const back of c.double ? [false, true] : [false]) {
        const base = vo;
        for (let j = 0; j < P.count; j++) {
          v.fromBufferAttribute(P, j).applyMatrix4(c.m);
          pos[vo * 3] = v.x; pos[vo * 3 + 1] = v.y; pos[vo * 3 + 2] = v.z;
          v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize();
          if (back) v.negate();
          nor[vo * 3] = v.x; nor[vo * 3 + 1] = v.y; nor[vo * 3 + 2] = v.z;
          col[vo * 3] = c.color.r; col[vo * 3 + 1] = c.color.g; col[vo * 3 + 2] = c.color.b;
          rou[vo] = c.rough;
          if (skI && skW) { skI[vo * 4] = c.bone; skW[vo * 4] = 255; }
          vo++;
        }
        const n = I ? I.count : P.count;
        const flip = back !== flipped;
        for (let t = 0; t < n; t += 3) {
          const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, d = I ? I.getX(t + 2) : t + 2;
          idx[io++] = base + a;
          idx[io++] = base + (flip ? d : b);
          idx[io++] = base + (flip ? b : d);
        }
      }
    }
    flush(io);
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('rough', new THREE.BufferAttribute(rou, 1));
    if (skI && skW) {
      out.setAttribute('skinIndex', new THREE.BufferAttribute(skI, 4));
      out.setAttribute('skinWeight', new THREE.BufferAttribute(skW, 4, true));
    }
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    out.computeBoundingBox();
    return out;
  }
}

/** a static mesh made by a builder: casts and receives shadows, never picked */
export function staticMesh(g: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(g, MATERIALS);
  m.castShadow = true;
  m.receiveShadow = true;
  m.matrixAutoUpdate = false;
  m.raycast = () => {};
  return m;
}
