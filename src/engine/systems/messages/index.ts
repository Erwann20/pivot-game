// Messages: what the player is told, and how much. Three levels (docs/gameplay-v2.md, « Messages »):
// - « à faire » (level 'act'): a decision or an action waits; also what the state itself shows (todoList, below);
// - « à savoir » (level 'info'): the feed;
// - noise: not a notice. Small facts (a new idea on a board, a campaign launched, a skill gained) are counted in the
//   month's summary instead (NoticeOpts.fact), the repeats of a period are merged into one notice (NoticeOpts.key).
// Once a month, after the close, a readable summary: sales, users, team, highlights, things to do.
import type { Ctx, System } from '../../core/ctx';
import type { GameData, GameState, Notice, UiTarget } from '../../core/types';
import { formatMoney, formatMonth, formatNumber, monthIndex } from '../../core/util';
import { openCrises } from '../crises/rules';
import { runwayMonths } from '../finance/selectors';
import { boardCards } from '../products/board';
import { missingCore } from '../products/rules';

/** a fact folded into the month's summary: its sentence for n occurrences (the latest text when n = 1) */
export const FACTS: Record<string, (n: number) => string> = {
  ideas: () => 'de nouvelles idées sur tes tableaux',
  campaign: (n) => `${n} campagnes lancées`,
  campaignEnd: (n) => `${n} campagnes terminées (bilans dans Campagnes)`,
  interview: (n) => `${n} entretiens`,
  applications: (n) => `de nouvelles candidatures ${n} fois`,
  tech: (n) => `${n} progrès dans les technologies de l’équipe`,
  skill: (n) => `${n} progrès dans les métiers de l’équipe`,
  rebuilt: (n) => `${n} fonctionnalités refaites à neuf`,
  perf: (n) => `${n} gains de performances`,
  debt: (n) => `dette technique remboursée ${n} fois`,
  loan: (n) => `${n} prêts remboursés`,
  rested: (n) => `${n} retours de repos`,
  rival: (n) => `${n} mouvements chez tes concurrents`,
  machine: (n) => `${n} pannes de machines sans coupure`,
  featureLevel: (n) => `${n} fonctionnalités passées au niveau supérieur`,
  heads: (n) => `${n} décisions de tes responsables`,
};

/** facts of the summary that read as one sentence of their own, latest text only (the team's monthly report) */
const OWN_LINE = new Set(['teamReport']);

/** most highlights listed in a summary */
const MAX_HIGHLIGHTS = 5;
/** most things to do listed in a summary */
const MAX_TODO = 4;

export const messagesSystem: System = {
  id: 'messages',
  start(s) {
    s.digest = { month: monthIndex(s.clock.day), facts: {}, team: s.people.length, users: 0 };
  },
  month(s, ctx) {
    if (s.status !== 'playing') return;
    monthSummary(s, ctx);
  },
};

// ——— levels ———

/** a notice's level (older saves: everything is information) */
export function noticeLevel(n: Notice): 'act' | 'info' {
  return n.level ?? 'info';
}

/** how long a notice to act on stays in « À faire » without being opened, days */
export const ACT_DAYS = 21;

// ——— what waits for the player, read from the state ———

export interface Todo {
  /** same key as the notice that announced it, if any (the interface shows one of the two) */
  key: string;
  text: string;
  target: UiTarget;
}

