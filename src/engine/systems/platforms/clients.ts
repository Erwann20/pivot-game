// Business clients of the platform bricks (B2B): fictional companies and the player's own competitors. They come as
// leads in the brick's sales pipeline (deals.ts: the salespeople work and sign them like any deal), then pay every
// month for what they use (their users, billed per 1 000 at the brick's price). A client may leave: prices above the
// market, a better or cheaper rival, a brick that fails. The player may cut a competitor's access: the competitor
// suffers, the player's reputation too, and a regulator may open an inquiry that ends in a fine.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult } from '../../core/commands';
import type { Competitor, Deal, GameData, GameState, Inquiry, Product } from '../../core/types';
import { clamp, formatMoney, formatNumber, yearOf } from '../../core/util';
import { DEAL_KINDS } from '../products/deals';
import { contractRevenue, daysInMonth, monthlyRevenueRate } from '../products/rules';
import { priceLevelOf, revenueModel } from '../market/model';
import { brickDef, brickPower, isBrick, usageValue } from './rules';

/** daily chance of a business lead for a brick at level 1 (about one a month for a fresh brick, 1.5 for a full one) */
export const CLIENT_LEAD_BASE = 0.035;
/** leads waiting at most on one brick */
export const MAX_CLIENT_LEADS = 4;
/** share of the leads that are competitors of the player (when some can be) */
export const COMPETITOR_LEAD = 0.45;
/** months a new client stays whatever happens (it has just migrated) */
export const SETTLE_MONTHS = 2;
/** cutting a competitor's access: quality points and share of users it loses at once */
export const CUT_QUALITY = 8;
export const CUT_USERS = 0.12;
/** share of the users a cut competitor loses that move to the player's products of the same market */
export const CUT_TO_PLAYER = 0.4;
/** days a regulator's inquiry lasts before the decision */
export const INQUIRY_DAYS = 90;
/** days the other clients fear being cut next */
export const FEAR_DAYS = 120;
const LEAD_DAYS: [number, number] = [30, 50];
const MAX_DEALS = 60;

const NAME_A = ['Groupe', 'Éditions', 'Maison', 'Comptoir', 'Réseau', 'Société', 'Atelier', 'Banque', 'Compagnie', 'Studio'];
const NAME_B = ['Delmas', 'Vauclair', 'Bréhat', 'Montfort', 'Lisière', 'Clairval', 'Ostral', 'Pélican', 'Rivages', 'Sauveterre', 'Tamaris', 'Valmy', 'Aubrac', 'Corail'];

export function ecosystemOf(s: GameState) {
  return (s.ecosystem ??= { inquiries: [], marks: {} });
}

/** chance of a new business lead today for a live brick */
export function clientLeadChance(s: GameState, data: GameData, b: Product): number {
  if (b.stage !== 'live') return 0;
  const power = brickPower(s, data, b);
  if (power <= 0.05) return 0;
  const won = (b.deals ?? []).filter((d) => d.status === 'won').length;
  const rep = clamp(0.7 + s.founder.reputation / 100, 0.5, 1.7);
  const aware = 1 + (b.ops?.awareness ?? 0) / 100;
  const founder = s.people.some((x) => x.founder && x.task?.kind === 'lead') ? 1.4 : 1;
  return clamp((CLIENT_LEAD_BASE * (0.4 + power) * rep * aware * founder) / (1 + won / 15), 0, 0.15);
}

/** competitors that could become clients of a brick: alive, on a consumer market, with a fitting revenue model,
 *  not already clients or leads, not cut in the last year */
export function prospectCompetitors(s: GameState, data: GameData, b: Product): Competitor[] {
  const def = brickDef(b.typeId);
  if (!def) return [];
  const taken = new Set((b.deals ?? []).filter((d) => d.client && (d.status === 'lead' || d.status === 'won' || (d.cutDay !== undefined && s.clock.day - d.cutDay < 365))).map((d) => d.client));
  return s.competitors.filter((c) => {
    if (!c.alive || taken.has(c.id) || c.users < 2000) return false;
    const type = data.productTypes.find((t) => t.id === c.typeId);
    if (!type || isBrick({ typeId: type.id })) return false;
    return !def.clientModels || type.revenueModels.some((m) => def.clientModels!.includes(m));
  });
}

