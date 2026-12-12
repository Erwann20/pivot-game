// What a « service maison » (an engine brick: ad server, payment, cloud…) is worth to the products that use it, in
// euros per month: the same game without it (the brick not yet live, the outside provider back at its prices) against
// the game as it is. What an outside provider takes from a product that has no service of its own. Interface only:
// reads the engine's rules, changes nothing.
import type { GameState, Product } from '../../../engine/core/types';
import { DATA } from '../../../engine/data';
import { cloudView } from '../../../engine/systems/infra';
import { adsView, moneySettings } from '../../../engine/systems/monetization/effects';
import { platformEffects } from '../../../engine/systems/platforms/effects';
import { bricksOf, servedBy, thirdParty, type ProviderFamily } from '../../../engine/systems/platforms/rules';
import { contractRevenue, monthlyRevenueRate, serverMonthlyCost } from '../../../engine/systems/products';

export interface ServiceValue {
  /** per month, €: revenue with the service minus revenue without it */
  revenue: number;
  /** per month, €: hosting saved thanks to the service (positive = cheaper with it) */
  hosting: number;
  /** revenue + hosting */
  gain: number;
}

/** the same game with the service not live: its effects vanish, the outside provider bills again */
function without(g: GameState, b: Product): GameState {
  return { ...g, products: g.products.map((x) => (x.id === b.id ? { ...x, stage: 'building' as const } : x)) };
}

/** what a product pays each month for its servers (hosting offer or cloud; its own machines are not billed by usage) */
export function hostingCost(g: GameState, p: Product): number {
  if (p.stage !== 'live') return 0;
  if (p.host === 'cloud') return cloudView(g, DATA, p).cloudCost ?? 0;
  if (p.host) return 0;
  return p.servers * serverMonthlyCost(DATA, p) * platformEffects(g, DATA, p).serverCost;
}

/** what service b brings to product p each month */
export function serviceValue(g: GameState, b: Product, p: Product): ServiceValue {
  if (b.stage !== 'live' || p.stage !== 'live') return { revenue: 0, hosting: 0, gain: 0 };
  const g0 = without(g, b);
  const revenue = monthlyRevenueRate(g, DATA, p) - monthlyRevenueRate(g0, DATA, p);
  const hosting = hostingCost(g0, p) - hostingCost(g, p);
  const out = { revenue: Math.round(revenue), hosting: Math.round(hosting), gain: Math.round(revenue + hosting) };
  // the outside providers are computed for the day: compute them again on the real game
  thirdParty(g, 'ads');
  return out;
}

/** what service b brings to all the products it serves each month, product by product */
export function brickValue(g: GameState, b: Product): { gain: number; products: { p: Product; v: ServiceValue }[] } {
  const products = servedBy(g, b).map((p) => ({ p, v: serviceValue(g, b, p) }));
  return { gain: products.reduce((a, x) => a + x.v.gain, 0), products };
}

/** what all the services plugged into p bring it each month */
export function servicesGain(g: GameState, p: Product): number {
  return bricksOf(g, p).reduce((a, b) => a + serviceValue(g, b, p).gain, 0);
}

/** what an outside provider of a family takes from a product each month, € (null when it can't be told in euros) */
export function providerTake(g: GameState, p: Product, family: ProviderFamily): number | null {
  if (p.stage !== 'live') return null;
  const t = thirdParty(g, family);
  if (family === 'hosting') {
    const cost = hostingCost(g, p);
    return cost > 0 ? Math.round(cost * (1 - 1 / t.markup)) : null;
  }
  if (family === 'ads') {
    if (p.revenueModel !== 'ads') return null;
    const v = adsView(g, DATA, p, moneySettings(p));
    if (v.sales !== 'network') return null;
    const c = v.network.commission;
    const ads = Math.max(0, monthlyRevenueRate(g, DATA, p) - contractRevenue(p, g.clock.day));
    return Math.round((ads * c) / Math.max(0.05, 1 - c));
  }
  return null;
}
