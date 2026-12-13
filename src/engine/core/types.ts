// Shared shapes of the game: the saved state (GameState) and the static content (GameData).
// The whole game state is plain JSON (no classes, Maps, functions or Dates) so it can be saved as is.
// Money is in euros (numbers, rounded only for display). Days count from 1 January 2000 (day 0, a Saturday).

import type { HostState, InfraState } from './infraTypes';
import type { CrisesState } from './crisisTypes';
import type { AmbitionState, CareerState } from './ambitionTypes';
import type { WealthState } from './wealthTypes';
import type { Brand, DecorState } from './identityTypes';

export type Id = string;

export type Skill = 'dev' | 'design' | 'sales' | 'management';
export const SKILLS: Skill[] = ['dev', 'design', 'sales', 'management'];
export type SkillMap = Record<Skill, number>;

export type Role = 'founder' | 'developer' | 'designer' | 'sales' | 'marketing' | 'support' | 'manager'
  /** product manager (product board): runs the board of a few products on autopilot */
  | 'product'
  /** infra: system administrator, keeps the machines running (maintenance, repairs, upgrades, server incidents) */
  | 'sysadmin';
export type Seniority = 'junior' | 'confirmed' | 'senior';
export type Difficulty = 'normal' | 'hard';

/** Appearance of a 3D figurine (see src/scene). Colours are CSS hex strings. */
export interface Look {
  skin: string;
  hair: string;
  hairKind: 'short' | 'long' | 'beard' | 'bun';
  outfit: 'hoodie' | 'tee' | 'shirt';
  top: string;
  pants: string;
  shoes: string;
  glasses?: boolean;
}

/** In-game time. hour runs from 8 to 20 (the day shown on screen); work happens 9-18 on weekdays. */
export interface Clock {
  day: number;
  hour: number;
}

// ——— team ———

export type Task =
  | { kind: 'feature'; productId: Id; featureId: Id }
  | { kind: 'bugs'; productId: Id }
  | { kind: 'debt'; productId: Id }
  | { kind: 'support'; productId: Id }
  | { kind: 'sales' }
  | { kind: 'recruiting' }
  | { kind: 'training'; techId: Id }
  | { kind: 'rest' }
  /** products system (board): works on the product board, taking the cards in priority order */
  | { kind: 'board'; productId: Id }
  /** products system (board): one card of the board (improvement, bug fixing, refactoring, performance) */
  | { kind: 'card'; productId: Id; cardId: Id }
  /** products system (board): a product manager runs the boards of the products they lead */
  | { kind: 'pm' }
  /** products system (campaigns): prepares and steers the marketing campaigns of a product */
  | { kind: 'marketing'; productId: Id }
  /** team system (roles): the founder leads the company (investors, partners, press, senior hires); founder only */
  | { kind: 'lead' }
  /** infra: installs, repairs, upgrades and maintains the machines, moves the products between hosts */
  | { kind: 'infra' }
  /** identity system (brand.ts): a designer redesigns the identity of a product (target: Product id) or of the company ('company') */
  | { kind: 'brand'; target: Id };

export interface Person {
  id: Id;
  name: string;
  role: Role;
  seniority: Seniority;
  founder: boolean;
  look: Look;
  /** 0..10 */
  skills: SkillMap;
  /** tech id -> mastery 0..10 */
  tech: Record<Id, number>;
  traits: Id[];
  /** monthly cost to the company, € (for the founder: the salary he pays himself, 0 at start) */
  salary: number;
  /** 0..100 */
  energy: number;
  /** 0..100 */
  morale: number;
  task: Task | null;
  /** desk index in the office, -1 when no desk */
  desk: number;
  hiredDay: number;
  /** training in progress: points gained so far toward the next level, per tech */
  training?: Record<Id, number>;
  /** added by the team system (roles): what the person did in the running month (see systems/team/output.ts) */
  output?: PersonOutput;
  /** added by the team system (roles): what the person did in the last closed month */
  lastOutput?: PersonOutput;
  /** added by the team system (organisation, org.ts): leads a team of their own (absent: only the hired managers do) */
  lead?: boolean;
  /** added by the team system (organisation): Person id of the lead they report to (the founder's id for the founder);
   *  absent = not placed yet, the team system places them (older saves, new hires) */
  reportsTo?: Id;
  /** added by the team system (titles.ts): job title chosen by the player (« CTO », « Head of Design », free text);
   *  absent = the role. A domain title (CTO, CPO, CMO, directeur commercial) is the head of that domain (heads.ts),
   *  read from s.org.heads: the title only counts while the person heads it */
  title?: string;
  /** added by the team system (org.ts): the named team the person belongs to (Team.id in org.teams; a lead belongs to
   *  the team they lead). Absent = no named team */
  teamId?: Id;
  /** added by the team system (titles.ts): the raise asked after a prestigious title, until answered */
  raiseAsk?: { salary: number; day: number };
}

/** what keys a person's output counts: features delivered, cards done, bugs fixed, incidents solved, tickets answered,
 *  users brought by campaigns, campaigns run, deals signed and their monthly value, people managed, design points */
