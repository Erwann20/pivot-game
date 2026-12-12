// Shared rules of the crises: state, pace (how often a crisis may come), size of the stakes, the toolkit the crisis
// definitions use to apply an answer (money, users, morale, lasting effects, follow-ups), and the lasting effects.
// By exception, like the world events, a crisis may change other domains' state: users, quality and debt of a product,
// energy, morale and salary of people, the founder's reputation, a competitor's price, marketing or cash.
import type { Ctx } from '../../core/ctx';
import type { CrisesState, Crisis, CrisisEffect, CrisisResponse, CrisisSeverity, CrisisTone } from '../../core/crisisTypes';
import type { GameData, GameState, Id, Person, Product } from '../../core/types';
import { clamp, formatMoney, formatNumber, isWeekend } from '../../core/util';
import { monthlyCosts, monthlyRevenue } from '../finance/selectors';
import { addAwareness, ensureOps } from '../products/ops';
import { daysInMonth, revenuePerUser } from '../products/rules';
import { isBrick } from '../platforms/rules';
import { placedCash } from '../ambition/perks';

// ——— state ———

/** closed crises kept in the journal */
export const JOURNAL_MAX = 60;

export function crisesOf(s: GameState): CrisesState {
  return (s.crises ??= { list: [], effects: [], focus: null, fired: {}, flags: {} });
}

export function openCrises(s: GameState): Crisis[] {
  return (s.crises?.list ?? []).filter((c) => c.status === 'open');
}

export function crisisById(s: GameState, id: Id): Crisis | undefined {
  return s.crises?.list.find((c) => c.id === id);
}

/** the lasting effects still running for a crisis (follow-ups included) */
export function effectsOf(s: GameState, crisisId: Id): CrisisEffect[] {
  return (s.crises?.effects ?? []).filter((e) => e.crisisId === crisisId);
}

// ——— pace ———

/** the shared world events (systems/world) and the crises keep apart: key of the last one in GameState.fired */
export const LAST_EVENT = 'event:last';
/** days without any crisis after the first launch */
export const GRACE_DAYS = 45;
/** days to wait after a world event (decision) before a crisis */
export const EVENT_GAP = 7;
/** at most this many crises open at once, and one grave */
export const MAX_OPEN = 2;

export interface Pace {
  /** 0: the founder alone with a small product (no random crisis yet: the world's events are enough), 1: a small team
   *  or a product with an audience, 2: a company */
  tier: 0 | 1 | 2;
  /** minimum days between two crises */
  gap: number;
  /** chance per weekday once the gap is over */
  chance: number;
}

/** users (all live products) from which a founder alone gets crises too */
export const CRISIS_USERS = 25_000;

/** how often crises come: none for a founder alone with a small product, then more often as the company grows, and
 *  more often in the hard difficulty */
export function crisisPace(s: GameState): Pace {
  const staff = s.people.length;
  const users = s.products.reduce((a, p) => a + (p.stage === 'live' ? p.users : 0), 0);
  const tier: Pace['tier'] = staff >= 9 || users >= 150_000 ? 2 : staff >= 3 || users >= CRISIS_USERS ? 1 : 0;
  const hard = s.difficulty === 'hard';
  // ambition system: a scale-up and beyond have more to lose, and more people watching (AmbitionState.exposure)
  const x = sizeExposure(s);
  const gap = ([Infinity, 45, 34][tier] * (hard ? 0.8 : 1)) / x;
  const chance = [0, 1 / 30, 1 / 24][tier] * (hard ? 1.3 : 1) * Math.min(1.6, x);
  return { tier, gap: Math.round(gap), chance };
}

/** exposure of the company to the crises from its stage (ambition system), never below 1: the small companies keep the
 *  pace of the crises they always had */
export function sizeExposure(s: GameState): number {
  return Math.max(1, s.ambition?.exposure ?? 1);
}