/** a new business lead for a brick: one of the player's competitors (those on his own markets first), or a company */
export function newClientLead(s: GameState, ctx: Ctx, b: Product): Deal {
  const data = ctx.data;
  const rivals = prospectCompetitors(s, data, b);
  const day = s.clock.day;
  const expiresDay = day + ctx.rng.int(LEAD_DAYS[0], LEAD_DAYS[1]);
  if (rivals.length && ctx.rng.chance(COMPETITOR_LEAD)) {
    const mine = new Set(s.products.filter((p) => p.stage === 'live').map((p) => p.typeId));
    const weights = rivals.map((c) => (mine.has(c.typeId) ? 3 : 1) * Math.sqrt(c.users));
    let r = ctx.rng.next() * weights.reduce((a, w) => a + w, 0);
    let c = rivals[0];
    for (let i = 0; i < rivals.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        c = rivals[i];
        break;
      }
    }
    const kind: Deal['kind'] = c.users >= 150000 ? 'key' : 'business';
    return { id: ctx.id('d'), kind, name: c.name, value: usageValue(s, b, c.users), work: DEAL_KINDS[kind].work, done: 0, status: 'lead', day, expiresDay, client: c.id, volume: c.users };
  }
  const key = ctx.rng.chance(0.15);
  const growth = 1 + 0.15 * Math.max(0, yearOf(day) - 2000);
  const volume = Math.round((ctx.rng.range(5000, 60000) * growth * (key ? 5 : 1)) / 100) * 100;
  const kind: Deal['kind'] = key ? 'key' : 'business';
  const name = `${ctx.rng.pick(NAME_A)} ${ctx.rng.pick(NAME_B)}`;
  return { id: ctx.id('d'), kind, name, value: usageValue(s, b, volume), work: DEAL_KINDS[kind].work, done: 0, status: 'lead', day, expiresDay, volume };
}

/** a day of a brick's pipeline (called by the products system instead of the consumer pipeline): new business leads,
 *  leads that go away, contracts that pay and come up for renewal. Returns the contracts' revenue booked today. */
export function platformDealsDay(s: GameState, ctx: Ctx, b: Product): number {
  const day = s.clock.day;
  const deals = (b.deals ??= []);
  const leads = deals.filter((d) => d.status === 'lead').length;
  if (leads < MAX_CLIENT_LEADS && ctx.rng.chance(clientLeadChance(s, ctx.data, b))) deals.unshift(newClientLead(s, ctx, b));
  for (const d of [...deals]) {
    if (d.status === 'lead' && day > d.expiresDay) {
      d.status = 'lost';
      d.endDay = day;
    }
    if (d.status === 'won' && (d.endDay ?? 0) < day) {
      d.status = 'ended';
      // a contract that ends comes back as a renewal to negotiate (less work); a dead competitor does not
      const c = d.client ? s.competitors.find((x) => x.id === d.client) : undefined;
      if (!d.client || c?.alive) deals.unshift({ ...d, id: ctx.id('d'), status: 'lead', done: 0, work: Math.round(d.work * 0.5), day, expiresDay: day + 30, endDay: undefined, by: undefined });
    }
  }
  if (deals.length > MAX_DEALS) b.deals = [...deals.filter((d) => d.status === 'lead' || d.status === 'won'), ...deals.filter((d) => d.status !== 'lead' && d.status !== 'won')].slice(0, MAX_DEALS);
  const revenue = contractRevenue(b, day) / daysInMonth(day);
  if (revenue > 0) {
    ctx.book('revenue', revenue);
    b.monthRevenue += revenue;
  }
  return revenue;
}

/** monthly chance a client leaves the brick: prices above the market, a better or cheaper rival, a failing brick, fear of
 *  being cut next; less the longer it has been a client (switching costs) */
export function leaveChance(s: GameState, data: GameData, b: Product, d: Deal): number {
  const price = b.price / 100;
  let chance = 0.004 + 0.12 * Math.pow(Math.max(0, price - 1), 1.4);
  const model = revenueModel(data, b.revenueModel);
  const mine = model ? priceLevelOf(model, b.price) : 0.5;
  const rivals = s.competitors.filter((c) => c.alive && c.typeId === b.typeId);
  if (rivals.length) {
    const quality = Math.max(...rivals.map((c) => c.quality));
    const cheapest = Math.min(...rivals.map((c) => c.priceLevel));
    chance += 0.015 * clamp((quality - b.quality) / 10, 0, 2) + 0.03 * clamp((mine - cheapest) / 0.25, 0, 2);
  }
  if (brickPower(s, data, b) < 0.2) chance += 0.03;
  chance += 0.1 * (b.downtime ?? 0);
  const cut = s.ecosystem?.marks[`cut:${b.id}`];
  if (d.client && cut !== undefined && s.clock.day - cut < FEAR_DAYS) chance += 0.06;
  const months = (s.clock.day - d.day) / 30;
  return clamp(chance * (1 - clamp(months / 48, 0, 0.5)), 0, 0.6);
}