export type OutputKey =
  | 'features' | 'cards' | 'bugs' | 'incidents' | 'tickets' | 'campaignUsers' | 'campaigns' | 'deals' | 'dealValue'
  | 'managed' | 'designed' | 'devPts' | 'designPts' | 'reputation'
  /** organisation: skill points gained thanks to their lead (coaching), decisions taken as head of a domain */
  | 'coached' | 'decisions';

export interface PersonOutput {
  /** month index (0 = January 2000) */
  month: number;
  v: Partial<Record<OutputKey, number>>;
}

export interface Candidate {
  id: Id;
  name: string;
  role: Role;
  seniority: Seniority;
  look: Look;
  /** true values, hidden from the player until the interview */
  skills: SkillMap;
  /** what the player sees: rough estimate before the interview, true values after */
  shown: SkillMap;
  tech: Record<Id, number>;
  traits: Id[];
  /** salary asked, € per month */
  ask: number;
  /** first day the candidate can start */
  availableDay: number;
  /** the candidate drops out after this day */
  expiresDay: number;
  jobId: Id | null;
  interviewed: boolean;
  /** day of the planned interview (the candidate then stands in the office), null if none */
  interviewDay: number | null;
}

export interface JobPost {
  id: Id;
  role: Role;
  seniority: Seniority;
  techId: Id | null;
  /** maximum monthly salary offered */
  salaryMax: number;
  /** JobChannelDef id */
  channel: Id;
  createdDay: number;
  endsDay: number;
  /** recruiting work put into this post by people on the `recruiting` task, points (team system) */
  effort?: number;
  /** candidates the channel brings without extra effort, drawn when the post is created (team system) */
  planned?: number;
  /** candidates generated so far for this post (team system) */
  received?: number;
  /** added by the team system (org.ts): the named team the hire joins (Team.id), on its product's board when it has one */
  teamId?: Id;
}

// ——— products and market ———

export type TechCategory = 'lang' | 'db' | 'hosting';

export interface FeatureState {
  /** FeatureDef id */
  id: Id;
  status: 'planned' | 'building' | 'live';
  mode: 'careful' | 'fast';
  /** work points needed per skill */
  total: Partial<SkillMap>;
  /** work points done per skill */
  done: Partial<SkillMap>;
  /** added by the products system (board): level of the live feature, 1 to 5, raised by improvements (absent = 1) */
  level?: number;
  /** added by the products system (roles): design points done by designers (a feature designed by a designer is more attractive) */
  byDesigner?: number;
  /** added by the products system (living features, featureLife.ts): usage and satisfaction of a live feature; absent in
   *  older saves (filled the next day) */
  life?: FeatureLife;
}

/** how a live feature lives (products system, featureLife.ts) */
export interface FeatureLife {
  /** 0..1, share of the users who use it (smoothed day by day) */
  use: number;
  /** 0..100, how happy its users are with it (smoothed day by day) */
  sat: number;
  /** 0..100, the satisfaction a plain feature would have in this product (its deviation feeds the product's satisfaction) */
  base: number;
  /** day it went live on a live product (adoption ramps up), absent when it was there at launch or in an older save */
  liveDay?: number;
  /** day it was last rebuilt from scratch (its debt starts again from zero) */
  rebuiltDay?: number;
}

// ——— product board (products system, see systems/products/board.ts) ———

export type CardKind = 'feature' | 'improve' | 'bugs' | 'debt' | 'perf'
  /** roles: visual redesign and ergonomics (design work), raises conversion and quality */
  | 'design';
export type IdeaSource = 'users' | 'reports' | 'competitor' | 'team' | 'player';
/** what a product manager on autopilot aims for */
export type Heading = 'growth' | 'revenue' | 'quality' | 'debt';

/** a card of the « À faire » / « En cours » columns; the order of ProductBoard.cards is the priority */
export interface BoardCard {
  id: Id;
  kind: CardKind;
  /** feature and improve cards: FeatureDef id (a feature card's progress lives in its FeatureState) */
  featureId?: Id;
  /** improve: level the feature reaches when done (2 to 5); perf: performance level reached (1 to 3) */
  level?: number;
  /** improve and perf cards (feature cards use FeatureState.mode) */
  mode?: 'careful' | 'fast';
  /** improve, bugs, debt and perf cards: work points per skill */
  total?: Partial<SkillMap>;
  done?: Partial<SkillMap>;
  /** bugs: bugs to fix; debt: debt points to pay back */
  amount?: number;
  /** users asking for it (from an idea) */
  demand?: number;
  source?: IdeaSource;
  /** who put it on the list: the product manager's cards may be reordered on autopilot, the player's stay first */
  by: 'player' | 'pm';
  addedDay: number;
  /** living features: an `improve` card that rebuilds the feature at its level instead of raising it (satisfaction
   *  up, its debt back to zero) */
  rework?: boolean;
  /** pace (pace.ts): a competitor prepares the same feature and ships it around race.day; ship first to win its users */
  race?: Race;
}

/** a race against a competitor for a feature (products system, pace.ts) */
export interface Race {
  /** competitor's name */
  rival: string;
  /** day the competitor ships its version */
  day: number;
}