/** what a month weighs for this company, € (stakes of the crises follow it): the revenue, or half the costs; a big
 *  company's crises cost more (its exposure) */
export function monthScale(s: GameState, data: GameData): number {
  return Math.max(2500, monthlyRevenue(s), monthlyCosts(s, data) * 0.5) * sizeExposure(s);
}

/** under two months of costs in cash, the game does not pile a blow on top: only good surprises may come */
export const SHORT_RUNWAY_MONTHS = 2;

export function shortRunway(s: GameState, data: GameData): boolean {
  // money placed by the company (ambition system) is still a cushion
  return s.company.cash + placedCash(s) < monthlyCosts(s, data) * SHORT_RUNWAY_MONTHS;
}

/** a round amount for the cards: 100 € steps under 10 000 €, then 500 €, 5 000 €, 50 000 € */
export function roundMoney(v: number): number {
  const step = v < 10_000 ? 100 : v < 100_000 ? 500 : v < 1_000_000 ? 5000 : 50_000;
  return Math.max(step, Math.round(v / step) * step);
}

// ——— who and what ———

/** live products of the player (platform bricks apart), biggest first */
export function liveProducts(s: GameState, minUsers = 0): Product[] {
  return s.products.filter((p) => p.stage === 'live' && !isBrick(p) && p.users >= minUsers).sort((a, b) => b.users - a.users);
}

export function employees(s: GameState): Person[] {
  return s.people.filter((p) => !p.founder && p.hiredDay <= s.clock.day);
}

/** people who would fix the code: developers, system administrators and the founder */
export function techPeople(s: GameState): Person[] {
  return s.people.filter((p) => (p.founder || p.role === 'developer' || p.role === 'sysadmin') && p.hiredDay <= s.clock.day);
}

export function techLabel(s: GameState): string {
  return techPeople(s).length > 1 ? 'toi et ton équipe technique' : 'toi';
}

export function founderOf(s: GameState): Person | undefined {
  return s.people.find((p) => p.id === s.founder.personId);
}

export function averageMorale(s: GameState): number {
  const list = employees(s);
  return list.length ? list.reduce((a, p) => a + p.morale, 0) / list.length : 70;
}

export function averageEnergy(s: GameState): number {
  const list = s.people.filter((p) => p.hiredDay <= s.clock.day);
  return list.length ? list.reduce((a, p) => a + p.energy, 0) / list.length : 80;
}

/** daily revenue of a product at today's users and price, € */
export function dailyRevenue(s: GameState, data: GameData, p: Product): number {
  return (p.users * revenuePerUser(s, data, p)) / daysInMonth(s.clock.day);
}

export function pct(v: number): string {
  return `${Math.round(v * 100)} %`;
}

export const money = (v: number) => formatMoney(v);
export const users = (v: number) => formatNumber(v);

// ——— the toolkit a crisis definition applies its answers with ———

export interface Kit {
  s: GameState;
  ctx: Ctx;
  c: Crisis;
  /** the crisis's product (if it still runs) */
  product: Product | undefined;
  num(key: string): number;
  str(key: string): string;
  /** one sentence of the outcome */
  say(text: string): void;
  /** pays an amount now (on the « crises » line unless another is given) */
  pay(amount: number, line?: string): void;
  /** earns an amount now (revenue) */
  earn(amount: number): void;
  /** users won (n > 0) or lost (n < 0) on a product right away */
  users(p: Product | undefined, n: number): void;
  reputation(delta: number): void;
  energy(people: Person[], delta: number): void;
  morale(people: Person[], delta: number): void;
  quality(p: Product | undefined, delta: number): void;
  debt(p: Product | undefined, delta: number): void;
  satisfaction(p: Product | undefined, delta: number): void;
  awareness(p: Product | undefined, points: number): void;
  /** a lasting effect from today for `days` days */
  effect(kind: Exclude<CrisisEffect['kind'], 'later'>, value: number, days: number, label: string, p?: Product): void;
  /** a follow-up in `days` days (the definition's later() runs it) */
  later(days: number, action: string, label: string): void;
  /** a chance, drawn now */
  chance(p: number): boolean;
}

