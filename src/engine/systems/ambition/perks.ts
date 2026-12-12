// What the big projects of the company (projects.ts) change in other systems, read from the state only.
// Leaf module (only core imports): the products, crises and finance systems read it without importing the ambition system.
import type { ProjectRun } from '../../core/ambitionTypes';
import type { GameState } from '../../core/types';

/** technology shifts of the eras (pressure.ts): products that do not follow lose users */
export type ShiftId = 'web2' | 'mobile' | 'cloud' | 'ai';

/** runs whose effect holds today: delivered, not stopped, and within their duration */
export function activeRuns(s: GameState, defId?: string): ProjectRun[] {
  const day = s.clock.day;
  return (s.ambition?.projects ?? []).filter((r) => r.status === 'done' && (!defId || r.defId === defId) && (r.untilDay === null || r.untilDay >= day));
}

function strengthOf(s: GameState, defId: string): number {
  return activeRuns(s, defId).reduce((a, r) => Math.max(a, r.strength), 0);
}

/** research lab: work of a research project (1 = normal) */
export function researchWorkMul(s: GameState): number {
  const k = strengthOf(s, 'lab');
  return k > 0 ? Math.max(0.45, 1 - 0.4 * k) : 1;
}

/** research lab: success chance added to a research project */
export function researchChanceBonus(s: GameState): number {
  return 0.08 * strengthOf(s, 'lab');
}

/** patent bank: months added before the competitors copy the player's innovations */
export function copyDelayMonths(s: GameState): number {
  return Math.round(6 * strengthOf(s, 'patents'));
}

/** patent bank: weight of the patent lawsuits (1 = normal) */
export function patentShield(s: GameState): number {
  return 1 - Math.min(0.85, 0.55 * strengthOf(s, 'patents'));
}

/** lobbying: how often the regulators move (antitrust, personal data, class actions), and their fines (1 = normal) */
export function lobbyFactor(s: GameState): { weight: number; fine: number } {
  return activeRuns(s, 'lobby').length ? { weight: 0.5, fine: 0.7 } : { weight: 1, fine: 1 };
}

/** technology bets: the company is ready for a shift (all its products follow) */
export function betReady(s: GameState, shift: ShiftId): boolean {
  return (s.ambition?.projects ?? []).some((r) => r.defId === `bet-${shift}` && r.status === 'done');
}

/** technology bets: revenue per user added for good (mobile advertising, AI services), 0 = none */
export function projectArpu(s: GameState): number {
  let k = 0;
  for (const r of s.ambition?.projects ?? []) {
    if (r.status !== 'done') continue;
    if (r.defId === 'bet-mobile') k += 0.05 * r.strength;
    else if (r.defId === 'bet-ai') k += 0.1 * r.strength;
  }
  return k;
}

/** cloud bet: share of the monthly server bill saved */
export function serverSaving(s: GameState): number {
  const r = (s.ambition?.projects ?? []).find((x) => x.defId === 'bet-cloud' && x.status === 'done');
  return r ? Math.min(0.45, 0.3 * r.strength) : 0;
}

/** company money placed (payouts.ts), € */
export function placedCash(s: GameState): number {
  const t = s.ambition?.treasury;
  return t ? t.placed + (t.pending?.amount ?? 0) : 0;
}
