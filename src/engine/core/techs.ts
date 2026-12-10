// Technology life cycle as seen in one game: the content curve, moved by this game's own variation.
import type { GameData, GameState, Id, TechDef } from './types';
import { clamp, curveAt, yearOf } from './util';

export type TechStage = 'future' | 'emerging' | 'trendy' | 'dominant' | 'declining' | 'obsolete';

export function techDef(data: GameData, id: Id): TechDef {
  const t = data.techs.find((x) => x.id === id);
  if (!t) throw new Error(`unknown tech ${id}`);
  return t;
}

/** popularity 0..1 of a technology on a given day in this game */
export function techPopularity(s: GameState, def: TechDef, day = s.clock.day): number {
  const v = s.techs[def.id] ?? { shift: 0, scale: 1 };
  return clamp(curveAt(def.curve, yearOf(day) - v.shift) * v.scale, 0, 1);
}

/** where the technology stands: compares today's popularity with the trend over the past year */
export function techStage(s: GameState, def: TechDef, day = s.clock.day): TechStage {
  const now = techPopularity(s, def, day);
  const before = techPopularity(s, def, day - 365);
  if (now < 0.02 && before < 0.02) return before >= now && yearOf(day) > def.curve[0][0] + 1 ? 'obsolete' : 'future';
  if (now < 0.06) return now >= before ? 'emerging' : 'obsolete';
  if (now - before > 0.08) return now > 0.45 ? 'trendy' : 'emerging';
  if (before - now > 0.06) return 'declining';
  return now > 0.4 ? 'dominant' : 'trendy';
}

/** technologies a player can choose on that day */
export function availableTechs(s: GameState, data: GameData, day = s.clock.day): TechDef[] {
  return data.techs.filter((t) => techPopularity(s, t, day) >= 0.02);
}
