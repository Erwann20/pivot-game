// Simulated competitors: they appear, win and lose users like the player, spend, cut prices, raise money and die.
import type { Ctx } from '../../core/ctx';
import type { Competitor, CompetitorSeed, GameData, GameState, ProductTypeDef } from '../../core/types';
import { clamp, formatMoney, formatNumber, yearOf } from '../../core/util';
import { worldFactor } from '../world';
import { adsClimate, arpuTrend, buildContext, competitorActor, countryScale, dailyFlow, marketActors, relativeAttraction, revenueModel, type MarketContext } from './model';
import { productActor } from '../products/rules';
import { isBrick } from '../platforms/rules';

/** competitors' fixed costs (team, office), € per month, plus a part per user */
const STAFF_BASE = 4000;
const STAFF_PER_USER = 0.1;
/** users one competitor server handles and its monthly cost */
const COMPETITOR_SERVER_USERS = 15000;
const COMPETITOR_SERVER_COST = 150;
/** monthly chance that investors say yes to a competitor running out of cash, in a normal climate; it follows the
 *  square of the world's investors climate (about 0.39 before the March 2000 crash, 0.02 to 0.06 in 2001-2003) */
const FUNDING_CHANCE = 0.2;

export function competitorFundingChance(day: number): number {
  return clamp(FUNDING_CHANCE * worldFactor('investors', day) ** 2, 0.005, 0.6);
}
/** share of a dead competitor's users who move to the remaining products right away */
const DEAD_USERS_MOVING = 0.4;
/** best quality a competitor reaches (a careful player product with no bugs, no debt and good support gets ~82) */
const MAX_QUALITY = 85;

export function appearYear(type: ProductTypeDef, seed: CompetitorSeed): number {
  return Math.max(type.fromYear, seed.fromYear ?? -Infinity);
}

function makeCompetitor(s: GameState, ctx: Ctx, type: ProductTypeDef, seed: CompetitorSeed): Competitor {
  // seeds are written for France: scale them to the size of the country's market and to its money
  const { size, money } = countryScale(s, ctx.data);
  const users = Math.round(seed.users * size);
  return {
    id: ctx.id('c'),
    name: seed.name,
    typeId: type.id,
    color: seed.color,
    users,
    quality: seed.quality,
    priceLevel: seed.priceLevel,
    marketing: Math.round(seed.marketing * size * money),
    cash: Math.round(seed.cash * size * money),
    techId: seed.techId,
    foundedDay: s.clock.day,
    alive: true,
    lastMove: null,
    prevUsers: users,
  };
}

/** creates the competitors due by today; announce = news and notice (false at the start of a game) */
export function spawnCompetitors(s: GameState, ctx: Ctx, announce: boolean): void {
  const year = yearOf(s.clock.day);
  for (const type of ctx.data.productTypes) {
    for (const seed of type.competitors) {
      if (year < appearYear(type, seed)) continue;
      if (s.competitors.some((c) => c.typeId === type.id && c.name === seed.name)) continue;
      const c = makeCompetitor(s, ctx, type, seed);
      s.competitors.push(c);
      if (!announce) continue;
      c.lastMove = 'se lance';
      c.lastMoveDay = s.clock.day;
      ctx.news({
        title: `${c.name} se lance`,
        body: `Un nouveau venu sur le marché « ${type.name} » : ${c.name} ouvre avec ${formatNumber(c.users)} utilisateurs revendiqués.`,
        effect: `Un concurrent de plus sur le marché « ${type.name} ».`,
        tag: 'competitor',
      });
      if (playerIn(s, type.id)) ctx.notify(`Nouveau concurrent : ${c.name}.`, 'world', { tab: 'marche', id: `competitor:${c.id}` });
    }
  }
}

/** true when the player has a product (being built or live) on this market */
export function playerIn(s: GameState, typeId: string): boolean {
  return s.products.some((p) => p.typeId === typeId && p.stage !== 'closed');
}

export function marketContextOf(s: GameState, data: GameData, type: ProductTypeDef): MarketContext {
  return buildContext(s, data, type, marketActors(s, type, (p) => productActor(s, data, p)));
}

