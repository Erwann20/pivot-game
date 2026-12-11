// Shared rules of the team system: office, presence, traits, market salaries, management load.
// Pure helpers (no state change) also read by the finance system and the interface.
import type { GameData, GameState, Id, OfficeDef, Person, Role, Seniority, TraitDef } from '../../core/types';
import { yearOf } from '../../core/util';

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

export function founderOf(s: GameState): Person | undefined {
  return s.people.find((p) => p.founder);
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

/** people one manager can lead without the founder (managers included in no one's count) */
export const SPAN_PER_MANAGER = 6;
/** people a manager leads, by seniority */
export const MANAGER_SPAN: Record<Seniority, number> = { junior: 4, confirmed: 6, senior: 8 };
/** employees the founder coordinates alone before the team slows down */
export const FOUNDER_SPAN = 4;
/** productivity lost per unmanaged employee beyond FOUNDER_SPAN, and the floor */
export const COORDINATION_LOSS = 0.03;
export const COORDINATION_FLOOR = 0.75;

/** people the managers of the company can lead */
export function managerSpan(s: GameState): number {
  return staff(s).filter((p) => p.role === 'manager').reduce((a, p) => a + MANAGER_SPAN[p.seniority], 0);
}

/** employees nobody manages: beyond what the managers handle */
export function unmanagedCount(s: GameState): number {
  const st = staff(s);
  const managers = st.filter((p) => p.role === 'manager').length;
  return Math.max(0, st.length - managers - managerSpan(s));
}

/** employees led by a manager */
export function managedCount(s: GameState): number {
  const st = staff(s);
  const managers = st.filter((p) => p.role === 'manager').length;
  return Math.min(st.length - managers, managerSpan(s));
}

/** productivity of the employees: a team that grows beyond a handful without a manager loses time coordinating */
export function coordinationFactor(s: GameState): number {
  return Math.max(COORDINATION_FLOOR, 1 - COORDINATION_LOSS * Math.max(0, unmanagedCount(s) - FOUNDER_SPAN));
}

/** share of the founder's work hours that always goes to running the company (bank, accounts, partners) */
export const FOUNDER_ADMIN = 0.1;

/** share 0.1..0.75 of the founder's work hours not spent producing: running the company, plus leading the team
 *  (grows with unmanaged staff, shrinks with management skill) */
export function founderManagementShare(s: GameState): number {
  const f = founderOf(s);
  if (!f) return 0;
  const n = unmanagedCount(s);
  return Math.min(0.75, FOUNDER_ADMIN + n * 0.06 * (1.3 - (f.skills.management / 10) * 0.6));
}

/** salary rounded the way the game shows it (to 50 €) */
export function roundSalary(v: number): number {
  return Math.round(v / 50) * 50;
}
