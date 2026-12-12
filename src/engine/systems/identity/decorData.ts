// Static content of the office decoration (decor.ts): the catalogue of furniture and decoration, the paint colours, and
// the floor plan of each office (room size, desks, where people stand, what is fixed to the floor and the walls, and
// the furniture delivered with it). The 3D office (src/scene/layouts.ts) reads its room size, desks and spots from
// these plans, so both always agree.
import type { DecorItem } from '../../core/identityTypes';

/** side of a cell of the floor grid, metres */
export const DECOR_CELL = 0.5;

/** offices from the smallest to the biggest (an item opens from one of them on) */
export const OFFICE_ORDER = ['garage', 'incubator', 'small-office', 'floor', 'building', 'campus', 'tower'];

export type DecorLayer = 'floor' | 'object' | 'wall';

export interface DecorDef {
  id: string;
  name: string;
  blurb: string;
  /** footprint in cells along its own x and z (before turning); wall items: width along the wall */
  w: number;
  d: number;
  /** rugs lie under the rest, wall items hang on the back or left wall */
  layer: DecorLayer;
  /** price in 2000, € (it follows the era) */
  price: number;
  /** € per month (supplies, water, upkeep) */
  upkeep?: number;
  /** first year it can be bought */
  from: number;
  /** index in OFFICE_ORDER of the smallest office it fits */
  office: number;
  /** morale, nightly energy and appeal to candidates it brings, for up to `serves` people */
  morale: number;
  energy: number;
  attract: number;
  serves: number;
}