/** a card of the « Idées » column: nothing is planned until it moves to « À faire » */
export interface BoardIdea {
  id: Id;
  kind: CardKind;
  featureId?: Id;
  level?: number;
  source: IdeaSource;
  /** users: segment asking for it */
  segment?: Id;
  /** competitor: name of the competitor that has it */
  competitor?: string;
  /** users asking for it (or reporting the bugs) */
  demand: number;
  day: number;
  /** work kept when a started card goes back to the ideas */
  done?: Partial<SkillMap>;
  mode?: 'careful' | 'fast';
  /** pace (pace.ts): the competitor this idea was seen at ships it around this day */
  race?: Race;
}

export interface ProductBoard {
  cards: BoardCard[];
  ideas: BoardIdea[];
  /** last finished cards other than new features (improvements, fixes, refactoring, performance), newest first */
  done: { kind: CardKind; featureId?: Id; level?: number; amount?: number; day: number; /** living features: a rebuild */ rework?: boolean }[];
  /** product manager (Person id) leading the board, null when the player does it */
  managerId: Id | null;
  /** autopilot: the product manager sorts the ideas and keeps « À faire » full */
  auto: boolean;
  heading: Heading;
  /** product manager's last decisions, newest first (shown on the board) */
  decisions: { day: number; text: string }[];
  /** decisions not yet written to the journal (one entry a week) */
  pending?: string[];
  /** memory of the last notices and passes (key -> day) */
  marks?: Record<string, number>;
}

export interface ProductMonth {
  month: number;
  users: number;
  revenue: number;
  quality: number;
}

export interface Product {
  id: Id;
  name: string;
  /** ProductTypeDef id */
  typeId: Id;
  stage: 'building' | 'live' | 'closed';
  createdDay: number;
  launchDay: number | null;
  stack: Record<TechCategory, Id>;
  features: FeatureState[];
  /** 0..100 */
  quality: number;
  bugs: number;
  /** technical debt 0..100 */
  debt: number;
  users: number;
  /** RevenueModelDef id */
  revenueModel: Id;
  /** meaning depends on the revenue model (price of an option, subscription, commission %...) */
  price: number;
  /** marketing budget, € per month */
  marketing: number;
  servers: number;
  /** demand / capacity of the infrastructure (above 1 = outages) */
  load: number;
  /** revenue earned since the start of the running month */
  monthRevenue: number;
  history: ProductMonth[];
  /** added by the products system: support work stock (points, decays every day; see supportCoverage) */
  support?: number;
  /** added by the products system: hours of outage so far today (reset at 20 h) */
  outageHours?: number;
  /** added by the products system: share of the last day spent down, 0..1 */
  downtime?: number;
  /** added by the products system: net users gained on the last day (negative when shrinking) */
  gain?: number;
  /** added by the products system: memory of the alerts already sent (key -> day or level) */
  alerts?: Record<string, number>;
  /** added by the products system (board): ideas, priorities, product manager; absent in older saves */
  board?: ProductBoard;
  /** added by the products system (board): performance work done, 0 to 3 (each level adds server capacity) */
  perf?: number;
  /** added by the products system (inventions): features invented for this product, research projects included
   *  (their FeatureState uses the same id); absent in older saves */
  inventions?: InventedFeature[];
  /** added by the products system (ops): the work success brings (support tickets, incidents), satisfaction and
   *  notoriety; absent in older saves (see systems/products/ops.ts) */
  ops?: ProductOps;
  /** added by the products system (campaigns): marketing campaigns, newest first */
  campaigns?: Campaign[];
  /** added by the products system (deals): prospects being worked and contracts signed, newest first */
  deals?: Deal[];
  /** added by the products system (board): visual redesign level 0 to 3 (designers), raises conversion */
  redesign?: number;
  /** added by the infra system: where the product runs (InfraSite id or 'cloud'); absent = its hosting offer (servers) */
  host?: Id;
  /** added by the infra system: load and reliability on that host, refreshed every hour */
  hostState?: HostState;
  /** added by the monetization system: ad formats, sales of the slots, subscription tiers, sellers' options; absent = defaults */
  money?: MonetizationState;
  /** added by the ecosystem system (platform bricks only): the player's products it is plugged into */
  platform?: PlatformState;
  /** added by the identity system (brand.ts): logo, brand colour, quality of the identity; absent = generated from the name */
  brand?: Brand;
  /** added by the products system (portfolio.ts): the player's course for this product in the portfolio (invest,
   *  keep, harvest), read by the heads and by « Répartir l'équipe »; absent = keep */
  stance?: Stance;
  /** added by the products system (resale.ts): the product is up for sale, with the buyers' offers; absent = never put
   *  up for sale */
  sale?: ProductSale;
  /** added by the products system (resale.ts): the product was sold, to whom, for how much and when */
  sold?: { buyer: string; price: number; day: number };
}

/** who buys a product: a competitor of its market, a giant of the tech, a fund */
export type ProductBuyerKind = 'rival' | 'giant' | 'fund';

/** an offer for one product (resale.ts) */
export interface ProductOffer {
  id: Id;
  buyer: string;
  kind: ProductBuyerKind;
  /** Competitor id (rival), RivalDef id (giant), FundDef id (fund) */
  buyerId: Id;
  price: number;
  day: number;
  /** the offer holds until this day included */
  expiresDay: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
}

