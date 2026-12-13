// The portfolio: several products in one company. Why a second product: a market that runs out of new customers
// (saturation, a wave that passes), the waves of each era (a market just opened grows on its own for a few years), and
// real synergies between the products (users of one discover the others, one account for everything with the identity
// brick, fewer departures). How to run them: a course for each product (invest, keep, harvest) that the heads and
// « Répartir l'équipe » follow, a comparison of the products, and the big decisions: stop, sell, merge.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type { Competitor, GameData, GameState, Person, Product, ProductTypeDef, Stance, Task, Team } from '../../core/types';
import { clamp, formatMoney, formatNumber, yearOf } from '../../core/util';
import { ORGANIC_RATE, potentialAt, productType } from '../market/model';
import { revenueMultiple } from '../finance/selectors';
import { bricksOf, isBrick } from '../platforms/rules';
import { cloudView, hostedOn, infraMonthlyCost, infraOf, siteBill } from '../infra/rules';
import { boardCards, cardWork, managerOf, remainingOf } from './board';
import { waitDays } from './ops';
import { serverMonthlyCost } from './rules';
import { ensureOrg } from '../team/heads';

// ——— tuning ———

export const STANCE_NAME: Record<Stance, string> = { grow: 'Investir', steady: 'Maintenir', harvest: 'Récolter' };
export const STANCE_TEXT: Record<Stance, string> = {
  grow: 'Priorité de l’équipe et du budget marketing : il faut qu’il grandisse.',
  steady: 'Il garde son équipe et une part normale du marketing.',
  harvest: 'Le minimum d’équipe, plus de campagnes : il rapporte, sans nouveaux investissements.',
};
/** share of the team and of the marketing a product gets, by its course */
export const STANCE_WEIGHT: Record<Stance, number> = { grow: 3, steady: 1.5, harvest: 0.35 };
export const STANCE_MARKETING: Record<Stance, number> = { grow: 3, steady: 1.5, harvest: 0 };
/** users of another product of the company who discover this one, per user and per day (same family of products;
 *  half for another family), twice with one account for everything (identity brick plugged into both) */
export const CROSS_RATE = 0.0003;
export const CROSS_OTHER_FAMILY = 0.5;
export const SHARED_ACCOUNT = 2;
/** departures fall by this much for each other product of the company with an audience (most 3), twice with one account */
export const PORTFOLIO_CHURN = 0.04;
/** a market just opened (a wave of its era) brings newcomers on its own: extra organic discovery at its start, fading
 *  over WAVE_YEARS */
export const WAVE_BONUS = 3;
export const WAVE_YEARS = 3;
/** room left in a market below which it is mature, and below which it runs out of new customers */
export const MATURE_ROOM = 0.4;
export const STALL_ROOM = 0.15;
/** a sale: share of the value a buyer pays for a product, users a buyer keeps */
export const SALE_DISCOUNT = 0.8;
export const SALE_KEEP = 0.8;
/** users who follow in a merge: same market, same family, elsewhere (one account: a little more) */
export const MERGE_SHARE = { type: 0.85, family: 0.7, other: 0.5 };
export const MERGE_DEBT = 6;

export const stanceOf = (p: Product): Stance => p.stance ?? 'steady';

/** the player's products that count in the portfolio (live or being built, bricks aside) */
export function portfolioProducts(s: GameState): Product[] {
  return s.products.filter((p) => p.stage !== 'closed' && !isBrick(p));
}

const liveProducts = (s: GameState) => s.products.filter((p) => p.stage === 'live' && !isBrick(p));

function familyOf(data: GameData, typeId: string): string | undefined {
  return productType(data, typeId)?.category;
}

/** one account for everything: the identity brick plugged into both products */
function sharedAccount(s: GameState, a: Product, b: Product): boolean {
  const id = (p: Product) => bricksOf(s, p).some((x) => x.typeId === 'pf-identity' && x.stage === 'live');
  return id(a) && id(b);
}

// ——— markets ———

export type MarketStage = 'wave' | 'growing' | 'mature' | 'stalling';
export const MARKET_STAGE_NAME: Record<MarketStage, string> = { wave: 'Vague du moment', growing: 'En croissance', mature: 'Mature', stalling: 'S’essouffle' };

