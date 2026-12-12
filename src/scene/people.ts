// What the office shows at a given hour, read from the GameState: who is there, in which posture and mood, and the
// short label above each head. Pure functions (no React, no three) so they can be tested.
import type { GameData, GameState, Id, Look, Person, Task } from '../engine/core/types';
import { isWeekend } from '../engine/core/util';
import type { Mood, Pose } from './Figure';
import type { Layout, Spot } from './layouts';
import { featureDef as productFeatureDef } from '../engine/systems/products/rules';

export interface Actor {
  id: Id;
  kind: 'person' | 'candidate';
  look: Look;
  pose: Pose;
  mood: Mood;
  tired: number;
  phase: number;
  spot: Spot;
  /** desk index when seated at a desk of the layout, -1 when standing */
  desk: number;
  /** first name: « Léa » */
  short: string;
  /** task: « page d’accueil 35 % », « entretien » */
  task: string;
  /** the same, shorter for small screens: « publication d… 44 % » */
  taskShort: string;
}

export interface DeskInfo {
  index: number;
  spot: Spot;
  /** person who owns the desk, null for a free desk */
  owner: Id | null;
  /** the owner is at the desk right now */
  present: boolean;
  /** label shown at an empty owned desk when its owner is selected */
  awayLabel: string | null;
}

export interface OfficeView {
  actors: Actor[];
  desks: DeskInfo[];
}

/** stable pseudo-random number in [0, 1) from a string (no Math.random in the scene state) */
export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

function lowerFirst(s: string) {
  return s ? s[0].toLocaleLowerCase('fr-FR') + s.slice(1) : s;
}

export function clip(s: string, n = 24) {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s;
}

/** short French description of a task for the label (« publication d’annonces 35 % », « bugs (7) », « pause ») */
export function taskLabel(task: Task | null, s: GameState, data: GameData, short = false): string {
  const n = short ? 13 : 24;
  if (!task) return 'sans tâche';
  switch (task.kind) {
    case 'feature': {
      const product = s.products.find((p) => p.id === task.productId);
      const def = product ? productFeatureDef(data, product, task.featureId) : undefined;
      const state = product?.features.find((f) => f.id === task.featureId);
      let pct = '';
      if (state) {
        const total = Object.values(state.total).reduce((a, v) => a + (v ?? 0), 0);
        const done = Object.values(state.done).reduce((a, v) => a + (v ?? 0), 0);
        if (total > 0) pct = ` ${Math.min(100, Math.floor((done / total) * 100))} %`;
      }
      return clip(lowerFirst(def?.name ?? 'fonctionnalité'), n) + pct;
    }
    case 'bugs': {
      const bugs = Math.round(s.products.find((p) => p.id === task.productId)?.bugs ?? 0);
      return bugs > 0 ? `bugs (${bugs})` : 'bugs';
    }
    case 'debt': return 'dette technique';
    case 'support': return 'support';
    case 'sales': return 'prospection';
    case 'recruiting': return 'recrutement';
    case 'training': return clip(`formation ${data.techs.find((t) => t.id === task.techId)?.name ?? ''}`.trim(), n);
    case 'rest': return 'pause';
    case 'board': return 'tableau produit';
    case 'card': return 'tableau produit';
    case 'pm': return 'pilotage produit';
    case 'marketing': return 'campagnes';
    case 'lead': return 'direction';
    case 'infra': return 'serveurs';
    case 'brand': return 'logo';
  }
}

export type Presence = 'work' | 'away';

/** is the person in the office at this hour? Work hours on weekdays; a few come early or stay late, the founder too */
export function presence(p: Person, s: GameState): Presence {
  const { day, hour } = s.clock;
  if (isWeekend(day)) return 'away';
  if (hour >= 9 && hour < 18) return 'work';
  const h = hash01(`${p.id}|${day}`);
  const busy = !!p.task && p.task.kind !== 'rest';
  if (hour === 8) return h < 0.3 || (p.founder && busy) ? 'work' : 'away';
  if (hour === 18) return (busy && h > 0.7) || (p.founder && busy) ? 'work' : 'away';
  if (hour === 19) return p.founder && busy && h > 0.3 ? 'work' : 'away';
  return 'away';
}

export function moodOf(morale: number): Mood {
  if (morale >= 68) return 'happy';
  if (morale >= 38) return 'focus';
  return 'sad';
}

export function tiredOf(energy: number): number {
  return energy >= 35 ? 0 : Math.min(1, (35 - energy) / 30 + 0.2);
}

export function poseOf(p: Person, s: GameState): Pose {
  const work = s.clock.hour >= 9 && s.clock.hour < 18;
  if (!p.task) return 'idle';
  if (p.task.kind === 'rest') return work ? 'rest' : 'idle';
  // early arrivals settle in before 9; late workers keep typing
  return s.clock.hour === 8 ? 'idle' : 'type';
}

/** who is where in the office right now */
export function officeView(s: GameState, data: GameData, layout: Layout, deskCount: number): OfficeView {
  const desks: DeskInfo[] = Array.from({ length: Math.min(deskCount, layout.desks.length) }, (_, index) => ({ index, spot: layout.desks[index], owner: null, present: false, awayLabel: null }));
  const actors: Actor[] = [];
  const spots = layout.spots;
  let standing = 0;
  const nextSpot = (): Spot => {
    const i = standing++;
    const base = spots[i % spots.length];
    // more people than spots: spread them around the first ones
    const ring = Math.floor(i / spots.length);
    return ring ? { x: base.x - ring * 0.55, z: base.z + ring * 0.35, yaw: base.yaw } : base;
  };
  for (const p of s.people) {
    const desk = p.desk >= 0 && p.desk < desks.length && !desks[p.desk].owner ? desks[p.desk] : null;
    const here = presence(p, s) === 'work';
    const name = firstName(p.name);
    if (desk) {
      desk.owner = p.id;
      desk.present = here;
      desk.awayLabel = `${name} · hors du bureau`;
    }
    if (!here) continue;
    actors.push({
      id: p.id,
      kind: 'person',
      look: p.look,
      pose: desk ? poseOf(p, s) : 'stand',
      mood: moodOf(p.morale),
      tired: tiredOf(p.energy),
      phase: hash01(p.id) * 20,
      spot: desk ? desk.spot : nextSpot(),
      desk: desk ? desk.index : -1,
      short: name,
      task: taskLabel(p.task, s, data),
      taskShort: taskLabel(p.task, s, data, true),
    });
  }
  if (s.clock.hour < 19) {
    for (const c of s.candidates) {
      if (c.interviewDay !== s.clock.day || c.interviewed) continue;
      const name = firstName(c.name);
      actors.push({
        id: c.id,
        kind: 'candidate',
        look: c.look,
        pose: 'stand',
        mood: hash01(c.id) < 0.5 ? 'wow' : 'happy',
        tired: 0,
        phase: hash01(c.id) * 20,
        spot: nextSpot(),
        desk: -1,
        short: name,
        task: 'entretien',
        taskShort: 'entretien',
      });
    }
  }
  return { actors, desks };
}