/** daily users won and lost by every alive competitor */
export function competitorsDay(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  const year = yearOf(s.clock.day);
  for (const type of data.productTypes) {
    // rival platforms live in the ecosystem system (systems/platforms/rivals.ts)
    if (isBrick({ typeId: type.id })) continue;
    const list = s.competitors.filter((c) => c.typeId === type.id && c.alive);
    if (!list.length) continue;
    const m = marketContextOf(s, data, type);
    for (const c of list) {
      const flow = dailyFlow(competitorActor(c, type, year), m, ctx.rng);
      c.users = Math.max(0, Math.round(c.users + flow.gain - flow.lost));
    }
  }
}

/** revenue per user and per month of a competitor, € */
export function competitorRevenuePerUser(data: GameData, c: Competitor, day: number): number {
  const type = data.productTypes.find((t) => t.id === c.typeId);
  const models = (type?.revenueModels ?? []).map((id) => revenueModel(data, id)).filter((m) => !!m);
  const arpu = models.length ? models.reduce((a, m) => a + m.arpu * adsClimate(m.id, day), 0) / models.length : 0.1;
  return arpu * arpuTrend(day) * Math.pow(Math.max(0.05, c.priceLevel) / 0.5, 0.7);
}

/** monthly result of a competitor at its current size, € (negative = burn) */
export function competitorMonthlyResult(data: GameData, c: Competitor, day: number, money = 1): number {
  const revenue = c.users * competitorRevenuePerUser(data, c, day) * money;
  const servers = Math.ceil(c.users / COMPETITOR_SERVER_USERS) * COMPETITOR_SERVER_COST;
  const staff = (STAFF_BASE + c.users * STAFF_PER_USER) * money;
  return revenue - c.marketing - servers - staff;
}

export function competitorsMonth(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  const day = s.clock.day;
  const year = yearOf(day);
  for (const type of data.productTypes) {
    if (isBrick({ typeId: type.id })) continue;
    const list = s.competitors.filter((c) => c.typeId === type.id && c.alive);
    if (!list.length) continue;
    const m = marketContextOf(s, data, type);
    for (const c of list) {
      const net = competitorMonthlyResult(data, c, day, m.money ?? 1);
      c.cash += net;
      const growth = c.prevUsers ? (c.users - c.prevUsers) / c.prevUsers : 0;
      c.prevUsers = c.users;
      if (c.cash < 0) {
        die(s, ctx, type, c);
        continue;
      }
      const rel = relativeAttraction(competitorActor(c, type, year), m);
      decide(s, ctx, type, c, net, growth, rel);
    }
  }
}

function decide(s: GameState, ctx: Ctx, type: ProductTypeDef, c: Competitor, net: number, growth: number, rel: number): void {
  const rng = ctx.rng;
  const burn = Math.max(0, -net);
  const runway = burn > 0 ? c.cash / burn : Infinity;
  let moved = false;

  // the product itself slowly improves, rich teams faster
  c.quality = clamp(c.quality + rng.range(-0.6, 0.8) + (c.cash > 500_000 ? 0.25 : 0), 25, MAX_QUALITY);

  if (runway < 6) {
    const chance = competitorFundingChance(s.clock.day) * (growth > 0.03 ? 1.6 : 1) * (c.users > 20000 ? 1.5 : 1);
    if (rng.chance(chance)) {
      const amount = roundAmount(clamp(c.users * rng.range(4, 10), 150_000, 30_000_000));
      c.cash += amount;
      // the money goes mostly to marketing, spent over a year and a half
      c.marketing = Math.round(clamp(amount / 18, c.marketing * 1.15, c.marketing * 3 + 2000));
      move(s, ctx, type, c, `lève ${formatMoney(amount)}`, `${c.name} vient de lever ${formatMoney(amount)}.`);
      ctx.news({
        title: `${c.name} lève ${formatMoney(amount)}`,
        body: `Les investisseurs misent sur ${c.name}, qui revendique ${formatNumber(c.users)} utilisateurs. L’argent ira surtout au marketing.`,
        effect: `${c.name} va dépenser davantage pour attirer des utilisateurs.`,
        tag: 'competitor',
      });
      moved = true;
    } else if (runway < 3 && c.marketing > 200) {
      c.marketing = Math.round(c.marketing * 0.5);
      move(s, ctx, type, c, 'réduit son marketing', null);
      moved = true;
    }
  }

  if (!moved && (rel < 0.9 || growth < 0) && c.priceLevel > 0.12 && rng.chance(0.12)) {
    c.priceLevel = Math.max(0.1, c.priceLevel - rng.range(0.04, 0.1));
    move(s, ctx, type, c, 'baisse ses prix', `${c.name} baisse ses prix.`);
    moved = true;
  }

  if (!moved && (runway > 24 || net > 0) && rng.chance(0.15)) {
    c.marketing = Math.round(c.marketing * rng.range(1.1, 1.35) + 300);
    move(s, ctx, type, c, 'augmente son marketing', `${c.name} augmente son budget marketing`, true);
    moved = true;
  }

  if (!moved && rng.chance(0.05)) {
    c.quality = clamp(c.quality + 3, 25, MAX_QUALITY);
    move(s, ctx, type, c, 'sort une nouvelle version', `${c.name} sort une nouvelle version de son site`, true);
  }
}

