// Shared rules of the team system: office, presence, traits, market salaries, management load.
// Pure helpers (no state change) also read by the finance system and the interface.
import type { GameData, GameState, Id, OfficeDef, Person, Role, Seniority, TraitDef } from '../../core/types';
import { yearOf } from '../../core/util';
import { founderOf, reportsOf } from './org';
import { founderLoad, LOAD_CAP } from './load';

export { founderOf, coordinationFactor } from './org';
export { FOUNDER_ADMIN } from './load';

export function officeOf(s: GameState, data: GameData): OfficeDef {
  return data.offices.find((o) => o.id === s.company.office) ?? data.offices[0];
}

/** desk indexes nobody uses (people hired but not yet arrived keep their desk) */
export function freeDesks(s: GameState, data: GameData): number[] {
  const used = new Set(s.people.map((p) => p.desk));
  return Array.from({ length: officeOf(s, data).desks }, (_, i) => i).filter((i) => !used.has(i));
}

/** a hired person shows up at the office from hiredDay on (before that, the desk is kept but nobody sits there) */
export function hasArrived(s: GameState, p: Person): boolean {
  return p.hiredDay <= s.clock.day;
}

/** people in the office today (founder included) */
export function presentPeople(s: GameState): Person[] {
  return s.people.filter((p) => hasArrived(s, p));
}

/** employees in the office today (founder excluded) */
export function staff(s: GameState): Person[] {
  return s.people.filter((p) => !p.founder && hasArrived(s, p));
}

export function traitDefs(data: GameData, p: { traits: Id[] }): TraitDef[] {
  return p.traits.map((t) => data.traits.find((d) => d.id === t)).filter((d): d is TraitDef => !!d);
}

/** product of a multiplier effect over a person's traits (1 when none) */
export function traitMul(data: GameData, p: { traits: Id[] }, key: 'output' | 'energyDrain' | 'learning' | 'bugs' | 'salaryAsk'): number {
  return traitDefs(data, p).reduce((m, t) => m * (t.effects[key] ?? 1), 1);
}

/** sum of an offset effect over a person's traits (0 when none) */
export function traitSum(data: GameData, p: { traits: Id[] }, key: 'morale'): number {
  return traitDefs(data, p).reduce((m, t) => m + (t.effects[key] ?? 0), 0);
}

/** wages rise a little every year (2 % a year from 2000) */
export function eraSalaryIndex(day: number): number {
  return 1 + 0.02 * Math.max(0, yearOf(day) - 2000);
}

/** monthly employer cost the market pays for this role and seniority, in the company's country and region, today */
export function marketSalary(s: GameState, data: GameData, role: Role, seniority: Seniority): number {
  const def = data.roles.find((r) => r.id === role);
  const country = data.countries.find((c) => c.id === s.country) ?? data.countries[0];
  const region = country.regions.find((r) => r.id === s.region);
  return (def?.salary[seniority] ?? 0) * country.salaryIndex * (region?.costIndex ?? 1) * eraSalaryIndex(s.clock.day);
}

/** employees the founder follows well alone with no management skill (his span grows with management, org.ts) */
export const FOUNDER_SPAN = 3;
/** people a hired manager follows well, by seniority (about their usual management skill, see org.ts spanOf) */
export const MANAGER_SPAN: Record<Seniority, number> = { junior: 4, confirmed: 6, senior: 7 };

/** employees who report to the founder directly (beyond his span, the team slows down) */
export function unmanagedCount(s: GameState): number {
  const f = founderOf(s);
  return f ? reportsOf(s, f).length : 0;
}

/** employees led by someone else than the founder */
export function managedCount(s: GameState): number {
  return Math.max(0, staff(s).length - unmanagedCount(s));
}

/** share 0.1..0.85 of the founder's work hours not spent on his own work: running the company, the people who report
 *  to him, and everything nobody else handles (load.ts) */
export function founderManagementShare(s: GameState): number {
  return Math.min(LOAD_CAP, founderLoad(s).total);
}

/** salary rounded the way the game shows it (to 50 €) */
export function roundSalary(v: number): number {
  return Math.round(v / 50) * 50;
}
