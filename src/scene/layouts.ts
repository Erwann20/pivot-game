// The three offices of the V1 (OfficeDef ids garage, small-office, floor): room, what is fixed to the walls and the floor,
// where the desks are (one per post of the office), where candidates wait, and how the camera looks at the room.
// Unknown ids fall back to a generated open space sized for their number of desks. Room sizes, desks and spots come from
// the engine's floor plans (systems/identity/decorData.ts); the movable furniture is drawn from the decoration (decor.tsx).
import { officePlan, type OfficePlan } from '../engine/systems/identity/decorData';
import { Builder } from './geo';
import { boxes, poster, rack, roomShell, serverTower, shelfX, wallClock, whiteboardX, windowX, windowZ, type Extra, type RoomSpec } from './furniture';
import { P, STYLE } from './style';

/** a place on the floor: x, z and the direction faced (radians, 0 = towards +z, the camera side) */
export interface Spot { x: number; z: number; yaw: number }

export interface Layout {
  id: string;
  /** the engine's floor plan (grid of the decoration, furniture delivered with the office) */
  plan: OfficePlan;
  room: RoomSpec;
  desks: Spot[];
  extras: Extra[];
  /** where candidates and people without a desk stand */
  spots: Spot[];
  cat: Spot;
  /** camera angle from the vertical (radians): bigger rooms are seen more from above */
  polar: number;
  build(b: Builder): void;
}

const GP = officePlan('garage', 4);
const GARAGE: Layout = {
  id: 'garage',
  plan: GP,
  room: { W: GP.W, D: GP.D, H: 2.3, floor: P.floor, floorLine: P.floorLine, slab: P.slab, wall: P.wall, trim: P.trim, planks: 'z' },
  desks: GP.desks,
  extras: ['notes', 'tablet', 'pizza', 'none'],
  spots: GP.spots,
  cat: GP.cat,
  polar: 1.04,
  build(b) {
    const { W, D } = this.room;
    roomShell(b, this.room);
    windowZ(b, [1.5, 1.45, -D / 2]);
    poster(b, [-1.9, 1.45, -D / 2 + 0.02]);
    wallClock(b, [-0.4, 1.8, -D / 2 + 0.02]);
    whiteboardX(b, -W / 2, 1.48, -0.92, STYLE.accent);
    shelfX(b, -W / 2, 1.42, 1.1);
    serverTower(b, [W / 2 - 0.5, 0, -D / 2 + 0.45]);
    boxes(b, [-0.4, 0, -D / 2 + 0.42], 0.2);
  },
};

const SP = officePlan('small-office', 8);
const SMALL: Layout = {
  id: 'small-office',
  plan: SP,
  room: { W: SP.W, D: SP.D, H: 2.6, floor: '#ecd3b2', floorLine: '#dfc09a', slab: '#cdb9e6', wall: '#f7f2ff', trim: '#e2d8f3', planks: 'x' },
  desks: SP.desks,
  extras: ['notes', 'tablet', 'plant', 'pizza', 'none', 'notes', 'tablet', 'plant'],
  spots: SP.spots,
  cat: SP.cat,
  polar: 0.98,
  build(b) {
    const { W, D } = this.room;
    roomShell(b, this.room);
    windowZ(b, [-2.4, 1.55, -D / 2], 1.9, 1.2);
    windowZ(b, [0.9, 1.55, -D / 2], 1.9, 1.2);
    wallClock(b, [3.6, 1.95, -D / 2 + 0.02]);
    poster(b, [2.65, 1.75, -D / 2 + 0.02], '#2fa67f');
    whiteboardX(b, -W / 2, 1.55, -1.2, STYLE.accent);
    shelfX(b, -W / 2, 1.55, 1.7);
    serverTower(b, [-4.15, 0, -0.85], Math.PI / 2);
  },
};

const FP = officePlan('floor', 25);
const FLOOR: Layout = {
  id: 'floor',
  plan: FP,
  room: { W: FP.W, D: FP.D, H: 2.9, floor: '#ead8c0', floorLine: '#dcc6a8', slab: '#c6b4e0', wall: '#f3f7f1', trim: '#d8e7de', planks: 'grid' },
  desks: FP.desks,
  extras: ['plant', 'notes', 'tablet', 'none', 'pizza', 'notes', 'plant'],
  spots: FP.spots,
  cat: FP.cat,
  polar: 0.9,
  build(b) {
    const { W, D } = this.room;
    roomShell(b, this.room);
    for (const x of [-5.2, -2.2, 0.8]) windowZ(b, [x, 1.65, -D / 2], 2.1, 1.3);
    poster(b, [3.0, 2.05, -D / 2 + 0.02], P.poster);
    wallClock(b, [4.4, 2.15, -D / 2 + 0.02]);
    whiteboardX(b, -W / 2, 1.6, -0.6, STYLE.accent);
    windowX(b, [-W / 2, 1.7, 3.3], 2.1, 1.3);
    shelfX(b, -W / 2, 1.55, -3.1);
    rack(b, [6.9, 0, -4.85], -Math.PI / 2);
    rack(b, [6.9, 0, -4.1], -Math.PI / 2);
  },
};

/** generated open space for an office id this scene does not know (rows of 6 desks) */
function generated(id: string, desks: number): Layout {
  const plan = officePlan(id, desks);
  const { W, D } = plan;
  return {
    id,
    plan,
    room: { W, D, H: 2.6, floor: '#ecd3b2', floorLine: '#dfc09a', slab: '#cdb9e6', wall: '#f7f2ff', trim: '#e2d8f3', planks: 'x' },
    desks: plan.desks,
    extras: ['notes', 'tablet', 'plant', 'none'],
    spots: plan.spots,
    cat: plan.cat,
    polar: 0.95,
    build(b) {
      roomShell(b, this.room);
      windowZ(b, [0, 1.55, -D / 2], 2, 1.2);
    },
  };
}

const KNOWN: Record<string, Layout> = { garage: GARAGE, 'small-office': SMALL, floor: FLOOR };
const GEN = new Map<string, Layout>();

/** the layout of an office; `desks` (OfficeDef.desks) is honoured: extra desks are appended in a new row if needed */
export function layoutFor(id: string, desks: number): Layout {
  const known = KNOWN[id];
  if (known && known.desks.length >= desks) return known;
  const key = `${id}|${desks}`;
  let g = GEN.get(key);
  if (!g) {
    g = generated(id, desks);
    GEN.set(key, g);
  }
  return g;
}
