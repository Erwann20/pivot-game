// Operations: the work success brings. The more users, the more support requests, bug reports, server incidents (and
// prospects, see deals.ts). What nobody handles has consequences: users wait, give up and leave, satisfaction falls,
// outages last. One founder can't absorb it all: his time becomes the scarce resource, and each role fixes one queue.
import type { Ctx } from '../../core/ctx';
import type { GameState, Person, Product, ProductOps, Role } from '../../core/types';
import { clamp, formatNumber, monthIndex } from '../../core/util';
import { recordOutput } from '../team/output';
import { craftMul } from './crafts';
import { featureMood, moneyMood } from './featureSignals';

// ——— tuning ———

/** support requests per day for 1 000 users (before the revenue model, bugs and outages); grows a bit slower than the
 *  users (TICKETS_EXP): a big product has a help page and a community */
export const TICKETS_PER_K = 0.95;
export const TICKETS_EXP = 0.9;
/** tickets one support point answers (1 point = 1 hour of a person with sales 5) */
export const TICKETS_PER_POINT = 3;
/** share of the waiting tickets whose authors give up each day */
export const GIVE_UP = 0.06;
/** users who leave for each ticket left unanswered */
export const LEAVE_PER_ABANDON = 0.4;
/** bugs reported per day by 1 000 users (more with debt); grows like the square root of the users (the same bugs are
 *  reported many times) */
export const BUGS_PER_K = 0.15;
/** chance of a server incident per day for 1 000 users (more when the servers are loaded); square root of the users */
export const INCIDENTS_PER_K = 0.02;
/** debt above DEBT_FREE at which the incidents double */
export const DEBT_INCIDENTS = 60;
/** debt below this level does not cause outages */
export const DEBT_FREE = 20;
/** dev points to solve an incident */
export const INCIDENT_WORK = 4;
/** share of the day lost to each open incident */
export const INCIDENT_DOWN = 0.12;
/** dev points a day the host solves by itself when nobody works on an incident (long outages) */
export const INCIDENT_SELF_FIX = 0.6;
/** daily fading of the notoriety */
export const AWARENESS_KEEP = 0.995;
/** support requests by revenue model: paying users ask more */
const MODEL_TICKETS: Record<string, number> = { subscription: 1.4, sale: 1.5, commission: 1.2, options: 1, ads: 0.8, license: 1.1, 'premium-sms': 1.1, 'in-app': 0.9 };

/** the product's operations, created with neutral values for older saves and new launches */
export function ensureOps(p: Product): ProductOps {
  p.ops ??= { tickets: 0, incidents: [], satisfaction: 70, awareness: 4, ticketsIn: 0, bugsIn: 0, incidentsRecent: 0 };
  p.ops.incidents ??= [];
  return p.ops;
}

/** month counters of the running month */
export function monthOps(p: Product) {
  const o = ensureOps(p);
  return (o.month ??= { answered: 0, abandoned: 0, lostUsers: 0, incidents: 0, bugsIn: 0 });
}

/** support requests per day the product gets now */
export function ticketRate(p: Product): number {
  if (p.stage !== 'live') return 0;
  const model = MODEL_TICKETS[p.revenueModel] ?? 1;
  return Math.pow(p.users / 1000, TICKETS_EXP) * TICKETS_PER_K * model * (1 + Math.min(1, p.bugs / 50)) * (1 + Math.min(1, 2 * (p.downtime ?? 0)));
}

/** bugs reported per day: a little by itself, then with the users and the debt */
export function bugRate(p: Product): number {
  if (p.stage !== 'live') return 0;
  return 0.02 * (1 + p.debt / 40) * (1 + Math.log10(1 + p.users / 1000)) + Math.sqrt(p.users / 1000) * BUGS_PER_K * (1 + p.debt / 50);
}

/** chance of a server incident today */
export function incidentChance(p: Product): number {
  if (p.stage !== 'live') return 0;
  // hostState.risk: reliability of the infrastructure tier and redundancy (systems/infra)
  // technical debt: code written in a hurry breaks more often (pace.ts)
  return clamp((Math.sqrt(p.users / 1000) * INCIDENTS_PER_K * (1 + 2 * Math.max(0, p.load - 0.7)) * (p.hostState?.risk ?? 1) * (1 + Math.max(0, p.debt - DEBT_FREE) / DEBT_INCIDENTS)) / (1 + 0.3 * (p.perf ?? 0)), 0, 0.6);
}

/** days a user waits for an answer, at the current flow */
export function waitDays(p: Product): number {
  const o = p.ops;
  if (!o) return 0;
  return o.tickets / Math.max(1, o.ticketsIn);
}

