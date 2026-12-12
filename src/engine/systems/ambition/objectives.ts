// Objectives of the moment: two or three targets with a deadline and a reward, drawn from the company's situation and
// the era (a wave to catch, an innovation to bring first, a crisis to get through in the black).
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, Objective, ObjectiveKind, ObjectiveReward } from '../../core/ambitionTypes';
import type { GameData, GameState } from '../../core/types';
import { clamp, dateToDay, dayToDate, formatMoney, formatNumber, yearOf } from '../../core/util';
import { fortune, ledgerResult } from '../finance/selectors';
import { innovationStatus, isCompatible } from '../products/innovations';
import { isBrick } from '../platforms/rules';
import { companyMetrics, marketPositions, stageIndex, atLeast, type CompanyMetrics } from './stages';
import { nextRival, playerRank, RIVALS, rivalFortune } from './rivals';

/** objectives open at once, by stage (garage: 2) */
export function objectiveSlots(a: AmbitionState): number {
  return a.stage === 'garage' ? 2 : 3;
}

/** 1, 2, 2.5, 5 × 10^k: the round number at or above v */
export function roundNice(v: number): number {
  if (v <= 0) return 0;
  const k = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (v <= m * k + 1e-9) return m * k;
  return 10 * k;
}

const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** last day of the month `minDays` from today, and its label (« fin mai 2000 »): the short objectives of the garage */
function endOfMonthAfter(day: number, minDays: number): { day: number; label: string } {
  const d = dayToDate(day + minDays);
  return { day: dateToDay(d.getUTCFullYear(), d.getUTCMonth() + 2, 1) - 1, label: `fin ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}` };
}

/** last day of the year that ends at least `minDays` from today */
function endOfYearAfter(day: number, minDays: number): { day: number; year: number } {
  const year = dayToDate(day + minDays).getUTCFullYear();
  return { day: dateToDay(year + 1, 1, 1) - 1, year };
}

function typeName(data: GameData, id: string): string {
  return data.productTypes.find((t) => t.id === id)?.name ?? id;
}

/** reward of an objective, bigger at later stages */
function rewardFor(kind: ObjectiveKind, a: AmbitionState): ObjectiveReward {
  const rep = 3 + stageIndex(a.stage);
  // in the garage, a little reputation only: the press and the funds do not look yet
  if (a.stage === 'garage') return { reputation: kind === 'first' ? 5 : 2 };
  switch (kind) {
    case 'first':
      return { reputation: rep + 4, awareness: 15, investors: 0.1 };
    case 'users':
    case 'wave':
      return { reputation: rep, awareness: 8 };
    case 'revenue':
    case 'profit':
      return { reputation: rep, investors: 0.1 };
    case 'leader':
      return { reputation: rep + 2, awareness: 10, investors: 0.05 };
    case 'country':
    case 'products':
      return { reputation: rep, investors: 0.05 };
    default:
      return { reputation: rep };
  }
}

export function rewardText(r: ObjectiveReward): string {
  const parts: string[] = [];
  if (r.reputation) parts.push(`+${r.reputation} de réputation`);
  if (r.awareness) parts.push(`+${r.awareness} de notoriété pour tes produits`);
  if (r.investors) parts.push(`+${Math.round(r.investors * 100)} % de valorisation à ta prochaine levée`);
  return parts.join(' · ');
}

interface Candidate {
  kind: ObjectiveKind;
  weight: number;
  make: () => Omit<Objective, 'id' | 'kind' | 'startDay' | 'status' | 'reward'>;
}