export const DECOR_DEFS: DecorDef[] = [
  { id: 'plant', name: 'Plante', blurb: 'Un peu de vert entre deux écrans.', w: 1, d: 1, layer: 'object', price: 60, from: 2000, office: 0, morale: 0.5, energy: 0, attract: 0.05, serves: 4 },
  { id: 'tallPlant', name: 'Grande plante', blurb: 'Un arbuste en pot qui adoucit la pièce.', w: 1, d: 1, layer: 'object', price: 150, from: 2000, office: 0, morale: 0.7, energy: 0, attract: 0.1, serves: 5 },
  { id: 'rug', name: 'Tapis', blurb: 'Il délimite un coin et étouffe le bruit.', w: 5, d: 3, layer: 'floor', price: 250, from: 2000, office: 0, morale: 0.3, energy: 0, attract: 0.05, serves: 8 },
  { id: 'lamp', name: 'Lampadaire', blurb: 'Une lumière chaude pour les fins de journée.', w: 1, d: 1, layer: 'object', price: 90, from: 2000, office: 0, morale: 0.2, energy: 0.05, attract: 0, serves: 4 },
  { id: 'coffee', name: 'Coin café', blurb: 'Une table et une cafetière : on y recharge les batteries.', w: 2, d: 1, layer: 'object', price: 150, upkeep: 15, from: 2000, office: 0, morale: 0.3, energy: 0.4, attract: 0, serves: 6 },
  { id: 'sofa', name: 'Canapé', blurb: 'Pour souffler, réfléchir ou recevoir.', w: 4, d: 2, layer: 'object', price: 600, from: 2000, office: 0, morale: 0.4, energy: 0.5, attract: 0.1, serves: 6 },
  { id: 'lowTable', name: 'Table basse', blurb: 'À poser devant un canapé.', w: 2, d: 1, layer: 'object', price: 120, from: 2000, office: 0, morale: 0.15, energy: 0, attract: 0, serves: 6 },
  { id: 'beanbags', name: 'Poufs', blurb: 'Trois poufs pour les réunions improvisées.', w: 2, d: 2, layer: 'object', price: 220, from: 2000, office: 0, morale: 0.4, energy: 0.3, attract: 0.1, serves: 4 },
  { id: 'bookcase', name: 'Bibliothèque', blurb: 'Des livres techniques et quelques romans.', w: 3, d: 1, layer: 'object', price: 300, from: 2000, office: 0, morale: 0.3, energy: 0, attract: 0.15, serves: 8 },
  { id: 'painting', name: 'Tableau', blurb: 'Une toile colorée accrochée au mur.', w: 1, d: 1, layer: 'wall', price: 350, from: 2000, office: 0, morale: 0.3, energy: 0, attract: 0.2, serves: 8 },
  { id: 'cooler', name: 'Fontaine à eau', blurb: 'De l’eau fraîche et des discussions de couloir.', w: 1, d: 1, layer: 'object', price: 250, upkeep: 25, from: 2000, office: 1, morale: 0.2, energy: 0.3, attract: 0, serves: 15 },
  { id: 'babyfoot', name: 'Baby-foot', blurb: 'Le classique des jeunes pousses : bruyant et fédérateur.', w: 3, d: 2, layer: 'object', price: 800, from: 2000, office: 1, morale: 1.0, energy: 0, attract: 0.5, serves: 10 },
  { id: 'neon', name: 'Enseigne lumineuse', blurb: 'Un mot qui brille au mur, pour les photos des candidats.', w: 2, d: 1, layer: 'wall', price: 900, from: 2014, office: 1, morale: 0.3, energy: 0, attract: 0.5, serves: 20 },
  { id: 'kitchen', name: 'Cuisine', blurb: 'Un plan de travail, un frigo, une machine à café sérieuse.', w: 4, d: 2, layer: 'object', price: 4500, upkeep: 120, from: 2000, office: 2, morale: 0.8, energy: 0.8, attract: 0.4, serves: 25 },
  { id: 'meeting', name: 'Table de réunion', blurb: 'Huit chaises autour d’une grande table.', w: 4, d: 4, layer: 'object', price: 1600, from: 2000, office: 2, morale: 0.3, energy: 0, attract: 0.5, serves: 15 },
  { id: 'aquarium', name: 'Aquarium', blurb: 'Des poissons qui ne parlent jamais de délais.', w: 2, d: 1, layer: 'object', price: 1400, upkeep: 40, from: 2000, office: 2, morale: 0.7, energy: 0.1, attract: 0.3, serves: 12 },
  { id: 'arcade', name: 'Borne d’arcade', blurb: 'Une borne de jeux rétro pour les pauses.', w: 1, d: 1, layer: 'object', price: 1800, from: 2001, office: 2, morale: 0.9, energy: 0, attract: 0.4, serves: 8 },
  { id: 'console', name: 'Coin jeux vidéo', blurb: 'Un écran, une console, deux fauteuils.', w: 3, d: 2, layer: 'object', price: 1500, from: 2006, office: 2, morale: 0.9, energy: 0.1, attract: 0.4, serves: 10 },
  { id: 'pingpong', name: 'Table de ping-pong', blurb: 'Pour se dégourdir les jambes entre deux réunions.', w: 4, d: 3, layer: 'object', price: 700, from: 2000, office: 3, morale: 1.0, energy: 0.2, attract: 0.4, serves: 12 },
  { id: 'meetingRoom', name: 'Salle de réunion vitrée', blurb: 'Une salle fermée par des cloisons dépolies : on s’y entend penser.', w: 6, d: 5, layer: 'object', price: 12000, from: 2000, office: 3, morale: 0.5, energy: 0, attract: 1.2, serves: 40 },
  { id: 'napPod', name: 'Cabine de sieste', blurb: 'Vingt minutes au calme, et on repart.', w: 2, d: 2, layer: 'object', price: 8000, from: 2010, office: 3, morale: 0.3, energy: 1.2, attract: 0.5, serves: 15 },
  { id: 'greenWall', name: 'Mur végétal', blurb: 'Un pan de mur couvert de plantes.', w: 4, d: 1, layer: 'wall', price: 6000, upkeep: 60, from: 2013, office: 3, morale: 1.2, energy: 0, attract: 0.6, serves: 30 },
];

export const DECOR_BY_ID: Record<string, DecorDef> = Object.fromEntries(DECOR_DEFS.map((d) => [d.id, d]));

// ——— paint ———

export interface WallColor { id: string; name: string; wall: string; trim: string }
export interface FloorColor { id: string; name: string; floor: string; line: string }

export const WALL_COLORS: WallColor[] = [
  { id: 'cream', name: 'Crème', wall: '#fff3e6', trim: '#f0d6c2' },
  { id: 'lilac', name: 'Lilas', wall: '#f3ecff', trim: '#ddd0f3' },
  { id: 'mint', name: 'Menthe', wall: '#e6f6ec', trim: '#c8e6d4' },
  { id: 'sky', name: 'Ciel', wall: '#e6f1ff', trim: '#c9dcf3' },
  { id: 'peach', name: 'Pêche', wall: '#ffe6d8', trim: '#f2c8b2' },
  { id: 'sun', name: 'Soleil', wall: '#fff3c4', trim: '#eedc96' },
  { id: 'rose', name: 'Rose poudré', wall: '#ffe6ee', trim: '#f0c4d2' },
  { id: 'sage', name: 'Sauge', wall: '#e1ebd6', trim: '#c4d5b3' },
];

