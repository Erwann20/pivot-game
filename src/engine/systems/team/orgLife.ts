// Life of the organisation: newcomers placed in the org chart, the founder warned when his days fill up and told why
// his revenue stalls, the leads who make their people progress month after month.
import type { Ctx } from '../../core/ctx';
import type { GameState, Person } from '../../core/types';
import { formatMoney } from '../../core/util';
import { ensureOrg } from './heads';
import { founderLoad, loadText, type FounderLoad } from './load';
import { leadEffect, MAIN_SKILL, placeNewcomers, syncOrg } from './org';
import { recordOutput } from './output';

/** levels of the founder's load that bring a notice, and the gap before the level can ring again */
export const LOAD_LEVELS = [0.5, 0.75, 1];
const LOAD_HYSTERESIS = 0.1;
/** days between two notices about stalling revenue */
const STALL_DAYS = 75;
/** chance a person well led gains a point in their main skill in a month, at a lead's best */
export const COACH_CHANCE = 0.05;
export const COACH_CAP = 8;

const firstName = (p: { name: string }) => p.name.split(' ')[0];

/** the two heaviest things on the founder's desk, in French: « répondre à 12 000 utilisateurs (24 %) et … » */
export function loadCulprits(load: FounderLoad, n = 2): string {
  const top = load.items.filter((x) => x.key !== 'admin').slice(0, n);
  const parts = top.map((x) => `${x.label.charAt(0).toLowerCase()}${x.label.slice(1)} (${loadText(x.share)})`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}` : parts[0] ?? 'la gestion de la société';
}

/** what would relieve him most, in French */
export function loadRelief(load: FounderLoad): string {
  const top = load.items.find((x) => x.relief && x.key !== 'admin');
  return top?.relief ?? 'Recrute et délègue.';
}

/** a day of the organisation (team system): newcomers placed, the founder's load watched */
export function orgDay(s: GameState, ctx: Ctx): void {
  const placed = placeNewcomers(s);
  syncOrg(s);
  for (const p of placed) {
    const lead = p.reportsTo ? s.people.find((x) => x.id === p.reportsTo) : undefined;
    if (lead && !lead.founder && p.hiredDay >= s.clock.day - 1) ctx.log(`${p.name} rejoint l’équipe de ${lead.name}`, 'team');
  }
  loadDay(s, ctx);
}

function loadDay(s: GameState, ctx: Ctx): void {
  const f = s.people.find((p) => p.founder);
  if (!f) return;
  const load = founderLoad(s);
  const o = ensureOrg(s);
  const level = LOAD_LEVELS.filter((v) => load.total >= v).length;
  const was = o.marks.loadLevel ?? 0;
  if (level > was) {
    o.marks.loadLevel = level;
    const lastKey = `load${level}`;
    if (o.marks[lastKey] !== undefined && s.clock.day - o.marks[lastKey] < 30) return;
    o.marks[lastKey] = s.clock.day;
    const target = { tab: 'equipe' as const, id: 'org' };
    const total = loadText(load.total);
    const free = loadText(load.production);
    const act = { level: 'act' as const, key: 'load' };
    if (level === 1) ctx.notify(`Ta charge atteint ${total} : ${loadCulprits(load, 1)} te prend du temps. ${loadRelief(load)}`, 'team', target, act);
    else if (level === 2) ctx.notify(`Tu es débordé (${total}) : ${loadCulprits(load)} te prennent tes journées, il te reste ${free} pour avancer. ${loadRelief(load)}`, 'team', target, act);
    else ctx.notify(`Tu n’y arrives plus (${total}) : tu t’épuises et tu travailles dans l’urgence, avec plus de bugs. Recrute et délègue : ${loadRelief(load).charAt(0).toLowerCase()}${loadRelief(load).slice(1)}`, 'team', target, act);
  } else if (level < was && load.total < LOAD_LEVELS[was - 1] - LOAD_HYSTERESIS) o.marks.loadLevel = level;
}

/** first day of the month (team system, before the outputs roll over): coaching, and why the revenue stalls */
export function orgMonth(s: GameState, ctx: Ctx): void {
  coach(s, ctx);
  stalling(s, ctx);
}

/** people well led gain a point in their main skill now and then */
function coach(s: GameState, ctx: Ctx): void {
  const grown: Person[] = [];
  for (const p of s.people) {
    if (p.founder || p.hiredDay > s.clock.day) continue;
    const e = leadEffect(s, p);
    const skill = MAIN_SKILL[p.role];
    if (e.k <= 0 || p.skills[skill] >= COACH_CAP) continue;
    if (!ctx.rng.chance(COACH_CHANCE * e.k)) continue;
    p.skills[skill] += 1;
    recordOutput(s, p, 'coached', 1);
    grown.push(p);
  }
  if (!grown.length) return;
  const names = grown.slice(0, 3).map(firstName).join(', ');
  const more = grown.length > 3 ? ` et ${grown.length - 3} autre${grown.length - 3 > 1 ? 's' : ''}` : '';
  ctx.notify(`${names}${more} progresse${grown.length > 1 ? 'nt' : ''} dans ${grown.length > 1 ? 'leur' : 'son'} métier, grâce à ${grown.length > 1 ? 'leurs responsables' : 'son responsable'}`, 'team', { tab: 'equipe', id: 'org' }, { fact: 'skill' });
}

/** the revenue stalls while the founder carries everything: say why */
function stalling(s: GameState, ctx: Ctx): void {
  const months = s.company.months;
  if (months.length < 4 || !s.products.some((p) => p.stage === 'live')) return;
  const rev = (i: number) => months[months.length - i]?.lines.revenue ?? 0;
  const last = rev(1);
  const before = rev(4);
  if (last < 300 || before <= 0) return;
  const growth = last / before - 1;
  const load = founderLoad(s);
  const staff = s.people.filter((p) => !p.founder).length;
  // alone, a founder stalls whatever his load: one person's days are not enough to make a company grow
  if (growth >= 0.08 || (staff > 0 && load.total < 0.55)) return;
  const o = ensureOrg(s);
  if (o.marks.stall !== undefined && s.clock.day - o.marks.stall < STALL_DAYS) return;
  o.marks.stall = s.clock.day;
  const main = [...s.products].filter((p) => p.stage === 'live').sort((a, b) => b.users - a.users)[0];
  const sign = growth >= 0 ? '+' : '−';
  const trend = `${sign}${Math.abs(Math.round(growth * 100))} % en 3 mois`;
  const why = `${loadCulprits(load)} te prennent ${loadText(load.total)} de ton temps`;
  const text = staff
    ? `Tes revenus plafonnent (${formatMoney(last)} par mois, ${trend}) : ${why}. Délègue davantage : ${loadRelief(load).charAt(0).toLowerCase()}${loadRelief(load).slice(1)}`
    : `Tes revenus plafonnent (${formatMoney(last)} par mois, ${trend}) : tu fais tout seul. ${why.charAt(0).toUpperCase()}${why.slice(1)}, et une seule personne ne suffit pas à faire grandir ${main?.name ?? 'ton produit'}. Recrute : ${loadRelief(load).charAt(0).toLowerCase()}${loadRelief(load).slice(1)}`;
  ctx.notify(text, 'team', { tab: 'equipe', id: 'org' }, { level: 'act' });
  ctx.log(`Revenus en panne : ${formatMoney(last)} par mois, charge du fondateur ${loadText(load.total)}`, 'money');
}
