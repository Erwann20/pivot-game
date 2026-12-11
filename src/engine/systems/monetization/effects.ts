// What the monetization settings of a product do: a multiplier on the revenue per user (1 with the default settings,
// which earn what the price alone earned before), the price position the market sees (attraction and churn), and the
// satisfaction it costs. Every figure the Monetization screen shows comes from here. Pure functions.
//
// Ads: revenue = pressure (the price: slots per page, kept in revenuePerUser) × formats × who sells the slots ×
// targeting × ad blockers; annoyance = pressure × formats' annoyance (+ behavioural targeting), which sets the price
// position: banners only at the usual pressure is the market price, as before.
// Subscription: the price stays in revenuePerUser; the free tier, the trial, the yearly plan and the pro tier move the
// conversion and the revenue around it. Commission: options sold to the sellers and a listing fee.
import type { GameData, GameState, Id, MonetizationState, Product, RevenueModelDef } from '../../core/types';
import { clamp, curveAt, yearOf } from '../../core/util';
import { priceLevelOf, productType, revenueModel } from '../market/model';
import { platformEffects, type PlatformEffects } from '../platforms/effects';
import { hasLive, usagePrecision } from '../products/featureSignals';
import { worldFactor } from '../world';
import { AD_BLOCKERS, AD_FORMATS, FREE_TIERS, GDPR_YEAR, MOBILE_SHARE, SELLER_OPTIONS, TRIAL_CONV, TRIAL_COST_PER_DAY, type AdFormatDef, type SellerOptionDef } from './formats';

// ——— tuning ———

/** an outside ad network keeps this share of what advertisers pay, and sells this share of the slots */
export const NETWORK_COMMISSION = 0.45;
export const NETWORK_FILL = 0.85;
/** what one slot earns through the network (the reference of the sales factor) */
const NETWORK_NET = NETWORK_FILL * (1 - NETWORK_COMMISSION);
/** what a slot sold by the house sales team earns (no commission, but a smaller reach than a network: 0.6 against 0.47 net) */
export const HOUSE_PREMIUM = 0.6;
/** share of the slots the house sales team sells: a base, each advertiser contract running, each salesperson (up to 3) */
export const HOUSE_BASE = 0.15;
export const HOUSE_PER_CONTRACT = 0.06;
export const HOUSE_PER_SELLER = 0.04;
export const HOUSE_MAX = 0.6;
/** behavioural targeting: price multiplier at full data and consent */
export const TARGETING_GAIN = 0.6;
/** annoyance added by behavioural targeting (users feel watched), and by the consent banner after the GDPR */
const TARGETING_ANNOY = 0.15;
const CONSENT_ANNOY = 0.1;
/** consent to behavioural targeting in Europe after the GDPR, with or without a privacy feature */
export const CONSENT = { withPrivacy: 0.65, without: 0.4 };
/** satisfaction points lost per point of annoyance ratio above ANNOY_FREE */
const ANNOY_MOOD = 5;
const ANNOY_FREE = 1.5;
/** payment fees of a transaction model, share of the revenue (the player's payment platform changes them) */
const PAYMENT_FEES = 0.03;

/** features that tell who the users are (targeting data) */
const ACCOUNT_FEATURES: Id[] = ['x-accounts', 'accounts', 'members', 'profiles', 'account'];
const PROFILE_FEATURES: Id[] = ['x-reco', 'recommendations', 'matching', 'x-ml'];
const SOCIAL_FEATURES: Id[] = ['x-social-login'];
const PRIVACY_FEATURES: Id[] = ['x-privacy'];
/** features that are a mobile application */
export const MOBILE_FEATURES: Id[] = ['x-mobile-app', 'mobile', 'core-screens', 'core-game', 'app'];

// ——— settings ———

export type AdSales = NonNullable<MonetizationState['sales']>;

/** the settings of a product with their defaults */
export function moneySettings(p: Product): Required<Omit<MonetizationState, 'mood'>> {
  const m = p.money ?? {};
  return {
    formats: m.formats ?? ['banner'],
    sales: m.sales ?? 'network',
    targeting: m.targeting ?? 'contextual',
    freeTier: m.freeTier ?? 'standard',
    pro: m.pro ?? 0,
    trialDays: m.trialDays ?? 0,
    annual: m.annual ?? 0,
    options: m.options ?? [],
    listingFee: m.listingFee ?? false,
  };
}

/** is the player's country under the GDPR (Europe)? */
export function inEurope(s: GameState, data: GameData): boolean {
  return data.countries.find((c) => c.id === s.country)?.continent === 'Europe';
}

/** people of a role in the company, arrived */
function staff(s: GameState, role: 'sales'): number {
  return s.people.filter((x) => x.role === role && x.hiredDay <= s.clock.day).length;
}

