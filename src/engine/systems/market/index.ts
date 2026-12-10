// Market: potential users per product type, competitors, acquisition and churn shares.
// Shared market math in model.ts (also used by the products system), competitors' life in competitors.ts.
import type { System } from '../../core/ctx';
import type { GameData, GameState, Id } from '../../core/types';
import { productActor } from '../products/rules';
import { competitorsDay, competitorsMonth, marketContextOf, spawnCompetitors } from './competitors';
import { potentialAt, productType, relativeAttraction } from './model';

export const marketSystem: System = {
  id: 'market',
  start(s, ctx) {
    spawnCompetitors(s, ctx, false);
  },
  day(s, ctx) {
    spawnCompetitors(s, ctx, true);
    competitorsDay(s, ctx);
  },
  month: competitorsMonth,
};

export interface MarketShare {
  id: Id;
  name: string;
  color: string;
  users: number;
  share: number;
  player: boolean;
}

/** color of the player's products in the market charts */
export const PLAYER_COLOR = '#E5484D';

/** people in the country who could use this kind of product today */
export function potentialUsers(s: GameState, data: GameData, typeId: Id): number {
  return Math.round(potentialAt(s, data, typeId));
}

/** player products and competitors of a product type, biggest first */
export function marketShares(s: GameState, _data: GameData, typeId: Id): MarketShare[] {
  const list: MarketShare[] = [];
  for (const p of s.products)
    if (p.typeId === typeId && p.stage === 'live') list.push({ id: p.id, name: p.name, color: PLAYER_COLOR, users: p.users, share: 0, player: true });
  for (const c of s.competitors)
    if (c.typeId === typeId && c.alive) list.push({ id: c.id, name: c.name, color: c.color, users: c.users, share: 0, player: false });
  const total = list.reduce((a, x) => a + x.users, 0);
  for (const x of list) x.share = total > 0 ? x.users / total : 0;
  return list.sort((a, b) => b.users - a.users || a.name.localeCompare(b.name));
}

/** how attractive a live product is compared with its market (1 = average, above 1 = it wins users from the others) */
export function productAttraction(s: GameState, data: GameData, productId: Id): number {
  const p = s.products.find((x) => x.id === productId);
  const type = p && productType(data, p.typeId);
  if (!p || !type) return 1;
  return relativeAttraction(productActor(s, data, p), marketContextOf(s, data, type));
}

export { competitorMonthlyResult, competitorRevenuePerUser } from './competitors';
export { adsClimate, arpuTrend, countryScale, featureLevels, priceLevelOf } from './model';