export interface MarketView {
  typeId: string;
  name: string;
  /** people who could use this kind of product now, and in a year */
  potential: number;
  nextYear: number;
  /** users of every product of the market (the player's and the competitors') */
  total: number;
  /** 0..1, share of the potential still free */
  room: number;
  /** the player's share of the market's users */
  mine: number;
  stage: MarketStage;
  /** competitors alive */
  rivals: number;
}

/** 0..1: how fresh a market is (1 when it has just opened, 0 after WAVE_YEARS; the markets of the first web: 0) */
export function waveFreshness(type: ProductTypeDef, year: number): number {
  if (type.fromYear <= 2000.5 || year < type.fromYear) return 0;
  return clamp(1 - (year - type.fromYear) / WAVE_YEARS, 0, 1);
}

export function marketView(s: GameState, data: GameData, typeId: string): MarketView | null {
  const type = productType(data, typeId);
  if (!type) return null;
  const year = yearOf(s.clock.day);
  const potential = potentialAt(s, data, typeId);
  const nextYear = potentialAt(s, data, typeId, s.clock.day + 365);
  const mineUsers = s.products.filter((p) => p.typeId === typeId && p.stage === 'live').reduce((a, p) => a + p.users, 0);
  const rivals = s.competitors.filter((c) => c.typeId === typeId && c.alive);
  const total = mineUsers + rivals.reduce((a, c) => a + c.users, 0);
  const room = potential > 0 ? clamp(1 - total / potential, 0, 1) : 0;
  const fading = (type.toYear !== undefined && year >= type.toYear - 1) || nextYear < potential * 0.97;
  const stage: MarketStage = waveFreshness(type, year) > 0.2 && room > MATURE_ROOM ? 'wave' : room < STALL_ROOM || fading ? 'stalling' : room < MATURE_ROOM ? 'mature' : 'growing';
  return { typeId, name: type.name, potential, nextYear, total, room, mine: total > 0 ? mineUsers / total : 0, stage, rivals: rivals.length };
}

/** the markets open now where the company is not, the freshest and the roomiest first (for the portfolio) */
export function openMarkets(s: GameState, data: GameData, limit = 6): MarketView[] {
  const year = yearOf(s.clock.day);
  const mine = new Set(s.products.filter((p) => p.stage !== 'closed').map((p) => p.typeId));
  return data.productTypes
    .filter((t) => t.category !== 'platform' && t.fromYear <= year && (t.toYear === undefined || t.toYear > year) && !mine.has(t.id))
    .map((t) => marketView(s, data, t.id)!)
    .filter((v) => v && v.potential > 0)
    .sort((a, b) => Number(b.stage === 'wave') - Number(a.stage === 'wave') || b.potential * b.room - a.potential * a.room)
    .slice(0, limit);
}

// ——— synergies ———

/** newcomers a day a product gets from the company's other products (they discover it) and from its market's wave,
 *  before the market's filter (attraction, room) */
export function portfolioUsers(s: GameState, data: GameData, p: Product, potential: number): number {
  if (p.stage !== 'live' || isBrick(p)) return 0;
  const family = familyOf(data, p.typeId);
  let cross = 0;
  for (const q of liveProducts(s)) {
    if (q.id === p.id || q.users <= 0) continue;
    const k = familyOf(data, q.typeId) === family ? 1 : CROSS_OTHER_FAMILY;
    cross += q.users * CROSS_RATE * k * (sharedAccount(s, p, q) ? SHARED_ACCOUNT : 1);
  }
  const type = productType(data, p.typeId);
  const wave = type ? potential * ORGANIC_RATE * WAVE_BONUS * waveFreshness(type, yearOf(s.clock.day)) : 0;
  return cross + wave;
}

/** multiplier on a product's departures: users who use several products of the company leave less */
export function portfolioChurn(s: GameState, p: Product): number {
  if (isBrick(p)) return 1;
  let k = 0;
  for (const q of s.products) {
    if (q.id === p.id || q.stage !== 'live' || isBrick(q) || q.users < 1000) continue;
    k += sharedAccount(s, p, q) ? 2 : 1;
  }
  return 1 - PORTFOLIO_CHURN * Math.min(6, k);
}