export const FLOOR_COLORS: FloorColor[] = [
  { id: 'oak', name: 'Chêne clair', floor: '#f1d0a6', line: '#e3bc8d' },
  { id: 'honey', name: 'Miel', floor: '#e3b07a', line: '#d29c63' },
  { id: 'walnut', name: 'Noyer', floor: '#b98a64', line: '#a5764f' },
  { id: 'concrete', name: 'Béton ciré', floor: '#dcd8d2', line: '#cbc6bf' },
  { id: 'terracotta', name: 'Tomettes', floor: '#e7a07f', line: '#d48c6b' },
  { id: 'blue', name: 'Moquette bleue', floor: '#a9bde3', line: '#98acd4' },
  { id: 'green', name: 'Moquette verte', floor: '#b0d3a6', line: '#9fc495' },
];

/** painting the walls or laying a new floor, € in 2000, for a room of W × D metres */
export function paintPrice(part: 'wall' | 'floor', W: number, D: number): number {
  return Math.round(part === 'wall' ? 150 + (W + D) * 45 : 200 + W * D * 18);
}

// ——— floor plans ———

/** a place on the floor: x, z (metres, room centred on 0) and the direction faced (radians, 0 = towards +z) */
export interface PlanSpot { x: number; z: number; yaw: number }

/** a rectangle on the floor (metres) */
export interface Rect { x0: number; x1: number; z0: number; z1: number }

/** what an office looks like for the decoration: room size, desks, standing spots, the cat, what is fixed */
export interface OfficePlan {
  id: string;
  W: number;
  D: number;
  desks: PlanSpot[];
  spots: PlanSpot[];
  cat: PlanSpot;
  /** fixed to the floor (server corner, racks, cartons) */
  fixed: Rect[];
  /** spans taken on the back wall (x ranges) and on the left wall (z ranges): windows, posters, whiteboard, the sign */
  back: [number, number][];
  left: [number, number][];
  /** furniture delivered with the office: item, centre in metres, quarter turns */
  base: { def: string; x: number; z: number; rot: number }[];
}

const GARAGE: OfficePlan = {
  id: 'garage',
  W: 6.2,
  D: 5.4,
  desks: [
    { x: -1.3, z: -1.55, yaw: 0 },
    { x: 1.3, z: -1.45, yaw: 0 },
    { x: -1.95, z: 0.85, yaw: -Math.PI / 2 },
    { x: 1.75, z: 1.1, yaw: 0 },
  ],
  spots: [
    { x: 2.22, z: 0.62, yaw: 0.9 },
    { x: 0.62, z: 2.15, yaw: 0.45 },
    { x: -0.45, z: 2.25, yaw: 0.2 },
    { x: 2.15, z: -0.15, yaw: 1.1 },
    { x: 1.4, z: 2.3, yaw: 0.6 },
  ],
  cat: { x: 0.2, z: 0.85, yaw: -0.5 },
  fixed: [
    // server tower and the server room corner, cartons against the back wall
    { x0: 1.2, x1: 3.1, z0: -2.7, z1: -1.95 },
    { x0: -0.75, x1: -0.05, z0: -2.7, z1: -1.95 },
  ],
  back: [[-2.4, -1.4], [-0.95, 0.1], [0.55, 2.45]],
  left: [[-1.95, 0.1], [0.45, 1.75]],
  base: [
    { def: 'rug', x: -0.15, z: 0.75, rot: 0 },
    { def: 'coffee', x: 2.7, z: 0.3, rot: 3 },
    { def: 'lamp', x: -2.65, z: -2.25, rot: 0 },
    { def: 'plant', x: -2.65, z: 2.28, rot: 0 },
    { def: 'plant', x: 2.75, z: -1.3, rot: 0 },
  ],
};

