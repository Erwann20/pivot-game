// Prices of the day and value of what the founder owns. Read only: prices come from the era's trend and the noise kept
// in the state, so the interface reads them without drawing random numbers.
import type { GameState } from '../../core/types';
import type { AssetId, Holding, WealthState } from '../../core/wealthTypes';
import { curveAt, yearOf } from '../../core/util';
import { assetDef } from './data';

/** the price trend of an asset class on a day (without this month's noise) */
export function assetTrend(w: WealthState | null | undefined, asset: AssetId, day: number): number {
  if (asset === 'savings') return 1;
  if (asset === 'crypto') return w?.crypto ? Math.exp(curveAt(w.crypto, yearOf(day))) : 1;
  return curveAt(assetDef(asset).curve, yearOf(day));
}

/** the price of an asset class today: trend × (1 + noise) */
export function assetPrice(w: WealthState | null | undefined, asset: AssetId, day: number): number {
  return assetTrend(w, asset, day) * (1 + (w?.noise[asset] ?? 0));
}

/** crypto opens once its curve is drawn (2009) */
export function assetOpen(w: WealthState | null | undefined, asset: AssetId, day: number): boolean {
  if (asset === 'crypto') return !!w?.crypto && yearOf(day) >= 2009;
  return yearOf(day) >= assetDef(asset).fromYear;
}

export function holdingValue(w: WealthState, h: Holding, day: number): number {
  return h.units * assetPrice(w, h.asset, day);
}

export function holdingOf(w: WealthState, asset: AssetId): Holding | undefined {
  return w.holdings.find((h) => h.asset === asset);
}

/** investments (savings, stocks, real estate, crypto), € */
export function investmentsValue(w: WealthState, day: number): number {
  return w.holdings.reduce((a, h) => a + holdingValue(w, h, day), 0);
}

/** business angel stakes still alive, at the valuation of their last round, € */
export function stakesValue(w: WealthState): number {
  return w.angels.reduce((a, x) => a + (x.status === 'alive' ? x.stake * x.value : 0), 0);
}

/** what the company owes the founder: only while the company he lent to is alive */
export function loanValue(s: GameState, w: WealthState): number {
  return s.status === 'playing' && w.loanCompany === s.company.foundedDay ? w.loan : 0;
}

/** pleasures owned (watch, painting, yacht...), at their value before resale fees, € */
export function luxuriesValue(w: WealthState): number {
  return (w.luxuries ?? []).reduce((a, x) => a + x.value, 0);
}

export interface WealthParts {
  investments: number;
  stakes: number;
  /** home bought and car */
  property: number;
  /** pleasures owned */
  luxury: number;
  loan: number;
}

export function wealthParts(s: GameState, w: WealthState): WealthParts {
  return { investments: investmentsValue(w, s.clock.day), stakes: stakesValue(w), property: w.homeValue + w.carValue, luxury: luxuriesValue(w), loan: loanValue(s, w) };
}

export function partsTotal(p: WealthParts): number {
  return p.investments + p.stakes + p.property + p.luxury + p.loan;
}
