// What the player's platform products (ad-tech, payment, cloud, analytics, login, recommendation...) bring to one of
// his products. Contract shared by the monetization, infrastructure and ecosystem systems: they read these multipliers,
// the ecosystem system computes them. Neutral values (no platform) keep the game as it was.
import type { GameData, GameState, Product } from '../../core/types';
import { clamp } from '../../core/util';
import { brickCommission, brickDef, bricksOf, brickStrength, familyOf, outsideFamilies, scaledEffect, thirdParty } from './rules';

export interface PlatformEffects {
  /** multiplier on the price advertisers pay (own ad server, ad network, DSP...) */
  adPrice: number;
  /** multiplier on the share of ad slots sold */
  adFill: number;
  /** share of ad revenue kept by an outside intermediary when the player sells through his own ad-tech; null = default */
  adCommission: number | null;
  /** multiplier on payment fees (lower is better) */
  paymentFees: number;
  /** multiplier on hosting and server costs (own cloud, CDN) */
  serverCost: number;
  /** 0..1, how precise the usage data of the product is (analytics) */
  analytics: number;
  /** multiplier on sign-ups (single sign-on, identity) */
  conversion: number;
  /** multiplier on churn (recommendation engine; below 1 = users stay longer) */
  churn: number;
  /** added by the ecosystem: multiplier on the commission the outside ad network keeps when the player has no ad-tech
   *  of his own plugged into the product (above 1 = the network squeezes him as the market matures and concentrates) */
  adNetworkFee: number;
}

export const NEUTRAL_EFFECTS: PlatformEffects = {
  adPrice: 1,
  adFill: 1,
  adCommission: null,
  paymentFees: 1,
  serverCost: 1,
  analytics: 0,
  conversion: 1,
  churn: 1,
  adNetworkFee: 1,
};

/** an outage of a brick hurts the products that depend on it: more departures, fewer sign-ups (per share of the day down) */
export const OUTAGE_CHURN = 0.8;
export const OUTAGE_CONVERSION = 0.4;
/** each ad-tech brick after the first plugged into a product adds this to the ad price, times its strength */
export const CHAIN_BONUS = 0.05;

/** effects of the player's platforms on a product: the live bricks plugged into it (by level and scale; a brick down
 *  or of poor quality hurts), and outside providers' prices for the families it has no brick of */
export function platformEffects(s: GameState, data: GameData, p: Product): PlatformEffects {
  const bricks = s.products.length > 1 ? bricksOf(s, p).filter((b) => b.stage === 'live') : [];
  const outside = outsideFamilies(s, p);
  if (!bricks.length && !s.competitors.length) return NEUTRAL_EFFECTS;
  const e: PlatformEffects = { ...NEUTRAL_EFFECTS };
  let analyticsMiss = 1;
  let adBricks = 0;
  let adStrength = 0;
  for (const b of bricks) {
    const def = brickDef(b.typeId);
    if (!def) continue;
    const k = brickStrength(s, data, b);
    const x = scaledEffect(def.effect, k);
    e.adPrice *= x.adPrice;
    e.adFill *= x.adFill;
    e.paymentFees *= x.paymentFees;
    e.serverCost *= x.serverCost;
    e.conversion *= x.conversion;
    e.churn *= x.churn;
    analyticsMiss *= 1 - x.analytics;
    const c = brickCommission(def, k);
    if (c !== null) e.adCommission = e.adCommission === null ? c : Math.min(e.adCommission, c);
    if (def.family === 'ads') {
      adBricks++;
      adStrength += Math.max(0, k);
    }
    // dependency: when the brick is down, the product suffers with it
    const down = b.downtime ?? 0;
    e.churn *= 1 + OUTAGE_CHURN * down;
    e.conversion *= 1 - OUTAGE_CONVERSION * down;
  }
  if (adBricks > 1) e.adPrice *= 1 + CHAIN_BONUS * (adBricks - 1) * (adStrength / adBricks);
  e.analytics = clamp(1 - analyticsMiss, 0, 1);
  // outside providers take their share where the player has no brick of his own
  for (const f of outside) {
    const markup = thirdParty(s, f).markup;
    if (f === 'ads') e.adNetworkFee = markup;
    else if (f === 'payment') e.paymentFees *= markup;
    else e.serverCost *= markup;
  }
  e.adFill = clamp(e.adFill, 0.5, 1.7);
  e.adPrice = clamp(e.adPrice, 0.5, 3);
  e.paymentFees = clamp(e.paymentFees, 0.35, 1.5);
  e.serverCost = clamp(e.serverCost, 0.4, 1.5);
  e.conversion = clamp(e.conversion, 0.6, 1.5);
  e.churn = clamp(e.churn, 0.6, 1.8);
  return e;
}

/** what one brick brings to each product it serves, for the interface (same rules as platformEffects) */
export function brickContribution(s: GameState, data: GameData, b: Product): Partial<Omit<PlatformEffects, 'adNetworkFee'>> {
  const def = brickDef(b.typeId);
  if (!def || b.stage !== 'live') return {};
  const k = brickStrength(s, data, b);
  const x = scaledEffect(def.effect, k);
  const out: Partial<PlatformEffects> = {};
  if (def.effect.adPrice) out.adPrice = x.adPrice;
  if (def.effect.adFill) out.adFill = x.adFill;
  if (def.effect.paymentFees) out.paymentFees = x.paymentFees;
  if (def.effect.serverCost) out.serverCost = x.serverCost;
  if (def.effect.analytics) out.analytics = x.analytics;
  if (def.effect.conversion) out.conversion = x.conversion;
  if (def.effect.churn) out.churn = x.churn;
  const c = brickCommission(def, k);
  if (c !== null) out.adCommission = c;
  return out;
}

export { familyOf };
