// Market model shared by the player's products and the competitors: potential, attractiveness per segment,
// daily acquisition and churn. Pure functions (randomness comes in through the rng argument).
import type { Competitor, Curve, FeatureDef, GameData, GameState, Id, Product, ProductTypeDef, RevenueModelDef, SegmentDef } from '../../core/types';
import { clamp, curveAt, yearOf, type Rng } from '../../core/util';
import { worldFactor } from '../world';

// ——— tuning (docs/v1.md section 3) ———

/** share of the potential that discovers any given product each day without marketing (search engines, directories, press) */
export const ORGANIC_RATE = 0.000015;
/** daily word of mouth: new users brought per existing user at quality 60 */
export const WORD_OF_MOUTH = 0.0025;
/** daily share of users leaving a correct product (~3.5 % a month) */
export const BASE_CHURN = 0.0012;
/** cost of acquiring one user with marketing in 2000, € (rises slowly with the years) */
export const CPA_TREND: Curve = [[2000, 1.5], [2005, 2.4], [2010, 3.8], [2020, 6]];
/** marketing budget (€ / month) where returns start to fall */
export const MARKETING_KNEE = 20000;
/** revenue per user multiplier by year (online advertising and payment mature) */
// unchanged until 2003 (the start of the game keeps its balance); from 2003 the rise is slower (end-game balancing:
// the revenue of 2004-2005 no longer explodes)
export const ARPU_TREND: Curve = [[2000, 1], [2002, 1.4], [2003, 1.8], [2005, 2.2], [2007, 2.8], [2010, 3.6], [2020, 5]];
/** users brought by one point of sales work (prospecting) */
export const SALES_USERS = 5;
/** return of the basic advertising budget (no marketer, no campaign) compared with a steered campaign at the era's cost */
export const BASIC_MARKETING = 0.6;
/** organic discovery multiplier at full notoriety: 1 + AWARENESS_GAIN */
export const AWARENESS_GAIN = 1.3;

// ——— lookups ———

export function productType(data: GameData, id: Id): ProductTypeDef | undefined {
  return data.productTypes.find((t) => t.id === id);
}

export function revenueModel(data: GameData, id: Id): RevenueModelDef | undefined {
  return data.revenueModels.find((m) => m.id === id);
}

/** people in the country who could use this kind of product on that day (0 before the type exists) */
export function potentialAt(s: GameState, data: GameData, typeId: Id, day = s.clock.day): number {
  const type = productType(data, typeId);
  const country = data.countries.find((c) => c.id === s.country) ?? data.countries[0];
  if (!type || !country) return 0;
  const y = yearOf(day);
  if (y < type.fromYear) {
    // a market the player opened early with an invention: smaller while its time hasn't come
    if (s.lab?.unlocked[typeId] === undefined) return 0;
    return curveAt(country.internetUsers, y) * 1e6 * curveAt(type.reach, y) * clamp(1 - 0.12 * (type.fromYear - y), 0.4, 1);
  }
  return curveAt(country.internetUsers, y) * 1e6 * curveAt(type.reach, y);
}

export function arpuTrend(day: number): number {
  return curveAt(ARPU_TREND, yearOf(day));
}

/** advertising market of the moment (the world's `ads` climate, 1 = normal) for the ads revenue model, 1 for the others */
export function adsClimate(modelId: Id, day: number): number {
  return modelId === 'ads' ? worldFactor('ads', day) : 1;
}

// ——— price ———

/** price position 0..1 (0.5 = market price, the revenue model's default) */
export function priceLevelOf(model: RevenueModelDef, price: number): number {
  return clamp(0.5 * priceFactorOf(model, price), 0, 1);
}

/** revenue multiplier of a price compared with the default price (sublinear: dearer means fewer paying users) */
export function priceFactorOf(model: RevenueModelDef, price: number): number {
  if (model.defaultPrice <= 0) return 1;
  return Math.pow(Math.max(0, price) / model.defaultPrice, 0.7);
}

// ——— actors: anything that holds users on a market ———

