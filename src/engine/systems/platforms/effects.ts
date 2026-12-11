// What the player's platform products (ad-tech, payment, cloud, analytics, login, recommendation...) bring to one of
// his products. Contract shared by the monetization, infrastructure and ecosystem systems: they read these multipliers,
// the ecosystem system computes them. Neutral values (no platform) keep the game as it was.
import type { GameData, GameState, Product } from '../../core/types';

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
};

/** effects of the player's platforms on a product; neutral until the ecosystem system fills it in */
export function platformEffects(_s: GameState, _data: GameData, _p: Product): PlatformEffects {
  return NEUTRAL_EFFECTS;
}