/** objectives that make sense today, with their weight */
function candidates(s: GameState, data: GameData, a: AmbitionState, m: CompanyMetrics): Candidate[] {
  const day = s.clock.day;
  const year = yearOf(day);
  const list: Candidate[] = [];
  const live = s.products.filter((p) => p.stage === 'live' && !isBrick(p));
  const hard = year >= 2000.3 && year < 2003.5 ? 1.8 : year >= 2008.7 && year < 2010 ? 1.8 : 1; // crisis years: money first
  if (!live.length) {
    const end = endOfMonthAfter(day, 110);
    list.push({ kind: 'launch', weight: 10, make: () => ({ title: `Lance ton premier produit avant ${end.label}`, target: 1, deadline: end.day }) });
  }
  // the garage: short objectives, a few months ahead, so the first years have steps to climb
  if (a.stage === 'garage' && live.length) {
    const users = roundNice(Math.max(1000, m.users * 2));
    const u = endOfMonthAfter(day, 80);
    list.push({ kind: 'users', weight: 3, make: () => ({ title: `Atteins ${formatNumber(users)} utilisateurs avant ${u.label}`, target: users, deadline: u.day }) });
    const revenue = roundNice(Math.max(500, m.revenue * 2));
    const r = endOfMonthAfter(day, 100);
    list.push({ kind: 'revenue', weight: 3 * hard, make: () => ({ title: `Fais ${formatMoney(revenue)} de ventes par mois avant ${r.label}`, target: revenue, deadline: r.day }) });
    const last = s.company.months.at(-1);
    if (last && ledgerResult(last) < 0) {
      const g = endOfMonthAfter(day, 120);
      list.push({ kind: 'profit', weight: 2.5 * hard, make: () => ({ title: `Termine un mois dans le vert avant ${g.label}`, target: 1, deadline: g.day }) });
    }
    const t = endOfMonthAfter(day, 140);
    const team = m.team + 1;
    list.push({ kind: 'team', weight: m.team === 1 ? 2.5 : 1.5, make: () => ({ title: m.team === 1 ? `Recrute ta première personne avant ${t.label}` : `Passe à une équipe de ${team} avant ${t.label}`, target: team, deadline: t.day }) });
  }
  if (live.length && a.stage !== 'garage') {
    const users = roundNice(Math.max(5000, m.users * 2.5));
    const end = endOfYearAfter(day, 300);
    list.push({ kind: 'users', weight: 3, make: () => ({ title: `Atteins ${formatNumber(users)} utilisateurs avant la fin ${end.year}`, target: users, deadline: end.day }) });
    const revenue = roundNice(Math.max(2500, m.revenue * 2.5));
    const end2 = endOfYearAfter(day, 330);
    list.push({ kind: 'revenue', weight: 3 * hard, make: () => ({ title: `Fais ${formatMoney(revenue)} de revenus par mois avant la fin ${end2.year}`, target: revenue, deadline: end2.day }) });
    const last = s.company.months.at(-1);
    if (last && ledgerResult(last) < 0) list.push({ kind: 'profit', weight: 2.5 * hard, make: () => ({ title: 'Termine trois mois de suite dans le vert', target: 3, deadline: day + 365 }) });
  }
  if ((live.length || m.team >= 2) && a.stage !== 'garage') {
    const step = [2, 5, 15, 40, 100][stageIndex(a.stage)];
    const team = m.team + step;
    const end = endOfYearAfter(day, 240);
    list.push({ kind: 'team', weight: 2, make: () => ({ title: `Passe à une équipe de ${team} avant la fin ${end.year}`, target: team, deadline: end.day }) });
  }
  // an innovation of history compatible with a live product, still to come: bring it first
  for (const def of data.innovations ?? []) {
    const ahead = def.year - year;
    if (ahead < 0.6 || ahead > 4) continue;
    if (innovationStatus(s, def) !== 'future') continue;
    if (!live.some((p) => isCompatible(data, def, p.typeId))) continue;
    list.push({ kind: 'first', weight: 2.5 / Math.max(1, ahead), make: () => ({ title: `Sois le premier sur « ${def.name} »`, target: 1, ref: def.id, deadline: Math.floor(dateToDay(2000, 1, 1) + (def.year - 2000) * 365.25) }) });
  }
  // a market where someone else leads
  for (const pos of marketPositions(s)) {
    if (pos.mine >= pos.rival || pos.rival <= 0) continue;
    list.push({ kind: 'leader', weight: pos.mine > pos.rival * 0.4 ? 2 : 0.8, make: () => ({ title: `Deviens numéro un du marché « ${typeName(data, pos.typeId)} »`, target: 1, ref: pos.typeId, deadline: day + 730 }) });
  }
  if (atLeast(a, 'startup') && live.length >= 1 && live.length <= 2) {
    const n = live.length + 1;
    list.push({ kind: 'products', weight: 1.5, make: () => ({ title: n === 2 ? 'Lance un deuxième produit' : 'Lance un troisième produit', target: n, deadline: day + 640 }) });
  }
  // the wave of the era: a market opened in the last two years where the company is not yet
  for (const t of data.productTypes) {
    if (t.fromYear > year || year - t.fromYear > 2 || t.category === 'platform' || (t.toYear !== undefined && t.toYear <= year)) continue;
    if (s.products.some((p) => p.typeId === t.id && p.stage !== 'closed')) continue;
    if (!live.length) continue;
    list.push({ kind: 'wave', weight: 1.2, make: () => ({ title: `Prends la vague : lance un produit « ${t.name} »`, target: 1, ref: t.id, deadline: day + 540 }) });
  }
  const f = fortune(s, data);
  const nextMillion = [1e6, 1e7, 1e8, 1e9, 1e10, 1e11].find((x) => x > f * 1.5);
  if (nextMillion && live.length) list.push({ kind: 'fortune', weight: 1.2, make: () => ({ title: `Atteins une fortune de ${formatMoney(nextMillion)}`, target: nextMillion, deadline: day + 1095 }) });
  if (atLeast(a, 'scaleup') && a.markets.length === 0) list.push({ kind: 'country', weight: 2, make: () => ({ title: 'Ouvre ton premier pays étranger', target: 1, deadline: day + 540 }) });
  const next = nextRival(s, data);
  if (next && live.length && f > 2e5) list.push({ kind: 'rank', weight: 1.5, make: () => ({ title: `Dépasse ${next.name} (${next.company}) au classement`, target: playerRank(s, data, f) - 1, ref: next.id, deadline: day + 730 }) });
  return list;
}

