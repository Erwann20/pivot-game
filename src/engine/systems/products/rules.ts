// Rules of a product read by the simulation, the finance and the interface: infrastructure, revenue, quality.
import type { FeatureDef, FeatureState, GameData, GameState, Id, Product, ProductTypeDef, Task, TechCategory, TechDef } from '../../core/types';
import { clamp, dayToDate, formatMonth, yearOf } from '../../core/util';
import { adsClimate, arpuTrend, BASIC_MARKETING, featureAudience, featureLevels, priceFactorOf, productType, revenueModel, type Actor } from '../market/model';
import { inventedDef, inventionEffects } from './invent-rules';
import { opsCoverage } from './ops';
import { platformEffects } from '../platforms/effects';
import { moneyArpu, moneyEffects } from '../monetization/effects';
import { expansionReach } from '../ambition/expansion';
import { brandConversion } from '../identity/brand';
import { projectArpu } from '../ambition/perks';
import { portfolioChurn } from './portfolio';

/** server capacity added by each performance level done on the product board (+25 % of the base each) */
export const PERF_CAPACITY = 0.25;

/** server capacity multiplier of the performance work done on the board */
export function perfFactor(p: Product): number {
  return 1 + PERF_CAPACITY * (p.perf ?? 0);
}

export const CATEGORIES: TechCategory[] = ['lang', 'db', 'hosting'];
/** capacity of the reference stack (PHP 4 + MySQL), used to scale the hosting capacity by the stack */
const REF_LANG_CAPACITY = 15;
const REF_DB_CAPACITY = 20;
/** loaded servers answer slowly before they break down: 0 up to a load of 0.8, 1 at 1.2 (quality and conversion fall) */
export function slowdown(p: Product): number {
  return p.stage === 'live' ? clamp((p.load - 0.8) / 0.4, 0, 1) : 0;
}
/** quality points and share of the new users lost to a fully slow product */
export const SLOW_QUALITY = 8;
export const SLOW_CONVERSION = 0.25;
/** load above which the player is warned, and below which the warning is re-armed */
export const LOAD_WARN = 0.85;
export const LOAD_REARM = 0.7;

export function findTech(data: GameData, id: Id): TechDef | undefined {
  return data.techs.find((t) => t.id === id);
}

export function typeOf(data: GameData, p: Product): ProductTypeDef | undefined {
  return productType(data, p.typeId);
}

/** a feature of the product's type, or one invented for this product (inventions) */
export function featureDef(data: GameData, p: Product, featureId: Id): FeatureDef | undefined {
  return typeOf(data, p)?.features.find((f) => f.id === featureId) ?? inventedDef(p, featureId);
}

// ——— infrastructure ———

/** how many more users than the reference stack (PHP 4 + MySQL) each machine handles: language, database, performance
 *  work, inventions (also read by the infra system) */
export function stackFactor(data: GameData, p: Product): number {
  const lang = findTech(data, p.stack.lang);
  const db = findTech(data, p.stack.db);
  const stack = Math.sqrt(((lang?.capacity ?? REF_LANG_CAPACITY) / REF_LANG_CAPACITY) * ((db?.capacity ?? REF_DB_CAPACITY) / REF_DB_CAPACITY));
  return stack * perfFactor(p) * inventionEffects(data, p).capacity;
}

/** active users one server (or hosting plan) handles with this product's stack */
export function usersPerServer(data: GameData, p: Product): number {
  const hosting = findTech(data, p.stack.hosting);
  return (hosting?.capacity ?? 0) * 1000 * stackFactor(data, p);
}

/** active users the product's servers handle */
export function capacity(data: GameData, p: Product): number {
  return p.servers * usersPerServer(data, p);
}

/** one-off cost of one more server (hosting setup), € */
export function serverSetupCost(data: GameData, p: Product): number {
  return findTech(data, p.stack.hosting)?.setupCost ?? 0;
}

/** monthly cost of one server: hosting plus per-server licences of the language and the database, € */
export function serverMonthlyCost(data: GameData, p: Product): number {
  return CATEGORIES.reduce((a, c) => a + (findTech(data, p.stack[c])?.monthlyCost ?? 0), 0);
}

/** one-off licence cost of the stack, paid at the product's creation, € */
export function licenceCost(data: GameData, stack: Record<TechCategory, Id>): number {
  return (findTech(data, stack.lang)?.setupCost ?? 0) + (findTech(data, stack.db)?.setupCost ?? 0);
}

export function computeLoad(data: GameData, p: Product): number {
  if (p.stage !== 'live') return 0;
  // on the company's infrastructure (systems/infra): the load of the bottleneck machine role
  if (p.host && p.hostState) return p.hostState.load;
  const cap = capacity(data, p);
  return cap > 0 ? p.users / cap : p.users > 0 ? 9.99 : 0;
}

