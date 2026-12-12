// Sales pipeline: once a product has an audience, prospects come (advertisers for the ads model, partners, business
// clients, and later key accounts). Someone on the « sales » task works them; when the work is done the deal is signed
// or lost. A signed contract pays every month on top of the automatic revenue. A salesperson closes most deals; the
// founder some; the others rarely, and business clients barely sign without a salesperson.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult } from '../../core/commands';
import type { Deal, GameState, Person, Product } from '../../core/types';
import { clamp, formatMoney, formatNumber } from '../../core/util';
import { recordOutput } from '../team/output';
import { craftMul, signChance } from './crafts';
import { contractRevenue, daysInMonth, revenuePerUser } from './rules';
export { contractRevenue } from './rules';
import type { GameData } from '../../core/types';
import { platformDealsDay } from '../platforms/clients';
import { isBrick } from '../platforms/rules';

export const DEAL_KINDS: Record<Deal['kind'], { name: string; plural: string; work: number; share: [number, number]; months: number }> = {
  advertiser: { name: 'Annonceur', plural: 'annonceurs', work: 14, share: [0.06, 0.12], months: 12 },
  partner: { name: 'Partenaire', plural: 'partenaires', work: 18, share: [0.03, 0.06], months: 12 },
  business: { name: 'Client entreprise', plural: 'clients entreprises', work: 26, share: [0.08, 0.15], months: 12 },
  key: { name: 'Grand compte', plural: 'grands comptes', work: 60, share: [0.25, 0.4], months: 24 },
};
/** users from which key accounts look at the product */
export const KEY_USERS = 20000;
/** signed contracts can add at most this share of the automatic revenue (the next ones are worth less) */
export const CONTRACT_CAP = 0.5;
/** days a lead waits before going elsewhere */
const LEAD_DAYS: [number, number] = [30, 45];
/** deals kept in the history */
const MAX_DEALS = 40;

const NAME_A = ['Arvel', 'Mercator', 'Solvane', 'Brévia', 'Kantal', 'Orvis', 'Lumen', 'Tessa', 'Vallon', 'Ardent', 'Calix', 'Novéa', 'Pradel', 'Sirius', 'Hexa', 'Doria', 'Altis', 'Félix', 'Marelle', 'Opale'];
const NAME_B = ['Groupe', 'Distribution', 'Assurances', 'Voyages', 'Média', 'Conseil', 'Industries', 'Banque', 'Immobilier', 'Télécom', 'Auto', 'Éditions', 'Services', 'Énergie', 'Mutuelle'];


/** leads waiting on a product */
export function openLeads(p: Product): Deal[] {
  return (p.deals ?? []).filter((d) => d.status === 'lead');
}

/** chance of a new lead today: grows with the audience (about two a month at 10 000 users) */
export function leadChance(users: number): number {
  if (users < 1500) return 0;
  return clamp(0.022 * Math.sqrt(users / 1000), 0, 0.45);
}

/** what the leads waiting could bring, € per month */
export function pipelineValue(p: Product): number {
  return openLeads(p).reduce((a, d) => a + d.value, 0);
}

function pickKind(ctx: Ctx, p: Product): Deal['kind'] {
  const big = p.users >= KEY_USERS;
  const r = ctx.rng.next();
  if (big && r < 0.06) return 'key';
  if (p.revenueModel === 'ads') return r < 0.68 ? 'advertiser' : 'partner';
  return r < 0.55 ? 'partner' : 'business';
}

/** a new lead for a product, or null when it is too small */
export function newLead(s: GameState, ctx: Ctx, p: Product): Deal | null {
  const kind = pickKind(ctx, p);
  const def = DEAL_KINDS[kind];
  const automatic = p.users * revenuePerUser(s, ctx.data, p);
  const room = clamp(1 - contractRevenue(p, s.clock.day) / Math.max(1, CONTRACT_CAP * automatic), 0.1, 1);
  const value = Math.round(Math.max(80, automatic * ctx.rng.range(def.share[0], def.share[1]) * room) / 10) * 10;
  const name = kind === 'advertiser' || kind === 'key' ? `${ctx.rng.pick(NAME_B)} ${ctx.rng.pick(NAME_A)}` : `${ctx.rng.pick(NAME_A)} ${ctx.rng.pick(NAME_B)}`;
  return {
    id: ctx.id('d'),
    kind,
    name,
    value,
    work: def.work,
    done: 0,
    status: 'lead',
    day: s.clock.day,
    expiresDay: s.clock.day + ctx.rng.int(LEAD_DAYS[0], LEAD_DAYS[1]),
    users: kind === 'partner' ? Math.round(p.users * ctx.rng.range(0.01, 0.03)) : undefined,
  };
}

/** is the founder leading the company today (more partners and key accounts come)? */
function founderLeads(s: GameState): boolean {
  return s.people.some((x) => x.founder && x.task?.kind === 'lead');
}

/** a day of the pipeline of a live product: new leads, leads that go away, contracts that pay and end. Returns the
 *  contracts' revenue booked today. */
