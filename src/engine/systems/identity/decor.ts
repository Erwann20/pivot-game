// Furniture and decoration of the office, placed on a grid of the floor (plants, sofas, table football, kitchen,
// meeting room, paintings, colours of the walls and the floor). Light but real effects on morale, energy and how
// candidates see the company, compared with the office as delivered; unlocked by era and by the size of the office;
// bought with the company's money (ledger line `decor`), some with a monthly upkeep. The catalogue and the floor plans
// are in decorData.ts. Absent state (older saves, new games) = the office as delivered.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult } from '../../core/commands';
import type { DecorCommand, DecorItem, DecorState } from '../../core/identityTypes';
import type { GameData, GameState } from '../../core/types';
import { clamp, formatMoney, yearOf } from '../../core/util';
import { OFFICES } from '../../data/economy';
import {
  baseItems, DECOR_BY_ID, DECOR_CELL, FLOOR_COLORS, footprint, gridOf, officePlan, OFFICE_ORDER, paintPrice, WALL_COLORS,
  type DecorDef, type OfficePlan, type Rect,
} from './decorData';

export * from './decorData';

/** ceilings of the decoration's effects (reached slowly: each item adds less than the one before) */
export const DECOR_MAX = { morale: 6, energy: 2, attract: 0.08 };

// ——— state ———

function officeDesks(id: string): number {
  return OFFICES.find((o) => o.id === id)?.desks ?? 4;
}

/** the floor plan of the company's current office */
export function planOf(s: GameState): OfficePlan {
  return officePlan(s.company.office, officeDesks(s.company.office));
}

function delivered(s: GameState, stock: string[] = []): DecorState {
  return { office: s.company.office, items: baseItems(planOf(s)), stock };
}

/** after a move: the items bought go to the store room of the new office, which comes with its own furniture */
function moved(s: GameState, d: DecorState): DecorState {
  const carried = d.items.filter((i) => !i.base).map((i) => i.def);
  return delivered(s, [...d.stock, ...carried]);
}

/** the decoration to show (read only, never changes the game) */
export function readDecor(s: GameState): DecorState {
  const d = s.decor;
  if (!d) return delivered(s);
  return d.office === s.company.office ? d : moved(s, d);
}

/** the decoration of the game, created (or carried to a new office) when needed */
export function decorOf(s: GameState): DecorState {
  const d = s.decor;
  if (!d || d.office !== s.company.office) s.decor = d ? moved(s, d) : delivered(s);
  return s.decor!;
}

// ——— prices, unlocks ———

/** prices follow the era: +2 % a year from 2000 */
export function eraFactor(day: number): number {
  return 1 + Math.max(0, yearOf(day) - 2000) * 0.02;
}

export function itemPrice(s: GameState, def: DecorDef): number {
  return Math.round((def.price * eraFactor(s.clock.day)) / 10) * 10;
}

export function paintCost(s: GameState, part: 'wall' | 'floor'): number {
  const p = planOf(s);
  return Math.round((paintPrice(part, p.W, p.D) * eraFactor(s.clock.day)) / 10) * 10;
}

/** index of an office in OFFICE_ORDER (an unknown one is placed by its number of desks) */
export function officeRank(id: string): number {
  const i = OFFICE_ORDER.indexOf(id);
  if (i >= 0) return i;
  const desks = officeDesks(id);
  return OFFICE_ORDER.filter((o) => officeDesks(o) <= desks).length - 1;
}

/** why an item cannot be bought yet, or null */
export function lockedReason(s: GameState, def: DecorDef): string | null {
  if (yearOf(s.clock.day) < def.from) return `Arrive en ${def.from}`;
  if (officeRank(s.company.office) < def.office) {
    const name = OFFICES.find((o) => o.id === OFFICE_ORDER[def.office])?.name ?? 'de plus grands locaux';
    return `Il faut des locaux plus grands (${name.toLowerCase()})`;
  }
  return null;
}

