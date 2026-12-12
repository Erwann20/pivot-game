// Heads of domain: someone the player trusts decides in their place in one domain. Technical: fixes, refactoring and
// performance cards when needed, the pace of the race cards, idle developers back at work. Product: pilots the boards
// of the products without a product manager of their own (the product manager's autopilot, pilot.ts). Marketing:
// campaigns within a monthly envelope, idle marketers back at work. Sales: salespeople and supports where the queues
// are. Each head spends part of their time on it (org.ts) and decides as well as their judgement allows.
// Job titles (titles.ts) are the same thing seen from the other side: naming someone CTO, CPO, CMO or directeur
// commercial names the head here, and a head shows that title (titleOf reads `org.heads`, nothing is stored twice).
import type { Ctx } from '../../core/ctx';
import type { CampaignChannelDef, Domain, GameState, OrgState, Person, Product, Task } from '../../core/types';
import { clamp, weekday } from '../../core/util';
import {
  activeCampaigns,
  boardCards,
  cardRefusal,
  cardTitle,
  channelBudget,
  MAX_PERF,
  openChannels,
  openLeads,
  pilotOf,
  productHeadFor,
  remainingOf,
  cardWork,
  steerPaces,
  waitDays,
  marketingSplit,
  STANCE_WEIGHT,
  stanceOf,
} from '../products';
import { channelCpa, handleCampaign } from '../products/campaigns';
import { addCard, ensureBoard } from '../products/board';
import { runwayMonths } from '../finance/selectors';
import { recordOutput } from './output';
import { orgChanged } from './org';
import { loadChanged } from './load';

export const DOMAINS: Domain[] = ['tech', 'product', 'marketing', 'sales'];

export const DOMAIN_NAME: Record<Domain, string> = { tech: 'Technique', product: 'Produit', marketing: 'Marketing', sales: 'Ventes' };

/** what a head decides in the player's place */
export const DOMAIN_DOES: Record<Domain, string> = {
  tech: 'Ajoute les corrections de bugs, les refontes du code et les performances quand il le faut, choisit la cadence des cartes en course contre un concurrent, remet au travail les développeurs sans tâche, et gère l’infrastructure dans l’enveloppe et la fiabilité que tu fixes (écran Infrastructure).',
  product: 'Pilote le tableau des produits qui n’ont pas de chef de produit, avec le cap que tu fixes sur chaque tableau.',
  marketing: 'Répartit l’enveloppe mensuelle que tu fixes et les gens du marketing entre tes produits, selon leur cap dans le portefeuille, et lance leurs campagnes.',
  sales: 'Répartit commerciaux et supports entre les prospects et les demandes des utilisateurs.',
};

/** the skill besides management that makes a good head of each domain */
const DOMAIN_SKILL = { tech: 'dev', product: 'design', marketing: 'sales', sales: 'sales' } as const;

/** monthly envelope of the marketing head when the player set none, € */
export const DEFAULT_MARKETING_BUDGET = 1500;
/** decisions remembered */
const MAX_DECISIONS = 14;

export function ensureOrg(s: GameState): OrgState {
  const o = (s.org ??= { heads: {}, decisions: [], marks: {} });
  o.heads ??= {};
  o.decisions ??= [];
  o.marks ??= {};
  return o;
}

/** the head of a domain, in the office */
export function headOf(s: GameState, d: Domain): Person | undefined {
  const id = s.org?.heads[d];
  const p = id ? s.people.find((x) => x.id === id) : undefined;
  return p && p.hiredDay <= s.clock.day ? p : undefined;
}

/** 0.2..0.95: how well a person would decide in a domain (management and the domain's own skill) */
export function headJudgement(p: Pick<Person, 'skills'>, d: Domain): number {
  return clamp(0.2 + 0.04 * p.skills.management + 0.04 * p.skills[DOMAIN_SKILL[d]], 0.2, 0.95);
}

/** days between two passes of a head: the sharper, the more often */
function interval(j: number): number {
  return j >= 0.6 ? 1 : j >= 0.4 ? 2 : 3;
}

function decide(s: GameState, head: Person, d: Domain, text: string): void {
  const o = ensureOrg(s);
  o.decisions.unshift({ day: s.clock.day, domain: d, text });
  if (o.decisions.length > MAX_DECISIONS) o.decisions.length = MAX_DECISIONS;
  recordOutput(s, head, 'decisions', 1);
}

