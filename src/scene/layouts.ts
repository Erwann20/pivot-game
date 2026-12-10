// The three offices of the V1 (OfficeDef ids garage, small-office, floor): room, decoration, where the desks are (one
// per post of the office), where candidates wait, and how the camera looks at the room. Unknown ids fall back to a
// generated open space sized for their number of desks.
import { Builder } from './geo';
import {
  babyfoot, bookcase, boxes, coffeeTable, floorLamp, kitchen, lowTable, meetingTable, plant, poster, rack, roomShell, rug, serverTower,
  shelfX, sofa, tallPlant, waterCooler, wallClock, whiteboardX, windowX, windowZ, type Extra, type RoomSpec,
} from './furniture';
import { P, STYLE } from './style';

/** a place on the floor: x, z and the direction faced (radians, 0 = towards +z, the camera side) */
export interface Spot { x: number; z: number; yaw: number }

export interface Layout {
  id: string;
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

const GARAGE: Layout = {
  id: 'garage',
  room: { W: 6.2, D: 5.4, H: 2.3, floor: P.floor, floorLine: P.floorLine, slab: P.slab, wall: P.wall, trim: P.trim, planks: 'z' },
  desks: [
    { x: -1.3, z: -1.55, yaw: 0 },
    { x: 1.3, z: -1.45, yaw: 0 },
    { x: -1.95, z: 0.85, yaw: -Math.PI / 2 },
    { x: 1.75, z: 1.1, yaw: 0 },
  ],
  extras: ['notes', 'tablet', 'pizza', 'none'],
  spots: [
    { x: 2.22, z: 0.62, yaw: 0.9 },
    { x: 0.62, z: 2.15, yaw: 0.45 },
    { x: -0.45, z: 2.25, yaw: 0.2 },
    { x: 2.15, z: -0.15, yaw: 1.1 },
    { x: 1.4, z: 2.3, yaw: 0.6 },
  ],
  cat: { x: 0.2, z: 0.85, yaw: -0.5 },
  polar: 1.04,
  build(b) {
    const { W, D } = this.room;
    roomShell(b, this.room);
    windowZ(b, [1.5, 1.45, -D / 2]);
    poster(b, [-1.9, 1.45, -D / 2 + 0.02]);
    wallClock(b, [-0.4, 1.8, -D / 2 + 0.02]);
    whiteboardX(b, -W / 2, 1.48, -0.92, STYLE.accent);
    shelfX(b, -W / 2, 1.42, 1.1);
    rug(b, [-0.15, 0, 0.75], 1.9, 1.3);
    coffeeTable(b, [W / 2 - 0.4, 0, 0.3], -Math.PI / 2);
    serverTower(b, [W / 2 - 0.5, 0, -D / 2 + 0.45]);
    floorLamp(b, [-W / 2 + 0.45, 0, -D / 2 + 0.45]);
    boxes(b, [-0.4, 0, -D / 2 + 0.42], 0.2);
    plant(b, [-W / 2 + 0.45, 0, D / 2 - 0.42]);
    plant(b, [W / 2 - 0.38, 0, -1.3], 0.8);
  },
};

const SMALL: Layout = {
  id: 'small-office',
  room: { W: 9.2, D: 6.6, H: 2.6, floor: '#ecd3b2', floorLine: '#dfc09a', slab: '#cdb9e6', wall: '#f7f2ff', trim: '#e2d8f3', planks: 'x' },
  desks: [-2.0, 0.25].flatMap((z) => [-3.3, -1.65, 0, 1.65].map((x) => ({ x, z, yaw: 0 }))),
  extras: ['notes', 'tablet', 'plant', 'pizza', 'none', 'notes', 'tablet', 'plant'],
  spots: [
    { x: 3.25, z: -2.25, yaw: 0.5 },
    { x: 3.8, z: -1.2, yaw: -0.3 },
    { x: 3.4, z: 0.2, yaw: 0.6 },
    { x: 3.1, z: 1.3, yaw: 0.3 },
    { x: 4.0, z: 0.9, yaw: -0.2 },
  ],
  cat: { x: -2.1, z: 2.5, yaw: 0.4 },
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
    bookcase(b, [-0.75, 0, -D / 2 + 0.2], 0, 1.3);
    kitchen(b, [3.5, 0, -D / 2 + 0.32], 0, 2.0);
    waterCooler(b, [4.25, 0, -1.9]);
    serverTower(b, [-4.15, 0, -0.85], Math.PI / 2);
    rug(b, [-2.6, 0, 2.2], 2.6, 1.7, '#ffb48a', '#fff3e6');
    sofa(b, [-3.95, 0, 2.15], Math.PI / 2, 1.7);
    lowTable(b, [-2.85, 0, 2.15]);
    floorLamp(b, [-4.2, 0, 3.05]);
    meetingTable(b, [1.0, 0, 2.35], Math.PI / 2, 1.6);
    plant(b, [-4.15, 0, -2.85]);
    plant(b, [4.15, 0, 2.85], 0.9);
    tallPlant(b, [2.75, 0, 2.8]);
  },
};