export function makeKit(s: GameState, ctx: Ctx, c: Crisis): Kit {
  const product = c.productId ? s.products.find((p) => p.id === c.productId && p.stage === 'live') : undefined;
  const state = crisesOf(s);
  const addEffect = (e: Omit<CrisisEffect, 'id' | 'crisisId' | 'startDay'>) => {
    state.effects.push({ ...e, id: ctx.id('fx'), crisisId: c.id, startDay: s.clock.day });
  };
  return {
    s,
    ctx,
    c,
    product,
    num: (k) => Number(c.data[k] ?? 0),
    str: (k) => String(c.data[k] ?? ''),
    say: (t) => void c.outcome.push(t),
    pay(amount, line = 'crises') {
      if (amount <= 0) return;
      ctx.book(line, amount);
      c.tally.money -= amount;
    },
    earn(amount) {
      if (amount <= 0) return;
      ctx.book('revenue', amount);
      c.tally.money += amount;
    },
    users(p, n) {
      if (!p || !n) return;
      const before = p.users;
      p.users = Math.max(0, Math.round(p.users + n));
      c.tally.users += p.users - before;
    },
    reputation(delta) {
      const before = s.founder.reputation;
      s.founder.reputation = clamp(before + delta, 0, 100);
      c.tally.reputation += s.founder.reputation - before;
    },
    energy(people, delta) {
      for (const p of people) p.energy = clamp(p.energy + delta, 0, 100);
    },
    morale(people, delta) {
      for (const p of people) p.morale = clamp(p.morale + delta, 0, 100);
    },
    quality(p, delta) {
      if (p) p.quality = clamp(p.quality + delta, 0, 100);
    },
    debt(p, delta) {
      if (p) p.debt = clamp(p.debt + delta, 0, 100);
    },
    satisfaction(p, delta) {
      if (!p) return;
      const o = ensureOps(p);
      o.satisfaction = clamp(o.satisfaction + delta, 0, 100);
    },
    awareness(p, points) {
      if (p) addAwareness(p, points);
    },
    effect(kind, value, days, label, p = product) {
      if (days <= 0 || !value) return;
      addEffect({ kind, value, endDay: s.clock.day + days - 1, label, productId: p?.id });
    },
    later(days, action, label) {
      addEffect({ kind: 'later', value: 0, endDay: s.clock.day + Math.max(1, Math.round(days)), label, action });
    },
    chance: (p) => ctx.rng.chance(p),
  };
}

// ——— lasting effects ———

/** most a product's daily arrivals can be cut or raised by the crises together */
const ACQUISITION_RANGE: [number, number] = [-0.9, 2];

/** every hour: the outages of the crises keep the product down */
export function effectsHour(s: GameState): void {
  const fx = s.crises?.effects;
  if (!fx?.length) return;
  for (const e of fx) {
    if (e.kind !== 'down' || s.clock.day < e.startDay || s.clock.day > e.endDay) continue;
    const p = s.products.find((x) => x.id === e.productId);
    if (p?.stage === 'live') p.outageHours = (p.outageHours ?? 0) + e.value;
  }
}