export interface Actor {
  users: number;
  /** 0..100 */
  quality: number;
  /** segment id -> 0..1 share of the useful features it offers */
  features: Record<Id, number>;
  /** 0..1, 0.5 = market price */
  priceLevel: number;
  /** € per month */
  marketing: number;
  /** share of the last day spent down, 0..1 */
  downtime: number;
  /** support coverage 0..1 */
  support: number;
  /** inventions: multiplier on the potential this actor reaches (1 = the market's) */
  reach?: number;
  /** inventions: multiplier on its churn (below 1 = users stay longer) */
  churn?: number;
  /** extra audience (new languages...): share of new users won on top, 0 by default */
  audience?: number;
  /** player products (ops): users' satisfaction 0..100; when set it drives churn and word of mouth instead of support */
  satisfaction?: number;
  /** notoriety 0..100: raises the organic discovery */
  awareness?: number;
  /** multiplier on the new users won (visual redesign) */
  conversion?: number;
  /** return of the advertising budget (the player's basic budget: BASIC_MARKETING), 1 by default */
  marketingReturn?: number;
}

// ——— features ———
// A product's feature level for a segment is the share x of the useful features it offers (each weighted by its value
// for the segment), with diminishing returns: level = x ^ FEATURE_CURVE. The first features matter most; the
// thirtieth adds a little. Features of a new wave weigh more for a few years after they appear (FRESH_*), and the
// competitors adopt them with a lag (RIVAL_LAG): building them early gives a real boost.

/** exponent of the diminishing returns of features (1 = linear) */
export const FEATURE_CURVE = 0.5;
/** years during which a feature of a new wave counts more in the market's eyes */
export const FRESH_YEARS = 4;
/** extra weight of a feature that has just appeared (fading over FRESH_YEARS) */
export const FRESH_BONUS = 1;
/** share of the competitors still missing a feature that has just appeared (fading over FRESH_YEARS) */
export const RIVAL_LAG = 0.8;
/** extra audience of the features (languages...) is capped at this */
export const MAX_AUDIENCE = 0.15;

/** can a feature be offered that year (its era has begun and is not over)? */
export function featureOpen(f: FeatureDef, year: number): boolean {
  return (f.fromYear ?? 0) <= year && (f.toYear === undefined || year < f.toYear);
}

/** 0..1: 1 when the feature has just appeared, 0 after FRESH_YEARS (and for the features of the first web) */
export function freshness(f: FeatureDef, year: number): number {
  const from = f.fromYear ?? 0;
  if (from <= 2000 || year < from) return 0;
  return clamp(1 - (year - from) / FRESH_YEARS, 0, 1);
}

/** weight of a feature in the market's eyes that year */
export function featureWeight(f: FeatureDef, year: number): number {
  return 1 + FRESH_BONUS * freshness(f, year);
}

/** feature level of each segment for a product, 0..MAX_FEATURE_LEVEL (diminishing returns, see FEATURE_CURVE) */
export function featureLevels(type: ProductTypeDef, product: Product, year: number): Record<Id, number> {
  // live feature id -> value multiplier of its level (levels 1 to 5 of the product board: 1, 1.15, 1.27, 1.36, 1.42)
  // (a feature designed by a designer is more attractive: POLISH_VALUE)
  const polished = (f: Product['features'][number]) => (f.total.design ?? 0) > 0 && (f.byDesigner ?? 0) >= (f.total.design ?? 0) * 0.5;
  const live = new Map(product.features.filter((f) => f.status === 'live').map((f) => [f.id, (LEVEL_VALUE[f.level ?? 1] ?? 1) * (polished(f) ? POLISH_VALUE : 1)]));
  const out: Record<Id, number> = {};
  for (const seg of type.segments) {
    let all = 0;
    let have = 0;
    for (const f of type.features) {
      if (!featureOpen(f, year) && !live.has(f.id)) continue;
      const v = (f.value[seg.id] ?? 0) * featureWeight(f, year);
      all += v;
      have += v * (live.get(f.id) ?? 0);
    }
    out[seg.id] = all > 0 ? Math.min(MAX_FEATURE_LEVEL, Math.pow(have / all, FEATURE_CURVE)) : 0;
  }
  return out;
}

/** extra audience a product's live features open (new languages...), 0..MAX_AUDIENCE */
export function featureAudience(type: ProductTypeDef, product: Product): number {
  let a = 0;
  for (const f of product.features) if (f.status === 'live') a += type.features.find((d) => d.id === f.id)?.audience ?? 0;
  return Math.min(MAX_AUDIENCE, a);
}

