// Foreign countries: opening one costs a setup and a local team every month, and makes the player's products reach
// part of that country's internet users (a foreign brand starts small: it ramps up over months).
// Leaf module (only core imports): the products system reads expansionReach() for the reach of the player's products.
import type { GameData, GameState, Id } from '../../core/types';
import { curveAt, yearOf } from '../../core/util';

/** share of a foreign country's market a foreign brand can hope to reach, compared with its home market */
export const FOREIGN_SHARE = 0.4;
/** a country weighs at most this many home markets (a small brand does not take the United States at once) */
export const MAX_COUNTRY_WEIGHT = 3;
/** days for a new country to reach its full weight */
export const RAMP_DAYS = 180;

function internetUsers(data: GameData, id: Id, year: number): number {
  const c = data.countries.find((x) => x.id === id);
  return c ? curveAt(c.internetUsers, year) : 0;
}

/** size of a country compared with the home country (internet users) */
export function countryWeight(s: GameState, data: GameData, id: Id, day = s.clock.day): number {
  const y = yearOf(day);
  return internetUsers(data, id, y) / Math.max(0.01, internetUsers(data, s.country, y));
}

/** era cost index: prices and wages rise a little every year */
export function eraIndex(day: number): number {
  return 1 + Math.max(0, yearOf(day) - 2000) * 0.03;
}

/** what opening a country costs: setup once, then a local team every month (€) */
export function countryCost(s: GameState, data: GameData, id: Id): { setup: number; monthly: number } {
  const c = data.countries.find((x) => x.id === id);
  const w = Math.sqrt(Math.max(0.15, countryWeight(s, data, id)));
  const era = eraIndex(s.clock.day);
  return {
    setup: Math.round((100000 * w * era) / 1000) * 1000,
    monthly: Math.round((12000 * w * (c?.salaryIndex ?? 1) * era) / 100) * 100,
  };
}

/** extra reach of the player's products from the foreign countries opened (0 = home only, 1 = twice the home market) */
export function expansionReach(s: GameState, data: GameData): number {
  const markets = s.ambition?.markets;
  if (!markets?.length) return 0;
  let reach = 0;
  for (const m of markets) {
    const ramp = Math.max(0, Math.min(1, (s.clock.day - m.day) / RAMP_DAYS));
    reach += Math.min(MAX_COUNTRY_WEIGHT, countryWeight(s, data, m.country)) * FOREIGN_SHARE * ramp;
  }
  return reach;
}