/** advertiser contracts running on a product (sales pipeline, deals.ts) */
export function advertiserContracts(p: Product, day: number): number {
  return (p.deals ?? []).filter((d) => d.kind === 'advertiser' && d.status === 'won' && (d.endDay ?? 0) >= day).length;
}

// ——— ads ———

export interface FormatView {
  def: AdFormatDef;
  on: boolean;
  /** null when it can be switched on now, else why not (French) */
  reason: string | null;
  /** revenue units it brings at the usual pressure (banners of 2000 = 1) */
  units: number;
  /** annoyance units */
  annoy: number;
}

export interface AdsView {
  formats: FormatView[];
  /** slots per page (the price) */
  pressure: number;
  /** annoyance compared with banners at the usual pressure (1) */
  ratio: number;
  /** annoyance gauge 0..100 */
  annoy: number;
  /** multipliers: formats (and ad blockers), sales of the slots, targeting */
  formatsRel: number;
  salesRel: number;
  targetingRel: number;
  sales: AdSales;
  /** commission the outside network keeps now (platformEffects adNetworkFee raises it), and what selling through it is
   *  worth against the default network (1 when neutral) */
  network: { commission: number; rel: number };
  house: { available: boolean; reason: string | null; share: number; rel: number; contracts: number; sellers: number };
  own: { available: boolean; reason: string | null; rel: number };
  targeting: 'contextual' | 'behavioral';
  /** 0..1: how well the product knows its users */
  data: number;
  /** 0..1: share of the users who accept the targeting */
  consent: number;
  behavioralRel: number;
  market: AdMarket;
}

export interface AdMarket {
  /** the advertising climate of the moment (1 = normal) */
  climate: number;
  /** share of users with an ad blocker */
  blockers: number;
  gdpr: boolean;
  /** what the era is about, in French */
  text: string;
}

export function adMarket(s: GameState, data: GameData, day = s.clock.day): AdMarket {
  const y = yearOf(day);
  const climate = worldFactor('ads', day);
  const gdpr = inEurope(s, data) && y >= GDPR_YEAR;
  let text: string;
  if (y < 2000.3) text = 'Bulle internet : les annonceurs dépensent sans compter.';
  else if (y < 2003.5) text = 'Après le krach : les annonceurs ont coupé leurs budgets, les prix sont bas.';
  else if (y < 2007) text = 'Reprise : la publicité en ligne repart, les liens sponsorisés tirent le marché.';
  else if (y < 2010) text = climate < 0.95 ? 'Crise financière : les budgets publicitaires reculent.' : 'La vidéo arrive : les annonceurs suivent l’audience.';
  else if (y < 2012) text = 'Le mobile décolle : les annonces suivent les téléphones.';
  else if (!gdpr) text = 'Publicité programmatique : les espaces se vendent aux enchères, les bloqueurs de pub se répandent.';
  else text = 'RGPD : le ciblage demande le consentement des utilisateurs, les bloqueurs de pub sont partout.';
  return { climate, blockers: curveAt(AD_BLOCKERS, y), gdpr, text };
}

/** why a format can't be switched on now (French), or null */
export function formatReason(data: GameData, p: Product, def: AdFormatDef, year: number): string | null {
  if (year < def.fromYear) return `À partir de ${Math.ceil(def.fromYear)}`;
  if (def.toYear !== undefined && year >= def.toYear) return 'Les navigateurs les bloquent : plus personne ne les voit';
  if (def.mobile && !hasLive(p, MOBILE_FEATURES)) return 'Il faut une application mobile en ligne';
  void data;
  return null;
}

function formatUnits(data: GameData, p: Product, def: AdFormatDef, year: number): number {
  const blockers = curveAt(AD_BLOCKERS, year);
  const category = productType(data, p.typeId)?.category ?? '';
  const boost = def.boost && def.boost.categories.includes(category) ? def.boost.k : 1;
  const mobile = def.mobile ? curveAt(MOBILE_SHARE, year) : 1;
  return def.weight * curveAt(def.cpm, year) * (1 - blockers * def.blocked) * boost * mobile;
}