// ——— revenue ———

/** revenue per user and per month, € (revenue model, price, year, and the advertising market for ads) */
/** what a user is worth in the player's country compared with France */
export function countryArpu(s: GameState, data: GameData): number {
  return data.countries.find((c) => c.id === s.country)?.arpuIndex ?? 1;
}

export function revenuePerUser(s: GameState, data: GameData, p: Product, day = s.clock.day): number {
  const model = revenueModel(data, p.revenueModel);
  if (!model) return 0;
  // monetization settings (ad formats, sales of the slots, tiers, options): 1 with the defaults
  // ambition system: the technology bets won (mobile, AI) add a little for good (ambition/perks.ts)
  return model.arpu * priceFactorOf(model, p.price) * arpuTrend(day) * adsClimate(model.id, day) * countryArpu(s, data) * (1 + inventionEffects(data, p, s.lab).arpu) * moneyArpu(s, data, p) * (1 + projectArpu(s));
}

/** monthly revenue of the signed contracts running on a day, € (sales pipeline, see deals.ts) */
export function contractRevenue(p: Product, day: number): number {
  return (p.deals ?? []).reduce((a, d) => (d.status === 'won' && (d.endDay ?? 0) >= day ? a + d.value : a), 0);
}

/** expected revenue of a month at the current users and price, plus the signed contracts, € */
export function monthlyRevenueRate(s: GameState, data: GameData, p: Product): number {
  if (p.stage !== 'live') return 0;
  return p.users * revenuePerUser(s, data, p) * (1 - (p.downtime ?? 0)) + contractRevenue(p, s.clock.day);
}

