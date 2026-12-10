// Appearance of generated people (candidates, hires). Colours follow the "Figurine douce" palette of the
// art direction prototype (src/proto/styles.ts, src/proto/team.ts): warm skins, saturated but soft tops,
// dark muted trousers, bright shoes as accents.
import type { Look, Role, Seniority } from '../../core/types';
import type { Rng } from '../../core/util';

/** from light to dark; the prototype's four skins plus a few more */
export const SKINS = ['#f9d9c0', '#f6cfae', '#f3c9a0', '#e9b48a', '#e3b08a', '#d29a6c', '#c48a5c', '#a8714a', '#8d5a3b', '#6e4530'];
/** natural hair; the light ones only go with the lighter half of the skins */
const HAIR_DARK = ['#231a17', '#2d2233', '#3a2a22', '#5a3a22', '#4a3428'];
const HAIR_LIGHT = ['#8a5a3c', '#c8472b', '#d9a55b', '#e2c27a', '#a0664a'];
const HAIR_GREY = ['#b9b3c6', '#9e98a8'];
/** tops: the prototype's tops and the palette's accents */
export const TOPS = ['#3f6fe0', '#2fa67f', '#e8872e', '#f2a7c0', '#e8667a', '#ffcf4a', '#8e7be8', '#6247d9', '#58b873', '#f4f1ea', '#8fd3e8', '#f3a04c'];
export const PANTS = ['#3b4566', '#4a3f6b', '#3d3a4a', '#33405e', '#3b3f5c', '#5b4fa0', '#6b5a48', '#2f3a4f'];
export const SHOES = ['#e8667a', '#ffcf4a', '#3f6fe0', '#8e7be8', '#f4f1ea', '#2c2236', '#2fa67f', '#f3a04c'];

/** a varied, coherent look: light hair only on light skins, grey hair mostly for seniors, shirts for client-facing roles */
export function randomLook(rng: Rng, role: Role = 'developer', seniority: Seniority = 'confirmed'): Look {
  const skinIndex = rng.int(0, SKINS.length - 1);
  const skin = SKINS[skinIndex];
  const grey = seniority === 'senior' ? rng.chance(0.2) : rng.chance(0.02);
  const light = skinIndex < 6 && rng.chance(0.35);
  const hair = rng.pick(grey ? HAIR_GREY : light ? HAIR_LIGHT : HAIR_DARK);
  const k = rng.next();
  const hairKind: Look['hairKind'] = k < 0.38 ? 'short' : k < 0.7 ? 'long' : k < 0.85 ? 'bun' : 'beard';
  const formal = role === 'sales' || role === 'manager' || role === 'marketing';
  const o = rng.next();
  const outfit: Look['outfit'] = formal ? (o < 0.65 ? 'shirt' : o < 0.85 ? 'tee' : 'hoodie') : o < 0.4 ? 'hoodie' : o < 0.75 ? 'tee' : 'shirt';
  const top = rng.pick(TOPS);
  let shoes = rng.pick(SHOES);
  if (shoes === top) shoes = SHOES[(SHOES.indexOf(shoes) + 1) % SHOES.length];
  const look: Look = { skin, hair, hairKind, outfit, top, pants: rng.pick(PANTS), shoes };
  if (rng.chance(seniority === 'senior' ? 0.35 : 0.2)) look.glasses = true;
  return look;
}