/** monthly upkeep of the items in place, € */
export function decorUpkeep(s: GameState): number {
  const k = eraFactor(s.clock.day);
  return Math.round(readDecor(s).items.reduce((a, i) => a + (i.base ? 0 : DECOR_BY_ID[i.def]?.upkeep ?? 0), 0) * k);
}

// ——— the grid ———

interface Occupancy { blocked: boolean[]; back: boolean[]; left: boolean[] }
const OCC = new Map<string, Occupancy>();

function overlaps(a: Rect, b: Rect): boolean {
  const e = 0.02;
  return a.x0 < b.x1 - e && b.x0 < a.x1 - e && a.z0 < b.z1 - e && b.z0 < a.z1 - e;
}

/** what is taken for good in an office: desks with their chair, where people stand, the cat, the fixed equipment */
function occupancy(plan: OfficePlan): Occupancy {
  const key = `${plan.id}|${plan.desks.length}`;
  let o = OCC.get(key);
  if (o) return o;
  const g = gridOf(plan);
  const rects: Rect[] = [...plan.fixed];
  for (const d of plan.desks) {
    // desk and chair in the frame of the seated person (see src/scene/furniture.ts workstation)
    const c = Math.cos(d.yaw), sn = Math.sin(d.yaw);
    const pts = [[-0.6, -0.45], [0.95, -0.45], [-0.6, 0.92], [0.95, 0.92]].map(([x, z]) => [d.x + x * c + z * sn, d.z - x * sn + z * c]);
    rects.push({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])) });
  }
  for (const p of [...plan.spots, plan.cat]) rects.push({ x0: p.x - 0.3, x1: p.x + 0.3, z0: p.z - 0.3, z1: p.z + 0.3 });
  const blocked: boolean[] = [];
  for (let z = 0; z < g.nz; z++) {
    for (let x = 0; x < g.nx; x++) {
      const cell = { x0: g.ox + x * DECOR_CELL, x1: g.ox + (x + 1) * DECOR_CELL, z0: g.oz + z * DECOR_CELL, z1: g.oz + (z + 1) * DECOR_CELL };
      blocked.push(rects.some((r) => overlaps(r, cell)));
    }
  }
  const span = (o: number, i: number, list: [number, number][]) => list.some(([a, b]) => o + i * DECOR_CELL < b - 0.02 && a < o + (i + 1) * DECOR_CELL - 0.02);
  const back = Array.from({ length: g.nx }, (_, x) => span(g.ox, x, plan.back));
  // the corner cell belongs to the back wall
  const left = Array.from({ length: g.nz }, (_, z) => z === 0 || span(g.oz, z, plan.left));
  o = { blocked, back, left };
  OCC.set(key, o);
  return o;
}

/** cells blocked for good in an office (desks, people, fixed equipment), row by row (index z × nx + x) */
export function blockedCells(plan: OfficePlan): boolean[] {
  return occupancy(plan).blocked;
}

/** the cells an item covers */
function cellsOf(def: DecorDef, x: number, z: number, rot: number): [number, number][] {
  const { fw, fd } = footprint(def, rot);
  const out: [number, number][] = [];
  for (let j = 0; j < fd; j++) for (let i = 0; i < fw; i++) out.push([x + i, z + j]);
  return out;
}