/** the month of a brick's clients: usage billed at the new volume, competitors pay out of their cash, some leave */
export function clientsMonth(s: GameState, ctx: Ctx, b: Product): void {
  if (b.stage !== 'live') return;
  const data = ctx.data;
  const day = s.clock.day;
  for (const d of b.deals ?? []) {
    if (d.status !== 'won') continue;
    const c = d.client ? s.competitors.find((x) => x.id === d.client) : undefined;
    if (d.client && (!c || !c.alive)) {
      d.status = 'ended';
      d.endDay = day;
      ctx.log(`${b.name} : ${d.name} a fermé, son contrat s’arrête`, 'money');
      continue;
    }
    d.volume = c ? c.users : Math.round((d.volume ?? 10000) * (1 + ctx.rng.range(0, 0.02)));
    d.value = usageValue(s, b, d.volume);
    // a competitor that depends on the brick pays the player out of its own cash
    if (c) c.cash -= d.value;
    if ((day - d.day) / 30 < SETTLE_MONTHS + 1) continue;
    if (!ctx.rng.chance(leaveChance(s, data, b, d))) continue;
    d.status = 'ended';
    d.endDay = day;
    const rival = s.competitors.filter((x) => x.alive && x.typeId === b.typeId).sort((x, y) => y.users - x.users)[0];
    const where = rival ? ` pour ${rival.name}` : '';
    ctx.notify(`${d.name} quitte ${b.name}${where} : ${formatMoney(d.value)} par mois en moins.`, 'money', { tab: 'produits', id: `ecosystem:${b.id}` }, { key: `clients-gone:${b.id}`, many: (n) => `${n} clients quittent ${b.name} ce mois-ci, le dernier : ${d.name} (${formatMoney(d.value)} par mois en moins).` });
    ctx.log(`${b.name} : ${d.name} part${where}`, 'money');
  }
}

/** market share of a brick on its own market (its clients against its rivals'), 0..1 */
export function brickShare(s: GameState, b: Product): number {
  let total = b.users;
  for (const c of s.competitors) if (c.alive && c.typeId === b.typeId) total += c.users;
  return total > 0 ? b.users / total : 0;
}

/** chance a regulator opens an inquiry when the player cuts a competitor's access: higher for a dominant brick and
 *  for a player who does it again */
export function inquiryChance(s: GameState, b: Product): number {
  const recent = (s.ecosystem?.inquiries ?? []).filter((x) => s.clock.day - x.day < 365).length;
  const cuts = (b.deals ?? []).filter((d) => d.cutDay !== undefined && s.clock.day - d.cutDay < 365).length;
  return clamp(0.2 + brickShare(s, b) + 0.15 * (recent + cuts), 0, 0.9);
}

/** reputation points lost by cutting a client's access */
export function cutReputation(s: GameState, b: Product): number {
  return Math.round(3 + 6 * brickShare(s, b));
}

/** fine of an inquiry that ends against the player, € */
export function inquiryFine(s: GameState, data: GameData, b: Product): number {
  const monthly = b.stage === 'live' ? monthlyRevenueRate(s, data, b) : 0;
  return Math.round(Math.max(20000 * clamp(1 + (yearOf(s.clock.day) - 2000) * 0.15, 1, 4), 6 * monthly) / 1000) * 1000;
}