const firstName = (p: { name: string }) => p.name.split(' ')[0];
const idle = (s: GameState, p: Person) => !p.founder && p.hiredDay <= s.clock.day && !p.task;
const liveProducts = (s: GameState) => s.products.filter((p) => p.stage === 'live');
const main = (s: GameState) => [...liveProducts(s)].sort((a, b) => b.users - a.users)[0];

/** the product whose board waits most for a skill (live first) */
function busiestBoard(s: GameState, skill: 'dev' | 'design'): Product | undefined {
  // the work waiting, weighted by the product's course in the portfolio (invest, keep, harvest)
  const left = (p: Product) => boardCards(p).reduce((a, c) => a + (remainingOf(cardWork(p, c))[skill] ?? 0), 0) * STANCE_WEIGHT[stanceOf(p)];
  return s.products.filter((p) => p.stage !== 'closed' && left(p) > 0).sort((a, b) => Number(b.stage === 'live') - Number(a.stage === 'live') || left(b) - left(a))[0];
}

function assign(s: GameState, head: Person, d: Domain, p: Person, task: Task, what: string): void {
  p.task = task;
  decide(s, head, d, `met ${firstName(p)} ${what}`);
}

// ——— each domain ———

function techPass(s: GameState, ctx: Ctx, head: Person, j: number): void {
  const data = ctx.data;
  for (const p of s.products) {
    if (p.stage === 'closed') continue;
    const b = ensureBoard(p);
    // the paces of the race cards (also on autopilot: the product manager does the same)
    for (const text of steerPaces(s, data, p)) decide(s, head, 'tech', `${p.name} : ${text}`);
    if (p.stage !== 'live' || b.auto) continue;
    const add = (kind: 'bugs' | 'debt' | 'perf', top: boolean) => {
      if (cardRefusal(s, data, p, kind)) return;
      const r = addCard(s, ctx, p, kind, { by: 'pm' });
      if (typeof r === 'string') return;
      if (top) b.cards = [r, ...b.cards.filter((c) => c !== r)];
      decide(s, head, 'tech', `${p.name} : ajoute « ${cardTitle(data, p, r)} »${top ? ' en tête' : ''}`);
    };
    // thresholds: a sharp head reacts earlier
    if (p.bugs >= 10 + 12 * (1 - j)) add('bugs', p.bugs >= 25);
    if (p.debt >= 35 + 20 * (1 - j)) add('debt', p.debt >= 60);
    if ((p.perf ?? 0) < MAX_PERF && (p.load >= 0.85 || (p.ops?.incidentsRecent ?? 0) >= 3)) add('perf', p.load >= 0.95);
  }
  for (const p of s.people) {
    if (!idle(s, p)) continue;
    if (p.role === 'sysadmin') assign(s, head, 'tech', p, { kind: 'infra' }, 'sur l’infrastructure');
    else if (p.role === 'developer' || p.role === 'designer') {
      const target = busiestBoard(s, p.role === 'designer' ? 'design' : 'dev') ?? main(s);
      if (target) assign(s, head, 'tech', p, { kind: 'board', productId: target.id }, `sur le tableau de ${target.name}`);
    }
  }
}

function productPass(s: GameState, head: Person): void {
  for (const p of s.products) {
    if (p.stage === 'closed' || productHeadFor(s, p) !== head) continue;
    const b = ensureBoard(p);
    if (b.auto) continue;
    b.auto = true;
    for (const c of b.cards) c.by = 'pm';
    decide(s, head, 'product', `prend le pilotage de ${p.name}`);
  }
}