/** why an item cannot stand there, or null (items: what is in place; ignore: the item being moved) */
export function placeRefusal(plan: OfficePlan, items: DecorItem[], def: DecorDef, x: number, z: number, rot: number, ignore?: string): string | null {
  const g = gridOf(plan);
  const occ = occupancy(plan);
  const others = items.filter((i) => i.id !== ignore && DECOR_BY_ID[i.def]?.layer === def.layer);
  if (!Number.isInteger(x) || !Number.isInteger(z) || !Number.isInteger(rot) || rot < 0 || rot > 3) return 'Position invalide.';
  if (def.layer === 'wall') {
    const onBack = rot % 2 === 0;
    if (onBack ? z !== 0 : x !== 0) return 'Ça s’accroche au mur du fond ou au mur de gauche.';
    const along = onBack ? x : z;
    const len = onBack ? g.nx : g.nz;
    if (along < 0 || along + def.w > len) return 'Ça dépasse du mur.';
    const used = onBack ? occ.back : occ.left;
    for (let i = along; i < along + def.w; i++) if (used[i]) return 'Il y a déjà une fenêtre ou une affiche à cet endroit du mur.';
    for (const o of others) {
      const oDef = DECOR_BY_ID[o.def];
      if ((o.rot % 2 === 0) !== onBack) continue;
      const oa = onBack ? o.x : o.z;
      if (oa < along + def.w && along < oa + oDef.w) return 'Il y a déjà quelque chose d’accroché ici.';
    }
    return null;
  }
  const mine = cellsOf(def, x, z, rot);
  if (mine.some(([cx, cz]) => cx < 0 || cz < 0 || cx >= g.nx || cz >= g.nz)) return 'Ça dépasse de la pièce.';
  if (def.layer === 'object' && mine.some(([cx, cz]) => occ.blocked[cz * g.nx + cx])) return 'La place est prise (bureau, passage ou matériel).';
  const taken = new Set<string>();
  for (const o of others) {
    const oDef = DECOR_BY_ID[o.def];
    if (oDef) for (const [cx, cz] of cellsOf(oDef, o.x, o.z, o.rot)) taken.add(`${cx},${cz}`);
  }
  if (mine.some(([cx, cz]) => taken.has(`${cx},${cz}`))) return def.layer === 'floor' ? 'Il y a déjà un tapis ici.' : 'Il y a déjà un meuble ici.';
  return null;
}

// ——— effects ———

export interface DecorEffects { morale: number; energy: number; attract: number }

function headcount(s: GameState): number {
  return Math.max(1, s.people.filter((p) => p.hiredDay <= s.clock.day).length);
}

/** what a set of items gives a team of n people: each item serves a few people, and each adds less than the one before */
export function decorScore(items: DecorItem[], n: number): DecorEffects {
  let m = 0, e = 0, a = 0;
  for (const i of items) {
    const d = DECOR_BY_ID[i.def];
    if (!d) continue;
    const share = Math.min(1, d.serves / Math.max(1, n));
    m += d.morale * share;
    e += d.energy * share;
    a += d.attract * share;
  }
  return {
    morale: DECOR_MAX.morale * (1 - Math.exp(-m / 3)),
    energy: DECOR_MAX.energy * (1 - Math.exp(-e / 2)),
    attract: DECOR_MAX.attract * (1 - Math.exp(-a / 1.5)),
  };
}

/** effects of the decoration compared with the office as delivered (negative when the player took furniture away) */
export function decorEffects(s: GameState): DecorEffects {
  if (!s.decor) return { morale: 0, energy: 0, attract: 0 };
  const n = headcount(s);
  const now = decorScore(readDecor(s).items, n);
  const ref = decorScore(baseItems(planOf(s)), n);
  return { morale: now.morale - ref.morale, energy: now.energy - ref.energy, attract: now.attract - ref.attract };
}

/** morale points the office's decoration gives everyone (compared with the office as delivered) */
export function decorMorale(s: GameState, _data?: GameData): number {
  return decorEffects(s).morale;
}

/** extra energy recovered each night thanks to the decoration (rest corners, kitchen) */
export function decorEnergy(s: GameState, _data?: GameData): number {
  return decorEffects(s).energy;
}

/** how much the office helps convince candidates, added to the chance they accept (0.05 = +5 points) */
export function decorAttraction(s: GameState): number {
  return decorEffects(s).attract;
}

/** what one more item of this kind would bring today (for the catalogue) */
export function decorGain(s: GameState, def: DecorDef): DecorEffects {
  const items = readDecor(s).items;
  const n = headcount(s);
  const now = decorScore(items, n);
  const more = decorScore([...items, { id: '?', def: def.id, x: 0, z: 0, rot: 0 }], n);
  return { morale: more.morale - now.morale, energy: more.energy - now.energy, attract: more.attract - now.attract };
}

// ——— month: upkeep ———