/** value reached and target of an objective, for the progress bar */
export function objectiveProgress(s: GameState, data: GameData, o: Objective, m: CompanyMetrics = companyMetrics(s)): { value: number; target: number; text: string; ratio: number } {
  const of = (value: number, target: number, text: string) => ({ value, target, text, ratio: target > 0 ? clamp(value / target, 0, 1) : 0 });
  switch (o.kind) {
    case 'launch':
      return of(m.products, 1, m.products ? 'en ligne' : 'pas encore en ligne');
    case 'users':
      return of(m.users, o.target, `${formatNumber(m.users)} sur ${formatNumber(o.target)}`);
    case 'revenue':
      return of(m.revenue, o.target, `${formatMoney(m.revenue)} sur ${formatMoney(o.target)}`);
    case 'team':
      return of(m.team, o.target, `${m.team} sur ${o.target}`);
    case 'products':
      return of(m.products, o.target, `${m.products} sur ${o.target}`);
    case 'country': {
      const n = s.ambition?.markets.length ?? 0;
      return of(n, 1, n ? 'pays ouvert' : 'aucun pays étranger');
    }
    case 'profit': {
      const n = greenStreak(s, o.startDay);
      return of(n, o.target, o.target === 1 ? (n ? 'un mois dans le vert' : 'pas encore') : `${n} sur ${o.target} mois`);
    }
    case 'fortune': {
      const f = fortune(s, data);
      return of(f, o.target, `${formatMoney(f)} sur ${formatMoney(o.target)}`);
    }
    case 'rank': {
      const r = RIVALS.find((x) => x.id === o.ref);
      const f = fortune(s, data);
      const theirs = r ? rivalFortune(r, s.clock.day) : 0;
      return of(f, theirs, `${formatMoney(f)} contre ${formatMoney(theirs)}`);
    }
    case 'leader': {
      const pos = marketPositions(s).find((x) => x.typeId === o.ref);
      return of(pos?.mine ?? 0, Math.max(1, pos?.rival ?? 1), pos ? `${formatNumber(pos.mine)} utilisateurs contre ${formatNumber(pos.rival)} pour le premier` : 'absent de ce marché');
    }
    case 'wave': {
      const on = s.products.some((p) => p.typeId === o.ref && p.stage === 'live');
      return of(on ? 1 : 0, 1, on ? 'en ligne' : s.products.some((p) => p.typeId === o.ref && p.stage === 'building') ? 'en construction' : 'pas encore commencé');
    }
    case 'first': {
      const def = data.innovations?.find((x) => x.id === o.ref);
      const st = def ? innovationStatus(s, def) : 'world';
      return of(st === 'player' || st === 'copied' ? 1 : 0, 1, st === 'future' ? 'personne ne l’a encore' : st === 'world' ? 'un concurrent t’a devancé' : 'c’est toi le premier');
    }
  }
}