function marketingPass(s: GameState, ctx: Ctx, head: Person): void {
  const data = ctx.data;
  const o = ensureOrg(s);
  // the portfolio: each product's share of the marketers and of the envelope follows its course (invest, keep,
  // harvest) and the room left in its market
  const split = marketingSplit(s, data);
  const on = (p: Product) => s.people.filter((x) => x.role === 'marketing' && x.task?.kind === 'marketing' && x.task.productId === p.id).length;
  const lacking = () => [...split].sort((a, b) => on(a.product) / a.share - on(b.product) / b.share)[0]?.product;
  for (const x of s.people) {
    if (x.founder || x.role !== 'marketing' || x.hiredDay > s.clock.day) continue;
    const at = x.task?.kind === 'marketing' ? split.find((y) => y.product.id === (x.task as { productId: string }).productId) : undefined;
    // idle, or on a product that gets no marketing any more (harvested, closed)
    if (x.task && (x.task.kind !== 'marketing' || at)) continue;
    const t = lacking();
    if (t) assign(s, head, 'marketing', x, { kind: 'marketing', productId: t.id }, `sur les campagnes de ${t.name}`);
  }
  if (!split.length || !s.people.some((x) => x.role === 'marketing' && x.hiredDay <= s.clock.day)) return;
  const envelope = o.marketingBudget ?? DEFAULT_MARKETING_BUDGET;
  if (envelope <= 0 || runwayMonths(s, data) < 4 || s.company.cash < envelope * 3) return;
  const days = 30;
  for (const { product: p, share } of split) {
    if (activeCampaigns(p).length || !on(p)) continue;
    const part = envelope * share;
    // the channel with the cheapest users, not the one used last time
    const last = (p.campaigns ?? [])[0]?.channel;
    const channels = openChannels(s, data).sort((a: CampaignChannelDef, b: CampaignChannelDef) => channelCpa(s, data, a) - channelCpa(s, data, b));
    const ch = channels.find((c) => c.id !== last) ?? channels[0];
    if (!ch) continue;
    const [lo, hi] = channelBudget(s, data, ch);
    const budget = Math.round(clamp(part, lo, hi) / 100) * 100;
    // a share too small for the cheapest channel waits
    if (budget > part * 1.5) continue;
    const r = handleCampaign(s, ctx, p, { type: 'product/launchCampaign', productId: p.id, channel: ch.id, budget, days });
    if (r.ok) decide(s, head, 'marketing', `lance une campagne « ${ch.name} » pour ${p.name} (${budget.toLocaleString('fr-FR')} € sur ${days} jours${split.length > 1 ? `, ${Math.round(share * 100)} % de l’enveloppe` : ''})`);
  }
}

function salesPass(s: GameState, head: Person): void {
  const live = liveProducts(s);
  if (!live.length) return;
  const waiting = [...live].sort((a, b) => waitDays(b) - waitDays(a))[0];
  const leads = live.reduce((a, p) => a + openLeads(p).length, 0);
  for (const x of s.people) {
    if (x.founder || x.hiredDay > s.clock.day) continue;
    if (x.role === 'support' && (!x.task || (x.task.kind === 'support' && x.task.productId !== waiting.id && waitDays(waiting) >= 3))) {
      if (x.task?.kind === 'support' && x.task.productId === waiting.id) continue;
      assign(s, head, 'sales', x, { kind: 'support', productId: waiting.id }, `sur les demandes de ${waiting.name}`);
    } else if (x.role === 'sales') {
      // no prospect left and users waiting: the salesperson helps the support until prospects come back
      if (!x.task || (x.task.kind === 'support' && leads > 0)) assign(s, head, 'sales', x, { kind: 'sales' }, 'sur les prospects');
      else if (x.task.kind === 'sales' && leads === 0 && waitDays(waiting) >= 4) assign(s, head, 'sales', x, { kind: 'support', productId: waiting.id }, `en renfort du support de ${waiting.name}`);
    }
  }
}

/** a weekday of the heads (called from teamSystem.day, before the products' day) */
export function headsDay(s: GameState, ctx: Ctx): void {
  const o = s.org;
  if (!o || !Object.keys(o.heads).length) return;
  const wd = weekday(s.clock.day);
  // heads who left
  for (const d of DOMAINS) if (o.heads[d] && !s.people.some((p) => p.id === o.heads[d])) delete o.heads[d];
  if (wd < 1 || wd > 5) return;
  for (const d of DOMAINS) {
    const head = headOf(s, d);
    if (!head || head.task?.kind === 'rest') continue;
    const j = headJudgement(head, d);
    const key = `head:${d}`;
    if (o.marks[key] !== undefined && s.clock.day - o.marks[key] < interval(j)) continue;
    o.marks[key] = s.clock.day;
    switch (d) {
      case 'tech':
        techPass(s, ctx, head, j);
        break;
      case 'product':
        productPass(s, head);
        break;
      case 'marketing':
        marketingPass(s, ctx, head);
        break;
      case 'sales':
        salesPass(s, head);
        break;
    }
  }
  orgChanged();
  loadChanged(s);
}

/** names a head (or gives the domain back to the founder); for the product head, the boards they pilot go on autopilot */
export function setHead(s: GameState, d: Domain, p: Person | null): void {
  const o = ensureOrg(s);
  if (!p) {
    const was = o.heads[d];
    delete o.heads[d];
    if (d === 'product' && was) for (const x of s.products) if (x.board && !pilotOf(s, x)) x.board.auto = false;
  } else {
    o.heads[d] = p.id;
    if (d === 'product' && p.hiredDay <= s.clock.day) productPass(s, p);
  }
  orgChanged();
  loadChanged(s);
}