/** a product put up for sale (resale.ts): buyers come within weeks, each offer is open for a while */
export interface ProductSale {
  startDay: number;
  /** days the buyers still to come will make their offer */
  arrivals: number[];
  /** offers made so far, newest first */
  offers: ProductOffer[];
}

/** a product's course in the portfolio: invest in it, keep it running, or harvest it (portfolio.ts) */
export type Stance = 'grow' | 'steady' | 'harvest';

/** a platform brick's own state (systems/platforms) */
export interface PlatformState {
  /** Product ids of the player's products served by this brick */
  links: Id[];
}

/** what the users of a live product ask of the team, and how they feel (products system, ops.ts) */
export interface ProductOps {
  /** support requests waiting for an answer */
  tickets: number;
  /** server incidents open: dev points left on each */
  incidents: number[];
  /** 0..100: how happy the users are (support waits, outages, quality) */
  satisfaction: number;
  /** 0..100: notoriety (campaigns, press, the founder), fades slowly; raises the organic growth */
  awareness: number;
  /** smoothed daily arrivals: support tickets, bugs reported */
  ticketsIn: number;
  bugsIn: number;
  /** incidents opened over about the last 30 days (fading count) */
  incidentsRecent: number;
  /** running month: tickets answered, tickets abandoned, users who left because of it, incidents, bugs reported;
   *  outage: users lost or missed because the product was down (added by the delegation work, absent in older saves) */
  month?: { answered: number; abandoned: number; lostUsers: number; incidents: number; bugsIn: number; outage?: number };
  /** added by the products system: users lost (extra departures) or missed (sign-ups that failed) because the product
   *  was down, since its launch; absent in older saves */
  outageLost?: number;
}

/** a marketing campaign: prepared by marketing work, then run for some days with a budget (campaigns.ts) */
export interface Campaign {
  id: Id;
  /** CampaignChannelDef id */
  channel: Id;
  /** total budget, € */
  budget: number;
  days: number;
  status: 'prep' | 'running' | 'done' | 'stopped';
  /** marketing work points needed to prepare it, and done */
  prep: number;
  prepDone: number;
  createdDay: number;
  startDay: number | null;
  endDay?: number;
  /** € spent, users won, notoriety added so far */
  spent: number;
  users: number;
  awareness: number;
  /** steering work done today (marketing points) */
  steer?: number;
  /** average steering quality 0..1 over the running days */
  craft?: number;
  /** running days counted in craft */
  runDays?: number;
  /** Person id of who prepared or steered it last (credited with its users) */
  by?: Id;
}

/** how a product earns its money beyond the price (systems/monetization): ad formats and who sells them, subscription
 *  tiers, sellers' options. Absent (older saves, new products) = the defaults, which earn what the price alone earned. */
export interface MonetizationState {
  /** ads: AdFormatDef ids switched on (absent = banners only) */
  formats?: Id[];
  /** ads: who sells the ad slots: an outside network, the company's own sales team, or the player's own ad-tech */
  sales?: 'network' | 'house' | 'own';
  /** ads: contextual (default) or behavioural targeting (needs data, consent after the GDPR) */
  targeting?: 'contextual' | 'behavioral';
  /** subscription: what the free tier allows */
  freeTier?: 'generous' | 'standard' | 'strict';
  /** subscription: price of the pro tier, € per month (0 or absent = no pro tier) */
  pro?: number;
  /** subscription: free trial, days (0 = none) */
  trialDays?: number;
  /** subscription: discount of the yearly plan, 0..0.3 (0 = monthly only) */
  annual?: number;
  /** commission: SellerOptionDef ids sold to the sellers */
  options?: Id[];
  /** commission: a fixed fee per listing on top of the commission */
  listingFee?: boolean;
  /** cached each day by the monetization system: satisfaction points the monetization costs (0 or negative) */
  mood?: number;
}

/** a business deal of the sales pipeline (deals.ts) */
export interface Deal {
  id: Id;
  /** advertiser (ads), partner, business client, key account */
  kind: 'advertiser' | 'partner' | 'business' | 'key';
  name: string;
  /** € per month once signed */
  value: number;
  /** sales work points to close it, and done */
  work: number;
  done: number;
  status: 'lead' | 'won' | 'lost' | 'ended';
  day: number;
  /** a lead nobody works on goes away after this day */
  expiresDay: number;
  /** signed: the contract runs until this day */
  endDay?: number;
  /** partners: users brought when signed */
  users?: number;
  /** Person id of who worked on it last */
  by?: Id;
  /** added by the ecosystem system: business client of a platform brick that is a competitor of the player (Competitor id) */
  client?: Id;
  /** added by the ecosystem system: users of the business client, billed per 1 000 every month (usage pricing) */
  volume?: number;
  /** added by the ecosystem system: day the player cut the client's access */
  cutDay?: number;
}

export interface Competitor {
  id: Id;
  name: string;
  typeId: Id;
  color: string;
  users: number;
  /** 0..100 */
  quality: number;
  /** 0..1, 0.5 = market price */
  priceLevel: number;
  /** € per month */
  marketing: number;
  cash: number;
  techId: Id;
  foundedDay: number;
  alive: boolean;
  /** last notable move, shown to the player */
  lastMove: string | null;
  /** added by the market system: day of the last notable move */
  lastMoveDay?: number;
  /** added by the market system: users at the previous month start (to see who is growing) */
  prevUsers?: number;
  /** added by the products system (resale.ts): the company that bought it from the player (absent: independent) */
  owner?: string;
}

