// Selling one product, not the whole company. The player puts a live product up for sale; within two to six weeks one
// to three buyers make an offer (a competitor of its market, a giant of the tech, a fund), each open for three weeks.
// The price is a multiple of the product's annual revenue (plus what its audience is worth), moved by its growth, its
// share of the market, its quality, its margin and the era (dear in the 2000 bubble, cheap in 2001-2002 and 2008, the
// same climate the company's own valuation and the stock market follow). An accepted offer brings the money into the
// company's cash (« Ventes de produits »); the product leaves with its users and lives on as a competitor held by its
// buyer; its dedicated team is dissolved (its people stay, their work on it stops) and its servers go back to the others.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult } from '../../core/commands';
import type { Competitor, GameData, GameState, Product, ProductBuyerKind, ProductOffer } from '../../core/types';
import { clamp, formatDay, formatMoney, formatNumber } from '../../core/util';
import { investorClimate } from '../finance/funding';
import { founderShare, monthlyRevenue, revenueGrowth, revenueMultiple, valuation } from '../finance/selectors';
import { giants } from '../ambition/rivals';
import { FUNDS } from '../ambition/funds';
import { isBrick } from '../platforms/rules';
import { refreshInfra } from '../infra/life';
import { dissolveTeam, teamsOf } from '../team/org';
import { portfolioRow } from './portfolio';

// ——— tuning ———

/** days before the first and the last buyer make their offer */
export const SALE_ARRIVAL: [number, number] = [14, 42];
/** days an offer stays open */
export const SALE_OFFER_DAYS = 21;
/** what an audience is worth, € per user, times the era's multiple (users without revenue still have a price) */
export const USER_VALUE = 0.6;
/** a buyer pays at least this much for a live product */
export const SALE_FLOOR = 15_000;
/** price range of each kind of buyer, compared with the product's value */
export const BUYER_RANGE: Record<ProductBuyerKind, [number, number]> = { rival: [0.95, 1.2], giant: [1.05, 1.35], fund: [0.8, 1] };
export const BUYER_KIND_NAME: Record<ProductBuyerKind, string> = { rival: 'Concurrent', giant: 'Grand groupe', fund: 'Fonds' };
/** a giant only looks at a product with this many users or this revenue a month */
export const GIANT_USERS = 20_000;
export const GIANT_REVENUE = 10_000;

// ——— the price ———

/** the era's mood on prices, as the stock market reads it (bubble: above 1, crash: below) */
export function eraMood(day: number): number {
  return Math.sqrt(clamp(investorClimate(day), 0.3, 1.6));
}

export interface ProductValue {
  /** value before the buyer's own interest, € */
  value: number;
  /** last month's revenue, € */
  revenue: number;
  users: number;
  /** multiple of the annual revenue the value comes to (0 without revenue) */
  multiple: number;
  /** what moves the price (1 = neutral) */
  factors: { era: number; growth: number; share: number; quality: number; margin: number };
}

/** what a product is worth to a buyer today */
export function productValue(s: GameState, data: GameData, p: Product): ProductValue {
  const row = portfolioRow(s, data, p);
  const revenue = Math.max(0, row.revenue);
  const era = revenueMultiple(s.clock.day) * eraMood(s.clock.day);
  const growth = clamp(1 + (row.growth ?? 0) * 1.2, 0.7, 2);
  const share = 0.85 + 0.5 * (row.market?.mine ?? 0);
  const quality = 0.8 + (0.4 * clamp(p.quality, 0, 100)) / 100;
  const margin = revenue > 0 ? clamp(0.9 + 0.3 * (row.margin / revenue), 0.7, 1.15) : 0.8;
  const base = (revenue * 12 + p.users * USER_VALUE) * era;
  const value = Math.max(SALE_FLOOR, base * growth * share * quality * margin);
  return { value, revenue, users: p.users, multiple: revenue > 0 ? value / (revenue * 12) : 0, factors: { era, growth, share, quality, margin } };
}

/** the price of an offer compared with the product's value: « 1,2 fois sa valeur » */
export function offerRatio(s: GameState, data: GameData, p: Product, o: ProductOffer): number {
  const v = productValue(s, data, p).value;
  return v > 0 ? o.price / v : 1;
}

// ——— refusals ———