export function daysInMonth(day: number): number {
  const d = dayToDate(day);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

// ——— quality ———

/** support coverage 0..1: how fast the users get an answer (older saves without operations: the support work stock) */
export function supportCoverage(p: Product): number {
  if (p.ops) return opsCoverage(p);
  return clamp((p.support ?? 0) / (5 + p.users / 150), 0, 1);
}

/** share 0..1 of the design work of the live features done by designers (absent design work counts as done) */
export function designShare(p: Product): number {
  let total = 0;
  let byDesigner = 0;
  for (const f of p.features) {
    if (f.status !== 'live') continue;
    const d = f.total.design ?? 0;
    total += d;
    byDesigner += Math.min(d, f.byDesigner ?? 0);
  }
  return total > 0 ? byDesigner / total : 0;
}

/** a live feature whose design was done mostly by a designer: more attractive */
export function isPolished(f: FeatureState): boolean {
  const d = f.total.design ?? 0;
  return d > 0 && (f.byDesigner ?? 0) >= d * 0.5;
}

/** quality points the design brings: without a designer the quality stays capped well below what a team reaches */
export const DESIGN_QUALITY = 18;
export const REDESIGN_QUALITY = 3;

/** average feature level 0..1 over the segments, weighted by their size */
export function featureScore(data: GameData, p: Product, day: number): number {
  const type = typeOf(data, p);
  if (!type) return 0;
  const lv = featureLevels(type, p, yearOf(day));
  let r = 0;
  let w = 0;
  for (const seg of type.segments) {
    r += seg.share * (lv[seg.id] ?? 0);
    w += seg.share;
  }
  return w ? r / w : 0;
}

/** quality the product tends to, 0..100: polish of its features, design, bugs, debt, outages, support */
export function qualityTarget(s: GameState, data: GameData, p: Product): number {
  const built = p.features.filter((f) => f.status === 'live');
  const careful = built.length ? built.filter((f) => f.mode === 'careful').length / built.length : 1;
  const bugPenalty = 30 * (1 - Math.exp(-p.bugs / 20));
  const debtPenalty = p.debt * 0.15;
  const downPenalty = (p.downtime ?? 0) * 35 + slowdown(p) * SLOW_QUALITY;
  // users left without any support see a worse product; good support lifts it a little
  const support = p.stage === 'live' ? 10 * supportCoverage(p) - 6 : 0;
  const invented = inventionEffects(data, p, s.lab).quality;
  const design = DESIGN_QUALITY * designShare(p) + REDESIGN_QUALITY * (p.redesign ?? 0);
  return clamp(57 + 10 * careful + 8 * featureScore(data, p, s.clock.day) + design - bugPenalty - debtPenalty - downPenalty + support + invented, 5, 100);
}

/** new users won: +8 % per level of visual redesign */
export const REDESIGN_CONVERSION = 0.08;

export function productActor(s: GameState, data: GameData, p: Product): Actor {
  const type = typeOf(data, p);
  const model = revenueModel(data, p.revenueModel);
  const fx = inventionEffects(data, p, s.lab);
  // platform bricks plugged into the product (ecosystem): sign-ups (identity...) and churn (recommendation...)
  const pf = platformEffects(s, data, p);
  const features = type ? featureLevels(type, p, yearOf(s.clock.day)) : {};
  for (const [seg, v] of Object.entries(fx.attract)) if (seg in features) features[seg] += v;
  return {
    users: p.users,
    quality: p.quality,
    features,
    // ambition system: foreign countries opened by the company
    reach: 1 + fx.reach + expansionReach(s, data),
    // the portfolio: users of several of the company's products leave less
    churn: (1 - fx.churn) * pf.churn * portfolioChurn(s, p),
    // the price, and what the monetization adds to it (ad annoyance, free tier, sellers' fees): the price alone by default
    priceLevel: model ? moneyEffects(s, data, p).priceLevel : 0.5,
    marketing: p.marketing,
    downtime: p.downtime ?? 0,
    support: supportCoverage(p),
    audience: type ? featureAudience(type, p) : 0,
    satisfaction: p.ops?.satisfaction,
    awareness: p.ops?.awareness ?? 0,
    // identity system (brand.ts): a strong identity converts better, a failed one worse
    conversion: (1 + REDESIGN_CONVERSION * (p.redesign ?? 0)) * pf.conversion * (1 - SLOW_CONVERSION * slowdown(p)) * brandConversion(p),
    marketingReturn: BASIC_MARKETING,
  };
}

// ——— features ———

/** 0..1 */
export function featureProgress(f: FeatureState): number {
  let total = 0;
  let done = 0;
  for (const k of Object.keys(f.total) as (keyof typeof f.total)[]) {
    const t = f.total[k] ?? 0;
    total += t;
    done += Math.min(t, f.done[k] ?? 0);
  }
  return f.status === 'live' ? 1 : total > 0 ? done / total : 1;
}

/** core features of the type that are not built yet (the product can launch when empty) */
export function missingCore(data: GameData, p: Product): FeatureDef[] {
  const type = typeOf(data, p);
  if (!type) return [];
  return type.features.filter((d) => d.core && p.features.find((f) => f.id === d.id)?.status !== 'live');
}

export interface FeatureOption {
  def: FeatureDef;
  /** null when it can be added now, else the reason in French */
  blocked: string | null;
}

/** features of the type that are not in the product yet (and whose era is not over), with why they can’t be added (year, prerequisites) */
export function featureOptions(s: GameState, data: GameData, p: Product): FeatureOption[] {
  const type = typeOf(data, p);
  if (!type) return [];
  const year = yearOf(s.clock.day);
  return type.features
    .filter((d) => !p.features.some((f) => f.id === d.id) && (d.toYear === undefined || year < d.toYear))
    .map((def) => ({ def, blocked: featureBlock(type, def, p.features.map((f) => f.id), year) }));
}

/** why a feature can't join a product that has (or plans) these features, null if it can */
export function featureBlock(type: ProductTypeDef, def: FeatureDef, have: Id[], year: number): string | null {
  if ((def.fromYear ?? 0) > year) return `« ${def.name} » ne sera possible qu’à partir de ${formatMonth(Math.ceil((def.fromYear! - 2000) * 12 - 1e-6))}.`;
  if (def.toYear !== undefined && year >= def.toYear) return `« ${def.name} » n’intéresse plus personne aujourd’hui.`;
  const missing = (def.requires ?? []).filter((r) => !have.includes(r));
  if (missing.length) {
    const names = missing.map((r) => `« ${type.features.find((f) => f.id === r)?.name ?? r} »`).join(' et ');
    return `« ${def.name} » demande d’abord ${names}.`;
  }
  return null;
}

/** true while a task still has work to do (the team system frees the person when it turns false) */
export function taskIsOpen(s: GameState, task: Task): boolean {
  const product = 'productId' in task ? s.products.find((p) => p.id === task.productId) : undefined;
  switch (task.kind) {
    case 'feature': {
      if (!product || product.stage === 'closed') return false;
      const f = product.features.find((x) => x.id === task.featureId);
      return !!f && f.status !== 'live';
    }
    case 'bugs':
      return !!product && product.stage !== 'closed' && product.bugs >= 0.5;
    case 'debt':
      return !!product && product.stage !== 'closed' && product.debt >= 0.5;
    case 'support':
      return !!product && product.stage === 'live';
    case 'board':
      return !!product && product.stage !== 'closed';
    case 'card':
      return !!product && product.stage !== 'closed' && !!product.board?.cards.some((c) => c.id === task.cardId);
    case 'sales':
      return s.products.some((p) => p.stage === 'live');
    default:
      return true;
  }
}