// ——— money ———

/** One month of accounts. Keys: revenue (positive) and costs (positive amounts): salaries, rent, servers,
 *  marketing, recruiting, training, interest, other; cash movements outside the P&L: equity, loanIn, loanRepay. */
export interface Ledger {
  /** months since January 2000 (0 = January 2000) */
  month: number;
  lines: Record<string, number>;
}

export interface Loan {
  id: Id;
  lender: string;
  principal: number;
  remaining: number;
  /** annual rate, 0.07 = 7 % */
  rate: number;
  monthly: number;
  startDay: number;
  months: number;
}

export interface Shareholder {
  id: Id;
  name: string;
  kind: 'founder' | 'angel' | 'fund' | 'employees' | 'public';
  shares: number;
}

export interface FundingOffer {
  id: Id;
  investor: string;
  kind: 'loan' | 'angel';
  amount: number;
  /** equity offers: valuation before the money */
  preMoney: number | null;
  /** loans */
  rate: number | null;
  months: number | null;
  conditions: string[];
  expiresDay: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
}

/** A funding request being examined by a bank or investors; becomes an offer (or a refusal) on readyDay. */
export interface FundingRequest {
  id: Id;
  kind: 'loan' | 'angel';
  amount: number;
  preMoney: number | null;
  startedDay: number;
  readyDay: number;
  /** loans: duration asked, months (finance system) */
  months?: number;
}

export interface Company {
  name: string;
  foundedDay: number;
  cash: number;
  /** OfficeDef id */
  office: Id;
  capTable: Shareholder[];
  loans: Loan[];
  offers: FundingOffer[];
  requests: FundingRequest[];
  /** closed months, oldest first */
  months: Ledger[];
  /** the running month */
  current: Ledger;
  /** post-money of the last round, null before any */
  lastPostMoney: number | null;
  /** consecutive month closes with negative cash */
  negativeMonths: number;
  /** added by the identity system (brand.ts): the company's logo; absent = generated from the name */
  brand?: Brand;
}

export interface Founder {
  personId: Id;
  name: string;
  /** personal money, € */
  cash: number;
  /** 0..100 */
  reputation: number;
  /** companies liquidated so far (normal difficulty) */
  bankruptcies: number;
}

// ——— world, messages ———

export type Tab = 'bureau' | 'produits' | 'equipe' | 'finances' | 'marche' | 'moi' | 'actus' | 'plus'
  /** added by the ambition system: stage, objectives, ranking of the fortunes */
  | 'ambitions';

export interface UiTarget {
  tab: Tab;
  id?: Id;
}

export interface NewsItem {
  id: Id;
  day: number;
  title: string;
  body: string;
  /** what it changes in the game, in one sentence */
  effect?: string;
  tag: 'tech' | 'market' | 'economy' | 'competitor' | 'company';
}

export interface Notice {
  id: Id;
  day: number;
  hour: number;
  text: string;
  kind: 'team' | 'product' | 'money' | 'world';
  read: boolean;
  target?: UiTarget;
  /** added by the messages system (systems/messages): 'act' asks for a decision or an action (« À faire »), 'info' is
   *  worth knowing (the feed); absent in older saves (= info) */
  level?: 'act' | 'info';
  /** messages system: notices of the same key within a period are merged into one (see NoticeOpts) */
  key?: string;
  /** messages system: day the merging period of this notice started */
  since?: number;
  /** messages system: how many events this notice stands for (merged ones), absent = 1 */
  count?: number;
  /** messages system: extra lines under the text (the month's summary) */
  lines?: string[];
}

/** how a notice is sent (ctx.notify): its level, and how repeats are merged or folded into the month's summary */
export interface NoticeOpts {
  /** 'act': asks for a decision or an action; default 'info' */
  level?: 'act' | 'info';
  /** a notice with the same key less than `every` days old is updated instead of a new one */
  key?: string;
  /** length of the merging period, days (default 30) */
  every?: number;
  /** text of the merged notice once it stands for n ≥ 2 events (default: the latest text) */
  many?: (n: number) => string;
  /** not shown as a notice: counted in the month's summary under this fact (see systems/messages FACTS) */
  fact?: string;
}

export interface Choice {
  id: Id;
  label: string;
  /** announced consequences */
  detail: string;
}

/** A decision that pauses the game until the player picks a choice. */
export interface PendingEvent {
  id: Id;
  /** EventDef id */
  defId: Id;
  day: number;
  title: string;
  body: string;
  choices: Choice[];
  data?: Record<string, string | number>;
}

export interface LogEntry {
  day: number;
  text: string;
  kind: 'team' | 'product' | 'money' | 'world' | 'milestone';
}

export interface MonthSnapshot {
  month: number;
  cash: number;
  fortune: number;
  users: number;
  revenue: number;
  costs: number;
  headcount: number;
}

