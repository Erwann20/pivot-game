// The ambition system's state: created with defaults when absent (older saves), started again after a restart.
import type { AmbitionState } from '../../core/ambitionTypes';
import type { GameState } from '../../core/types';

export function freshAmbition(s: GameState): AmbitionState {
  return {
    companyDay: s.company.foundedDay,
    stage: 'garage',
    reached: { garage: s.company.foundedDay },
    exposure: 0.6,
    pressure: 0,
    objectives: [],
    past: [],
    investorBonus: 0,
    request: null,
    sheets: [],
    board: null,
    ipo: null,
    buyouts: [],
    saleSearch: null,
    subsidiaries: [],
    markets: [],
    strategy: 'none',
    strategyDay: null,
    valueMul: 1,
    threat: null,
    end: null,
    marks: {},
    projects: [],
    treasury: { placed: 0, pending: null, earned: 0 },
    payouts: [],
    endgame: { mature: {}, told: {}, antitrustUntil: null, lost: { mature: 0, shift: 0 } },
    integrations: [],
  };
}

/** the ambition state of the game, created (or reset for a new company) when needed; fills fields missing in older saves */
export function ambitionOf(s: GameState): AmbitionState {
  const a = s.ambition;
  if (!a || a.companyDay !== s.company.foundedDay) {
    const past = a?.past ?? [];
    s.ambition = { ...freshAmbition(s), past };
    return s.ambition;
  }
  const d = freshAmbition(s);
  for (const k of Object.keys(d) as (keyof AmbitionState)[]) if (a[k] === undefined) (a as unknown as Record<string, unknown>)[k] = d[k];
  return a;
}

/** the ambition state to show (read only: never changes the game; defaults when absent) */
export function readAmbition(s: GameState): AmbitionState {
  const a = s.ambition;
  return a && a.companyDay === s.company.foundedDay ? { ...freshAmbition(s), ...a } : freshAmbition(s);
}