/** a competitor's move; the notice goes to the player when he is on this market (a minor move only counts in the month's
 *  summary, the others are merged per competitor over two months) */
function move(s: GameState, ctx: Ctx, type: ProductTypeDef, c: Competitor, label: string, notice: string | null, minor = false): void {
  c.lastMove = label;
  c.lastMoveDay = s.clock.day;
  if (notice && playerIn(s, type.id)) ctx.notify(notice, 'world', { tab: 'marche', id: `competitor:${c.id}` }, minor ? { fact: 'rival' } : { key: `rival:${c.id}`, every: 60 });
}

function die(s: GameState, ctx: Ctx, type: ProductTypeDef, c: Competitor): void {
  const users = c.users;
  c.alive = false;
  c.users = 0;
  c.cash = 0;
  c.marketing = 0;
  c.lastMove = 'ferme ses portes';
  c.lastMoveDay = s.clock.day;
  ctx.news({
    title: `${c.name} ferme ses portes`,
    body: `À court d’argent, ${c.name} cesse son activité. Ses ${formatNumber(users)} utilisateurs cherchent un autre service.`,
    effect: `Des utilisateurs se libèrent sur le marché « ${type.name} ».`,
    tag: 'competitor',
  });

  // part of its users move at once to the others, the more attractive the more they get
  const data = ctx.data;
  const year = yearOf(s.clock.day);
  const m = marketContextOf(s, data, type);
  const takers: { weight: number; player: boolean; give: (n: number) => void }[] = [];
  for (const p of s.products) {
    if (p.typeId !== type.id || p.stage !== 'live') continue;
    const a = productActor(s, data, p);
    takers.push({ weight: relativeAttraction(a, m) * (p.users + 2000), player: true, give: (n) => (p.users += n) });
  }
  for (const o of s.competitors) {
    if (o.typeId !== type.id || !o.alive) continue;
    takers.push({ weight: relativeAttraction(competitorActor(o, type, year), m) * (o.users + 2000), player: false, give: (n) => (o.users += n) });
  }
  const total = takers.reduce((a, t) => a + t.weight, 0);
  let mine = 0;
  for (const t of takers) {
    const n = Math.round((users * DEAD_USERS_MOVING * t.weight) / total);
    t.give(n);
    if (t.player) mine += n;
  }
  if (playerIn(s, type.id)) {
    const text = mine > 0 ? `${c.name} ferme : ${formatNumber(mine)} de ses utilisateurs passent chez toi.` : `${c.name} ferme ses portes.`;
    ctx.notify(text, 'world', { tab: 'marche', id: `competitor:${c.id}` });
  }
}

function roundAmount(v: number): number {
  const step = v >= 1_000_000 ? 100_000 : 10_000;
  return Math.round(v / step) * step;
}