const SMALL: OfficePlan = {
  id: 'small-office',
  W: 9.2,
  D: 6.6,
  desks: [-2.0, 0.25].flatMap((z) => [-3.3, -1.65, 0, 1.65].map((x) => ({ x, z, yaw: 0 }))),
  spots: [
    { x: 3.25, z: -2.25, yaw: 0.5 },
    { x: 3.8, z: -1.2, yaw: -0.3 },
    { x: 3.4, z: 0.2, yaw: 0.6 },
    { x: 3.1, z: 1.3, yaw: 0.3 },
    { x: 4.0, z: 0.9, yaw: -0.2 },
  ],
  cat: { x: -2.1, z: 2.5, yaw: 0.4 },
  fixed: [{ x0: -4.6, x1: -3.75, z0: -1.25, z1: 0.65 }],
  back: [[-3.4, -1.4], [-1.4, -0.1], [-0.1, 1.9], [2.2, 3.85]],
  left: [[-2.25, -0.15], [1.05, 2.35]],
  base: [
    { def: 'bookcase', x: -0.75, z: -3.05, rot: 0 },
    { def: 'kitchen', x: 3.5, z: -2.85, rot: 0 },
    { def: 'cooler', x: 4.25, z: -1.9, rot: 0 },
    { def: 'rug', x: -2.6, z: 2.2, rot: 0 },
    { def: 'sofa', x: -3.95, z: 2.15, rot: 1 },
    { def: 'lowTable', x: -2.8, z: 2.15, rot: 1 },
    { def: 'lamp', x: -4.2, z: 3.05, rot: 0 },
    { def: 'meeting', x: 1.0, z: 2.3, rot: 1 },
    { def: 'plant', x: -4.15, z: -2.85, rot: 0 },
    { def: 'plant', x: 4.15, z: 2.85, rot: 0 },
    { def: 'tallPlant', x: 2.75, z: 2.8, rot: 0 },
  ],
};

const FLOOR: OfficePlan = {
  id: 'floor',
  W: 15,
  D: 11,
  desks: [
    { x: -5.9, z: -3.9, yaw: 0 },
    ...[-3.5, -1.3, 0.9, 3.1].flatMap((z) => [-3.6, -2.0, -0.4, 1.9, 3.5, 5.1].map((x) => ({ x, z, yaw: 0 }))),
  ],
  spots: [
    { x: 6.75, z: 3.0, yaw: -0.4 },
    { x: 6.9, z: 4.1, yaw: -0.2 },
    { x: 6.1, z: 4.75, yaw: 0.2 },
    { x: 5.1, z: 4.85, yaw: 0.4 },
    { x: 4.1, z: 4.9, yaw: 0.3 },
    { x: 6.85, z: -2.5, yaw: -0.6 },
  ],
  cat: { x: -5.4, z: 2.6, yaw: 0.6 },
  fixed: [{ x0: 6.45, x1: 7.5, z0: -5.5, z1: -1.4 }],
  back: [[-6.3, -4.1], [-3.3, -1.1], [-0.3, 1.9], [2.55, 3.45], [4.15, 4.65], [5.0, 6.5]],
  left: [[-3.75, -2.45], [-1.6, 0.4], [2.2, 4.4]],
  base: [
    { def: 'bookcase', x: -3.0, z: -5.3, rot: 0 },
    { def: 'kitchen', x: 3.4, z: -5.2, rot: 0 },
    { def: 'cooler', x: 5.75, z: -5.1, rot: 0 },
    { def: 'meeting', x: -6.0, z: -0.6, rot: 1 },
    { def: 'rug', x: -6.0, z: 3.4, rot: 1 },
    { def: 'sofa', x: -7.0, z: 3.4, rot: 1 },
    { def: 'lowTable', x: -5.9, z: 3.4, rot: 1 },
    { def: 'lamp', x: -7.1, z: 1.9, rot: 0 },
    { def: 'babyfoot', x: 6.6, z: 1.0, rot: 1 },
    { def: 'tallPlant', x: -7.0, z: -5.0, rot: 0 },
    { def: 'tallPlant', x: 0.92, z: -4.9, rot: 0 },
    { def: 'tallPlant', x: 0.92, z: 4.9, rot: 0 },
    { def: 'plant', x: 7.0, z: 5.0, rot: 0 },
    { def: 'plant', x: -4.4, z: 5.0, rot: 0 },
    { def: 'plant', x: -0.4, z: 5.0, rot: 0 },
  ],
};

const KNOWN: Record<string, OfficePlan> = { garage: GARAGE, 'small-office': SMALL, floor: FLOOR };
const GENERATED = new Map<string, OfficePlan>();

