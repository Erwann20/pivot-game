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

/** a company the founder sold (or his board sold): the serial entrepreneur's track record */
export interface PastCompany {
  name: string;
  buyer: string;
  price: number;
  /** what the founder received */
  proceeds: number;
  day: number;
  reason: 'sold' | 'ousted';
  stage: StageId;
  /** markets it had products in (the non-compete clause covers them) */
  typeIds: Id[];
}

/** the buyer of a company forbids its former founder to come back on its markets for a while */
export interface NonCompete {
  company: string;
  typeIds: Id[];
  untilDay: number;
}

/** the founder's career across companies: kept when a new company starts */
export interface CareerState {
  /** companies sold, oldest first */
  exits: PastCompany[];
  nonCompete: NonCompete[];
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
  /** big company spending (projects.ts): research lab, brand campaigns, headquarters, lobbying, technology bets,
   *  patent bank. Absent in older saves (filled by ambitionOf). */
  projects?: ProjectRun[];
  /** money the company placed (payouts.ts): earns the era's rate, comes back with a notice */
  treasury?: TreasuryState;
  /** dividends and share buybacks done, newest first (12 at most) */
  payouts?: PayoutRecord[];
  /** the pressure of a big company (pressure.ts): markets that mature, technology shifts, antitrust */
  endgame?: EndgameState;
  /** integrations of the big acquisitions, newest first (8 at most) */
  integrations?: IntegrationRecord[];
}

// ——— big company spending (systems/ambition/projects.ts) ———

/** a big project of the company: bought once (or run for a while), with an uncertain result and a lasting effect */
export interface ProjectRun {
  id: Id;
  /** ProjectDef id */
  defId: string;
  startDay: number;
  /** the result is known (or the effect starts) on this day */
  readyDay: number;
  status: 'running' | 'done' | 'failed' | 'stopped';
  /** money paid so far for it, € (once and every month) */
  spent: number;
  /** € each month while it lasts (0 = none) */
  monthly: number;
  /** strength of the result, drawn when it is known (0 = failed, 1 = as announced, more = better than hoped) */
  strength: number;
  /** the lasting effect ends on this day (null = for good, or while the monthly cost is paid) */
  untilDay: number | null;
  /** what happened, one sentence per step, oldest first */
  outcome: string[];
}

export interface TreasuryState {
  /** money placed, € */
  placed: number;
  /** a withdrawal on its way: the money comes back on this day */
  pending: { amount: number; day: number } | null;
  /** interest earned so far, € */
  earned: number;
}

export interface PayoutRecord {
  kind: 'dividend' | 'buyback';
  day: number;
  /** money that left the company, € */
  amount: number;
  /** the founder's part after tax (dividend), or his share of the company after the buyback */
  founder: number;
}

/** a technology shift or a mature market, as the game tracks it */
export interface EndgameState {
  /** product type id -> first day its market was found saturated (the decline starts a year later) */
  mature: Record<Id, number>;
  /** disruption id -> day it was announced in the news */
  told: Record<string, number>;
  /** acquisitions frozen until this day by an antitrust decision (null = free) */
  antitrustUntil: number | null;
  /** users lost to the decline of mature markets and to the shifts, since the start (for the interface) */
  lost: { mature: number; shift: number };
}

/** how the integration of a big acquisition went */
export interface IntegrationRecord {
  name: string;
  day: number;
  result: 'smooth' | 'rough' | 'failed';
  /** users lost because of it */
  users: number;
}