/** why a product cannot be put up for sale today, in one sentence, or null */
export function productSaleRefusal(s: GameState, p: Product): string | null {
  if (isBrick(p)) return 'Une brique se garde ou se ferme : elle sert tes autres produits.';
  if (p.stage === 'closed') return `${p.name} est fermé.`;
  if (p.stage !== 'live') return `${p.name} est encore en construction : personne ne rachète un produit qui n’est pas en ligne.`;
  const crisis = blockingCrisis(s, p);
  if (crisis) return `${p.name} traverse une crise (« ${crisis} ») : règle-la d’abord, aucun acheteur ne signe en pleine tempête.`;
  if (p.users < 100) return `${p.name} n’a pas encore assez d’utilisateurs pour intéresser un acheteur.`;
  return null;
}

/** title of an open bad crisis about this product, or null */
export function blockingCrisis(s: GameState, p: Product): string | null {
  const c = (s.crises?.list ?? []).find((x) => x.status === 'open' && x.tone === 'bad' && x.productId === p.id);
  return c ? c.title : null;
}

/** the product is up for sale: buyers still to come or offers waiting */
export function onSale(p: Product): boolean {
  return !!p.sale && (p.sale.arrivals.length > 0 || p.sale.offers.some((o) => o.status === 'pending'));
}

export function pendingOffers(p: Product): ProductOffer[] {
  return (p.sale?.offers ?? []).filter((o) => o.status === 'pending');
}

// ——— the buyers ———

interface Candidate {
  kind: ProductBuyerKind;
  id: string;
  name: string;
  weight: number;
}

function candidates(s: GameState, data: GameData, p: Product): Candidate[] {
  const used = new Set((p.sale?.offers ?? []).map((o) => o.buyerId));
  const out: Candidate[] = [];
  for (const c of s.competitors) {
    if (!c.alive || c.typeId !== p.typeId || used.has(c.id) || c.users <= 0) continue;
    out.push({ kind: 'rival', id: c.id, name: c.owner ?? c.name, weight: 1 + Math.log10(1 + c.users) / 3 });
  }
  const row = portfolioRow(s, data, p);
  if (p.users >= GIANT_USERS || row.revenue >= GIANT_REVENUE) {
    for (const g of giants(s)) if (!used.has(g.id)) out.push({ kind: 'giant', id: g.id, name: g.company, weight: 0.8 });
  }
  for (const f of FUNDS) if (!used.has(f.id)) out.push({ kind: 'fund', id: f.id, name: f.name, weight: row.margin > 0 ? 0.9 : 0.4 });
  return out;
}

function pickBuyer(ctx: Ctx, list: Candidate[]): Candidate | undefined {
  const total = list.reduce((a, c) => a + c.weight, 0);
  let r = ctx.rng.next() * total;
  for (const c of list) {
    r -= c.weight;
    if (r <= 0) return c;
  }
  return list[list.length - 1];
}

// ——— putting up for sale, offers ———

/** puts the product up for sale: one buyer for sure, a second and a third when the era and the product attract them */
export function putOnSale(s: GameState, ctx: Ctx, p: Product): void {
  const climate = clamp(investorClimate(s.clock.day), 0.3, 1.6);
  const share = portfolioRow(s, ctx.data, p).market?.mine ?? 0;
  let n = 1;
  if (ctx.rng.chance(clamp(0.3 * climate + 0.35 * share + 0.15, 0, 0.85))) n++;
  if (n === 2 && ctx.rng.chance(clamp(0.25 * climate + 0.2 * share, 0, 0.6))) n++;
  const arrivals = Array.from({ length: n }, () => s.clock.day + ctx.rng.int(SALE_ARRIVAL[0], SALE_ARRIVAL[1])).sort((a, b) => a - b);
  p.sale = { startDay: s.clock.day, arrivals, offers: [...(p.sale?.offers ?? []).filter((o) => o.status !== 'pending')] };
  ctx.log(`${p.name} est mis en vente (valeur estimée ${formatMoney(Math.round(productValue(s, ctx.data, p).value))})`, 'money');
}

/** a buyer comes: its offer is the product's value today, times its own interest */
function makeOffer(s: GameState, ctx: Ctx, p: Product): ProductOffer | null {
  const buyer = pickBuyer(ctx, candidates(s, ctx.data, p));
  if (!buyer) return null;
  const v = productValue(s, ctx.data, p).value;
  const [lo, hi] = BUYER_RANGE[buyer.kind];
  const step = v >= 1_000_000 ? 10_000 : 1_000;
  const price = Math.max(SALE_FLOOR, Math.round((v * ctx.rng.range(lo, hi)) / step) * step);
  const o: ProductOffer = { id: ctx.id('po'), buyer: buyer.name, kind: buyer.kind, buyerId: buyer.id, price, day: s.clock.day, expiresDay: s.clock.day + SALE_OFFER_DAYS, status: 'pending' };
  p.sale!.offers.unshift(o);
  if (p.sale!.offers.length > 12) p.sale!.offers.length = 12;
  ctx.notify(`${o.buyer} propose ${formatMoney(o.price)} pour ${p.name}. Offre valable jusqu’au ${formatDay(o.expiresDay)}.`, 'money', { tab: 'produits', id: `${p.id}:sale` }, { level: 'act', key: `psale:${o.id}` });
  ctx.log(`Offre de ${o.buyer} pour ${p.name} : ${formatMoney(o.price)}`, 'money');
  return o;
}

