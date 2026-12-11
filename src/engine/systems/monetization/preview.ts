// The estimate shown before the player validates a monetization change: revenue per user, departures and arrivals,
// as relative changes (0.12 = +12 %). Reads the product rules, so it lives apart from effects.ts (which they read).
import type { GameData, GameState, MonetizationState, Product } from '../../core/types';
import { clamp } from '../../core/util';
import { churnRate, productType, satisfactionWord, segmentAttraction, type Actor } from '../market/model';
import { productActor, revenuePerUser } from '../products/rules';
import { moneyEffects } from './effects';

export interface MoneyPreview {
  /** revenue per user */
  revenue: number;
  /** users leaving each day */
  churn: number;
  /** new users coming each day (attraction and word of mouth) */
  arrivals: number;
}

export interface MoneyChange {
  price?: number;
  settings?: Partial<MonetizationState>;
}

/** the product with other settings (not saved) */
export function withChange(p: Product, change: MoneyChange): Product {
  return { ...p, price: change.price ?? p.price, money: change.settings ? { ...p.money, ...change.settings } : p.money };
}

function attraction(data: GameData, p: Product, a: Actor): number {
  const type = productType(data, p.typeId);
  if (!type) return 1;
  return type.segments.reduce((sum, seg) => sum + seg.share * segmentAttraction(a, seg), 0);
}

/** what a change would do, compared with now; the satisfaction is taken once it has settled */
export function previewMoney(s: GameState, data: GameData, p: Product, change: MoneyChange): MoneyPreview {
  const q = withChange(p, change);
  const r0 = revenuePerUser(s, data, p);
  const r1 = revenuePerUser(s, data, q);
  const a0 = productActor(s, data, p);
  const a1 = productActor(s, data, q);
  const moodDiff = moneyEffects(s, data, q).mood - moneyEffects(s, data, p).mood;
  // both sides read the satisfaction (a product launched today has none yet: the usual 70)
  const sat0 = a0.satisfaction ?? 70;
  const sat1 = clamp(sat0 + moodDiff, 0, 100);
  a0.satisfaction = sat0;
  a1.satisfaction = sat1;
  const c0 = churnRate(a0, 1);
  const c1 = churnRate(a1, 1);
  const word = (sat: number) => 0.6 + 0.4 * satisfactionWord(sat);
  const in0 = attraction(data, p, a0) * word(sat0);
  const in1 = attraction(data, q, a1) * word(sat1);
  return {
    revenue: r0 > 0 ? r1 / r0 - 1 : r1 > 0 ? 1 : 0,
    churn: c0 > 0 ? c1 / c0 - 1 : 0,
    arrivals: in0 > 0 ? in1 / in0 - 1 : 0,
  };
}
