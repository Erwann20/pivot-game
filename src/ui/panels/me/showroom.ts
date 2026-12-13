// What the « Train de vie » showroom shows for each item of the catalogue (read only): its price today, whether the
// founder owns it, can pay for it now, is still saving for it, or must wait for its era; and the next dream, the
// closest thing he cannot afford yet.
import type { GameState } from '../../../engine/core/types';
import type { WealthState } from '../../../engine/core/wealthTypes';
import { yearOf } from '../../../engine/core/util';
import { eraPrice, homeMoveCost, LIFESTYLE, lifestyleDef, lifestyleOpen, LUXURY_SELL_FEE, readWealth, tripStrength, type LifestyleDef, type LifestyleKind } from '../../../engine/systems/wealth';

export type OfferState = 'owned' | 'buy' | 'short' | 'soon';

export interface Offer {
  def: LifestyleDef;
  state: OfferState;
  /** price today (0 for a rented home) */
  price: number;
  /** monthly cost today (rent, upkeep) */
  monthly: number;
  /** personal money needed to get it now (a home: price and fees minus the sale of the current one) */
  need: number;
  /** what is still missing, and the share of the way done (0..1) */
  missing: number;
  progress: number;
  /** owned: value today, and what a sale brings back */
  value: number;
  resale: number;
  /** trips: share of the effect if taken today (less when the last trip is recent), and days since the last one */
  strength: number;
}

export const SHOP_TABS: { id: LifestyleKind; label: string }[] = [
  { id: 'home', label: 'Logement' },
  { id: 'car', label: 'Voitures' },
  { id: 'luxury', label: 'Plaisirs' },
  { id: 'trip', label: 'Vacances' },
];

function offerOf(g: GameState, w: WealthState, def: LifestyleDef): Offer {
  const day = g.clock.day;
  const cash = Math.max(0, g.founder.cash);
  const price = eraPrice(def.price, day);
  const monthly = eraPrice(def.monthly, day);
  const base = { def, price, monthly, value: 0, resale: 0, strength: 1 };
  const luxury = def.kind === 'luxury' ? w.luxuries.find((x) => x.id === def.id) : undefined;
  const owned = def.kind === 'home' ? w.home === def.id : def.kind === 'car' ? w.car === def.id : !!luxury;
  if (owned) {
    const value = def.kind === 'home' ? w.homeValue : def.kind === 'car' ? w.carValue : luxury?.value ?? 0;
    const resale = def.kind === 'luxury' ? Math.round(value * (1 - LUXURY_SELL_FEE)) : Math.round(value);
    return { ...base, state: 'owned', need: 0, missing: 0, progress: 1, value, resale };
  }
  const need = def.kind === 'home' ? homeMoveCost(w, def, day) : def.kind === 'car' ? price - w.carValue : price;
  const strength = def.kind === 'trip' ? tripStrength(w, def, day) : 1;
  if (!lifestyleOpen(def, day)) return { ...base, state: 'soon', need, missing: Math.max(0, need - cash), progress: need > 0 ? Math.min(1, cash / need) : 1, strength };
  const missing = Math.max(0, need - cash);
  return { ...base, state: missing > 0 ? 'short' : 'buy', need, missing, progress: need > 0 ? Math.min(1, cash / need) : 1, strength };
}

/** the items of a tab (see the order below); items of a past era are left out unless owned */
export function offersOf(g: GameState, kind: LifestyleKind): Offer[] {
  const w = readWealth(g);
  const year = yearOf(g.clock.day);
  return LIFESTYLE.filter((d) => d.kind === kind)
    .map((d) => offerOf(g, w, d))
    .filter((o) => o.state === 'owned' || o.def.toYear === undefined || year < o.def.toYear)
    // what can be had in this era first, cheapest first; then what is still to come, in the order it arrives
    .sort((a, b) => Number(a.state === 'soon') - Number(b.state === 'soon') || (a.state === 'soon' ? a.def.fromYear - b.def.fromYear : 0) || a.def.price - b.def.price || a.def.monthly - b.def.monthly);
}

export function offerById(g: GameState, id: string): Offer | null {
  const def = lifestyleDef(id);
  return def ? offerOf(g, readWealth(g), def) : null;
}

/** the next dream: what the founder cannot pay for yet and is closest to (a better home or car than his own only) */
export function nextDream(g: GameState): Offer | null {
  const w = readWealth(g);
  const home = lifestyleDef(w.home);
  const car = lifestyleDef(w.car);
  let best: Offer | null = null;
  for (const d of LIFESTYLE) {
    if (d.kind === 'home' && home && d.price + d.monthly * 100 <= home.price + home.monthly * 100) continue;
    if (d.kind === 'car' && car && d.price <= car.price) continue;
    const o = offerOf(g, w, d);
    if (o.state !== 'short') continue;
    if (!best || o.missing < best.missing) best = o;
  }
  return best;
}
