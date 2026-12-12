// The office's furniture and decoration (identity system, decor.ts): every item merged into one static mesh, rebuilt only
// when an item moves. In edit mode (bureau, sub `decor`): the grid of the floor, the cells taken for good, a ghost of the
// item being placed (green where it fits, red where it does not), the selected item, and touch targets: touching the
// floor or a wall chooses a spot, touching an item selects it. Simple shapes made in code, « Figurine douce » palette.
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { DecorItem } from '../engine/core/identityTypes';
import { blockedCells, DECOR_BY_ID, DECOR_CELL, footprint, gridOf, placeRefusal, type DecorDef, type OfficePlan } from '../engine/systems/identity/decor';
import { Builder, box, cyl, MATERIALS, rbox, sph, staticMesh, type V3 } from './geo';
import { babyfoot, bookcase, coffeeTable, floorLamp, kitchen, lowTable, meetingTable, plant, rug, sofa, tallPlant, waterCooler } from './furniture';
import { decorEdit, useDecorEdit, type DecorGhost } from './decorEdit';
import type { Layout } from './layouts';
import { P, STYLE } from './style';

const RUGS = ['#8e7be8', '#ffb48a', '#8ed8c4', '#ffcf4a', '#ff9db0'];
const ART = ['#6247d9', '#2fa67f', '#e8667a', '#3f6fe0', '#ff8a3d', '#ffcf4a', '#8ed8ff'];

