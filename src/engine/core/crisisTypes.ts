// Shapes of the crises system (systems/crises): situations that push the player to react, with a few answers, a
// deadline, lasting effects, and a journal of what each decision gave. Kept apart from types.ts so the crises stay one
// block; GameState.crises points here.
import type { Id } from './types';

/** a crisis (bad) or a good surprise (good) */
export type CrisisTone = 'bad' | 'good';
/** grave: a card that stops the clock; minor: a notice, the answer waits in the « Crises » screen */
export type CrisisSeverity = 'grave' | 'minor';

/** one answer to a crisis */
export interface CrisisResponse {
  id: Id;
  label: string;
  /** announced consequences, with the same numbers as what the answer does */
  detail: string;
  /** € paid at once (0 = free), shown on the card and read by the balancing bot */
  cost: number;
  /** a chance is involved: the result is not certain */
  risky?: boolean;
  /** days its effects last (0 or absent = at once only) */
  lasting?: number;
}

/** measured consequences of a crisis so far (money: € in minus € out, users: won minus lost) */
export interface CrisisTally {
  money: number;
  users: number;
  reputation: number;
}

export interface Crisis {
  id: Id;
  /** CrisisDef id */
  defId: Id;
  tone: CrisisTone;
  severity: CrisisSeverity;
  day: number;
  /** without an answer, the fallback applies at the end of this day */
  deadline: number;
  title: string;
  body: string;
  responses: CrisisResponse[];
  /** what happens without an answer (may be one of the responses) */
  fallback: CrisisResponse;
  /** product and competitor concerned, for the links of the interface */
  productId?: Id;
  competitorId?: Id;
  data: Record<string, string | number>;
  status: 'open' | 'answered' | 'expired';
  /** answer applied (the fallback's id when the deadline passed) */
  choice?: Id;
  closedDay?: number;
  /** what the decision gave, one sentence per consequence, oldest first (follow-ups are added later) */
  outcome: string[];
  tally: CrisisTally;
}

/** a lasting effect of a crisis, applied every day (or every hour for an outage) until endDay included */
export interface CrisisEffect {
  id: Id;
  crisisId: Id;
  /** down: share of the hours the product is down · churn: share of the users lost each day · acquisition: change of
   *  the users won each day (−0.4 = 40 % fewer) · cost: € paid each day · income: € earned each day · revenueCut: share
   *  of the product's revenue given away · later: a follow-up of the crisis (lawsuit verdict, a leak revealed...) */
  kind: 'down' | 'churn' | 'acquisition' | 'cost' | 'income' | 'revenueCut' | 'later';
  productId?: Id;
  value: number;
  startDay: number;
  endDay: number;
  /** what it does, for the interface (« nouveaux utilisateurs −40 % sur Troczone ») */
  label: string;
  /** later: which follow-up runs on endDay */
  action?: string;
}

export interface CrisesState {
  /** crises open and past, newest first (the oldest closed ones are dropped past a limit) */
  list: Crisis[];
  effects: CrisisEffect[];
  /** grave crisis whose card is shown over the game (the clock stops while it is set) */
  focus: Id | null;
  /** CrisisDef id -> last day it opened; 'last' = last crisis of any kind */
  fired: Record<Id, number>;
  /** lasting states: key -> day until which it holds. secured: a security audit (fewer leaks); calm: no crisis opens
   *  (balancing runs without crises) */
  flags: Record<string, number>;
}