export function decorMonth(s: GameState, ctx: Ctx): void {
  if (s.status !== 'playing' || !s.decor) return;
  decorOf(s);
  const upkeep = decorUpkeep(s);
  if (upkeep > 0) ctx.book('decor', upkeep);
}

// ——— commands ———

export function handleDecorCommand(s: GameState, ctx: Ctx, cmd: DecorCommand): CommandResult {
  const plan = planOf(s);
  switch (cmd.type) {
    case 'decor/place': {
      const def = DECOR_BY_ID[cmd.def];
      if (!def) return fail('Cet objet n’existe pas.');
      const d = readDecor(s);
      const fromStock = !!cmd.fromStock;
      if (fromStock && !d.stock.includes(def.id)) return fail(`Tu n’as pas de ${def.name.toLowerCase()} en réserve.`);
      if (!fromStock) {
        const locked = lockedReason(s, def);
        if (locked) return fail(`${def.name} : ${locked.charAt(0).toLowerCase()}${locked.slice(1)}.`);
      }
      const rot = def.layer === 'wall' ? clamp(Math.round(cmd.rot), 0, 1) : ((Math.round(cmd.rot) % 4) + 4) % 4;
      const why = placeRefusal(plan, d.items, def, cmd.x, cmd.z, rot);
      if (why) return fail(why);
      const price = fromStock ? 0 : itemPrice(s, def);
      if (price > 0 && s.company.cash < price) return fail(`${def.name} : il faut ${formatMoney(price)} de trésorerie.`);
      const state = decorOf(s);
      if (fromStock) state.stock.splice(state.stock.indexOf(def.id), 1);
      if (price > 0) ctx.book('decor', price);
      const item: DecorItem = { id: ctx.id('d'), def: def.id, x: cmd.x, z: cmd.z, rot };
      state.items.push(item);
      ctx.log(fromStock ? `${def.name} ressorti de la réserve` : `${def.name} installé au bureau (${formatMoney(price)})`, 'team');
      return ok(item.id);
    }
    case 'decor/move': {
      const d = readDecor(s);
      const item = d.items.find((i) => i.id === cmd.itemId);
      if (!item) return fail('Cet objet n’est plus là.');
      const def = DECOR_BY_ID[item.def];
      const rot = def.layer === 'wall' ? clamp(Math.round(cmd.rot), 0, 1) : ((Math.round(cmd.rot) % 4) + 4) % 4;
      const why = placeRefusal(plan, d.items, def, cmd.x, cmd.z, rot, item.id);
      if (why) return fail(why);
      const real = decorOf(s).items.find((i) => i.id === cmd.itemId)!;
      real.x = cmd.x;
      real.z = cmd.z;
      real.rot = rot;
      return ok(real.id);
    }
    case 'decor/remove': {
      const state = decorOf(s);
      const item = state.items.find((i) => i.id === cmd.itemId);
      if (!item) return fail('Cet objet n’est plus là.');
      state.items = state.items.filter((i) => i !== item);
      state.stock.push(item.def);
      return ok(item.id);
    }
    case 'decor/paint': {
      const list = cmd.part === 'wall' ? WALL_COLORS : FLOOR_COLORS;
      if (cmd.color !== null && !list.some((c) => c.id === cmd.color)) return fail('Cette couleur n’existe pas.');
      const d = readDecor(s);
      const current = cmd.part === 'wall' ? d.wall : d.floor;
      if ((current ?? null) === cmd.color) return fail('C’est déjà cette couleur.');
      const price = paintCost(s, cmd.part);
      if (s.company.cash < price) return fail(`Il faut ${formatMoney(price)} de trésorerie pour ces travaux.`);
      const state = decorOf(s);
      if (cmd.part === 'wall') state.wall = cmd.color ?? undefined;
      else state.floor = cmd.color ?? undefined;
      ctx.book('decor', price);
      const name = list.find((c) => c.id === cmd.color)?.name.toLowerCase() ?? 'd’origine';
      ctx.log(cmd.part === 'wall' ? `Murs repeints : ${name} (${formatMoney(price)})` : `Nouveau sol : ${name} (${formatMoney(price)})`, 'team');
      return ok();
    }
  }
}