/** open incidents */
export function openIncidents(p: Product): number {
  return p.ops?.incidents.length ?? 0;
}

/** satisfaction the users tend to: the product's quality, minus the waits for support and the incidents */
export function satisfactionTarget(p: Product): number {
  const wait = waitDays(p);
  const incidents = Math.min(3, openIncidents(p));
  // living features (improved or rebuilt: up, worn: down) and monetization (ad pressure, strict free tier: down)
  return clamp(0.6 * p.quality + 36 - 34 * (1 - Math.exp(-wait / 4)) - 7 * incidents + 2 * (p.redesign ?? 0) + featureMood(p) + moneyMood(p), 3, 100);
}

/** support coverage 0..1 from the wait (1 = answered the same day) */
export function opsCoverage(p: Product): number {
  return Math.exp(-waitDays(p) / 4);
}

/** a day of operations for a live product (before the market): tickets, bug reports, incidents, satisfaction, notoriety.
 *  Returns the users who left because nobody answered them. */
export function opsDay(_s: GameState, ctx: Ctx, p: Product): number {
  const o = ensureOps(p);
  const m = monthOps(p);
  // arrivals
  const tickets = ticketRate(p) * ctx.rng.range(0.8, 1.2);
  o.ticketsIn = o.ticketsIn * 0.8 + tickets * 0.2;
  o.tickets += tickets;
  const bugs = bugRate(p);
  o.bugsIn = o.bugsIn * 0.8 + bugs * 0.2;
  p.bugs += bugs;
  m.bugsIn += bugs;
  if (ctx.rng.chance(incidentChance(p))) {
    o.incidents.push(INCIDENT_WORK);
    o.incidentsRecent += 1;
    m.incidents += 1;
    if (o.incidents.length === 1) ctx.log(`Incident sur les serveurs de ${p.name}`, 'product');
  }
  o.incidentsRecent *= 0.967;
  // incidents nobody works on: the host gets there slowly
  if (o.incidents.length) {
    o.incidents[0] -= INCIDENT_SELF_FIX;
    o.incidents = o.incidents.filter((w) => w > 0.01);
  }
  // users who wait too long give up, some leave
  const abandoned = o.tickets * GIVE_UP;
  o.tickets -= abandoned;
  m.abandoned += abandoned;
  const lost = Math.min(p.users, abandoned * LEAVE_PER_ABANDON);
  m.lostUsers += lost;
  // satisfaction drifts toward its target, notoriety fades
  o.satisfaction += (satisfactionTarget(p) - o.satisfaction) * 0.2;
  o.awareness = clamp(o.awareness * AWARENESS_KEEP, 0, 100);
  return lost;
}

/** extra downtime of the day from the open incidents */
export function incidentDowntime(p: Product): number {
  return Math.min(0.6, INCIDENT_DOWN * openIncidents(p));
}

/** one hour of support on a product: tickets answered */
export function answerTickets(s: GameState, person: Person, p: Product, salesPoints: number): number {
  if (p.stage !== 'live' || salesPoints <= 0) return 0;
  const o = ensureOps(p);
  const answered = Math.min(o.tickets, salesPoints * TICKETS_PER_POINT * craftMul(person, 'tickets'));
  o.tickets -= answered;
  monthOps(p).answered += answered;
  recordOutput(s, person, 'tickets', answered);
  return answered;
}

/** one hour on the first open incident; returns true when it was solved */
export function workIncident(s: GameState, ctx: Ctx, person: Person, p: Product, devPoints: number): boolean {
  const o = p.ops;
  if (!o?.incidents.length || devPoints <= 0) return false;
  o.incidents[0] -= devPoints;
  if (o.incidents[0] > 0.01) return false;
  o.incidents.shift();
  recordOutput(s, person, 'incidents', 1);
  if (!o.incidents.length) ctx.log(`${p.name} : incident résolu par ${person.name}`, 'product');
  return true;
}

/** adds notoriety to a product (campaigns, the founder leading the company) */
export function addAwareness(p: Product, points: number): void {
  const o = ensureOps(p);
  // the higher it is, the harder to raise
  o.awareness = clamp(o.awareness + points * (1 - o.awareness / 120), 0, 100);
}

// ——— queues that overflow: one advice per queue and per month, with the role that fixes it ———

export interface QueueView {
  id: 'tickets' | 'bugs' | 'incidents' | 'leads';
  label: string;
  /** waiting now */
  count: number;
  /** arriving per day */
  perDay: number;
  /** 0..1: how full the queue is (1 = overflowing) */
  fill: number;
  /** what it costs when nobody handles it */
  effect: string;
  /** the role that handles it */
  role: Role;
}