/** end of day: the buyers that come, the offers that expire, a sale left without offers */
export function resaleDay(s: GameState, ctx: Ctx): void {
  const today = s.clock.day;
  for (const p of s.products) {
    const sale = p.sale;
    if (!sale) continue;
    if (p.stage !== 'live') {
      // closed or merged meanwhile: the buyers lose interest
      sale.arrivals = [];
      for (const o of sale.offers) if (o.status === 'pending') o.status = 'expired';
      continue;
    }
    const before = onSale(p);
    while (sale.arrivals.length && sale.arrivals[0] <= today) {
      sale.arrivals.shift();
      makeOffer(s, ctx, p);
    }
    for (const o of sale.offers) {
      if (o.status === 'pending' && o.expiresDay < today) {
        o.status = 'expired';
        ctx.notify(`L’offre de ${o.buyer} pour ${p.name} a expiré.`, 'money', { tab: 'produits', id: `${p.id}:sale` });
      }
    }
    if (before && !onSale(p)) ctx.notify(`Plus aucune offre en cours pour ${p.name} : tu peux le remettre en vente quand tu veux.`, 'money', { tab: 'produits', id: `${p.id}:sale` });
  }
}

// ——— accepting ———

export interface SaleImpact {
  price: number;
  /** the company's cash after the sale */
  cashAfter: number;
  /** the founder's fortune today and, roughly, after the sale */
  fortuneNow: number;
  fortuneAfter: number;
  /** what leaves with the product: revenue a month, users, people freed */
  revenueLost: number;
  usersLost: number;
  people: number;
}

/** what a sale at `price` changes for the company and the founder */
export function saleImpact(s: GameState, data: GameData, p: Product, price: number, fortuneNow: number): SaleImpact {
  const row = portfolioRow(s, data, p);
  const total = monthlyRevenue(s);
  const value = valuation(s, data);
  // the company's value loses the product's revenue at the era's multiple and gains the cash
  const ops = Math.max(0, total) * 12 * revenueMultiple(s.clock.day) * (1 + clamp(revenueGrowth(s) * 10, -0.3, 1.5)) * (s.ambition?.valueMul ?? 1);
  const lost = total > 0 ? ops * clamp(row.revenue / total, 0, 1) : 0;
  const after = Math.max(0, value - lost + price);
  const share = founderShare(s);
  return {
    price,
    cashAfter: s.company.cash + price,
    fortuneNow,
    fortuneAfter: fortuneNow + share * (after - value),
    revenueLost: row.revenue,
    usersLost: p.users,
    people: row.team.length,
  };
}

/** why an offer cannot be accepted today, or null */
export function acceptRefusal(s: GameState, p: Product, o: ProductOffer | undefined): string | null {
  if (!o) return 'Cette offre n’existe pas.';
  if (o.status !== 'pending' || o.expiresDay < s.clock.day) return 'Cette offre n’est plus valable.';
  if (p.stage !== 'live') return `${p.name} n’est plus en ligne.`;
  const crisis = blockingCrisis(s, p);
  if (crisis) return `${p.name} traverse une crise (« ${crisis} ») : l’acheteur attend qu’elle soit réglée.`;
  return null;
}

