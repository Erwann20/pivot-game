// Art direction "Figurine douce" (chosen on 10 Dec 2026, see src/proto): matte rounded figurines 3.4 heads tall, warm
// light, soft shadows, no outline, pastel rooms floating in the void. Ported from src/proto/styles.ts.

export const STYLE = {
  /** figurine: total height (m), height in heads, arm and leg thickness factor */
  height: 1.5,
  heads: 3.4,
  limb: 1.25,
  /** rounded edges of the furniture (m) */
  bevel: 0.045,
  /** env reflections strength */
  env: 0.22,
  accent: '#6247d9',
};

export const P = {
  floor: '#f1d0a6', floorLine: '#e3bc8d', slab: '#d6a676', wall: '#fff3e6', trim: '#f0d6c2', window: '#cfeeff',
  wood: '#e6b47a', woodDark: '#c58f58', crt: '#efe7d6', crtDark: '#d3c9b2', screen: '#8fe6ff', screenOff: '#2b3350',
  code: ['#ffffff', '#ffe08a', '#b6f5c8'],
  metal: '#b9bfd0', plant: '#58b873', plantLight: '#86d394', pot: '#e08460', rug: '#8e7be8', rugEdge: '#fff3e6', chair: '#5b4fa0',
  poster: '#6247d9', cardboard: '#dfb07a', cardboardTape: '#f3d9ae', cat: '#f3a04c', mug: '#ffffff',
  books: ['#e8667a', '#3f6fe0', '#ffcf4a', '#2fa67f', '#8e7be8'],
  eye: '#2c2236', blush: '#ff9fa8', bags: '#b9a2c9', sofa: '#ff9d7a', sofaDark: '#e8836a',
};

/** Body measures of a figurine, derived from the height and the number of heads (seated typing pose included) */
export const SIT = { shoulder: 0.2, elbow: 1.5 };

function makeDims() {
  const H = STYLE.height;
  const headD = H / STYLE.heads;
  const headR = headD * 0.52;
  const legs = H * 0.31;
  const neck = H * 0.02;
  const torso = H - headD - legs - neck;
  const sw = H * 0.26;
  const limb = H * 0.031 * STYLE.limb;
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

export const D = makeDims();
/** desk centre, in front of the seated person (local z) */
export const DESK_Z = D.handZ - 0.17 + 0.37;