/** value multiplier of a live feature whose design was done by a designer */
export const POLISH_VALUE = 1.12;
/** value multiplier of a live feature by level (index = level 1 to 5), see the product board and featureLife.ts:
 *  diminishing returns, but each level still shows (+15 %, +12 %, +9 %, +6 %) */
export const LEVEL_VALUE = [0, 1, 1.15, 1.27, 1.36, 1.42];
/** improvements can lift a segment's feature level above 1 (everything built), up to this */
export const MAX_FEATURE_LEVEL = 1.2;

/** per segment, share of the market's feature value competitors already offer: they adopt a new wave with a lag */
export function rivalAdoption(type: ProductTypeDef, year: number): Record<Id, number> {
  const out: Record<Id, number> = {};
  for (const seg of type.segments) {
    let all = 0;
    let missing = 0;
    for (const f of type.features) {
      if (!featureOpen(f, year)) continue;
      const fresh = freshness(f, year);
      const v = (f.value[seg.id] ?? 0) * (1 + FRESH_BONUS * fresh);
      all += v;
      missing += v * RIVAL_LAG * fresh;
    }
    out[seg.id] = all > 0 ? 1 - missing / all : 1;
  }
  return out;
}

/** competitors' feature level: the market raises the bar every year, better teams keep up */
export function competitorFeatureLevel(c: Competitor, year: number): number {
  return clamp(0.45 + 0.06 * (year - 2000) + (c.quality - 55) / 100, 0.2, 0.95);
}

export function competitorActor(c: Competitor, type: ProductTypeDef, year: number): Actor {
  const f = competitorFeatureLevel(c, year);
  const adopted = rivalAdoption(type, year);
  const features: Record<Id, number> = {};
  for (const seg of type.segments) features[seg.id] = f * (adopted[seg.id] ?? 1);
  return { users: c.users, quality: c.quality, features, priceLevel: c.priceLevel, marketing: c.marketing, downtime: 0, support: 0.5 };
}

/** how much a segment likes an actor (1 = average product) */
export function segmentAttraction(a: Actor, seg: SegmentDef): number {
  const w = seg.wants;
  const f = a.features[seg.id] ?? 0;
  const score = (w.quality * (a.quality - 60)) / 20 + (w.features * (f - 0.5)) / 0.35 + (w.price * (0.5 - a.priceLevel)) / 0.25;
  return Math.exp(0.5 * score);
}

export interface MarketContext {
  typeId: Id;
  type: ProductTypeDef;
  day: number;
  year: number;
  potential: number;
  /** what money is worth in the player's country compared with France (see countryScale) */
  money?: number;
  /** users of every live product and competitor of the type */
  totalUsers: number;
  /** 0..1, share of the potential still free */
  room: number;
  /** segment id -> average attraction, weighted by size */
  avg: Record<Id, number>;
}

/** the actors of a market: live player products and alive competitors */
export function marketActors(s: GameState, type: ProductTypeDef, actorOf: (p: Product) => Actor): Actor[] {
  const year = yearOf(s.clock.day);
  const list: Actor[] = [];
  for (const p of s.products) if (p.typeId === type.id && p.stage === 'live') list.push(actorOf(p));
  for (const c of s.competitors) if (c.typeId === type.id && c.alive) list.push(competitorActor(c, type, year));
  return list;
}

export function buildContext(s: GameState, data: GameData, type: ProductTypeDef, actors: Actor[]): MarketContext {
  const potential = potentialAt(s, data, type.id);
  const totalUsers = actors.reduce((a, x) => a + x.users, 0);
  const avg: Record<Id, number> = {};
  for (const seg of type.segments) {
    let w = 0;
    let sum = 0;
    for (const a of actors) {
      const weight = a.users + 2000;
      w += weight;
      sum += weight * segmentAttraction(a, seg);
    }
    avg[seg.id] = w > 0 ? sum / w : 1;
  }
  return {
    money: countryScale(s, data).money,
    typeId: type.id,
    type,
    day: s.clock.day,
    year: yearOf(s.clock.day),
    potential,
    totalUsers,
    room: potential > 0 ? clamp(1 - totalUsers / potential, 0, 1) : 0,
    avg,
  };
}

/** attraction of an actor compared with its market (1 = as good as the average, weighted by segment size) */
export function relativeAttraction(a: Actor, m: MarketContext): number {
  let r = 0;
  let shares = 0;
  for (const seg of m.type.segments) {
    const avg = m.avg[seg.id] || 1;
    r += seg.share * (segmentAttraction(a, seg) / avg);
    shares += seg.share;
  }
  return clamp(shares > 0 ? r / shares : 1, 0.25, 2.5);
}