/** cuts a competitor client's access, or gives it back */
export function handleClientAccess(s: GameState, ctx: Ctx, b: Product, dealId: string, action: 'cut' | 'restore'): CommandResult {
  const d = (b.deals ?? []).find((x) => x.id === dealId);
  if (!d) return fail('Ce client n’existe plus.');
  if (!d.client) return fail('Seuls les clients concurrents peuvent être privés d’accès.');
  const c = s.competitors.find((x) => x.id === d.client);
  if (!c || !c.alive) return fail(`${d.name} a fermé ses portes.`);
  const eco = ecosystemOf(s);
  const day = s.clock.day;
  if (action === 'cut') {
    if (d.status !== 'won') return fail(`${d.name} n’est pas client de ${b.name}.`);
    d.status = 'ended';
    d.endDay = day;
    d.cutDay = day;
    // the competitor breaks down: users leave, part of them to the player's products of the same market
    const lost = Math.round(c.users * CUT_USERS);
    c.users -= lost;
    c.quality = Math.max(25, c.quality - CUT_QUALITY);
    c.lastMove = `perd l’accès à ${b.name}`;
    c.lastMoveDay = day;
    const mine = s.products.filter((p) => p.stage === 'live' && p.typeId === c.typeId);
    for (const p of mine) p.users += Math.round((lost * CUT_TO_PLAYER) / mine.length);
    const rep = cutReputation(s, b);
    s.founder.reputation = clamp(s.founder.reputation - rep, 0, 100);
    eco.marks[`cut:${b.id}`] = day;
    const chance = inquiryChance(s, b);
    ctx.log(`${b.name} : accès coupé à ${d.name} (${formatNumber(lost)} utilisateurs perdus pour lui, réputation −${rep})`, 'money');
    ctx.news({
      title: `${c.name} privé de ${b.name}`,
      body: `Du jour au lendemain, ${c.name} ne peut plus utiliser ${b.name}. Ses utilisateurs essuient des pannes et le secteur s’inquiète de sa dépendance.`,
      effect: `${c.name} perd ${formatNumber(lost)} utilisateurs ; ta réputation baisse.`,
      tag: 'company',
    });
    if (ctx.rng.chance(chance)) {
      const inquiry: Inquiry = { id: ctx.id('q'), brickId: b.id, dealId: d.id, client: d.name, day, endDay: day + INQUIRY_DAYS, status: 'open' };
      eco.inquiries.unshift(inquiry);
      if (eco.inquiries.length > 20) eco.inquiries.length = 20;
      ctx.notify(`L’autorité de la concurrence enquête sur la coupure d’accès de ${d.name}. Décision dans ${INQUIRY_DAYS} jours, sauf si tu rétablis l’accès.`, 'money', { tab: 'produits', id: `ecosystem:${b.id}` }, { level: 'act' });
      ctx.news({ title: `Enquête sur ${b.name}`, body: `Les autorités de la concurrence se penchent sur la coupure d’accès imposée à ${d.name}.`, effect: 'Une amende est possible si l’accès n’est pas rétabli.', tag: 'company' });
    }
    return ok(d.id);
  }
  if (d.cutDay === undefined || d.status !== 'ended') return fail(`${d.name} a encore accès à ${b.name}.`);
  d.status = 'won';
  d.cutDay = undefined;
  d.endDay = day + DEAL_KINDS[d.kind].months * 30;
  s.founder.reputation = clamp(s.founder.reputation + 1, 0, 100);
  for (const q of eco.inquiries) if (q.status === 'open' && q.dealId === d.id) q.status = 'dropped';
  ctx.log(`${b.name} : accès rétabli pour ${d.name}`, 'money');
  return ok(d.id);
}

/** inquiries that reach their decision today */
export function inquiriesDay(s: GameState, ctx: Ctx): void {
  const eco = s.ecosystem;
  if (!eco) return;
  for (const q of eco.inquiries) {
    if (q.status !== 'open' || s.clock.day < q.endDay) continue;
    const b = s.products.find((p) => p.id === q.brickId);
    const fine = b ? inquiryFine(s, ctx.data, b) : 20000;
    q.status = 'fined';
    q.fine = fine;
    ctx.book('other', fine);
    s.founder.reputation = clamp(s.founder.reputation - 4, 0, 100);
    ctx.notify(`L’autorité de la concurrence te condamne à ${formatMoney(fine)} d’amende pour avoir coupé l’accès de ${q.client}.`, 'money', { tab: 'produits', id: b ? `ecosystem:${b.id}` : 'ecosystem' });
    ctx.news({ title: `Amende de ${formatMoney(fine)}`, body: `L’autorité de la concurrence sanctionne la coupure d’accès imposée à ${q.client}.`, effect: 'Ta trésorerie et ta réputation en pâtissent.', tag: 'company' });
    ctx.log(`Amende de ${formatMoney(fine)} pour la coupure d’accès de ${q.client}`, 'money');
  }
}