export function adsView(s: GameState, data: GameData, p: Product, st = moneySettings(p), price = p.price, fx: PlatformEffects = platformEffects(s, data, p)): AdsView {
  const day = s.clock.day;
  const year = yearOf(day);
  const formats: FormatView[] = AD_FORMATS.map((def) => {
    const reason = formatReason(data, p, def, year);
    const on = st.formats.includes(def.id);
    return { def, on, reason, units: formatUnits(data, p, def, year), annoy: def.weight * def.annoy };
  });
  // a format switched on but no longer possible (pop-ups after the blockers, mobile app retired) does nothing
  const active = formats.filter((f) => f.on && !f.reason);
  const market = adMarket(s, data, day);
  const behavioral = st.targeting === 'behavioral';
  const consent = market.gdpr ? (hasLive(p, PRIVACY_FEATURES) ? CONSENT.withPrivacy : CONSENT.without) : 1;
  const ratioUnits = active.reduce((a, f) => a + f.annoy, 0) + (behavioral ? TARGETING_ANNOY + (market.gdpr ? CONSENT_ANNOY : 0) : 0);
  const ratio = ratioUnits * (Math.max(0, price) / 2);
  const formatsRel = active.reduce((a, f) => a + f.units, 0);

  // who sells the slots
  const sellers = staff(s, 'sales');
  const contracts = advertiserContracts(p, day);
  const share = clamp(HOUSE_BASE + HOUSE_PER_CONTRACT * contracts + HOUSE_PER_SELLER * Math.min(3, sellers), 0, HOUSE_MAX) * Math.min(1.2, fx.adFill);
  // the network's fee: adNetworkFee (ecosystem, 1 when neutral) multiplies its commission. Read optionally: the field
  // arrives with the platforms branch
  const fee = (fx as PlatformEffects & { adNetworkFee?: number }).adNetworkFee ?? 1;
  const commission = clamp(NETWORK_COMMISSION * fee, 0, 0.95);
  const networkNet = NETWORK_FILL * (1 - commission);
  const network = { commission, rel: networkNet / NETWORK_NET };
  const houseRel = (Math.min(1, share) * HOUSE_PREMIUM * fx.adPrice + (1 - Math.min(1, share)) * networkNet) / NETWORK_NET;
  const house = { available: sellers > 0, reason: sellers > 0 ? null : 'Il faut au moins un commercial dans l’équipe', share: Math.min(1, share), rel: houseRel, contracts, sellers };
  const ownOk = fx.adCommission !== null;
  const ownRel = ownOk ? (NETWORK_FILL * fx.adFill * fx.adPrice * (1 - (fx.adCommission ?? 0))) / NETWORK_NET : 1;
  const own = { available: ownOk, reason: ownOk ? null : 'Nécessite ta propre régie publicitaire', rel: ownRel };
  const sales: AdSales = st.sales === 'house' && house.available ? 'house' : st.sales === 'own' && own.available ? 'own' : 'network';
  const salesRel = sales === 'house' ? house.rel : sales === 'own' ? own.rel : network.rel;

  // targeting
  const precision = usagePrecision(s, data, p);
  const dataLevel = clamp(0.15 + (hasLive(p, ACCOUNT_FEATURES) ? 0.3 : 0) + (hasLive(p, PROFILE_FEATURES) ? 0.15 : 0) + (hasLive(p, SOCIAL_FEATURES) ? 0.1 : 0) + 0.25 * precision, 0, 1);
  const behavioralRel = 1 + TARGETING_GAIN * dataLevel * consent;
  return {
    formats,
    pressure: price,
    ratio,
    annoy: clamp(30 * ratio, 0, 100),
    formatsRel,
    salesRel,
    targetingRel: behavioral ? behavioralRel : 1,
    sales,
    network,
    house,
    own,
    targeting: behavioral ? 'behavioral' : 'contextual',
    data: dataLevel,
    consent,
    behavioralRel,
    market,
  };
}

// ——— subscription ———

export interface SubView {
  /** share of the users who pay */
  conversion: number;
  /** share of the paying users who stop each month */
  churn: number;
  /** paying users now */
  payers: number;
  /** share of the payers on the pro tier, and on the yearly plan */
  proShare: number;
  annualShare: number;
  /** live features at level 3 or more (what the pro tier sells) */
  advanced: number;
  arpu: number;
  priceLevel: number;
  mood: number;
}

export function subView(s: GameState, data: GameData, p: Product, model: RevenueModelDef, st = moneySettings(p), price = p.price, fx: PlatformEffects = platformEffects(s, data, p)): SubView {
  const std = Math.max(0.01, price);
  const tier = FREE_TIERS[st.freeTier];
  const trial = TRIAL_CONV[st.trialDays] ?? 1;
  const pro = st.pro > 0;
  const advanced = p.features.filter((f) => f.status === 'live' && (f.level ?? 1) >= 3).length;
  const proShare = pro ? clamp((0.06 + 0.24 * Math.min(1, advanced / 3)) * Math.pow((3 * std) / st.pro, 1.5), 0, 0.6) : 0;
  const proMult = 1 - proShare + (proShare * st.pro) / std;
  const convMult = tier.conv * trial * (pro ? 0.97 : 1);
  const annualShare = Math.min(0.6, 2 * st.annual);
  const annualMult = (1 - annualShare * st.annual) * (1 + 0.3 * annualShare);
  const trialCost = 1 - TRIAL_COST_PER_DAY * st.trialDays;
  const fees = 1 - PAYMENT_FEES * (fx.paymentFees - 1);
  const conversion = clamp((model.arpu / Math.max(0.01, model.defaultPrice)) * Math.pow(std / model.defaultPrice, -0.3) * convMult, 0, 1);
  return {
    conversion,
    churn: 0.07 * Math.pow(std / model.defaultPrice, 0.3) * (1 - 0.6 * annualShare) * (st.freeTier === 'strict' ? 1.1 : 1),
    payers: Math.round(p.users * conversion),
    proShare,
    annualShare,
    advanced,
    arpu: convMult * trialCost * annualMult * proMult * fees,
    priceLevel: clamp(priceLevelOf(model, std) + tier.priceLevel, 0, 1),
    mood: tier.mood,
  };
}