// ——— figures of each product ———

export interface PortfolioRow {
  product: Product;
  stance: Stance;
  users: number;
  /** users over the last three months (0.1 = +10 %), null without history */
  growth: number | null;
  /** last month's revenue, € */
  revenue: number;
  /** what the product costs a month: its people, its marketing, its servers, € */
  costs: { team: number; marketing: number; servers: number; total: number };
  margin: number;
  /** people working on it today (product manager included): its dedicated team, and the people lent to it */
  team: Person[];
  /** the dedicated team (« Équipe <produit> »), null before the first spread */
  crew: Team | null;
  /** people of other teams working on it today (lent), people of its team working elsewhere */
  lentIn: number;
  lentOut: number;
  pm: Person | undefined;
  /** server load (1 = full) */
  load: number;
  market: MarketView | null;
  /** users lost or missed because of the outages last month */
  outage: number;
}

const productOfTask = (t: Task | null): string | undefined => (t && 'productId' in t ? t.productId : undefined);

// ——— dedicated teams ———

/** the team dedicated to a product, or undefined */
export function dedicatedTeam(s: GameState, p: Product): Team | undefined {
  return s.org?.teams?.find((x) => x.productId === p.id);
}

/** the product a person's team is dedicated to (open), or undefined; a team inside a product's team works for it too */
export function homeProduct(s: GameState, x: Person): Product | undefined {
  const teams = s.org?.teams ?? [];
  let team = x.teamId ? teams.find((t) => t.id === x.teamId) : undefined;
  for (let guard = 0; team && guard < 60; guard++) {
    const p = team.productId ? s.products.find((q) => q.id === team!.productId) : undefined;
    if (p && p.stage !== 'closed') return p;
    team = team.parent ? teams.find((t) => t.id === team!.parent) : undefined;
  }
  return undefined;
}

/** the team dedicated to a product, created when missing (« Équipe <produit> »); its product manager leads it */
export function productTeam(s: GameState, p: Product): Team {
  const org = ensureOrg(s);
  const teams = (org.teams ??= []);
  let team = teams.find((x) => x.productId === p.id);
  if (!team) {
    team = { id: `team-${p.id}`, name: `Équipe ${p.name}`, lead: null, productId: p.id };
    teams.push(team);
  }
  const pm = managerOf(s, p);
  // its product manager leads it, unless the player chose a lead
  if (team.lead && !s.people.some((x) => x.id === team!.lead)) team.lead = null;
  if (!team.lead && pm && pm.role === 'product') team.lead = pm.id;
  return team;
}

/** a product leaves the company: its team goes with its people to the product it merges into, else it is dissolved */
export function dropTeam(s: GameState, p: Product, into?: Product): void {
  const team = dedicatedTeam(s, p);
  if (!team) return;
  const target = into ? productTeam(s, into) : undefined;
  for (const x of s.people) if (x.teamId === team.id) x.teamId = target?.id;
  s.org!.teams = s.org!.teams!.filter((x) => x !== team);
}

/** the servers a product costs a month: its hosting offer, or its share of the site (by users), or its cloud bill */
function serverShare(s: GameState, data: GameData, p: Product): number {
  if (p.stage !== 'live') return 0;
  if (!p.host) return p.servers * serverMonthlyCost(data, p);
  if (p.host === 'cloud') return cloudView(s, data, p).cloudCost ?? 0;
  const site = infraOf(s).sites.find((x) => x.id === p.host);
  if (!site) return 0;
  const hosted = hostedOn(s, site.id);
  const users = hosted.reduce((a, x) => a + x.users, 0);
  return siteBill(s, site).total * (users > 0 ? p.users / users : 1 / Math.max(1, hosted.length));
}