/** what waits for a decision or an action today, read from the state (it goes away once handled) */
export function todoList(s: GameState, data: GameData): Todo[] {
  const out: Todo[] = [];
  const day = s.clock.day;
  for (const c of openCrises(s)) out.push({ key: `crisis:${c.id}`, text: `Réponds à « ${c.title} » (${Math.max(0, c.deadline - day)} j)`, target: { tab: 'actus', id: `crise:${c.id}` } });
  for (const o of s.company.offers) if (o.status === 'pending') out.push({ key: `offer:${o.id}`, text: `Réponds à l’offre de ${o.investor} (${formatMoney(o.amount)})`, target: { tab: 'finances', id: `offer:${o.id}` } });
  const a = s.ambition;
  if (a) {
    if (a.sheets.some((x) => x.status === 'pending')) out.push({ key: 'sheets', text: 'Des fonds attendent ta réponse', target: { tab: 'finances', id: 'rounds' } });
    for (const b of a.buyouts) if (b.status === 'pending') out.push({ key: `buyout:${b.id}`, text: `${b.buyer} veut racheter ta société`, target: { tab: 'finances', id: `buyout:${b.id}` } });
  }
  const met = s.candidates.filter((c) => c.interviewed);
  if (met.length) out.push({ key: 'interviewed', text: met.length === 1 ? `Embauche ou non ${met[0].name}, reçu en entretien` : `${met.length} candidats reçus en entretien attendent ta réponse`, target: { tab: 'equipe', id: `candidate:${met[0].id}` } });
  const fresh = s.candidates.filter((c) => !c.interviewed && c.interviewDay === null);
  if (fresh.length) out.push({ key: 'applications', text: fresh.length === 1 ? `Une candidature à examiner : ${fresh[0].name}` : `${fresh.length} candidatures à examiner`, target: { tab: 'equipe', id: `candidate:${fresh[0].id}` } });
  const idle = s.people.filter((p) => p.hiredDay <= day && !p.task);
  if (idle.length) {
    const me = idle.find((p) => p.founder);
    const text = idle.length === 1 ? (me ? 'Choisis ta prochaine tâche' : `Donne une tâche à ${idle[0].name}`) : `${idle.length} personnes attendent une tâche`;
    out.push({ key: 'idle', text, target: { tab: 'equipe', id: `task:${(me ?? idle[0]).id}` } });
  }
  for (const p of s.products) {
    if (p.stage === 'building' && !missingCore(data, p).length) out.push({ key: `ready:${p.id}`, text: `Lance ${p.name} : il a tout ce qu’il faut`, target: { tab: 'produits', id: p.id } });
    if (p.stage === 'live' && !p.board?.auto && !boardCards(p).length) out.push({ key: `board:${p.id}`, text: `Le tableau de ${p.name} est vide : ajoute des cartes`, target: { tab: 'produits', id: `${p.id}:board` } });
  }
  if (s.company.cash < 0) out.push({ key: 'cash', text: `Trésorerie négative (${formatMoney(s.company.cash)}) : trouve de l’argent avant la clôture`, target: { tab: 'finances', id: 'funding' } });
  else if (s.products.some((p) => p.stage === 'live') || s.people.length > 1) {
    const runway = runwayMonths(s, data);
    if (runway < 3) out.push({ key: 'cash', text: `Moins de ${Math.max(1, Math.ceil(runway))} mois de trésorerie : pense à te financer`, target: { tab: 'finances', id: 'funding' } });
  }
  return out;
}

/** notices to act on, still fresh and not opened, whose matter the state does not already list (todoList) */
export function actNotices(s: GameState, todos: Todo[] = []): Notice[] {
  const keys = new Set(todos.map((t) => t.key));
  return s.notices.filter((n) => noticeLevel(n) === 'act' && !n.read && s.clock.day - n.day <= ACT_DAYS && !(n.key && keys.has(n.key)));
}

// ——— the month's summary ———

const signed = (v: number, unit = '') => `${v >= 0 ? '+' : '−'}${formatNumber(Math.abs(Math.round(v)))}${unit}`;