export function dealsDay(s: GameState, ctx: Ctx, p: Product): number {
  // platform bricks have business clients instead (ecosystem)
  if (isBrick(p)) return platformDealsDay(s, ctx, p);
  const day = s.clock.day;
  const deals = (p.deals ??= []);
  if (ctx.rng.chance(leadChance(p.users) * (founderLeads(s) ? 1.4 : 1))) {
    const lead = newLead(s, ctx, p);
    if (lead) deals.unshift(lead);
  }
  for (const d of deals) {
    if (d.status === 'lead' && day > d.expiresDay) {
      d.status = 'lost';
      d.endDay = day;
    }
    if (d.status === 'won' && (d.endDay ?? 0) < day) {
      d.status = 'ended';
      // a contract that ends comes back as a renewal to negotiate (less work)
      deals.unshift({ ...d, id: ctx.id('d'), status: 'lead', done: 0, work: Math.round(d.work * 0.5), day, expiresDay: day + 30, endDay: undefined, users: undefined, by: undefined });
    }
  }
  if (deals.length > MAX_DEALS) p.deals = [...deals.filter((d) => d.status === 'lead' || d.status === 'won'), ...deals.filter((d) => d.status !== 'lead' && d.status !== 'won')].slice(0, MAX_DEALS);
  const revenue = contractRevenue(p, day) / daysInMonth(day);
  if (revenue > 0) {
    ctx.book('revenue', revenue);
    p.monthRevenue += revenue;
  }
  return revenue;
}

/** the lead a salesperson works on next: the best value for the work left, across the live products */
function nextLead(s: GameState): { p: Product; d: Deal } | null {
  let best: { p: Product; d: Deal; score: number } | null = null;
  for (const p of s.products) {
    if (p.stage !== 'live') continue;
    for (const d of p.deals ?? []) {
      if (d.status !== 'lead') continue;
      // started deals first, then value per hour of work
      const score = (d.done > 0 ? 1000 : 0) + d.value / Math.max(1, d.work - d.done);
      if (!best || score > best.score) best = { p, d, score };
    }
  }
  return best;
}

/** one hour of sales work: on the pipeline when it has leads. Returns the sales points left unused (they go to
 *  prospecting users, as before the pipeline). */
export function workDeals(s: GameState, ctx: Ctx, person: Person, points: number): number {
  let left = points;
  for (let guard = 0; guard < 3 && left > 0.001; guard++) {
    const next = nextLead(s);
    if (!next) break;
    const { p, d } = next;
    const pts = left * craftMul(person, 'deals');
    const need = d.work - d.done;
    const used = Math.min(pts, need);
    d.done += used;
    d.by = person.id;
    left -= used / craftMul(person, 'deals');
    if (d.done >= d.work - 1e-6) closeDeal(s, ctx, person, p, d);
  }
  return Math.max(0, left);
}

function closeDeal(s: GameState, ctx: Ctx, person: Person, p: Product, d: Deal): void {
  const def = DEAL_KINDS[d.kind];
  if (ctx.rng.chance(signChance(person, d.kind, s.founder.reputation))) {
    d.status = 'won';
    d.endDay = s.clock.day + def.months * 30;
    recordOutput(s, person, 'deals', 1);
    recordOutput(s, person, 'dealValue', d.value);
    if (d.users) {
      p.users += d.users;
      recordOutput(s, person, 'campaignUsers', d.users);
    }
    const extra = d.users ? ` et ${formatNumber(d.users)} utilisateurs` : '';
    ctx.notify(`Contrat signé avec ${d.name} (${def.name.toLowerCase()}) pour ${p.name} : ${formatMoney(d.value)} par mois${extra}.`, 'money', { tab: 'produits', id: `${p.id}:deals` }, { key: `deals:${p.id}`, many: (n) => `${n} contrats signés pour ${p.name} ce mois-ci, le dernier avec ${d.name} (${formatMoney(d.value)} par mois).` });
    ctx.log(`${p.name} : contrat signé avec ${d.name}, ${formatMoney(d.value)} par mois`, 'money');
  } else {
    d.status = 'lost';
    d.endDay = s.clock.day;
    ctx.log(`${p.name} : ${d.name} n’a pas signé`, 'money');
  }
}

/** the player lets a lead go */
export function dropDeal(p: Product, dealId: string): CommandResult {
  const d = (p.deals ?? []).find((x) => x.id === dealId);
  if (!d || d.status !== 'lead') return fail('Ce prospect n’est plus dans la liste.');
  d.status = 'lost';
  return ok(d.id);
}

/** monthly contract revenue a product would add with a salesperson, roughly (shown when hiring) */
export function dealsOutlook(s: GameState, data: GameData, p: Product): { perMonth: number; value: number } {
  const automatic = p.users * revenuePerUser(s, data, p);
  const perMonth = leadChance(p.users) * 30;
  const avg = p.revenueModel === 'ads' ? 0.09 : 0.07;
  return { perMonth, value: automatic * avg };
}