export function portfolioRow(s: GameState, data: GameData, p: Product): PortfolioRow {
  const pm = managerOf(s, p);
  const crew = dedicatedTeam(s, p) ?? null;
  const team = s.people.filter((x) => x.hiredDay <= s.clock.day && (productOfTask(x.task) === p.id || x === pm));
  const lentIn = crew ? team.filter((x) => x !== pm && homeProduct(s, x) !== p).length : 0;
  const lentOut = crew ? s.people.filter((x) => homeProduct(s, x) === p && x.task && productOfTask(x.task) !== undefined && productOfTask(x.task) !== p.id).length : 0;
  const h = p.history;
  const past = h.length >= 3 ? h[h.length - 3].users : h[0]?.users;
  const growth = past && past > 0 ? p.users / past - 1 : null;
  const revenue = h.at(-1)?.revenue ?? p.monthRevenue;
  const pay = team.reduce((a, x) => a + (x === pm && pm ? x.salary / Math.max(1, s.products.filter((y) => y.board?.managerId === pm.id && y.stage !== 'closed').length) : x.salary), 0);
  const running = (p.campaigns ?? []).filter((c) => c.status === 'running').reduce((a, c) => a + (c.budget / Math.max(1, c.days)) * 30, 0);
  const marketing = p.marketing + running;
  const servers = serverShare(s, data, p);
  const total = pay + marketing + servers;
  return {
    product: p,
    stance: stanceOf(p),
    users: p.users,
    growth,
    revenue,
    costs: { team: pay, marketing, servers, total },
    margin: revenue - total,
    team,
    crew,
    lentIn,
    lentOut,
    pm,
    load: p.load,
    market: marketView(s, data, p.typeId),
    outage: Math.round(p.ops?.month?.outage ?? 0),
  };
}

export function portfolioView(s: GameState, data: GameData) {
  const rows = portfolioProducts(s).map((p) => portfolioRow(s, data, p));
  return {
    rows,
    markets: openMarkets(s, data),
    infraBill: infraMonthlyCost(s, data),
  };
}

// ——— the month: a market that runs out of new customers ———

/** once per product, when its market runs out of new customers: the push toward another product */
export function portfolioMonth(s: GameState, ctx: Ctx): void {
  const live = liveProducts(s);
  for (const p of live) {
    const alerts = (p.alerts ??= {});
    if (alerts.stall !== undefined) continue;
    const m = marketView(s, ctx.data, p.typeId);
    if (!m || m.stage !== 'stalling' || p.users < 2000) continue;
    alerts.stall = s.clock.day;
    const left = Math.round(m.room * 100);
    const others = live.length > 1;
    ctx.notify(
      `Le marché « ${m.name} » s’essouffle : il ne reste que ${left} % d’internautes intéressés à conquérir. ${others ? `Mets ${p.name} en récolte et investis dans tes autres produits.` : `Pour continuer à grandir, lance un deuxième produit : tes ${formatNumber(p.users)} utilisateurs de ${p.name} le découvriront.`}`,
      'product',
      { tab: 'produits', id: 'portfolio' },
    );
    ctx.log(`Le marché « ${m.name} » s’essouffle`, 'product');
  }
}

// ——— decisions ———

/** what a buyer would pay for a product today, and who */
export function saleOffer(s: GameState, data: GameData, p: Product): { price: number; buyer: Competitor | null } {
  const annual = (p.history.at(-1)?.revenue ?? p.monthRevenue) * 12;
  const value = Math.max(20000, annual * revenueMultiple(s.clock.day) + p.users * 1.5);
  const buyer = s.competitors.filter((c) => c.alive && c.typeId === p.typeId).sort((a, b) => b.users - a.users)[0] ?? null;
  void data;
  return { price: Math.round((value * SALE_DISCOUNT) / 1000) * 1000, buyer };
}

/** users that would follow a product merged into another */
export function mergeShare(s: GameState, data: GameData, p: Product, into: Product): number {
  const base = p.typeId === into.typeId ? MERGE_SHARE.type : familyOf(data, p.typeId) === familyOf(data, into.typeId) ? MERGE_SHARE.family : MERGE_SHARE.other;
  return Math.min(0.95, base + (sharedAccount(s, p, into) ? 0.1 : 0));
}

export function sellRefusal(p: Product): string | null {
  if (isBrick(p)) return 'Une brique se garde ou se ferme : elle sert tes autres produits.';
  if (p.stage !== 'live') return `${p.name} n’est pas encore en ligne : personne ne rachète un produit qui n’existe pas.`;
  return null;
}