/** every evening, after the products: users won or lost, money paid or earned, follow-ups due; then the effects over */
export function effectsDay(s: GameState, ctx: Ctx, runLater: (c: Crisis, action: string) => void): void {
  const state = s.crises;
  if (!state?.effects.length) return;
  const day = s.clock.day;
  const tallyOf = (e: CrisisEffect) => state.list.find((c) => c.id === e.crisisId)?.tally;
  // acquisition: the effects on a product add up, within a range
  const acq = new Map<Id, number>();
  for (const e of state.effects) {
    if (e.kind === 'acquisition' && e.productId && day >= e.startDay && day <= e.endDay) acq.set(e.productId, (acq.get(e.productId) ?? 0) + e.value);
  }
  const acqShare = new Map<Id, number>();
  for (const [id, v] of acq) acqShare.set(id, clamp(v, ...ACQUISITION_RANGE) / (v || 1));
  for (const e of [...state.effects]) {
    if (day < e.startDay || day > e.endDay) continue;
    const tally = tallyOf(e);
    const p = e.productId ? s.products.find((x) => x.id === e.productId && x.stage === 'live') : undefined;
    switch (e.kind) {
      case 'churn': {
        if (!p) break;
        const n = Math.round(p.users * e.value);
        p.users = Math.max(0, p.users - n);
        if (tally) tally.users -= n;
        break;
      }
      case 'acquisition': {
        if (!p) break;
        const won = Math.max(0, p.gain ?? 0);
        const base = e.value > 0 ? Math.max(won, p.users * 0.0015) : won;
        const n = Math.round(base * e.value * (acqShare.get(p.id) ?? 1));
        const before = p.users;
        p.users = Math.max(0, p.users + n);
        if (tally) tally.users += p.users - before;
        break;
      }
      case 'cost':
        ctx.book('crises', e.value);
        if (tally) tally.money -= e.value;
        break;
      case 'income':
        ctx.book('revenue', e.value);
        if (tally) tally.money += e.value;
        break;
      case 'revenueCut': {
        if (!p) break;
        const cut = dailyRevenue(s, ctx.data, p) * (1 - (p.downtime ?? 0)) * e.value;
        if (cut > 0) {
          ctx.book('crises', cut);
          if (tally) tally.money -= cut;
        }
        break;
      }
      case 'down':
        // the users the outage costs are counted by the products system; the crisis only keeps the product down
        break;
      case 'later':
        if (day >= e.endDay) {
          const c = state.list.find((x) => x.id === e.crisisId);
          if (c) runLater(c, e.action ?? '');
        }
        break;
    }
  }
  state.effects = state.effects.filter((e) => day < e.endDay && (!e.productId || s.products.some((p) => p.id === e.productId && p.stage !== 'closed')));
}

// ——— cards ———

export function response(id: string, label: string, detail: string, cost = 0, opts: { risky?: boolean; lasting?: number } = {}): CrisisResponse {
  return { id, label, detail, cost: Math.round(cost), ...opts };
}

/** what a crisis definition builds; the system adds the bookkeeping */
export interface CrisisDraft {
  title: string;
  body: string;
  /** overrides the definition's severity */
  severity?: CrisisSeverity;
  responses: CrisisResponse[];
  /** id of one of the responses, or a response of its own (not offered as a button) */
  fallback: string | CrisisResponse;
  /** days to answer */
  days: number;
  productId?: Id;
  competitorId?: Id;
  data?: Record<string, string | number>;
}

export interface CrisisDef {
  id: string;
  tone: CrisisTone;
  severity: CrisisSeverity;
  /** days before the same crisis may come again */
  cooldown: number;
  /** relative weight today, 0 = it cannot happen: reads what makes it likely (debt, load, morale, size, era...) */
  weight(s: GameState, data: GameData): number;
  /** dated crises (crashes): [first day, last day] they may open, once, outside the random draw */
  window?: [number, number];
  make(s: GameState, ctx: Ctx): CrisisDraft | null;
  /** applies an answer (the fallback included) through the kit */
  apply(k: Kit, choice: string): void;
  /** runs a follow-up planned with k.later() */
  later?(k: Kit, action: string): void;
  /** a garage moment (garage.ts): never drawn at random (its own pace), and it stops the clock like a grave crisis */
  moment?: boolean;
}

/** day the crisis is answered at the latest; for the interface */
export function daysLeft(s: GameState, c: Crisis): number {
  return Math.max(0, c.deadline - s.clock.day);
}

/** weekdays only for a random crisis */
export function crisisDay(s: GameState): boolean {
  return !isWeekend(s.clock.day);
}
