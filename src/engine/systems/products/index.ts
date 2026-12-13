// Products: features built by the team's work, quality, bugs, debt, users, revenue, infrastructure.
// Commands in commands.ts, work in work.ts, hourly/daily/monthly life in life.ts, shared rules in rules.ts.
import type { System } from '../../core/ctx';
import type { GameData, GameState } from '../../core/types';
import { productsDay, productsHour, productsMonth } from './life';
import { resaleDay } from './resale';
import { serverMonthlyCost } from './rules';
import { platformEffects } from '../platforms/effects';
import { infraMonthlyCost } from '../infra/rules';

export const productsSystem: System = {
  id: 'products',
  hour: productsHour,
  day(s, ctx) {
    productsDay(s, ctx);
    // resale.ts: buyers of the products up for sale
    resaleDay(s, ctx);
  },
  month: productsMonth,
};

export { handleProductCommand } from './commands';

/** Called by the team system for each hour of work on a product task (feature, bugs, debt, support) or on sales.
 *  points: work points produced this hour per skill (1 point = 1 hour of a skill-5 person in good shape). */
export { applyWork } from './work';

/** monthly cost of every server of every open product (hosting + per-server licences), plus the infrastructure (rents,
 *  electricity, bandwidth, cloud: systems/infra), platform effects applied, € — billed by the finance at the month close */
export function monthlyServerCost(s: GameState, data: GameData): number {
  const offers = s.products.reduce((a, p) => (p.stage === 'closed' || p.host ? a : a + p.servers * serverMonthlyCost(data, p) * platformEffects(s, data, p).serverCost), 0);
  return offers + infraMonthlyCost(s, data);
}

/** monthly marketing budget of the live products, € — billed by the finance at the month close */
export function monthlyMarketing(s: GameState, _data: GameData): number {
  return s.products.reduce((a, p) => (p.stage === 'live' ? a + p.marketing : a), 0);
}

export {
  boardCards,
  boardTaskFor,
  cardBlocked,
  cardMode,
  cardRefusal,
  cardStarted,
  cardTitle,
  cardValue,
  cardWork,
  competentSkills,
  featureLevel,
  HEADING_NAME,
  improveWork,
  LEVEL_VALUE,
  MANAGER_PRODUCTS,
  managerOf,
  managerOnDuty,
  MAX_CARDS,
  MAX_LEVEL,
  MAX_PERF,
  PERF_WORK,
  remainingOf,
  workOf,
} from './board';
export { judgement, workScore } from './pilot';
export { cardEta, boardRates, inDaysText, paceView, pickPace, PACE_NAME, setPace, steerPaces, RACE_LOSS_USERS, RACE_WIN_USERS, type PaceView } from './pace';
export { headCapacity, pilotOf, productHeadFor } from './board';
export { boardIdle, MAX_REDESIGN, REDESIGN_WORK } from './board';

// roles: the work success brings (ops), campaigns, the sales pipeline, the crafts of each role
export {
  addAwareness,
  answerTickets,
  BUGS_PER_K,
  bugRate,
  ensureOps,
  hasRole,
  incidentChance,
  INCIDENT_WORK,
  openIncidents,
  queues,
  satisfactionTarget,
  ticketRate,
  TICKETS_PER_POINT,
  waitDays,
  workIncident,
  type QueueView,
} from './ops';
export {
  activeCampaigns,
  CAMPAIGN_DAYS,
  campaignForecast,
  campaignRefusal,
  channelBudget,
  channelCpa,
  channelsOf,
  MAX_ACTIVE,
  openChannels,
  STEER_PTS,
} from './campaigns';
export { contractRevenue, DEAL_KINDS, dealsOutlook, KEY_USERS, leadChance, openLeads, pipelineValue } from './deals';
export { craftMul, CRAFTS, debtMul, signChance, type Craft } from './crafts';
export { designShare, DESIGN_QUALITY, isPolished, REDESIGN_CONVERSION } from './rules';

export {
  capacity,
  perfFactor,
  PERF_CAPACITY,
  featureOptions,
  featureProgress,
  missingCore,
  monthlyRevenueRate,
  qualityTarget,
  revenuePerUser,
  serverMonthlyCost,
  serverSetupCost,
  supportCoverage,
  taskIsOpen,
  usersPerServer,
  type FeatureOption,
} from './rules';

// inventions: features made up by the player or the team, breakthrough innovations and their research
export { featureDef as productFeatureDef } from './rules';
export {
  AMBITIONS,
  ANGLES,
  DECAY,
  inventionEffects,
  inventionLive as isInventionLive,
  inventionOf,
  inventionWork,
  nextReturn,
  OUTCOME_POWER,
  type Odds,
  type ProductEffects,
} from './invent-rules';
export { AMBITION_NAME, ANGLE_NAME, inventionOdds, nameChoices, OUTCOME_NAME, suggestName, teamCraft } from './invent';
export {
  effectLines,
  innovationStatus,
  innovationsFor,
  innovationView,
  isCompatible,
  MAX_ADVANCE,
  PATENT_DAYS,
  PATENT_MONTHS,
  typeUnlocked,
  type InnovationMode,
  type InnovationStatus,
  type InnovationView,
} from './innovations';

// living features: level names, usage, satisfaction, own bugs and debt, server load, rebuild and retire (featureLife.ts)
export {
  featureLoadFactor,
  featureLoadShares,
  featureLoadUnits,
  featureView,
  featureWeights,
  levelName,
  LEVEL_SAT,
  REBUILT_SAT,
  retireOutcome,
  reworkWork,
  type FeatureView,
} from './featureLife';
export { blurred, featureMood, usagePrecision } from './featureSignals';
export { reworkRefusal } from './board';

// portfolio: several products, their course, synergies, markets that run out of customers, sale and merge
export {
  dropTeam,
  handlePortfolioCommand,
  homeProduct,
  MARKET_STAGE_NAME,
  marketingSplit,
  marketView,
  mergeRefusal,
  mergeShare,
  openMarkets,
  portfolioProducts,
  portfolioRow,
  portfolioView,
  productTeam,
  spreadTeam,
  STANCE_NAME,
  STANCE_TEXT,
  stanceOf,
  STANCE_WEIGHT,
  dedicatedTeam,
  type MarketStage,
  type MarketView,
  type PortfolioRow,
} from './portfolio';
// resale: one product sold to a competitor, a giant or a fund
export {
  acceptRefusal,
  blockingCrisis,
  BUYER_KIND_NAME,
  eraMood,
  offerRatio,
  onSale,
  pendingOffers,
  productValue,
  SALE_OFFER_DAYS,
  saleImpact,
  productSaleRefusal,
  type ProductValue,
  type SaleImpact,
} from './resale';