const FLOOR: Layout = {
  id: 'floor',
  room: { W: 15, D: 11, H: 2.9, floor: '#ead8c0', floorLine: '#dcc6a8', slab: '#c6b4e0', wall: '#f3f7f1', trim: '#d8e7de', planks: 'grid' },
  desks: [
    { x: -5.9, z: -3.9, yaw: 0 },
    ...[-3.5, -1.3, 0.9, 3.1].flatMap((z) => [-3.6, -2.0, -0.4, 1.9, 3.5, 5.1].map((x) => ({ x, z, yaw: 0 }))),
  ],
  extras: ['plant', 'notes', 'tablet', 'none', 'pizza', 'notes', 'plant'],
  spots: [
    { x: 6.75, z: 3.0, yaw: -0.4 },
    { x: 6.9, z: 4.1, yaw: -0.2 },
    { x: 6.1, z: 4.75, yaw: 0.2 },
    { x: 5.1, z: 4.85, yaw: 0.4 },
    { x: 4.1, z: 4.9, yaw: 0.3 },
    { x: 6.85, z: -2.5, yaw: -0.6 },
  ],
  cat: { x: -5.4, z: 2.6, yaw: 0.6 },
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
    bookcase(b, [-3.0, 0, -D / 2 + 0.2], 0, 1.4);
    kitchen(b, [3.4, 0, -D / 2 + 0.32], 0, 3.2);
    waterCooler(b, [5.75, 0, -5.1]);
    rack(b, [6.9, 0, -4.85], -Math.PI / 2);
    rack(b, [6.9, 0, -4.1], -Math.PI / 2);
    meetingTable(b, [-6.0, 0, -0.6], Math.PI / 2, 2.4);
    rug(b, [-6.0, 0, 3.4], 2.2, 2.4, '#8ed8c4', '#fff3e6');
    sofa(b, [-7.0, 0, 3.4], Math.PI / 2, 2.0);
    lowTable(b, [-5.9, 0, 3.4]);
    floorLamp(b, [-7.1, 0, 1.9]);
    babyfoot(b, [6.6, 0, 1.0], Math.PI / 2);
    tallPlant(b, [-7.0, 0, -5.0]);
    tallPlant(b, [0.92, 0, -4.9]);
    tallPlant(b, [0.92, 0, 4.9]);
    plant(b, [7.0, 0, 5.0], 0.9);
    plant(b, [-4.4, 0, 5.0], 0.85);
    plant(b, [-0.4, 0, 5.0], 0.75);
  },
};

/** generated open space for an office id this scene does not know (rows of 6 desks) */
function generated(id: string, desks: number): Layout {
  const cols = Math.min(6, Math.max(2, Math.ceil(Math.sqrt(desks))));
  const rows = Math.ceil(desks / cols);
  const W = Math.max(7, cols * 1.65 + 3.5);
  const D = Math.max(6, rows * 2.2 + 2.6);
  const list = Array.from({ length: desks }, (_, i) => ({ x: -W / 2 + 1.5 + (i % cols) * 1.65, z: -D / 2 + 1.6 + Math.floor(i / cols) * 2.2, yaw: 0 }));
  return {
    id,
    room: { W, D, H: 2.6, floor: '#ecd3b2', floorLine: '#dfc09a', slab: '#cdb9e6', wall: '#f7f2ff', trim: '#e2d8f3', planks: 'x' },
    desks: list,
    extras: ['notes', 'tablet', 'plant', 'none'],
    spots: [0, 1, 2, 3, 4].map((i) => ({ x: W / 2 - 0.8, z: -D / 2 + 1.2 + i * 0.9, yaw: -0.5 })),
    cat: { x: W / 2 - 1.2, z: D / 2 - 0.8, yaw: 0.4 },
    polar: 0.95,
    build(b) {
      roomShell(b, this.room);
      windowZ(b, [0, 1.55, -D / 2], 2, 1.2);
      plant(b, [-W / 2 + 0.45, 0, D / 2 - 0.45]);
      plant(b, [W / 2 - 0.45, 0, D / 2 - 0.45]);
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
