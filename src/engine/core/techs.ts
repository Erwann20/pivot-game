// Technology life cycle as seen in one game: the content curve, moved by this game's own variation.
import type { GameData, GameState, Id, TechDef } from './types';
import { clamp, curveAt, yearOf } from './util';

export type TechStage = 'future' | 'emerging' | 'trendy' | 'dominant' | 'declining' | 'obsolete';

export function techDef(data: GameData, id: Id): TechDef {
  const t = data.techs.find((x) => x.id === id);
  if (!t) throw new Error(`unknown tech ${id}`);
  return t;
}

function variation(s: GameState, def: TechDef): { shift: number; scale: number } {
  return s.techs[def.id] ?? { shift: 0, scale: 1 };
}

/** popularity 0..1 of a technology on a given day in this game */
export function techPopularity(s: GameState, def: TechDef, day = s.clock.day): number {
  const v = variation(s, def);
  return clamp(curveAt(def.curve, yearOf(day) - v.shift) * v.scale, 0, 1);
}

/** highest popularity the technology has had in this game up to a day (never looks at the future) */
export function techPeak(s: GameState, def: TechDef, day = s.clock.day): number {
  const v = variation(s, def);
  const x = yearOf(day) - v.shift;
  let peak = techPopularity(s, def, day);
  // the curve is piecewise linear: its maximum over the past is at one of the past points (or today)
  for (const [px, py] of def.curve) if (px <= x) peak = Math.max(peak, clamp(py * v.scale, 0, 1));
  return peak;
}

// ——— thresholds of techStage ———
/** below this popularity a technology is out of the game (not out yet, or gone) */
const PRESENT = 0.02;
/** below this, a technology that does not grow is marginal */
const MARGINAL = 0.06;
/** emerging until it reaches this popularity while growing */
const EMERGING_MAX = 0.12;
/** under this popularity, a technology that is not growing is on its way out */
const FADING = 0.05;
/** growing, it is the standard from this popularity */
const DOMINANT_RISING = 0.4;
/** stable, it is the standard from this popularity (or from DOMINANT_NEAR_PEAK when it stands at its peak) */
const DOMINANT = 0.3;
const DOMINANT_NEAR_PEAK = 0.25;
/** a big technology that erodes slower than this (share lost in a year) is still the standard */
const SLOW_DECLINE = -0.08;

/** where the technology stands, from its popularity today, a year ago, two years ago and its past peak (never the future):
 *  - emerging: small and growing, or out for less than two years;
 *  - trendy: growing clearly with a real share, or holding a medium share at its peak;
 *  - dominant: a big share that grows, holds, or erodes only slowly;
 *  - declining: losing share (3 % a year or more), clearly below its peak, or marginal and not growing;
 *  - obsolete: gone, or under 5 % and not growing after having been bigger. */
export function techStage(s: GameState, def: TechDef, day = s.clock.day): TechStage {
  const now = techPopularity(s, def, day);
  const peak = techPeak(s, def, day);
  if (now < PRESENT) return peak >= PRESENT ? 'obsolete' : 'future';
  const before = techPopularity(s, def, day - 365);
  const young = techPopularity(s, def, day - 730) < PRESENT;
  const delta = now - before;
  const rel = delta / Math.max(before, PRESENT);
  const rising = delta >= 0.005 && rel >= 0.1;
  const falling = delta <= -0.005 && rel <= -0.03;
  if (rising) return now < EMERGING_MAX ? 'emerging' : now < DOMINANT_RISING ? 'trendy' : 'dominant';
  if (falling) {
    if (now < FADING) return 'obsolete';
    return now >= DOMINANT && rel > SLOW_DECLINE ? 'dominant' : 'declining';
  }
  // stable, or moving very slowly
  if (young) return 'emerging';
  if (now >= DOMINANT) return 'dominant';
  if (now < peak * 0.9) return now < FADING ? 'obsolete' : 'declining';
  if (now >= DOMINANT_NEAR_PEAK) return 'dominant';
  if (now < MARGINAL) return delta > 0.002 ? 'emerging' : 'declining';
  return 'trendy';
}

/** technologies a player can choose on that day */
export function availableTechs(s: GameState, data: GameData, day = s.clock.day): TechDef[] {
  return data.techs.filter((t) => techPopularity(s, t, day) >= PRESENT);
}