export function mergeRefusal(p: Product, into: Product | undefined): string | null {
  if (!into || into.stage !== 'live') return 'Choisis un produit en ligne pour accueillir ses utilisateurs.';
  if (into.id === p.id) return 'Un produit ne fusionne pas avec lui-même.';
  if (isBrick(p) || isBrick(into)) return 'Les briques ne fusionnent pas avec les produits.';
  if (p.stage !== 'live') return `${p.name} n’est pas encore en ligne.`;
  return null;
}

/** a product leaves the company: the people on it are free again, its campaigns stop */
function retire(s: GameState, p: Product, into?: Product): void {
  dropTeam(s, p, into);
  p.stage = 'closed';
  p.users = 0;
  p.servers = 0;
  p.marketing = 0;
  p.load = 0;
  p.gain = 0;
  for (const c of p.campaigns ?? []) if (c.status === 'prep' || c.status === 'running') c.status = 'stopped';
  if (p.board) p.board.managerId = null;
  for (const x of s.people) if (productOfTask(x.task) === p.id) x.task = null;
}

export function handlePortfolioCommand(s: GameState, ctx: Ctx, p: Product, cmd: Extract<ProductCommand, { type: 'product/setStance' | 'product/sell' | 'product/merge' }>): CommandResult {
  const data = ctx.data;
  switch (cmd.type) {
    case 'product/setStance': {
      if (!(cmd.stance in STANCE_NAME)) return fail('Ce cap n’existe pas.');
      p.stance = cmd.stance;
      // the product manager follows: growth when invested in, revenue when harvested
      const b = p.board;
      if (b?.auto) b.heading = cmd.stance === 'grow' ? 'growth' : cmd.stance === 'harvest' ? 'revenue' : b.heading;
      if (cmd.stance === 'harvest') {
        p.marketing = 0;
        for (const c of p.campaigns ?? []) if (c.status === 'prep') c.status = 'stopped';
      }
      ctx.log(`${p.name} : cap « ${STANCE_NAME[cmd.stance].toLowerCase()} »`, 'product');
      return ok(p.id);
    }
    case 'product/sell': {
      const no = sellRefusal(p);
      if (no) return fail(no);
      const { price, buyer } = saleOffer(s, data, p);
      const users = p.users;
      if (buyer) buyer.users += Math.round(users * SALE_KEEP);
      // the sale comes off the acquisitions line, like the resale of a subsidiary
      ctx.book('acquisitions', -price);
      retire(s, p);
      const who = buyer ? buyer.name : 'un groupe de médias';
      ctx.log(`Vente de ${p.name} à ${who} pour ${formatMoney(price)} (${formatNumber(users)} utilisateurs)`, 'milestone');
      ctx.news({ title: `${who} rachète ${p.name}`, body: `${s.company.name} cède ${p.name} et ses ${formatNumber(users)} utilisateurs pour ${formatMoney(price)}.`, effect: 'Ton équipe sur ce produit est libre pour tes autres produits.', tag: 'company' });
      return ok(p.id);
    }
    case 'product/merge': {
      const into = s.products.find((x) => x.id === cmd.intoId);
      const no = mergeRefusal(p, into);
      if (no) return fail(no);
      const share = mergeShare(s, data, p, into!);
      const moved = Math.round(p.users * share);
      into!.users += moved;
      into!.debt = Math.min(100, into!.debt + MERGE_DEBT);
      if (p.ops && into!.ops) into!.ops.awareness = clamp(into!.ops.awareness + p.ops.awareness * 0.3, 0, 100);
      retire(s, p, into);
      ctx.log(`${p.name} fusionne dans ${into!.name} : ${formatNumber(moved)} utilisateurs suivent`, 'milestone');
      return ok(into!.id);
    }
  }
}

// ——— spreading the team ———

type Group = { roles: Person['role'][]; task: (p: Product) => Task; need: (p: Product) => number };

const GROUPS: Group[] = [
  {
    roles: ['developer', 'designer'],
    task: (p) => ({ kind: 'board', productId: p.id }),
    need: (p) => (p.stage === 'building' ? 2 : boardCards(p).some((c) => Object.values(remainingOf(cardWork(p, c))).some((v) => (v ?? 0) > 0)) ? 1 : 0.3),
  },
  { roles: ['support'], task: (p) => ({ kind: 'support', productId: p.id }), need: (p) => (p.stage === 'live' ? 0.5 + Math.min(2, waitDays(p) / 3) : 0) },
  { roles: ['marketing'], task: (p) => ({ kind: 'marketing', productId: p.id }), need: (p) => (p.stage === 'live' && stanceOf(p) !== 'harvest' ? 1 : 0) },
];