// ——— commission ———

export interface CommissionView {
  options: { def: SellerOptionDef; on: boolean; reason: string | null }[];
  listingFee: boolean;
  arpu: number;
  priceLevel: number;
  mood: number;
}

/** a listing fee: revenue added, price position added, satisfaction points */
export const LISTING_FEE = { arpu: 0.1, priceLevel: 0.07, mood: -0.5 };

export function commissionView(s: GameState, data: GameData, p: Product, model: RevenueModelDef, st = moneySettings(p), price = p.price, fx: PlatformEffects = platformEffects(s, data, p)): CommissionView {
  const year = yearOf(s.clock.day);
  const options = SELLER_OPTIONS.map((def) => ({ def, on: st.options.includes(def.id), reason: year < def.fromYear ? `À partir de ${Math.ceil(def.fromYear)}` : null }));
  const active = options.filter((o) => o.on && !o.reason).map((o) => o.def);
  const fee = st.listingFee;
  const fees = 1 - PAYMENT_FEES * (fx.paymentFees - 1);
  return {
    options,
    listingFee: fee,
    arpu: (1 + active.reduce((a, d) => a + d.arpu, 0) + (fee ? LISTING_FEE.arpu : 0)) * fees,
    priceLevel: clamp(priceLevelOf(model, price) + active.reduce((a, d) => a + d.priceLevel, 0) + (fee ? LISTING_FEE.priceLevel : 0), 0, 1),
    mood: active.reduce((a, d) => a + d.mood, 0) + (fee ? LISTING_FEE.mood : 0),
  };
}

// ——— all together ———

export interface MoneyEffects {
  /** multiplier on the revenue per user (1 with the default settings) */
  arpu: number;
  /** 0..1 price position the market sees (0.5 = market price) */
  priceLevel: number;
  /** satisfaction points (negative: the users are annoyed) */
  mood: number;
  ads?: AdsView;
  sub?: SubView;
  commission?: CommissionView;
}

/** models paid through a payment provider (the player's payment platform lowers the fees) */
const PAID_MODELS = new Set(['options', 'sale', 'in-app', 'license']);

/** what the monetization settings do for a product; `change` tries other settings (the estimate before validating) */
export function moneyEffects(s: GameState, data: GameData, p: Product, change: { price?: number; settings?: Partial<MonetizationState> } = {}): MoneyEffects {
  const model = revenueModel(data, p.revenueModel);
  const price = change.price ?? p.price;
  if (!model) return { arpu: 1, priceLevel: 0.5, mood: 0 };
  const st = moneySettings(change.settings ? { ...p, money: { ...p.money, ...change.settings } } : p);
  const fx = platformEffects(s, data, p);
  switch (model.id) {
    case 'ads': {
      const ads = adsView(s, data, p, st, price, fx);
      const mood = -ANNOY_MOOD * Math.max(0, ads.ratio - ANNOY_FREE) - (ads.targeting === 'behavioral' ? 1 : 0);
      return { arpu: ads.formatsRel * ads.salesRel * ads.targetingRel, priceLevel: clamp(0.5 * Math.pow(ads.ratio, 0.7), 0, 1), mood: Math.max(-15, mood) + 0, ads };
    }
    case 'subscription': {
      const sub = subView(s, data, p, model, st, price, fx);
      return { arpu: sub.arpu, priceLevel: sub.priceLevel, mood: sub.mood, sub };
    }
    case 'commission': {
      const commission = commissionView(s, data, p, model, st, price, fx);
      return { arpu: commission.arpu, priceLevel: commission.priceLevel, mood: commission.mood, commission };
    }
    default: {
      const fees = PAID_MODELS.has(model.id) ? 1 - PAYMENT_FEES * (fx.paymentFees - 1) : 1;
      return { arpu: fees, priceLevel: priceLevelOf(model, price), mood: 0 };
    }
  }
}

/** multiplier on the revenue per user (read by revenuePerUser) */
export function moneyArpu(s: GameState, data: GameData, p: Product): number {
  return moneyEffects(s, data, p).arpu;
}
