// Shapes of the ambition system (systems/ambition): growth stages, objectives of the moment, investors' board,
// stock market, buyout offers, subsidiaries, foreign markets and the end of the career. Plain JSON, saved with the game.
import type { Id } from './types';

/** growth stages of the company, in order. Read by other systems (crises: see AmbitionState.exposure). */
export type StageId = 'garage' | 'startup' | 'scaleup' | 'group' | 'giant';

export type ObjectiveKind =
  | 'launch'
  | 'users'
  | 'revenue'
  | 'team'
  | 'first'
  | 'leader'
  | 'products'
  | 'profit'
  | 'fortune'
  | 'country'
  | 'rank'
  | 'wave';

/** what an objective brings once done */
export interface ObjectiveReward {
  /** founder's reputation points */
  reputation?: number;
  /** notoriety points on every live product */
  awareness?: number;
  /** share added to the valuation of the next round with a fund (0.1 = +10 %) */
  investors?: number;
}

/** an objective of the moment: a target, a deadline and a reward */
export interface Objective {
  id: Id;
  kind: ObjectiveKind;
  title: string;
  /** users, € per month, people, rank... depending on the kind */
  target: number;
  /** innovation id (first), product type id (leader, wave), rival id (rank) */
  ref?: Id;
  startDay: number;
  deadline: number;
  reward: ObjectiveReward;
  status: 'open' | 'done' | 'failed';
  endDay?: number;
}

/** a request to the venture funds, answered with term sheets on readyDay */
export interface RoundRequest {
  amount: number;
  startedDay: number;
  readyDay: number;
}

/** a term sheet of a venture fund: money for shares, with conditions that last for years */
export interface TermSheet {
  id: Id;
  fund: string;
  fundId: Id;
  /** « A », « B »... */
  series: string;
  /** calm: lower valuation and a softer target; hungry: higher valuation, harder target, more seats */
  style: 'calm' | 'hungry';
  amount: number;
  preMoney: number;
  /** monthly revenue to multiply by `growth` within `months` */
  growth: number;
  months: number;
  /** seats at the board */
  seats: number;
  /** liquidation preference: the fund gets back this multiple of its money first when the company is sold */
  preference: number;
  expiresDay: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
}

/** money a fund put in, and its liquidation preference */
export interface FundStake {
  holderId: Id;
  name: string;
  invested: number;
  preference: number;
}

/** the investors' board (once a fund came in) */
export interface BoardState {
  seats: number;
  /** 0..100 */
  confidence: number;
  /** growth target imposed by the last round */
  target: { revenue: number; from: number; startDay: number; deadline: number; series: string } | null;
  /** targets missed so far */
  misses: number;
  /** the board took control and sells the company on this day (null = no sale planned) */
  saleDay: number | null;
  /** new rounds and acquisitions frozen until this day (the board lost faith, founder still in control) */
  frozenUntil: number | null;
  stakes: FundStake[];
  /** rounds raised with funds so far */
  rounds: number;
}

/** the company on the stock market */
export interface IpoState {
  status: 'preparing' | 'listed';
  /** preparing: listing day; listed: day of the listing */
  day: number;
  /** price of a share, € */
  price: number;
  ipoPrice: number;
  /** money raised at the listing */
  raised: number;
  /** quarter being watched: its first month index, and the revenue the analysts expect over it */
  quarter: number;
  expected: number;
  /** last results, newest first (8 at most) */
  results: { quarter: number; revenue: number; expected: number; move: number }[];
  /** quarters missed in a row */
  misses: number;
  /** the founder cannot sell before this day (lock-up) */
  lockupDay: number;
  /** last day the founder sold shares */
  lastSaleDay: number | null;
  /** price at each month close since the listing */
  history: { month: number; price: number }[];
}

/** an offer to buy the whole company */
export interface BuyoutOffer {
  id: Id;
  buyer: string;
  buyerId: Id;
  price: number;
  day: number;
  expiresDay: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  /** the player asked bankers to find a buyer */
  solicited?: boolean;
  /** imposed by the board (it cannot be turned down) */
  forced?: boolean;
}

/** a competitor bought and kept as a separate brand (its accounts are consolidated with the company's) */
export interface Subsidiary {
  competitorId: Id;
  boughtDay: number;
  price: number;
  /** grow: more marketing, more costs; steady; harvest: little marketing, cash now, users fading */
  mode: 'grow' | 'steady' | 'harvest';
  /** marketing budget when bought, € per month */
  baseMarketing: number;
  /** last closed month: revenue and costs consolidated */
  revenue?: number;
  costs?: number;
}

/** a foreign country the company opened */
export interface ForeignMarket {
  country: Id;
  day: number;
  /** local team and office, € per month */
  monthly: number;
  setup: number;
}

export type CareerEndReason = 'sold' | 'ousted' | 'era' | 'bankrupt';

/** the end of the career, with its summary */
export interface CareerEnd {
  reason: CareerEndReason;
  day: number;
  fortune: number;
  /** money the founder received (sale) */
  proceeds?: number;
  buyer?: string;
  price?: number;
  stage: StageId;
  rank: number;
}

export interface AmbitionState {
  /** company this state belongs to (a restart after a bankruptcy starts again from the garage) */
  companyDay: number;
  stage: StageId;
  /** day each stage was reached */
  reached: Partial<Record<StageId, number>>;
  /** exposure to crises, 1 = normal (bigger companies have more to lose). For the world and crises systems. */
  exposure: number;
  /** investors' pressure 0..1 (board and stock market), for the interface and the crises systems */
  pressure: number;
  objectives: Objective[];
  /** objectives done or failed, newest first */
  past: Objective[];
  /** share added to the next round's valuation (objectives), 0..0.3 */
  investorBonus: number;
  request: RoundRequest | null;
  sheets: TermSheet[];
  board: BoardState | null;
  ipo: IpoState | null;
  buyouts: BuyoutOffer[];
  /** a search for a buyer by bankers: an offer (or nothing) on this day */
  saleSearch: number | null;
  subsidiaries: Subsidiary[];
  markets: ForeignMarket[];
  strategy: 'none' | 'focus' | 'diversify';
  strategyDay: number | null;
  /** multiplier of the valuation from the strategy, refreshed every day (read by the finance system) */
  valueMul: number;
  /** a giant rival preparing to enter the player's market after a refused offer: day and buyer */
  threat: { day: number; buyer: string; typeId: Id } | null;
  end: CareerEnd | null;
  /** memory of the notices (key -> day) */
  marks: Record<string, number>;
}
