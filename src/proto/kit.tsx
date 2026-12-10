// Building blocks of the 3D scene: cached geometries, matte materials, and a mesh that uses them.
import { createContext, useContext } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { StyleDef } from './styles';

export const StyleCtx = createContext<StyleDef>(null!);
export const useStyle = () => useContext(StyleCtx);
/** DOM layer that receives the labels anchored to the scene (a fixed target keeps drei's Html from remounting) */
export const LabelsCtx = createContext<React.RefObject<HTMLDivElement | null>>(null!);

// ——— Geometries ———
const GEO = new Map<string, THREE.BufferGeometry>();
const k = (...n: number[]) => n.map((x) => x.toFixed(3)).join('|');
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = GEO.get(key);
  if (!g) { g = make(); GEO.set(key, g); }
  return g;
}
export const box = (w: number, h: number, d: number) => cached('b' + k(w, h, d), () => new THREE.BoxGeometry(w, h, d));
/** Box with rounded edges (radius clamped to the thinnest side) */
export const rbox = (w: number, h: number, d: number, r: number) =>
  cached('r' + k(w, h, d, r), () => (r <= 0.002 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w * 0.49, h * 0.49, d * 0.49))));
export const sph = (r: number, seg: number, sx = 1, sy = 1, sz = 1) => cached('s' + k(r, seg, sx, sy, sz), () => new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.75))).scale(sx, sy, sz));
/** Part of a sphere (hair caps, beard): longitude range then latitude range, in radians */
export const shell = (r: number, seg: number, phiStart: number, phiLength: number, thetaStart: number, thetaLength: number, sy = 1) =>
  cached('h' + k(r, seg, phiStart, phiLength, thetaStart, thetaLength, sy), () => new THREE.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.75)), phiStart, phiLength, thetaStart, thetaLength).scale(1, sy, 1));
export const cap = (r: number, len: number, seg: number) => cached('c' + k(r, len, seg), () => new THREE.CapsuleGeometry(r, Math.max(0.001, len), Math.max(2, Math.round(seg / 4)), Math.max(5, seg)));
export const cyl = (rt: number, rb: number, h: number, seg: number) => cached('y' + k(rt, rb, h, seg), () => new THREE.CylinderGeometry(rt, rb, h, Math.max(5, seg)));
export const torus = (r: number, tube: number, seg: number, arc = Math.PI * 2) => cached('t' + k(r, tube, seg, arc), () => new THREE.TorusGeometry(r, tube, 8, Math.max(8, seg), arc));

// ——— Colours and materials ———
const TINTS = new Map<string, string>();
/** The same colour, lighter (dl > 0) or darker (dl < 0): hems, cuffs, soles */
export function tint(color: string, dl: number): string {
  const key = color + dl;
  let t = TINTS.get(key);
  if (!t) { t = '#' + new THREE.Color(color).offsetHSL(0, 0, dl).getHexString(); TINTS.set(key, t); }
  return t;
}

export interface MatOpts { double?: boolean; glow?: boolean; matte?: boolean; skin?: boolean }
const MATS = new Map<string, THREE.Material>();
export function matFor(color: string, opts: MatOpts = {}): THREE.Material {
  const key = `${color}|${opts.double ? 1 : 0}|${opts.glow ? 1 : 0}|${opts.matte ? 1 : 0}|${opts.skin ? 1 : 0}`;
  let m = MATS.get(key);
  if (m) return m;
  const side = opts.double ? THREE.DoubleSide : THREE.FrontSide;
  if (opts.glow) m = new THREE.MeshBasicMaterial({ color, side, toneMapped: false });
  else m = new THREE.MeshStandardMaterial({ color, roughness: opts.skin ? 0.62 : opts.matte ? 0.95 : 0.86, metalness: 0, side });
  MATS.set(key, m);
  return m;
}

export type V3 = [number, number, number];
interface MProps extends MatOpts { g: THREE.BufferGeometry; c: string; p?: V3; r?: V3; s?: V3 | number; shadow?: boolean }
/** A mesh in the game's look; `shadow` off for tiny details, `glow` for screens and lamps */
export function M({ g, c, p, r, s, shadow = true, ...opts }: MProps) {
  return <mesh geometry={g} material={matFor(c, opts)} position={p} rotation={r} scale={s} castShadow={shadow && !opts.glow} receiveShadow={!opts.glow} />;
}
