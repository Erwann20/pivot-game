// End of day: energy recovered overnight and on weekends, morale drifting toward what the job gives, resignations.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState, Person } from '../../core/types';
import { clamp, isWeekend } from '../../core/util';
import { techDef, techStage, type TechStage } from '../../core/techs';
import { payLeaver } from '../finance/close';
import { revenueGrowth, runwayMonths } from '../finance/selectors';
import { hasArrived, marketSalary, officeOf, traitSum } from './rules';
import { forgetLead, leadEffect, orgChanged, syncOrg } from './org';
import { DOMAINS, setHead } from './heads';
import { titleMorale } from './titles';
import { loadChanged } from './load';
import { decorEnergy, decorMorale } from '../identity/decor';
import { lifestyleEnergy, lifestyleMorale } from '../wealth';

/** someone leaves: their people go to the lead above, the domains they headed go back to the founder */
export function leaveOrg(s: GameState, p: Person): void {
  // their team stays, without a lead; the org chart is derived again once they are gone (syncOrg, every day)
  forgetLead(s, p);
  p.teamId = undefined;
  if (s.org) for (const d of DOMAINS) if (s.org.heads[d] === p.id) setHead(s, d, null);
  orgChanged();
  loadChanged(s);
}
import { EXHAUSTED, firstName, productOf } from './work';

/** below this morale an employee may resign */
export const RESIGN_MORALE = 30;
/** under this morale the player gets a warning */
export const LOW_MORALE = 35;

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
    // their lead (org.ts): followed well, or one among too many
    const e = leadEffect(s, p);
    if (e.lead && e.over > 0) add(e.lead.founder ? 'Tu as trop de monde en direct' : `${firstName(e.lead)} encadre trop de monde`, e.morale);
    else if (e.lead && e.morale > 0) add(e.lead.founder ? 'Suivi par toi' : `Bien encadré par ${firstName(e.lead)}`, e.morale);
    // their job title (titles.ts): a little pride, or a raise that waits
    for (const f of titleMorale(s, p)) add(f.label, f.value);
  }
  if (p.energy < 40) add(p.energy < EXHAUSTED ? 'Épuisement' : 'Fatigue', -(40 - p.energy) * 0.4 - (p.energy < EXHAUSTED ? 4 : 0));
  const product = p.task ? productOf(s, p.task) : undefined;
  const techId = product?.stack.lang ?? (p.task?.kind === 'training' ? p.task.techId : undefined);
  if (techId && data.techs.some((t) => t.id === techId)) {
    const [v, label] = STAGE_MORALE[techStage(s, techDef(data, techId))];
    add(label, v);
  }
  add(officeOf(s, data).comfort >= 0 ? 'Bureau agréable' : 'Bureau inconfortable', officeOf(s, data).comfort * 250 * (p.founder ? 0.5 : 1));
  // identity system (decor.ts): what the player put in the office, compared with the office as delivered
  const decor = decorMorale(s, data);
  add(decor >= 0 ? 'Bureau bien aménagé' : 'Bureau dégarni', decor);
  // wealth system: the founder's way of life
  if (p.founder) {
    const life = lifestyleMorale(s);
    add(life >= 0 ? 'Ton train de vie' : 'Tu vis au-dessus de tes moyens', life);
  }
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
  for (const p of s.people) {
    if (!hasArrived(s, p)) continue;
    // energy: a night (or a weekend day) of rest, faster when tired
    // rest corners and kitchen of the office (decor.ts), the founder's home (wealth)
    const extra = decorEnergy(s, data) + (p.founder ? lifestyleEnergy(s) : 0);
    p.energy = clamp(p.energy + (weekend ? 12 : 4) + 0.1 * (100 - p.energy) + extra, 0, 100);
    // morale drifts toward its target
    const before = p.morale;
    const target = moraleTarget(s, data, p);
    p.morale = clamp(p.morale + (target - p.morale) * 0.1 + rng.gauss() * 0.6, 0, 100);
    if (before >= LOW_MORALE && p.morale < LOW_MORALE) {
      ctx.notify(p.founder ? 'Ton moral est au plus bas' : `${firstName(p)} n’a plus le moral : risque de démission`, 'team', { tab: 'equipe', id: `person:${p.id}` }, { level: 'act', key: 'morale', every: 14, many: (n) => `${n} personnes n’ont plus le moral, dont ${p.founder ? 'toi' : firstName(p)} : risque de démissions` });
    }
    // a good lead hears it coming and keeps some of those who would leave (org.ts)
    const kept = leadEffect(s, p).keep;
    if (!p.founder && !weekend && p.morale < RESIGN_MORALE && rng.chance(((RESIGN_MORALE - p.morale) / RESIGN_MORALE) * 0.05 * kept)) leaving.push(p);
  }
  for (const p of leaving) resign(s, ctx, p);
}

/** a person leaves on their own: last pay, desk freed, the others feel it */
export function resign(s: GameState, ctx: Ctx, p: Person): void {
  payLeaver(s, ctx, p);
  leaveOrg(s, p);
  s.people = s.people.filter((x) => x.id !== p.id);
  syncOrg(s);
  for (const o of s.people) if (!o.founder) o.morale = clamp(o.morale - 3, 0, 100);
  ctx.notify(`${p.name} démissionne : son poste est libre`, 'team', { tab: 'equipe' });
  ctx.log(`Démission de ${p.name}`, 'team');
}
