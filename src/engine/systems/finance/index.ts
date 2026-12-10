// Company finances: month close and recurring costs, loans, business angels, cap table, valuation,
// founder's fortune, bankruptcy. STUB written by the engine skeleton: the team-and-finance agent replaces the bodies.
import type { Ctx, System } from '../../core/ctx';
import { fail, type CommandResult, type FinanceCommand } from '../../core/commands';
import type { GameData, GameState } from '../../core/types';
import { FOUNDER_ID } from '../../core/util';

export const financeSystem: System = {
  id: 'finance',
  month(s) {
    const c = s.company;
    c.months.push(c.current);
    c.current = { month: c.current.month + 1, lines: {} };
  },
};

export function handleFinanceCommand(_s: GameState, _ctx: Ctx, _cmd: FinanceCommand): CommandResult {
  return fail('Pas encore disponible.');
}

/** share of the company the founder owns, 0..1 */
export function founderShare(s: GameState): number {
  const total = s.company.capTable.reduce((a, h) => a + h.shares, 0);
  return total ? (s.company.capTable.find((h) => h.id === FOUNDER_ID)?.shares ?? 0) / total : 0;
}

/** estimated value of the company, € */
export function valuation(s: GameState, _data: GameData): number {
  return Math.max(0, s.company.cash);
}

/** founder's fortune: personal cash + value of the shares (+ later: assets - debts) */
export function fortune(s: GameState, data: GameData): number {
  return s.founder.cash + founderShare(s) * valuation(s, data);
}

/** recurring costs of a month at the current pace (salaries, rent, servers, marketing, loans), € */
export function monthlyCosts(_s: GameState, _data: GameData): number {
  return 0;
}

/** months before the cash runs out at the current pace; Infinity when the company earns money */
export function runwayMonths(_s: GameState, _data: GameData): number {
  return Infinity;
}