/** the product passes to its buyer: money in, a competitor out, the team freed */
export function sellProduct(s: GameState, ctx: Ctx, p: Product, o: ProductOffer): void {
  const data = ctx.data;
  const { value } = productValue(s, data, p);
  const users = p.users;
  o.status = 'accepted';
  for (const x of p.sale?.offers ?? []) if (x !== o && x.status === 'pending') x.status = 'rejected';
  if (p.sale) p.sale.arrivals = [];
  ctx.book('productSale', o.price);
  // the product lives on as a competitor held by its buyer (a competitor that buys it keeps it as a second brand)
  const model = data.revenueModels.find((m) => m.id === p.revenueModel);
  const rival = o.kind === 'rival' ? s.competitors.find((c) => c.id === o.buyerId) : undefined;
  const c: Competitor = {
    id: ctx.id('c'),
    name: p.name,
    typeId: p.typeId,
    color: rival?.color ?? '#4F5D75',
    users,
    quality: Math.round(p.quality),
    priceLevel: model && model.defaultPrice > 0 ? clamp((0.5 * p.price) / model.defaultPrice, 0.1, 1) : 0.5,
    marketing: Math.round(Math.max(p.marketing, o.kind === 'giant' ? o.price * 0.01 : 0) / 100) * 100,
    cash: o.kind === 'giant' ? 50_000_000 : o.kind === 'fund' ? 2_000_000 : Math.max(500_000, rival?.cash ?? 0),
    techId: p.stack.lang,
    foundedDay: p.launchDay ?? p.createdDay,
    alive: true,
    lastMove: `racheté par ${o.buyer}`,
    lastMoveDay: s.clock.day,
    owner: o.buyer,
  };
  s.competitors.push(c);
  handOver(s, p);
  refreshInfra(s, data);
  p.sold = { buyer: o.buyer, price: o.price, day: s.clock.day };
  // a good sale: a little reputation for the founder
  const good = o.price >= value * 1.05 || o.price >= 1_000_000;
  const rep = good ? clamp(Math.round(1 + Math.log10(Math.max(1, o.price / 100_000))), 1, 5) : 0;
  if (rep) s.founder.reputation = Math.min(100, s.founder.reputation + rep);
  ctx.notify(`${o.buyer} rachète ton produit ${p.name} pour ${formatMoney(o.price)}. L’argent est dans ta trésorerie, son équipe est libre pour tes autres projets.${rep ? ` Ta réputation gagne ${rep} point${rep > 1 ? 's' : ''}.` : ''}`, 'money', { tab: 'produits', id: p.id });
  ctx.news({ title: `${o.buyer} rachète ton produit ${p.name}`, body: `${s.company.name} cède ${p.name} et ses ${formatNumber(users)} utilisateurs à ${o.buyer} pour ${formatMoney(o.price)}.`, effect: `${p.name} devient un concurrent tenu par ${o.buyer}.`, tag: 'company' });
  ctx.log(`Vente de ${p.name} à ${o.buyer} pour ${formatMoney(o.price)} (${formatNumber(users)} utilisateurs)`, 'milestone');
}

/** the product leaves the company: its dedicated team is dissolved (its people and sub-teams go to the team above), the
 *  work on it stops, its campaigns end, its servers are freed (refreshInfra detaches it from its host) */
function handOver(s: GameState, p: Product): void {
  const team = teamsOf(s).find((t) => t.productId === p.id);
  if (team) dissolveTeam(s, team);
  p.stage = 'closed';
  p.users = 0;
  p.servers = 0;
  p.marketing = 0;
  p.load = 0;
  p.gain = 0;
  for (const c of p.campaigns ?? []) if (c.status === 'prep' || c.status === 'running') c.status = 'stopped';
  if (p.board) p.board.managerId = null;
  for (const x of s.people) if (x.task && 'productId' in x.task && x.task.productId === p.id) x.task = null;
}

// ——— commands ———

export function handleResale(s: GameState, ctx: Ctx, p: Product, cmd: { type: 'product/putOnSale' } | { type: 'product/stopSale' } | { type: 'product/answerSale'; offerId: string; accept: boolean }): CommandResult {
  switch (cmd.type) {
    case 'product/putOnSale': {
      if (onSale(p)) return fail(`${p.name} est déjà en vente : les offres arrivent.`);
      const no = productSaleRefusal(s, p);
      if (no) return fail(no);
      putOnSale(s, ctx, p);
      return ok(p.id);
    }
    case 'product/stopSale': {
      if (!p.sale || !onSale(p)) return fail(`${p.name} n’est pas en vente.`);
      p.sale.arrivals = [];
      for (const o of p.sale.offers) if (o.status === 'pending') o.status = 'rejected';
      ctx.log(`${p.name} est retiré de la vente`, 'money');
      return ok(p.id);
    }
    case 'product/answerSale': {
      const o = p.sale?.offers.find((x) => x.id === cmd.offerId);
      if (!cmd.accept) {
        if (!o || o.status !== 'pending') return fail('Cette offre n’est plus valable.');
        o.status = 'rejected';
        ctx.log(`Offre de ${o.buyer} pour ${p.name} refusée`, 'money');
        return ok(o.id);
      }
      const no = acceptRefusal(s, p, o);
      if (no) return fail(no);
      sellProduct(s, ctx, p, o!);
      return ok(o!.id);
    }
  }
}