export interface GameState {
  version: 1;
  seed: number;
  /** state of the seeded random generator */
  rng: number;
  /** counter used to make ids */
  seq: number;
  difficulty: Difficulty;
  /** CountryDef id */
  country: Id;
  region: Id;
  clock: Clock;
  /** sold: the founder sold his company (or his board did) and chooses what comes next, a new company or retirement */
  status: 'playing' | 'bankrupt' | 'sold' | 'over';
  founder: Founder;
  company: Company;
  people: Person[];
  candidates: Candidate[];
  jobs: JobPost[];
  products: Product[];
  competitors: Competitor[];
  /** per-game variation of each technology's life cycle (so knowing history is not enough) */
  techs: Record<Id, { shift: number; scale: number }>;
  news: NewsItem[];
  notices: Notice[];
  log: LogEntry[];
  event: PendingEvent | null;
  /** EventDef id -> last day it fired */
  fired: Record<Id, number>;
  history: MonthSnapshot[];
  settings: { autoPause: boolean };
  /** added by the products system: stock of sales (prospecting) work points, spent day by day on the live products */
  salesPush?: number;
  /** added by the products system (inventions): where each breakthrough innovation stands in this game; absent in older saves */
  lab?: InnovationLab;
  /** added by the team system (roles): what each role brought in the last closed month (one line per role) */
  teamReport?: TeamReport;
  /** added by the infra system: sites, machines, moves; absent in older saves (every product on its hosting offer) */
  infra?: InfraState;
  /** added by the ecosystem system: regulators' inquiries and memory of the notices; absent in older saves */
  ecosystem?: EcosystemState;
  /** added by the ambition system: growth stage, objectives, funds' board, stock market, buyouts, subsidiaries, foreign
   *  markets, end of the career; absent in older saves (created the next day, see systems/ambition) */
  ambition?: AmbitionState;
  /** added by the crises system: crises open and past, their lasting effects; absent in older saves */
  crises?: CrisesState;
  /** added by the team system (organisation, org.ts): heads of domain, their decisions, the founder's load alerts;
   *  absent in older saves */
  org?: OrgState;
  /** added by the wealth system: the founder's way of life, investments, stakes, current account, gifts; absent in older saves */
  wealth?: WealthState;
  /** added by the identity system (decor.ts): furniture and colours of the office; absent = the office as delivered */
  decor?: DecorState;
  /** added by the messages system: facts of the running month folded into its summary instead of notices; absent in
   *  older saves */
  digest?: Digest;
  /** added by the ambition system (exits.ts): the companies the founder sold and the non-compete clauses that follow;
   *  absent in older saves (no company sold yet) */
  career?: CareerState;
}

/** facts of the running month, for its summary (systems/messages) */
export interface Digest {
  /** month index (monthIndex) these facts belong to */
  month: number;
  /** fact key -> how many times, and the text of the latest one */
  facts: Record<string, { n: number; last: string }>;
  /** headcount and users at the start of the month (for the changes in the summary) */
  team?: number;
  users?: number;
}

/** the domains a head can run in the player's place (team system, heads.ts) */
export type Domain = 'tech' | 'product' | 'marketing' | 'sales';

/** organisation of the company (team system): who decides in each domain, what they decided lately */
export interface OrgState {
  /** Domain -> Person id of its head (absent: the founder decides) */
  heads: Partial<Record<Domain, Id>>;
  /** monthly envelope the marketing head may spend on campaigns, € (absent: a default for the era and country) */
  marketingBudget?: number;
  /** heads' last decisions, newest first */
  decisions: { day: number; domain: Domain; text: string }[];
  /** memory of notices (key -> day or level) */
  marks: Record<string, number>;
  /** added by the team system (org.ts): the named teams (absent in older saves) */
  teams?: Team[];
  /** the teams are the org chart (the older leads and their people were made into teams) */
  folders?: boolean;
}

/** a named team (org.ts): its lead (a team lead of the org chart, its people report to them) and, for a team dedicated
 *  to a product, that product: its members work on its board by default and its hires go there. Members carry
 *  Person.teamId. The team is the unit the work is shared by between products */
export interface Team {
  id: Id;
  name: string;
  /** Person id of the lead, null while it has none */
  lead: Id | null;
  /** the product it is dedicated to */
  productId?: Id;
  /** the team it sits in (absent: a top team, its lead reports to the founder) */
  parent?: Id;
}

/** ecosystem of platform bricks (systems/platforms) */
export interface EcosystemState {
  /** competition inquiries opened after the player cut a competitor's access */
  inquiries: Inquiry[];
  /** memory of the last notices and cuts (key -> day) */
  marks: Record<string, number>;
}

export interface Inquiry {
  id: Id;
  /** brick (Product id) and the deal of the client whose access was cut */
  brickId: Id;
  dealId: Id;
  client: string;
  day: number;
  /** the regulator decides on this day */
  endDay: number;
  status: 'open' | 'dropped' | 'fined';
  fine?: number;
}

export interface TeamReport {
  month: number;
  lines: { role: Role; people: number; text: string }[];
}

// ——— static content (src/engine/data) ———

/** Piecewise-linear curve: [year, value] points, years may be fractional (2000.5 = early July 2000). */
export type Curve = [number, number][];