/** tasks a spread may change (a person on the machines, on sales, piloting or resting is left alone) */
const movable = (t: Task | null) => !t || ['board', 'card', 'bugs', 'debt', 'feature', 'support', 'marketing'].includes(t.kind);

/** the weight of a product for a role: its course, what it needs */
function weightOf(g: Group, p: Product): number {
  return STANCE_WEIGHT[stanceOf(p)] * g.need(p);
}

/** spreads developers, designers, supports and marketers among the products by their course and their needs. The unit is
 *  the dedicated team (« Équipe <produit> », created on the first spread): people stay in their team while its share
 *  allows (the ones lent to another product come home), the others change team. Returns the people moved. */
export function spreadTeam(s: GameState): Person[] {
  const products = portfolioProducts(s).filter((p) => p.stage === 'live' || p.stage === 'building');
  const moved: Person[] = [];
  if (!products.length) return moved;
  const teams = new Map(products.map((p) => [p.id, productTeam(s, p)]));
  const join = (x: Person, p: Product, task: Task) => {
    // someone already in the product's team, or in a team inside it, stays in their team; a lead keeps the team they lead
    const home = homeProduct(s, x) === p;
    const changed = productOfTask(x.task) !== p.id || (!!x.teamId && !home);
    if (!home && !x.lead) x.teamId = teams.get(p.id)!.id;
    if (productOfTask(x.task) !== p.id) x.task = task;
    if (changed) moved.push(x);
  };
  for (const g of GROUPS) {
    const people = s.people.filter((x) => !x.founder && x.hiredDay <= s.clock.day && g.roles.includes(x.role) && movable(x.task));
    const targets = products.filter((p) => weightOf(g, p) > 0);
    if (!people.length || !targets.length) continue;
    const total = targets.reduce((a, p) => a + weightOf(g, p), 0);
    // largest remainder: every product with a weight gets its share of the people
    const raw = targets.map((p) => ({ p, q: (people.length * weightOf(g, p)) / total }));
    const quota = new Map(raw.map((r) => [r.p.id, Math.floor(r.q)]));
    let left = people.length - [...quota.values()].reduce((a, v) => a + v, 0);
    for (const r of [...raw].sort((a, b) => (b.q % 1) - (a.q % 1))) {
      if (left <= 0) break;
      quota.set(r.p.id, quota.get(r.p.id)! + 1);
      left--;
    }
    const free: Person[] = [];
    for (const x of people) {
      // someone in a product's team (else on a product) stays while its share allows
      const at = homeProduct(s, x)?.id ?? productOfTask(x.task);
      const want = at !== undefined ? quota.get(at) ?? 0 : 0;
      const p = at !== undefined ? targets.find((q) => q.id === at) : undefined;
      if (p && want > 0) {
        quota.set(at!, want - 1);
        join(x, p, g.task(p));
      } else free.push(x);
    }
    for (const x of free) {
      const best = targets.filter((p) => (quota.get(p.id) ?? 0) > 0).sort((a, b) => quota.get(b.id)! - quota.get(a.id)!)[0];
      if (!best) break;
      quota.set(best.id, quota.get(best.id)! - 1);
      join(x, best, g.task(best));
    }
  }
  return moved;
}

/** a share of the marketing envelope for each product, by its course and the room left in its market */
export function marketingSplit(s: GameState, data: GameData): { product: Product; share: number }[] {
  const live = liveProducts(s).filter((p) => STANCE_MARKETING[stanceOf(p)] > 0);
  const w = (p: Product) => STANCE_MARKETING[stanceOf(p)] * (0.3 + (marketView(s, data, p.typeId)?.room ?? 0.5));
  const total = live.reduce((a, p) => a + w(p), 0);
  return live.map((p) => ({ product: p, share: total > 0 ? w(p) / total : 0 })).sort((a, b) => b.share - a.share);
}