/** closed months in the black in a row (closed after `since`) */
function greenStreak(s: GameState, since: number): number {
  let n = 0;
  const firstMonth = dayToDate(since);
  const from = (firstMonth.getUTCFullYear() - 2000) * 12 + firstMonth.getUTCMonth();
  for (let i = s.company.months.length - 1; i >= 0; i--) {
    const l = s.company.months[i];
    if (l.month < from || ledgerResult(l) < 0) break;
    n++;
  }
  return n;
}

function isDone(s: GameState, data: GameData, o: Objective, m: CompanyMetrics): boolean {
  const p = objectiveProgress(s, data, o, m);
  if (o.kind === 'rank') return p.value > p.target && p.target > 0;
  if (o.kind === 'leader') return p.value > p.target;
  return p.value >= p.target;
}

/** the innovation reached the world without the player: too late */
function isLost(s: GameState, data: GameData, o: Objective): boolean {
  if (o.kind !== 'first') return false;
  const def = data.innovations?.find((x) => x.id === o.ref);
  return !def || innovationStatus(s, def) === 'world';
}

function giveReward(s: GameState, r: ObjectiveReward, a: AmbitionState): void {
  if (r.reputation) s.founder.reputation = Math.min(100, s.founder.reputation + r.reputation);
  if (r.awareness) for (const p of s.products) if (p.stage === 'live' && p.ops) p.ops.awareness = Math.min(100, p.ops.awareness + r.awareness);
  if (r.investors) a.investorBonus = Math.min(0.3, a.investorBonus + r.investors);
}

/** daily: objectives done, failed, and new ones to fill the slots */
export function objectivesDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const data = ctx.data;
  const today = s.clock.day;
  const m = companyMetrics(s);
  for (const o of a.objectives) {
    if (o.status !== 'open') continue;
    if (isDone(s, data, o, m)) {
      o.status = 'done';
      o.endDay = today;
      giveReward(s, o.reward, a);
      ctx.notify(`Objectif atteint : ${o.title}. ${rewardText(o.reward)}`, 'world', { tab: 'ambitions' });
      ctx.log(`Objectif atteint : ${o.title}`, 'milestone');
    } else if (today > o.deadline || isLost(s, data, o)) {
      o.status = 'failed';
      o.endDay = today;
      ctx.notify(`Objectif manqué : ${o.title}`, 'world', { tab: 'ambitions' });
    }
  }
  const ended = a.objectives.filter((o) => o.status !== 'open');
  if (ended.length) {
    a.past = [...ended.reverse(), ...a.past].slice(0, 30);
    a.objectives = a.objectives.filter((o) => o.status === 'open');
  }
  fillObjectives(s, ctx, a, m);
}

/** picks new objectives until the slots are full: the weightiest of what makes sense today, a kind seen in the last
 *  objectives weighing less (no randomness: the same situation gives the same objectives) */
export function fillObjectives(s: GameState, ctx: Ctx, a: AmbitionState, m: CompanyMetrics = companyMetrics(s)): void {
  const slots = objectiveSlots(a);
  if (a.objectives.length >= slots) return;
  const today = s.clock.day;
  const recent = new Set(a.past.filter((o) => today - (o.endDay ?? 0) < 45).map((o) => `${o.kind}:${o.ref ?? ''}`));
  const seen = a.past.slice(0, 4).map((o) => o.kind);
  const pool = candidates(s, ctx.data, a, m)
    .filter((c) => !a.objectives.some((o) => o.kind === c.kind))
    .map((c) => ({ c, w: c.weight * Math.pow(0.5, seen.filter((k) => k === c.kind).length) }))
    .sort((x, y) => y.w - x.w);
  for (const { c } of pool) {
    if (a.objectives.length >= slots) break;
    if (a.objectives.some((o) => o.kind === c.kind)) continue;
    const o: Objective = { ...c.make(), id: ctx.id('ob'), kind: c.kind, startDay: today, status: 'open', reward: rewardFor(c.kind, a) };
    if (recent.has(`${o.kind}:${o.ref ?? ''}`) || o.deadline <= today) continue;
    a.objectives.push(o);
  }
}