export interface TechDef {
  id: Id;
  name: string;
  category: TechCategory;
  /** popularity 0..1 by year: shapes the life cycle (emerging, trendy, dominant, declining, obsolete) */
  curve: Curve;
  /** how much the curve may move from one game to another (0 = fixed by history) */
  uncertainty: number;
  /** development speed multiplier (1 = reference) */
  devSpeed: number;
  /** users one server (or one plan for hosted offers) handles, in thousands */
  capacity: number;
  /** one-off cost of a server / setup, € */
  setupCost: number;
  /** monthly cost per server or plan, € */
  monthlyCost: number;
  blurb: string;
}

export interface SegmentDef {
  id: Id;
  name: string;
  /** share of the product type's potential users */
  share: number;
  /** sensitivity 0..1 to price, quality and features */
  wants: { price: number; quality: number; features: number };
}

export interface FeatureDef {
  id: Id;
  name: string;
  /** work points per skill (1 point = 1 hour of a skill-5 person) */
  work: Partial<SkillMap>;
  /** value 0..10 for each segment id */
  value: Record<Id, number>;
  requires?: Id[];
  /** part of the minimum to launch the product */
  core?: boolean;
  fromYear?: number;
  blurb: string;
  /** optional (features catalogue): from this year on, the feature can no longer be added (its era is over) */
  toYear?: number;
  /** optional (features catalogue): family used to sort long lists in the interface (absent = essential) */
  group?: FeatureGroup;
  /** optional (features catalogue): extra audience the live feature opens, share of new users won (0.1 = +10 %),
   *  e.g. a new language opens new markets */
  audience?: number;
  /** optional (features catalogue): set on the features merged from the common catalogue (data/features-common.ts) */
  common?: boolean;
}

/** families of features (data/features-common.ts): essentials, growth, revenue, technical */
export type FeatureGroup = 'essential' | 'growth' | 'revenue' | 'tech';

export interface RevenueModelDef {
  id: Id;
  name: string;
  blurb: string;
  /** label of the price setting, e.g. « Prix de l'option » */
  priceLabel: string;
  priceUnit: string;
  defaultPrice: number;
  minPrice: number;
  maxPrice: number;
  /** revenue per user per month at the default price in 2000, € */
  arpu: number;
}

export interface CompetitorSeed {
  name: string;
  color: string;
  /** users at the start of the game */
  users: number;
  quality: number;
  priceLevel: number;
  marketing: number;
  cash: number;
  techId: Id;
  /** year it appears (default: present at start) */
  fromYear?: number;
}

export interface ProductTypeDef {
  id: Id;
  name: string;
  blurb: string;
  fromYear: number;
  /** share of internet users who could use this kind of product, by year */
  reach: Curve;
  segments: SegmentDef[];
  features: FeatureDef[];
  revenueModels: Id[];
  competitors: CompetitorSeed[];
  /** optional: ProductCategoryDef id, groups the types in the creation screen and the market panel */
  category?: Id;
  /** optional: year from which no new product of this type can be started (the market fades; live products go on) */
  toYear?: number;
}

/** A family of product types (commerce, media, games...), shown to group the catalogue. */
export interface ProductCategoryDef {
  id: Id;
  name: string;
}

export interface RegionDef {
  id: Id;
  name: string;
  /** multiplier on salaries and rents (1 = national average) */
  costIndex: number;
  /** 0..1, how easy it is to meet investors */
  investors: number;
}

export interface CountryDef {
  id: Id;
  name: string;
  code: string;
  /** founder's savings at the start, € */
  savings: number;
  /** multiplier on salaries (France = 1) */
  salaryIndex: number;
  /** multiplier on rents (France = 1) */
  rentIndex: number;
  /** internet users in the country, millions, by year */
  internetUsers: Curve;
  regions: RegionDef[];
  /** optional (content agent): names typical of the country, used instead of GameData.names when present */
  names?: { first: string[]; last: string[] };
  /** optional: continent, used to group countries (start screen, rankings) */
  continent?: 'Europe' | 'Afrique' | 'Amériques' | 'Asie' | 'Océanie' | 'Moyen-Orient';
  /** optional: what a user is worth compared with France (1), applied to the revenue per user */
  arpuIndex?: number;
}

export interface OfficeDef {
  id: Id;
  name: string;
  desks: number;
  /** € per month in France in 2000 */
  rent: number;
  /** one-off moving cost, € */
  moveCost: number;
  /** morale bonus per day spent there (can be negative) */
  comfort: number;
  blurb: string;
}

export interface RoleDef {
  id: Role;
  name: string;
  mainSkill: Skill;
  /** monthly employer cost in France in 2000, € */
  salary: Record<Seniority, number>;
}

export interface TraitDef {
  id: Id;
  name: string;
  blurb: string;
  /** multipliers / offsets read by the team system */
  effects: Partial<Record<'output' | 'energyDrain' | 'morale' | 'learning' | 'bugs' | 'salaryAsk', number>>;
}

export interface JobChannelDef {
  id: Id;
  name: string;
  blurb: string;
  cost: number;
  /** days before the first candidates */
  days: number;
  candidates: [number, number];
  /** quality bias of candidates (-1..1) */
  quality: number;
}

