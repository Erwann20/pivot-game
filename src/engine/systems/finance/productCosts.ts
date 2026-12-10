// TEMPORARY: the products system is meant to export monthlyServerCost() and monthlyMarketing() from
// systems/products/index.ts. Until it does, the month close uses these versions, which only read the state.
// When the products agent's versions exist, finance/close.ts should import them from '../products' instead.
import type { GameData, GameState } from '../../core/types';

/** monthly cost of the infrastructure of all open products: servers (or plans) x monthly cost of each technology of the stack */
export function monthlyServerCost(s: GameState, data: GameData): number {
  let total = 0;
  for (const p of s.products) {
    if (p.stage === 'closed' || p.servers <= 0) continue;
    for (const techId of Object.values(p.stack)) {
      const t = data.techs.find((x) => x.id === techId);
      total += (t?.monthlyCost ?? 0) * p.servers;
    }
  }
  return total;
}

/** monthly marketing budget of all open products */
export function monthlyMarketing(s: GameState, _data: GameData): number {
  return s.products.reduce((a, p) => a + (p.stage === 'closed' ? 0 : Math.max(0, p.marketing)), 0);
}