/** has the company someone of this role (arrived)? */
export function hasRole(s: GameState, role: Role): boolean {
  return s.people.some((x) => x.role === role && x.hiredDay <= s.clock.day);
}

/** the four queues of a live product, as gauges */
export function queues(p: Product, leads: { count: number; perDay: number; value: number }): QueueView[] {
  // read only (the panels call it while rendering)
  const o: ProductOps = p.ops ?? { tickets: 0, incidents: [], satisfaction: 70, awareness: 4, ticketsIn: 0, bugsIn: 0, incidentsRecent: 0 };
  const wait = waitDays(p);
  const incidents = openIncidents(p);
  return [
    {
      id: 'tickets',
      label: 'Demandes de support',
      count: o.tickets,
      perDay: o.ticketsIn,
      fill: clamp(wait / 7, 0, 1),
      effect: wait < 1 ? 'Réponses le jour même' : `${formatNumber(Math.max(1, Math.round(wait)))} jours d’attente : les utilisateurs se lassent et partent`,
      role: 'support',
    },
    {
      id: 'bugs',
      label: 'Bugs signalés',
      count: p.bugs,
      perDay: o.bugsIn,
      fill: clamp(p.bugs / 40, 0, 1),
      effect: p.bugs < 5 ? 'Presque rien à corriger' : 'Les bugs font baisser la qualité et la satisfaction',
      role: 'developer',
    },
    {
      id: 'incidents',
      label: 'Incidents serveur',
      count: incidents,
      perDay: o.incidentsRecent / 30,
      fill: clamp(incidents / 3, 0, 1),
      effect: incidents ? `${incidents} en cours : le service est en partie coupé` : `${formatNumber(Math.round(o.incidentsRecent))} ces 30 derniers jours`,
      role: 'developer',
    },
    {
      id: 'leads',
      label: 'Prospects à traiter',
      count: leads.count,
      perDay: leads.perDay,
      fill: clamp(leads.count / 6, 0, 1),
      effect: leads.count ? `Jusqu’à ${formatNumber(Math.round(leads.value))} € par mois de contrats en jeu` : 'Pas de prospect en attente',
      role: 'sales',
    },
  ];
}

/** a queue overflows: tell the player (something to do) at most every other month, with the role that solves it and a
 *  link to hire it */
/** months between two notices about the same overflowing queue */
const QUEUE_NOTICE_MONTHS = 2;

export function adviseQueues(s: GameState, ctx: Ctx, p: Product, leadsWaiting: number): void {
  const o = ensureOps(p);
  const alerts = (p.alerts ??= {});
  const month = monthIndex(s.clock.day);
  const once = (key: string, text: string, role: Role) => {
    if (alerts[key] !== undefined && month - alerts[key] < QUEUE_NOTICE_MONTHS) return;
    alerts[key] = month;
    const target = hasRole(s, role) ? { tab: 'produits' as const, id: p.id } : { tab: 'equipe' as const, id: `hire:${role}` };
    // the queues of a product share one notice for the period
    ctx.notify(text, 'product', target, { level: 'act', key: `queues:${p.id}`, every: 60 });
  };
  const wait = waitDays(p);
  if (o.tickets >= 40 && wait >= 5) {
    once('q:tickets', hasRole(s, 'support')
      ? `${formatNumber(o.tickets)} demandes attendent une réponse sur ${p.name} : mets plus de monde au support.`
      : `${formatNumber(o.tickets)} demandes attendent une réponse sur ${p.name} et des utilisateurs partent : un support les traiterait.`, 'support');
  }
  if (p.bugs >= 30 && o.bugsIn >= 1) {
    once('q:bugs', `${formatNumber(p.bugs)} bugs signalés sur ${p.name}, ${formatNumber(o.bugsIn)} de plus chaque jour : ${hasRole(s, 'developer') ? 'mets un développeur sur les bugs' : 'un développeur les corrigerait'}.`, 'developer');
  }
  if (o.incidents.length >= 2) {
    once('q:incidents', `${o.incidents.length} incidents en cours sur ${p.name} : le service est en partie coupé. ${hasRole(s, 'developer') ? 'Tes développeurs s’en occupent en priorité.' : 'Un développeur les réglerait vite.'}`, 'developer');
  }
  if (leadsWaiting >= 4 && !hasRole(s, 'sales')) {
    once('q:leads', `${leadsWaiting} prospects attendent sur ${p.name} : sans commercial, la plupart ne signeront pas.`, 'sales');
  }
}