/** the summary of the month that just closed: one notice with a line per subject */
export function monthSummary(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  const digest = s.digest ?? { month: monthIndex(s.clock.day) - 1, facts: {} };
  const snap = s.history.at(-1);
  const prev = s.history.at(-2);
  const closed = s.company.months.at(-1);
  const month = closed?.month ?? monthIndex(s.clock.day) - 1;
  const users = snap?.users ?? 0;
  const revenue = snap?.revenue ?? 0;
  const team = s.people.filter((p) => p.hiredDay <= s.clock.day).length;
  const lines: string[] = [];
  // sales
  if (snap) {
    const was = prev?.revenue ?? 0;
    const change = was > 0 ? ` (${signed(((revenue - was) / was) * 100, ' %')})` : '';
    lines.push(`Ventes : ${revenue > 0 ? `${formatMoney(revenue)}${change}` : 'pas encore'} · dépenses ${formatMoney(snap.costs)} · trésorerie ${formatMoney(s.company.cash)}`);
  }
  // users
  if (s.products.some((p) => p.stage === 'live')) {
    const was = prev?.users ?? digest.users ?? 0;
    lines.push(`Utilisateurs : ${formatNumber(users)} (${signed(users - was)})`);
  } else {
    const building = s.products.find((p) => p.stage === 'building');
    if (building) {
      const left = missingCore(data, building).length;
      lines.push(left ? `${building.name} : encore ${left} fonctionnalité${left > 1 ? 's' : ''} avant le lancement` : `${building.name} est prêt à être lancé`);
    }
  }
  // team
  const wasTeam = prev?.headcount ?? digest.team ?? team;
  lines.push(`Équipe : ${team === 1 ? 'toi seul' : `${team} personnes`}${team !== wasTeam ? ` (${signed(team - wasTeam)})` : ''}`);
  // highlights: the milestones of the journal, then the facts of the month
  const highlights: string[] = [];
  for (const e of s.log) if (e.kind === 'milestone' && monthIndex(e.day) === month && !e.text.startsWith('Création de')) highlights.push(e.text);
  const own: string[] = [];
  for (const [key, f] of Object.entries(digest.facts)) {
    if (OWN_LINE.has(key)) own.push(f.last);
    else highlights.push(f.n === 1 || !FACTS[key] ? lower(f.last) : FACTS[key](f.n));
  }
  if (highlights.length) {
    const shown = highlights.slice(0, MAX_HIGHLIGHTS).map(lower);
    const more = highlights.length - shown.length;
    lines.push(`Faits marquants : ${shown.join(' · ')}${more > 0 ? ` · et ${more} de plus` : ''}`);
  }
  lines.push(...own);
  const todo = todoList(s, data);
  if (todo.length) lines.push(`À faire : ${todo.slice(0, MAX_TODO).map((t) => lower(t.text)).join(' · ')}`);
  const head = revenue > 0 ? `${formatMoney(revenue)} de ventes, ${formatNumber(users)} utilisateurs` : s.products.some((p) => p.stage === 'live') ? `${formatNumber(users)} utilisateurs, pas encore de ventes` : 'pas encore de produit en ligne';
  ctx.notify(`Bilan de ${formatMonth(month)} : ${head}.`, 'money', { tab: 'finances' });
  const n = s.notices[0];
  if (n) {
    n.lines = lines;
    n.key = 'summary';
  }
  s.digest = { month: monthIndex(s.clock.day), facts: {}, team, users };
}

/** ordinary first words of a sentence, lowercased when the sentence goes inside a list (names keep their capital) */
const COMMON = new Set(['Nouvelle', 'Nouveau', 'Plus', 'Une', 'Un', 'Ta', 'Ton', 'Tes', 'Le', 'La', 'Les', 'Des', 'Objectif', 'Fin', 'Entretien', 'Campagne', 'Prêt', 'Contrat', 'Panne', 'Il', 'Tu', 'Ses', 'Son', 'Sa', 'Lance', 'Réponds', 'Embauche', 'Donne', 'Choisis', 'Trésorerie', 'Moins', 'Dette', 'Deux', 'Trois', 'Création', 'Première', 'Premier', 'Ouverture', 'Lancement', 'Rachat', 'Levée', 'Nouvelles', 'Entrée']);

/** a sentence used inside a list: no final period, first letter in lower case unless it starts with a name */
function lower(t: string): string {
  const clean = t.replace(/\.$/, '');
  return COMMON.has(clean.split(' ')[0]) ? clean.charAt(0).toLowerCase() + clean.slice(1) : clean;
}