/** users per day bought by a monthly marketing budget (diminishing returns past MARKETING_KNEE).
 *  money: what money is worth in the country compared with France (users cost less where they bring less).
 *  basic: the player's basic advertising budget, without a marketer (poorer return, see BASIC_MARKETING). */
export function marketingUsersPerDay(budget: number, year: number, money = 1, ret = 1): number {
  if (budget <= 0) return 0;
  const b = budget / money;
  return (b / curveAt(CPA_TREND, year) / 30 / Math.sqrt(1 + b / MARKETING_KNEE)) * ret;
}

/** churn multiplier of the users' satisfaction: 0.77 at 70 (well served), 0.6 when delighted, x1.8 at 35, x2.2 at 25 */
export function satisfactionChurn(sat: number): number {
  const x = 1 - clamp(sat, 0, 100) / 100;
  return 0.5 + 3 * x * x;
}

/** word of mouth multiplier of the users' satisfaction (reviews): 1 at 70, 0.2 at 35, nothing when fed up */
export function satisfactionWord(sat: number): number {
  return clamp((sat - 25) / 45, 0, 1.5);
}

/** how the player's country compares with France: market size (internet users) and money (revenue per user, costs) */
export function countryScale(s: GameState, data: GameData, day = s.clock.day): { size: number; money: number } {
  const c = data.countries.find((x) => x.id === s.country);
  const fr = data.countries.find((x) => x.id === 'fr');
  if (!c || !fr || c.id === 'fr') return { size: 1, money: 1 };
  const y = yearOf(day);
  return { size: curveAt(c.internetUsers, y) / Math.max(0.01, curveAt(fr.internetUsers, y)), money: c.arpuIndex ?? 1 };
}

/** daily churn rate of an actor */
export function churnRate(a: Actor, rel: number): number {
  return (
    BASE_CHURN *
    (1 + Math.max(0, 60 - a.quality) / 20) *
    (1 + 4 * a.downtime) *
    (a.satisfaction !== undefined ? satisfactionChurn(a.satisfaction) : 1.3 - 0.5 * a.support) *
    (1 + Math.max(0, a.priceLevel - 0.5) * 1.2) *
    Math.sqrt(clamp(1 / rel, 0.6, 2)) *
    (a.churn ?? 1)
  );
}

export interface Flow {
  gain: number;
  lost: number;
  rel: number;
  /** part of the gain that came from the campaigns */
  campaign: number;
}

/** users won and lost in one day. extra: users brought directly (sales work) before the market filter; campaign: users a
 *  day the player's campaigns bring before the market filter. */
export function dailyFlow(a: Actor, m: MarketContext, rng: Rng | null, extra = 0, campaign = 0): Flow {
  const rel = relativeAttraction(a, m);
  // an actor that reaches further (inventions) finds more newcomers and more room
  const reach = a.reach ?? 1;
  const room = reach > 1 && m.potential > 0 ? clamp(1 - m.totalUsers / (m.potential * reach), 0, 1) : m.room;
  const organic = m.potential * ORGANIC_RATE * reach * (1 + (AWARENESS_GAIN * (a.awareness ?? 0)) / 100);
  const word = a.satisfaction !== undefined ? satisfactionWord(a.satisfaction) : 1;
  const wom = a.users * WORD_OF_MOUTH * Math.pow(Math.max(0, a.quality) / 60, 1.5) * word;
  const mkt = marketingUsersPerDay(a.marketing, m.year, m.money ?? 1, a.marketingReturn ?? 1);
  const noise = rng ? clamp(1 + 0.15 * rng.gauss(), 0.5, 1.5) : 1;
  const up = (1 - 0.7 * a.downtime) * (1 + (a.audience ?? 0)) * (a.conversion ?? 1);
  // newcomers who compare offers follow the attraction; friends' advice and sales visits a bit less
  const k = room * up * noise;
  const fromCampaign = campaign * rel * k;
  const gain = ((organic + mkt) * rel + (wom + extra) * Math.sqrt(rel)) * k + fromCampaign;
  const lost = a.users * churnRate(a, rel);
  return { gain: Math.max(0, gain), lost, rel, campaign: fromCampaign };
}