/** generated open space for an office the scene has no plan for (rows of up to 6 desks) */
function generatedPlan(id: string, desks: number): OfficePlan {
  const cols = Math.min(6, Math.max(2, Math.ceil(Math.sqrt(desks))));
  const rows = Math.ceil(desks / cols);
  const W = Math.max(7, cols * 1.65 + 3.5);
  const D = Math.max(6, rows * 2.2 + 2.6);
  const sign = Math.min(2.2, Math.max(1.1, W * 0.16));
  const signX = Math.max(-W / 2 + sign / 2 + 0.3, -W / 4 - 0.6);
  return {
    id,
    W,
    D,
    desks: Array.from({ length: desks }, (_, i) => ({ x: -W / 2 + 1.5 + (i % cols) * 1.65, z: -D / 2 + 1.6 + Math.floor(i / cols) * 2.2, yaw: 0 })),
    spots: [0, 1, 2, 3, 4].map((i) => ({ x: W / 2 - 0.8, z: -D / 2 + 1.2 + i * 0.9, yaw: -0.5 })),
    cat: { x: W / 2 - 1.2, z: D / 2 - 0.8, yaw: 0.4 },
    fixed: [{ x0: W / 2 - 3.05, x1: W / 2 - 0.1, z0: -D / 2, z1: -D / 2 + 0.85 }],
    back: [[-1.05, 1.05], [signX - sign / 2 - 0.05, signX + sign / 2 + 0.05]],
    left: [],
    base: [
      { def: 'plant', x: -W / 2 + 0.45, z: D / 2 - 0.45, rot: 0 },
      { def: 'plant', x: W / 2 - 0.45, z: D / 2 - 0.45, rot: 0 },
    ],
  };
}

/** the floor plan of an office; `desks` (OfficeDef.desks) is honoured: a bigger number gets a generated open space */
export function officePlan(id: string, desks: number): OfficePlan {
  const known = KNOWN[id];
  if (known && known.desks.length >= desks) return known;
  const key = `${id}|${desks}`;
  let p = GENERATED.get(key);
  if (!p) {
    p = generatedPlan(id, desks);
    GENERATED.set(key, p);
  }
  return p;
}

// ——— grid ———

export interface Grid {
  /** cells along x and z */
  nx: number;
  nz: number;
  /** metres of the back-left corner of cell (0, 0) */
  ox: number;
  oz: number;
}

export function gridOf(plan: OfficePlan): Grid {
  return { nx: Math.floor(plan.W / DECOR_CELL), nz: Math.floor(plan.D / DECOR_CELL), ox: -plan.W / 2, oz: -plan.D / 2 };
}

/** cells taken along x and z by a def turned `rot` quarter turns (wall items: along their wall) */
export function footprint(def: DecorDef, rot: number): { fw: number; fd: number } {
  if (def.layer === 'wall') return rot % 2 ? { fw: 1, fd: def.w } : { fw: def.w, fd: 1 };
  return rot % 2 ? { fw: def.d, fd: def.w } : { fw: def.w, fd: def.d };
}

/** centre of an item in metres */
export function itemCentre(plan: OfficePlan, def: DecorDef, item: Pick<DecorItem, 'x' | 'z' | 'rot'>): { x: number; z: number } {
  const g = gridOf(plan);
  const { fw, fd } = footprint(def, item.rot);
  return { x: g.ox + (item.x + fw / 2) * DECOR_CELL, z: g.oz + (item.z + fd / 2) * DECOR_CELL };
}

/** the anchor cell of an item whose centre is near (x, z) metres */
export function cellAt(plan: OfficePlan, def: DecorDef, x: number, z: number, rot: number): { x: number; z: number } {
  const g = gridOf(plan);
  const { fw, fd } = footprint(def, rot);
  return { x: Math.round((x - g.ox) / DECOR_CELL - fw / 2), z: Math.round((z - g.oz) / DECOR_CELL - fd / 2) };
}

/** the items delivered with an office */
export function baseItems(plan: OfficePlan): DecorItem[] {
  return plan.base.map((b, i) => {
    const def = DECOR_BY_ID[b.def];
    const c = cellAt(plan, def, b.x, b.z, b.rot);
    return { id: `base${i}`, def: b.def, x: c.x, z: c.z, rot: b.rot, base: true };
  });
}