function hash(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// ——— new pieces (the others come from furniture.ts) ———

function beanbags(b: Builder) {
  ([[-0.22, -0.18, '#ff9d7a'], [0.25, -0.12, '#8e7be8'], [0.0, 0.25, '#ffcf4a']] as const).forEach(([x, z, c]) => {
    b.add(sph(0.3, 16, 1, 0.62, 1), c, { p: [x, 0.17, z], matte: true });
    b.add(sph(0.16, 12, 1, 0.6, 1), c, { p: [x, 0.33, z - 0.08], matte: true });
  });
}

function painting(b: Builder, seed: number) {
  const c1 = ART[seed % ART.length], c2 = ART[(seed + 3) % ART.length];
  b.add(rbox(0.46, 0.6, 0.04, 0.012), '#ffffff', { p: [0, 0, 0.02] });
  b.add(box(0.4, 0.54, 0.01), '#fff8ee', { p: [0, 0, 0.042], matte: true });
  b.add(cyl(0.11, 0.11, 0.012, 24), c1, { p: [-0.06, 0.1, 0.05], r: [Math.PI / 2, 0, 0], matte: true });
  b.add(box(0.26, 0.12, 0.012), c2, { p: [0.04, -0.12, 0.05], r: [0, 0, 0.3], matte: true });
  b.add(box(0.05, 0.3, 0.012), ART[(seed + 5) % ART.length], { p: [0.12, 0.08, 0.051], matte: true });
}

function neon(b: Builder, seed: number) {
  const c = ['#ff5fa2', '#5fe0ff', '#ffe05f', '#9b7bff'][seed % 4];
  b.add(rbox(0.9, 0.36, 0.03, 0.02), '#2b2840', { p: [0, 0, 0.015] });
  // a word made of glowing strokes
  [[-0.3, 0, 0.14, 0.03], [-0.3, 0.06, 0.03, 0.14], [-0.1, 0, 0.03, 0.18], [0.02, 0.05, 0.16, 0.03], [0.02, -0.05, 0.16, 0.03], [0.24, 0, 0.03, 0.18], [0.32, 0.06, 0.12, 0.03]].forEach(([x, y, w, h]) =>
    b.add(rbox(w, h, 0.02, 0.008), c, { glow: true, p: [x, y, 0.04] }),
  );
}

function greenWall(b: Builder) {
  b.add(rbox(1.9, 1.5, 0.05, 0.02), '#5a7d4f', { p: [0, 0, 0.025] });
  for (let i = 0; i < 26; i++) {
    const x = -0.82 + ((i * 37) % 17) / 10;
    const y = -0.62 + ((i * 53) % 13) / 10;
    b.add(sph(0.13 + (i % 3) * 0.03, 10, 1, 1, 0.55), i % 3 ? P.plant : P.plantLight, { p: [x, y, 0.08] });
  }
}

function aquarium(b: Builder) {
  b.add(rbox(0.95, 0.6, 0.42, 0.03), P.woodDark, { p: [0, 0.3, 0] });
  b.add(rbox(0.9, 0.46, 0.38, 0.02), '#9fe3ff', { p: [0, 0.84, 0] });
  b.add(box(0.86, 0.06, 0.34), '#f3e2b5', { p: [0, 0.64, 0] });
  b.add(rbox(0.94, 0.04, 0.42, 0.01), '#3a3448', { p: [0, 1.09, 0] });
  ([[-0.2, 0.86, '#ff8a3d'], [0.15, 0.94, '#ffcf4a'], [0.25, 0.8, '#ff5fa2']] as const).forEach(([x, y, c]) => b.add(sph(0.045, 10, 1.4, 0.8, 0.6), c, { p: [x, y, 0.1] }));
  b.add(cyl(0.012, 0.012, 0.3, 6), P.plant, { p: [-0.33, 0.8, -0.05] });
  b.add(sph(0.03, 6), '#ffffff', { glow: true, p: [0.3, 1.0, 0.18] });
}

function arcade(b: Builder, seed: number) {
  const c = ['#3f6fe0', '#e8475f', '#2fa67f'][seed % 3];
  b.add(rbox(0.62, 1.55, 0.6, 0.05), c, { p: [0, 0.78, 0] });
  b.add(rbox(0.5, 0.42, 0.04, 0.02), '#1c2a44', { glow: true, p: [0, 1.15, 0.29], r: [-0.18, 0, 0] });
  b.add(box(0.42, 0.32, 0.01), '#5fe0ff', { glow: true, p: [0, 1.16, 0.315], r: [-0.18, 0, 0] });
  b.add(rbox(0.6, 0.08, 0.3, 0.02), '#2b2840', { p: [0, 0.86, 0.38] });
  b.add(cyl(0.012, 0.012, 0.08, 6), P.metal, { p: [-0.12, 0.93, 0.4] });
  b.add(sph(0.03, 8), '#e8475f', { p: [-0.12, 0.98, 0.4] });
  for (const x of [0.06, 0.16]) b.add(cyl(0.03, 0.03, 0.02, 10), '#ffcf4a', { p: [x, 0.91, 0.4] });
  b.add(rbox(0.6, 0.14, 0.04, 0.02), '#ffcf4a', { glow: true, p: [0, 1.48, 0.3] });
}

function consoleCorner(b: Builder) {
  b.add(rbox(1.1, 0.42, 0.4, 0.03), P.wood, { p: [0, 0.21, -0.35] });
  b.add(rbox(1.0, 0.56, 0.05, 0.02), '#2b3350', { p: [0, 0.75, -0.42] });
  b.add(box(0.92, 0.5, 0.01), '#7fd1ff', { glow: true, p: [0, 0.75, -0.39] });
  b.add(rbox(0.24, 0.05, 0.16, 0.02), '#f4efe6', { p: [0.32, 0.45, -0.35] });
  for (const x of [-0.42, 0.42]) {
    b.group([x, 0, 0.35], [0, Math.PI, 0], () => {
      b.add(rbox(0.6, 0.3, 0.6, 0.1), '#8e7be8', { p: [0, 0.18, 0] });
      b.add(rbox(0.6, 0.45, 0.16, 0.08), '#8e7be8', { p: [0, 0.48, 0.24] });
    });
  }
}

function pingpong(b: Builder) {
  b.add(rbox(1.8, 0.05, 1.0, 0.02), '#2f6fbf', { p: [0, 0.74, 0] });
  b.add(box(1.8, 0.006, 0.012), '#ffffff', { p: [0, 0.768, 0] });
  b.add(box(0.012, 0.006, 1.0), '#ffffff', { p: [0, 0.768, 0] });
  b.add(box(0.02, 0.14, 1.06), '#f4efe6', { p: [0, 0.84, 0] });
  for (const [x, z] of [[-0.75, -0.4], [0.75, -0.4], [-0.75, 0.4], [0.75, 0.4]]) b.add(cyl(0.03, 0.03, 0.72, 8), P.metal, { p: [x, 0.36, z] });
  b.add(cyl(0.07, 0.07, 0.012, 14), '#e8475f', { p: [-0.5, 0.775, 0.25] });
  b.add(sph(0.02, 8), '#ffffff', { p: [0.3, 0.8, -0.1] });
}

function napPod(b: Builder) {
  b.add(rbox(0.95, 0.3, 0.95, 0.12), '#f4efe6', { p: [0, 0.15, 0] });
  b.add(sph(0.5, 20, 1, 0.82, 1), '#d9d2f5', { p: [0, 0.6, 0.02] });
  b.add(sph(0.36, 18, 1, 0.66, 0.4), '#3a3448', { p: [0, 0.58, 0.3] });
  b.add(rbox(0.55, 0.08, 0.4, 0.04), '#8e7be8', { p: [0, 0.34, 0.12] });
}

function meetingRoom(b: Builder) {
  meetingTable(b, [0, 0, 0], 0, 2.0);
  // frosted partitions on three sides, the front open
  const glass = '#dfeef8', frame = P.metal;
  const W = 2.9, Dp = 2.4, H = 1.15;
  b.add(rbox(W, H, 0.05, 0.015), glass, { p: [0, H / 2, -Dp / 2] });
  for (const s of [-1, 1]) b.add(rbox(0.05, H, Dp, 0.015), glass, { p: [s * W / 2, H / 2, 0] });
  b.add(box(W + 0.04, 0.04, 0.07), frame, { p: [0, H, -Dp / 2] });
  for (const s of [-1, 1]) b.add(box(0.07, 0.04, Dp + 0.04), frame, { p: [s * W / 2, H, 0] });
  for (const s of [-1, 1]) b.add(box(0.06, 0.04, 0.6), frame, { p: [s * W / 2 - s * 0.1, 0.02, Dp / 2 - 0.3] });
}

/** draws one item centred on its footprint, facing +z, in the current frame of the builder */
function drawItem(b: Builder, def: DecorDef, item: Pick<DecorItem, 'id'>) {
  const seed = hash(item.id);
  const depth = def.d * DECOR_CELL;
  // items that stand against a wall keep their back on the back edge of their cells
  const backed = (d: number) => -(depth - d) / 2;
  switch (def.id) {
    case 'plant': return plant(b, [0, 0, 0], 0.85);
    case 'tallPlant': return tallPlant(b, [0, 0, 0], 0.9);
    case 'rug': return rug(b, [0, 0, 0], def.w * DECOR_CELL - 0.3, depth - 0.3, RUGS[seed % RUGS.length], '#fff3e6');
    case 'lamp': return floorLamp(b, [0, 0, 0]);
    case 'coffee': return coffeeTable(b, [0, 0, 0], 0);
    case 'sofa': return sofa(b, [0, 0, backed(0.82)], 0, 1.8);
    case 'lowTable': return lowTable(b, [0, 0, 0], 0.9, 0.45);
    case 'beanbags': return beanbags(b);
    case 'bookcase': return bookcase(b, [0, 0, backed(0.36)], 0, 1.4);
    case 'cooler': return waterCooler(b, [0, 0, 0]);
    case 'babyfoot': return babyfoot(b, [0, 0, 0], 0);
    case 'kitchen': return kitchen(b, [0, 0, backed(0.64)], 0, 1.9);
    case 'meeting': return meetingTable(b, [0, 0, 0], 0, 1.8);
    case 'aquarium': return aquarium(b);
    case 'arcade': return arcade(b, seed);
    case 'console': return consoleCorner(b);
    case 'pingpong': return pingpong(b);
    case 'meetingRoom': return meetingRoom(b);
    case 'napPod': return napPod(b);
    case 'painting': return painting(b, seed);
    case 'neon': return neon(b, seed);
    case 'greenWall': return greenWall(b);
  }
}

/** height of the centre of a wall item */
const WALL_Y: Record<string, number> = { painting: 1.45, neon: 1.75, greenWall: 1.3 };

/** frame of an item: position and turn of its centre */
export function itemFrame(plan: OfficePlan, def: DecorDef, it: Pick<DecorItem, 'x' | 'z' | 'rot'>): { p: V3; ry: number } {
  const g = gridOf(plan);
  if (def.layer === 'wall') {
    const along = (def.w * DECOR_CELL) / 2;
    const y = WALL_Y[def.id] ?? 1.45;
    return it.rot % 2 === 0
      ? { p: [g.ox + it.x * DECOR_CELL + along, y, -plan.D / 2 + 0.005], ry: 0 }
      : { p: [-plan.W / 2 + 0.005, y, g.oz + it.z * DECOR_CELL + along], ry: Math.PI / 2 };
  }
  const { fw, fd } = footprint(def, it.rot);
  return { p: [g.ox + (it.x + fw / 2) * DECOR_CELL, 0, g.oz + (it.z + fd / 2) * DECOR_CELL], ry: (it.rot * Math.PI) / 2 };
}

function buildItems(plan: OfficePlan, items: DecorItem[]): THREE.BufferGeometry | null {
  const b = new Builder();
  for (const it of items) {
    const def = DECOR_BY_ID[it.def];
    if (!def) continue;
    const f = itemFrame(plan, def, it);
    b.group(f.p, [0, f.ry, 0], () => drawItem(b, def, it));
  }
  return b.count ? b.build() : null;
}

// ——— the furniture in place ———

function Static({ geometry }: { geometry: THREE.BufferGeometry }) {
  const mesh = useMemo(() => staticMesh(geometry), [geometry]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <primitive object={mesh} />;
}

export function DecorItems({ layout, items }: { layout: Layout; items: DecorItem[] }) {
  const sig = items.map((i) => `${i.id}:${i.def}:${i.x}:${i.z}:${i.rot}`).join('|');
  // rebuilt only when an item moves (the items array is new at every store change)
  const geometry = useMemo(() => buildItems(layout.plan, items), [layout, sig]);
  return geometry ? <Static key={sig} geometry={geometry} /> : null;
}

// ——— edit mode ———

const GRID_MAT = new THREE.LineBasicMaterial({ color: '#6247d9', transparent: true, opacity: 0.28, depthWrite: false });
const BLOCK_MAT = new THREE.MeshBasicMaterial({ color: '#2c2236', transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false });
const OK_MAT = new THREE.MeshBasicMaterial({ color: '#2fa67f', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
const BAD_MAT = new THREE.MeshBasicMaterial({ color: '#e8475f', transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
const SEL_MAT = new THREE.MeshBasicMaterial({ color: STYLE.accent, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false });
const GHOST_MATS = MATERIALS.map((m) => {
  const g = m.clone();
  g.transparent = true;
  g.opacity = 0.6;
  g.depthWrite = false;
  return g;
});
const PLANE = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** unit box edges, scaled to outline the selected item or the ghost (drawn over everything so it never hides) */
const EDGES = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const line = (color: string) => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false });
const SEL_LINE = line(STYLE.accent);
const OK_LINE = line('#2fa67f');
const BAD_LINE = line('#e8475f');

/** the box an item takes: touch target and outline */
function itemBox(plan: OfficePlan, d: DecorDef, at: DecorGhost): { pos: V3; size: V3 } {
  const f = itemFrame(plan, d, at);
  const { fw, fd } = footprint(d, at.rot);
  if (d.layer === 'wall') return { pos: [f.p[0], f.p[1], f.p[2]], size: at.rot % 2 ? [0.12, 0.7, d.w * DECOR_CELL] : [d.w * DECOR_CELL, 0.7, 0.12] };
  const h = d.layer === 'floor' ? 0.06 : 0.9;
  return { pos: [f.p[0], h / 2, f.p[2]], size: [fw * DECOR_CELL - 0.06, h, fd * DECOR_CELL - 0.06] };
}

function Outline({ plan, def, at, material }: { plan: OfficePlan; def: DecorDef; at: DecorGhost; material: THREE.Material }) {
  const { pos, size } = itemBox(plan, def, at);
  return <lineSegments geometry={EDGES} material={material} position={pos} scale={size} renderOrder={5} raycast={() => {}} />;
}

function gridGeometry(plan: OfficePlan): { lines: THREE.BufferGeometry; blocked: THREE.BufferGeometry } {
  const g = gridOf(plan);
  const y = 0.022;
  const pts: number[] = [];
  for (let i = 0; i <= g.nx; i++) pts.push(g.ox + i * DECOR_CELL, y, g.oz, g.ox + i * DECOR_CELL, y, g.oz + g.nz * DECOR_CELL);
  for (let j = 0; j <= g.nz; j++) pts.push(g.ox, y, g.oz + j * DECOR_CELL, g.ox + g.nx * DECOR_CELL, y, g.oz + j * DECOR_CELL);
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const cells = blockedCells(plan);
  const quads: number[] = [];
  const idx: number[] = [];
  cells.forEach((on, k) => {
    if (!on) return;
    const x = g.ox + (k % g.nx) * DECOR_CELL, z = g.oz + Math.floor(k / g.nx) * DECOR_CELL;
    const n = quads.length / 3;
    quads.push(x + 0.03, y, z + 0.03, x + DECOR_CELL - 0.03, y, z + 0.03, x + DECOR_CELL - 0.03, y, z + DECOR_CELL - 0.03, x + 0.03, y, z + DECOR_CELL - 0.03);
    idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  });
  const blocked = new THREE.BufferGeometry();
  blocked.setAttribute('position', new THREE.Float32BufferAttribute(quads, 3));
  blocked.setIndex(idx);
  return { lines, blocked };
}

/** anchor cell of an item touched at cell (cx, cz): centred there, kept inside the room; wall items go to the nearest wall */
export function ghostAt(plan: OfficePlan, def: DecorDef, cx: number, cz: number, rot: number, wall?: 'back' | 'left'): DecorGhost {
  const g = gridOf(plan);
  if (def.layer === 'wall') {
    const side = wall ?? (cz <= cx ? 'back' : 'left');
    if (side === 'back') return { x: Math.max(0, Math.min(g.nx - def.w, cx - Math.floor((def.w - 1) / 2))), z: 0, rot: 0 };
    return { x: 0, z: Math.max(1, Math.min(g.nz - def.w, cz - Math.floor((def.w - 1) / 2))), rot: 1 };
  }
  const { fw, fd } = footprint(def, rot);
  return {
    x: Math.max(0, Math.min(g.nx - fw, cx - Math.floor((fw - 1) / 2))),
    z: Math.max(0, Math.min(g.nz - fd, cz - Math.floor((fd - 1) / 2))),
    rot,
  };
}

/** grid, ghost, selection and touch targets of the edit mode */
export function DecorEditLayer({ layout, items }: { layout: Layout; items: DecorItem[] }) {
  const edit = useDecorEdit();
  const plan = layout.plan;
  const g = gridOf(plan);
  const grid = useMemo(() => gridGeometry(plan), [plan]);
  useEffect(() => () => { grid.lines.dispose(); grid.blocked.dispose(); }, [grid]);
  const dom = useThree((s) => s.gl.domElement);

  const def = edit.mode === 'place' ? DECOR_BY_ID[edit.def ?? ''] : edit.mode === 'move' ? DECOR_BY_ID[items.find((i) => i.id === edit.item)?.def ?? ''] : undefined;
  const ghost = def && edit.ghost ? edit.ghost : null;
  const ghostOk = def && ghost ? !placeRefusal(plan, items, def, ghost.x, ghost.z, ghost.rot, edit.mode === 'move' ? edit.item ?? undefined : undefined) : false;
  const ghostGeo = useMemo(() => {
    if (!def || !ghost) return null;
    const b = new Builder();
    const f = itemFrame(plan, def, ghost);
    b.group(f.p, [0, f.ry, 0], () => drawItem(b, def, { id: edit.item ?? 'ghost' }));
    return b.build();
  }, [def, ghost, plan, edit.item]);
  useEffect(() => () => ghostGeo?.dispose(), [ghostGeo]);

  const tapCell = (e: ThreeEvent<MouseEvent>, wall?: 'back' | 'left') => {
    e.stopPropagation();
    if (e.delta > 8) return;
    const s = decorEdit.get();
    const cur = s.mode === 'place' ? DECOR_BY_ID[s.def ?? ''] : s.mode === 'move' ? DECOR_BY_ID[items.find((i) => i.id === s.item)?.def ?? ''] : undefined;
    if (!cur) {
      if (s.item) decorEdit.set({ item: null });
      return;
    }
    const cx = Math.floor((e.point.x - g.ox) / DECOR_CELL);
    const cz = Math.floor((e.point.z - g.oz) / DECOR_CELL);
    const rot = s.ghost?.rot ?? (s.mode === 'move' ? items.find((i) => i.id === s.item)?.rot ?? 0 : 0);
    decorEdit.set({ ghost: ghostAt(plan, cur, Math.max(0, Math.min(g.nx - 1, cx)), Math.max(0, Math.min(g.nz - 1, cz)), cur.layer === 'wall' ? 0 : rot, wall) });
  };
  const pickItem = (id: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 8) return;
    const s = decorEdit.get();
    // while placing, a touch on an item still chooses the spot under it
    if (s.mode !== 'idle') return tapCell(e);
    decorEdit.set({ item: id, mode: 'idle', ghost: null });
  };
  const hover = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); dom.style.cursor = 'pointer'; },
    onPointerOut: () => { dom.style.cursor = ''; },
  };

  const selected = edit.item && edit.mode !== 'move' ? items.find((i) => i.id === edit.item) : undefined;
  const selDef = selected ? DECOR_BY_ID[selected.def] : undefined;
  const W = plan.W, D = plan.D, H = layout.room.H;
  return (
    <group>
      <lineSegments geometry={grid.lines} material={GRID_MAT} raycast={() => {}} />
      <mesh geometry={grid.blocked} material={BLOCK_MAT} raycast={() => {}} />
      {/* touch targets: the floor and the two walls */}
      <mesh visible={false} position={[0, 0.01, 0]} scale={[W, 1, D]} geometry={PLANE} onClick={(e) => tapCell(e)} {...hover} />
      <mesh visible={false} position={[0, H / 2, -D / 2 + 0.02]} rotation={[Math.PI / 2, 0, 0]} scale={[W, 1, H]} geometry={PLANE} onClick={(e) => tapCell(e, 'back')} />
      <mesh visible={false} position={[-W / 2 + 0.02, H / 2, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[H, 1, D]} geometry={PLANE} onClick={(e) => tapCell(e, 'left')} />
      {items.map((it) => {
        const d = DECOR_BY_ID[it.def];
        if (!d) return null;
        const { pos, size } = itemBox(plan, d, it);
        return (
          <mesh key={it.id} visible={false} position={pos} onClick={pickItem(it.id)} {...hover}>
            <boxGeometry args={size} />
          </mesh>
        );
      })}
      {selected && selDef && (
        <>
          <Footprint plan={plan} def={selDef} at={selected} material={SEL_MAT} />
          <Outline plan={plan} def={selDef} at={selected} material={SEL_LINE} />
        </>
      )}
      {def && ghost && (
        <>
          <Footprint plan={plan} def={def} at={ghost} material={ghostOk ? OK_MAT : BAD_MAT} />
          <Outline plan={plan} def={def} at={ghost} material={ghostOk ? OK_LINE : BAD_LINE} />
          {ghostGeo && <mesh geometry={ghostGeo} material={GHOST_MATS} raycast={() => {}} />}
        </>
      )}
    </group>
  );
}

/** a coloured patch under an item (or on its wall) */
function Footprint({ plan, def, at, material }: { plan: OfficePlan; def: DecorDef; at: DecorGhost; material: THREE.Material }) {
  if (def.layer === 'wall') {
    const f = itemFrame(plan, def, at);
    const w = def.w * DECOR_CELL;
    return <mesh geometry={PLANE} material={material} position={[f.p[0] + (at.rot % 2 ? 0.02 : 0), f.p[1], f.p[2] + (at.rot % 2 ? 0 : 0.02)]} rotation={at.rot % 2 ? [0, 0, -Math.PI / 2] : [Math.PI / 2, 0, 0]} scale={at.rot % 2 ? [0.9, 1, w] : [w, 1, 0.9]} raycast={() => {}} />;
  }
  const g = gridOf(plan);
  const { fw, fd } = footprint(def, at.rot);
  return (
    <mesh
      geometry={PLANE}
      material={material}
      position={[g.ox + (at.x + fw / 2) * DECOR_CELL, 0.03, g.oz + (at.z + fd / 2) * DECOR_CELL]}
      scale={[fw * DECOR_CELL - 0.04, 1, fd * DECOR_CELL - 0.04]}
      raycast={() => {}}
    />
  );
}