export interface InvestorDef {
  id: Id;
  name: string;
  kind: 'bank' | 'angel' | 'fund';
  /** € range they deal in */
  ticket: [number, number];
  blurb: string;
  /** optional (content agent): CountryDef id where it operates; absent = everywhere */
  country?: Id;
}

export interface GameData {
  techs: TechDef[];
  productTypes: ProductTypeDef[];
  revenueModels: RevenueModelDef[];
  countries: CountryDef[];
  offices: OfficeDef[];
  roles: RoleDef[];
  traits: TraitDef[];
  jobChannels: JobChannelDef[];
  investors: InvestorDef[];
  names: { first: string[]; last: string[] };
  /** optional: categories of product types, in display order (ProductTypeDef.category) */
  productCategories?: ProductCategoryDef[];
  /** optional (inventions): breakthrough innovations of history, see data/innovations.ts */
  innovations?: InnovationDef[];
  /** optional (inventions): technologies of the world that make innovations possible */
  enablers?: EnablerDef[];
  /** optional (campaigns): marketing channels of each era */
  campaignChannels?: CampaignChannelDef[];
}

/** a marketing channel (directories, press, banners, paid search, social networks...) */
export interface CampaignChannelDef {
  id: Id;
  name: string;
  blurb: string;
  fromYear: number;
  toYear?: number;
  /** cost per user won compared with the era's (1 = the era's cost) */
  cpa: number;
  /** notoriety points added per 1 000 € spent */
  awareness: number;
  /** marketing work points to prepare it */
  prep: number;
  /** budget range, € (2000 prices) */
  budget: [number, number];
  /** usual duration, days */
  days: number;
}

// ——— inventions (products system, see systems/products/invent*.ts and innovations.ts) ———

/** what an invented feature aims at */
export type InventionAngle = 'attract' | 'retain' | 'monetize' | 'segment' | 'reliability';
export type Ambition = 'small' | 'medium' | 'large';
export type InventionOutcome = 'flop' | 'fair' | 'hit';

/** a feature made up by the player or the team for one product. Stored in the game (not in the static content);
 *  its id (« x12 ») is also the id of its FeatureState and of its board card's featureId. */
export interface InventedFeature {
  id: Id;
  name: string;
  angle: InventionAngle;
  ambition: Ambition;
  /** segments aimed at (attract and segment angles; empty = the whole product) */
  segments: Id[];
  /** work points per skill */
  work: Partial<SkillMap>;
  /** random number drawn at conception: with the odds known when the card is done, it gives the outcome */
  roll: number;
  /** outcome, fixed when the feature is done */
  outcome?: InventionOutcome;
  /** true once the users have seen it (the feature is done on a live product, or the product launched) */
  revealed?: boolean;
  /** day it went live (orders the diminishing returns) */
  liveDay?: number;
  /** who had the idea: 'player', or the name of the person (product manager, designer, founder) */
  author: string;
  day: number;
  /** work done so far and skill × work of the people who did it (the craft behind the outcome) */
  craft?: { pts: number; skill: number };
  /** users asking for it when it was planned (helps the outcome) */
  demand?: number;
  /** breakthrough innovation this feature stands for */
  innovationId?: Id;
  /** research project toward an innovation not in the world yet (success or failure when done) */
  research?: boolean;
  /** share of the innovation's effect it brings once live (1 = the inventor's full effect) */
  strength?: number;
}

/** what a breakthrough innovation changes for the product that has it (full strength) */
export interface InnovationEffect {
  /** extra potential users the product reaches (0.5 = +50 %) */
  reach?: number;
  /** extra feature level for every segment (0.2 = a fifth of the market's features more) */
  attract?: number;
  /** revenue per user (0.3 = +30 %) */
  arpu?: number;
  /** churn cut (0.25 = a quarter fewer departures) */
  churn?: number;
  /** server load per user (1.8 = each user needs 80 % more servers) */
  servers?: number;
  /** quality target points */
  quality?: number;
}

/** a breakthrough innovation of history (generic names, no real brand) */
export interface InnovationDef {
  id: Id;
  name: string;
  /** year it arrives in the world without the player (fractional) */
  year: number;
  blurb: string;
  /** compatible product categories and types */
  categories?: Id[];
  types?: Id[];
  /** EnablerDef ids it needs */
  needs?: Id[];
  effect: InnovationEffect;
  /** size of the research at its own time */
  size: Ambition;
  /** product type it opens ahead of its time when the player invents it */
  opens?: Id;
}

/** a technology of the world that makes innovations possible (broadband, smartphones, cloud...) */
export interface EnablerDef {
  id: Id;
  name: string;
  year: number;
  /** TechDef id whose per-game variation moves this year */
  techId?: Id;
}

export interface InnovationState {
  /** world: arrived through the competitors; player: invented by the player */
  by: 'world' | 'player';
  day: number;
  productId?: Id;
  /** player: day the competitors copy it */
  copyDay?: number;
  copied?: boolean;
  patent?: boolean;
}

export interface InnovationLab {
  /** InnovationDef id -> where it stands (absent: not in the world yet) */
  states: Record<Id, InnovationState>;
  /** failed research: tries so far and share of the work kept for the next one */
  tries: Record<Id, { tries: number; kept: number }>;
  /** ProductTypeDef id -> day it opened early for the player */
  unlocked: Record<Id, number>;
}
