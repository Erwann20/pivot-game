// The wealth state: created with defaults when absent (older saves), filled when fields are missing; a read-only
// default for the readers that must not change the game.
import type { GameState } from '../../core/types';
import type { WealthState } from '../../core/wealthTypes';
import { DEFAULT_HOME } from './data';

export function freshWealth(s: GameState): WealthState {
  return {
    home: DEFAULT_HOME,
    car: null,
    homeValue: 0,
    carValue: 0,
    luxuries: [],
    trip: null,
    holdings: [],
    noise: {},
    angels: [],
    pitches: [],
    loan: 0,
    loanCompany: s.company.foundedDay,
    given: 0,
    gifts: [],
    foundation: null,
    month: { spent: 0, income: 0 },
    last: null,
    marks: {},
  };
}

/** the wealth state of the game, created when needed; fills fields missing in older saves */
export function wealthOf(s: GameState): WealthState {
  if (!s.wealth) {
    s.wealth = freshWealth(s);
    return s.wealth;
  }
  const w = s.wealth;
  const d = freshWealth(s);
  for (const k of Object.keys(d) as (keyof WealthState)[]) if (w[k] === undefined) (w as unknown as Record<string, unknown>)[k] = d[k];
  return w;
}

/** the wealth state to show (read only: never changes the game; defaults when absent) */
export function readWealth(s: GameState): WealthState {
  return s.wealth ? { ...freshWealth(s), ...s.wealth } : freshWealth(s);
}
