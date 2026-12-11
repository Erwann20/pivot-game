// What each person produced this month (features delivered, tickets answered, users won, deals signed...), so the
// player sees what every role brings. A leaf module: the products system records into it without importing the team.
import type { GameState, OutputKey, Person, PersonOutput } from '../../core/types';
import { monthIndex } from '../../core/util';

/** the person's output of the running month (rolled over to lastOutput when a new month starts) */
export function currentOutput(s: GameState, p: Person): PersonOutput {
  const month = monthIndex(s.clock.day);
  if (!p.output || p.output.month !== month) {
    if (p.output && p.output.month < month) p.lastOutput = p.output;
    p.output = { month, v: {} };
  }
  return p.output;
}

/** adds to what a person did this month */
export function recordOutput(s: GameState, p: Person | undefined, key: OutputKey, amount: number): void {
  if (!p || !(amount > 0) || !Number.isFinite(amount)) return;
  const o = currentOutput(s, p);
  o.v[key] = (o.v[key] ?? 0) + amount;
}

/** at the start of a month: last month's output becomes lastOutput for everyone */
export function rollOutputs(s: GameState): void {
  for (const p of s.people) currentOutput(s, p);
}

/** what a person did in the last closed month, or an empty record */
export function lastMonthOutput(s: GameState, p: Person): Partial<Record<OutputKey, number>> {
  const prev = monthIndex(s.clock.day) - 1;
  if (p.output?.month === prev) return p.output.v;
  return p.lastOutput?.month === prev ? p.lastOutput.v : {};
}

/** what a person did in the running month */
export function thisMonthOutput(s: GameState, p: Person): Partial<Record<OutputKey, number>> {
  return p.output?.month === monthIndex(s.clock.day) ? p.output.v : {};
}
