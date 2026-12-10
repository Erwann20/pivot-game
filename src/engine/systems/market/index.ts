// Market: potential users per product type, competitors, acquisition and churn shares.
// STUB written by the engine skeleton: the products-and-market agent replaces the bodies, keeping the exported signatures.
import type { System } from '../../core/ctx';
import type { GameData, GameState, Id } from '../../core/types';

export const marketSystem: System = { id: 'market' };

export interface MarketShare {
  id: Id;
  name: string;
  color: string;
  users: number;
  share: number;
  player: boolean;
}

/** people in the country who could use this kind of product today */
export function potentialUsers(_s: GameState, _data: GameData, _typeId: Id): number {
  return 0;
}

/** player products and competitors of a product type, biggest first */
export function marketShares(_s: GameState, _data: GameData, _typeId: Id): MarketShare[] {
  return [];
}
