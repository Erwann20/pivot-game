// End of day: energy recovered overnight and on weekends, morale drifting toward what the job gives, resignations.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState, Person } from '../../core/types';
import { clamp, isWeekend } from '../../core/util';
import { techDef, techStage, type TechStage } from '../../core/techs';
import { payLeaver } from '../finance/close';
import { revenueGrowth, runwayMonths } from '../finance/selectors';
import { FOUNDER_SPAN, hasArrived, managedCount, marketSalary, officeOf, traitSum, unmanagedCount } from './rules';
import { EXHAUSTED, firstName, productOf } from './work';

/** below this morale an employee may resign */
export const RESIGN_MORALE = 30;
/** under this morale the player gets a warning */
export const LOW_MORALE = 35;
/** morale of the people a manager leads */
export const MANAGED_MORALE = 4;

export interface MoraleFactor {
  label: string;
  value: number;
}

const STAGE_MORALE: Record<TechStage, [number, string]> = {
  future: [0, ''],
  emerging: [6, 'Technologie émergente, passionnante'],
  trendy: [4, 'Technologie à la mode'],
  dominant: [0, ''],
  declining: [-4, 'Technologie en déclin'],
  obsolete: [-10, 'Technologie dépassée'],
};

/** what pulls a person's morale up or down today (the morale drifts toward base + sum of the values) */
export function moraleFactors(s: GameState, data: GameData, p: Person): MoraleFactor[] {
  const out: MoraleFactor[] = [];
  const add = (label: string, value: number) => {
    if (Math.round(value) !== 0) out.push({ label, value: Math.round(value) });
  };
  if (!p.founder) {
    const market = marketSalary(s, data, p.role, p.seniority);
    if (market > 0) {
      const v = clamp((p.salary / market - 1) * 80, -25, 15);
      add(v >= 0 ? 'Bien payé pour le marché' : 'Payé sous le marché', v);
    }
    if (!p.task) add('Rien à faire', -4);
    const n = unmanagedCount(s);
    if (n > FOUNDER_SPAN) add('Équipe trop grande sans manager', -Math.min(12, (n - FOUNDER_SPAN) * 2));
    else if (managedCount(s) > 0 && p.role !== 'manager') add('Bien encadré par un manager', MANAGED_MORALE);
  }
  if (p.energy < 40) add(p.energy < EXHAUSTED ? 'Épuisement' : 'Fatigue', -(40 - p.energy) * 0.4 - (p.energy < EXHAUSTED ? 4 : 0));
  const product = p.task ? productOf(s, p.task) : undefined;
  const techId = product?.stack.lang ?? (p.task?.kind === 'training' ? p.task.techId : undefined);
  if (techId && data.techs.some((t) => t.id === techId)) {
    const [v, label] = STAGE_MORALE[techStage(s, techDef(data, techId))];
    add(label, v);
  }
  add(officeOf(s, data).comfort >= 0 ? 'Bureau agréable' : 'Bureau inconfortable', officeOf(s, data).comfort * 250 * (p.founder ? 0.5 : 1));
  const c = s.company;
  if (c.cash < 0) add('La trésorerie est dans le rouge', p.founder ? -15 : -10);
  else if (runwayMonths(s, data) < 3) add('La société manque d’argent', p.founder ? -8 : -5);
  if (revenueGrowth(s) > 0.05) add('Les revenus grimpent', 4);
  add('Caractère', traitSum(data, p, 'morale'));
  return out;
}

export function moraleTarget(s: GameState, data: GameData, p: Person): number {
  const base = p.founder ? 72 : 65;
  return clamp(base + moraleFactors(s, data, p).reduce((a, f) => a + f.value, 0), 0, 100);
}

/** end of day for the team (called from teamSystem.day) */
export function moodDay(s: GameState, ctx: Ctx): void {
  const { data, rng } = ctx;
  const weekend = isWeekend(s.clock.day);
  const leaving: Person[] = [];
  const managed = unmanagedCount(s) === 0 && managedCount(s) > 0;
  for (const p of s.people) {
    if (!hasArrived(s, p)) continue;
    // energy: a night (or a weekend day) of rest, faster when tired
    p.energy = clamp(p.energy + (weekend ? 12 : 4) + 0.1 * (100 - p.energy), 0, 100);
    // morale drifts toward its target
    const before = p.morale;
    const target = moraleTarget(s, data, p);
    p.morale = clamp(p.morale + (target - p.morale) * 0.1 + rng.gauss() * 0.6, 0, 100);
    if (before >= LOW_MORALE && p.morale < LOW_MORALE) {
      ctx.notify(p.founder ? 'Ton moral est au plus bas' : `${firstName(p)} n’a plus le moral : risque de démission`, 'team', { tab: 'equipe', id: `person:${p.id}` });
    }
    // a manager hears it coming and keeps half of those who would leave
    const kept = managed ? 0.5 : 1;
    if (!p.founder && !weekend && p.morale < RESIGN_MORALE && rng.chance(((RESIGN_MORALE - p.morale) / RESIGN_MORALE) * 0.05 * kept)) leaving.push(p);
  }
  for (const p of leaving) resign(s, ctx, p);
}

/** a person leaves on their own: last pay, desk freed, the others feel it */
export function resign(s: GameState, ctx: Ctx, p: Person): void {
  payLeaver(s, ctx, p);
  s.people = s.people.filter((x) => x.id !== p.id);
  for (const o of s.people) if (!o.founder) o.morale = clamp(o.morale - 3, 0, 100);
  ctx.notify(`${p.name} démissionne : son poste est libre`, 'team', { tab: 'equipe' });
  ctx.log(`Démission de ${p.name}`, 'team');
}
