// Shapes of the founder's personal wealth (systems/wealth): way of life (home, car, pleasures, trips), investments (savings
// account, stocks, real estate, crypto), business angel stakes in fictional start-ups, the founder's current account in
// his company, philanthropy. Plain JSON, saved with the game; absent in older saves (created with defaults).
// The founder's personal money (GameState.founder.cash) is not the company's: it never goes through ctx.book.
import type { Curve, Id } from './types';

/** investment classes, opened by era (crypto from 2009) */
export type AssetId = 'savings' | 'stocks' | 'realestate' | 'crypto';

/** what the founder holds in one asset class (one line per class) */
export interface Holding {
  asset: AssetId;
  /** units of the class's price index (value = units × price of the day) */
  units: number;
  /** € put in so far, minus what was taken back at cost (to show the gain) */
  invested: number;
}

/** a fictional start-up asking for a business angel's money */
export interface AngelPitch {
  id: Id;
  name: string;
  /** sector in a few words (« paiement mobile ») */
  sector: string;
  /** one sentence the founders say */
  pitch: string;
  /** € asked */
  ask: number;
  /** valuation before the money, € */
  preMoney: number;
  /** hidden: 0..1, its real chances (the signals give a rough idea) */
  quality: number;
  /** what the player sees: 1..5 */
  team: number;
  traction: number;
  day: number;
  expiresDay: number;
}

/** a stake in a fictional start-up */
export interface AngelStake {
  id: Id;
  name: string;
  sector: string;
  /** € put in */
  invested: number;
  /** share of the start-up, 0..1 (diluted by its later rounds) */
  stake: number;
  /** valuation of its last round, € (its stake is counted at that value while it lives) */
  value: number;
  status: 'alive' | 'failed' | 'exited';
  quality: number;
  day: number;
  /** day of its next event (round, failure, sale) */
  nextDay: number;
  rounds: number;
  /** € received when it was sold */
  payout?: number;
  endDay?: number;
}

export type CauseId = 'education' | 'research' | 'health' | 'climate' | 'culture' | 'local';

export interface Gift {
  day: number;
  amount: number;
  cause: CauseId;
  /** gift: a one-off patronage; foundation: money given to the founder's foundation */
  kind: 'gift' | 'foundation';
}

/** a pleasure the founder owns (LifestyleDef of kind 'luxury'): a watch, a painting, a yacht... */
export interface OwnedLuxury {
  id: Id;
  /** resale value before fees, € (follows the item's yearly change) */
  value: number;
  /** day it was bought */
  day: number;
}

export interface WealthState {
  /** LifestyleDef id of the home (the default modest flat costs nothing more than before) */
  home: Id;
  /** LifestyleDef id of the car, null without one */
  car: Id | null;
  /** resale value of what was bought (home, car), € */
  homeValue: number;
  carValue: number;
  /** pleasures owned, several at once (one of each), counted in the fortune */
  luxuries: OwnedLuxury[];
  /** last trip taken: LifestyleDef id and day */
  trip: { id: Id; day: number } | null;
  holdings: Holding[];
  /** per asset class: deviation of its price from the era's trend (random walk, mean-reverting), e.g. 0.05 = +5 % */
  noise: Partial<Record<AssetId, number>>;
  /** this game's crypto price curve, natural log of the price by year (drawn when crypto opens: booms and busts vary
   *  from one game to another) */
  crypto?: Curve;
  angels: AngelStake[];
  pitches: AngelPitch[];
  /** current account: what the company owes the founder (money he lent it), € */
  loan: number;
  /** Company.foundedDay of the company the loan was made to (lost with it on a bankruptcy) */
  loanCompany: number;
  /** total given to good causes, € */
  given: number;
  gifts: Gift[];
  foundation: { name: string; day: number; endowment: number } | null;
  /** running month and last closed month: way of life paid, income received (rents, interest, sales of stakes) */
  month: { spent: number; income: number };
  last: { spent: number; income: number } | null;
  /** memory of notices (key -> day) */
  marks: Record<string, number>;
}

/** commands of the founder's personal money, routed to systems/wealth by game.ts */
export type WealthCommand =
  /** moves to another home (LifestyleDef id) */
  | { type: 'wealth/setHome'; homeId: Id }
  /** buys a car (LifestyleDef id), or sells the current one (null) */
  | { type: 'wealth/setCar'; carId: Id | null }
  /** buys a pleasure (LifestyleDef id of kind 'luxury') */
  | { type: 'wealth/buyLuxury'; itemId: Id }
  /** sells a pleasure owned, at its value minus the resale fees */
  | { type: 'wealth/sellLuxury'; itemId: Id }
  /** takes a trip (LifestyleDef id) */
  | { type: 'wealth/trip'; tripId: Id }
  /** puts personal money in an asset class */
  | { type: 'wealth/invest'; asset: AssetId; amount: number }
  /** takes money out of an asset class (€ of its current value) */
  | { type: 'wealth/divest'; asset: AssetId; amount: number }
  /** invests in a start-up's pitch */
  | { type: 'wealth/angel'; pitchId: Id }
  | { type: 'wealth/passPitch'; pitchId: Id }
  /** lends personal money to the company (current account) */
  | { type: 'wealth/lend'; amount: number }
  /** the company pays back part of the current account */
  | { type: 'wealth/recall'; amount: number }
  /** a gift to a good cause */
  | { type: 'wealth/give'; cause: CauseId; amount: number }
  /** creates the founder's foundation, or gives it more */
  | { type: 'wealth/foundation'; amount: number };
