// Life of the products hour by hour, day by day and month by month: outages, quality, users, revenue, history.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState, Product } from '../../core/types';
import { techDef, techStage } from '../../core/techs';
import { formatNumber, monthIndex } from '../../core/util';
import { buildContext, dailyFlow, marketActors, productType, SALES_USERS, type MarketContext } from '../market/model';
import { computeLoad, daysInMonth, LOAD_REARM, LOAD_WARN, productActor, qualityTarget, revenuePerUser } from './rules';
import { boardDay } from './board';
import { cleanupInventions, teamIdeas } from './invent';
import { innovationsDay } from './innovations';
import { pilotPass } from './pilot';
import { racesDay } from './pace';
import { adviseQueues, ensureOps, incidentDowntime, monthOps, opsDay } from './ops';
import { campaignsCredit, campaignsDay } from './campaigns';
import { dealsDay, openLeads } from './deals';
import { featuresDay } from './featureLife';
import { monetizationDay } from '../monetization';
import { OFFER_PLAN_CAP } from '../infra/rules';
import { infraDelegated } from '../infra/delegation';
import { portfolioMonth, portfolioUsers } from './portfolio';

export const USER_MILESTONES = [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1_000_000, 2_500_000, 5_000_000, 10_000_000];
/** days between two outage notifications for the same product */
const OUTAGE_COOLDOWN = 3;
/** share of the sales stock spent each day */
const SALES_SPEND = 0.15;
/** daily decay of the support stock */
const SUPPORT_KEEP = 0.85;

/** chance of an outage during one hour at a given load */
export function outageChance(load: number): number {
  if (load <= 0.95) return 0;
  return Math.min(0.95, 0.04 + (load - 0.95) * 1.2);
}

export function productsHour(s: GameState, ctx: Ctx): void {
  for (const p of s.products) {
    if (p.stage !== 'live') continue;
    p.load = computeLoad(ctx.data, p);
    if (!ctx.rng.chance(outageChance(p.load))) continue;
    p.outageHours = (p.outageHours ?? 0) + 1;
    const alerts = (p.alerts ??= {});
    // a manager runs the infrastructure: the outage goes to the monthly report (delegation.ts)
    if (infraDelegated(s)) continue;
    if (alerts.outage === undefined || s.clock.day - alerts.outage >= OUTAGE_COOLDOWN) {
      alerts.outage = s.clock.day;
      const fix = p.host || p.servers >= OFFER_PLAN_CAP ? 'Renforce son infrastructure.' : 'Ajoute des serveurs.';
      // the outages of a fortnight are one notice to act on
      ctx.notify(`Panne sur ${p.name} : les serveurs sont saturés (charge ${Math.round(p.load * 100)} %). ${fix}`, 'product', p.host || p.servers >= OFFER_PLAN_CAP ? { tab: 'produits', id: `infra:product:${p.id}` } : { tab: 'produits', id: p.id }, { level: 'act', key: `outage:${p.id}`, many: (n) => `${n} pannes sur ${p.name} ce mois-ci : les serveurs sont saturés (charge ${Math.round(p.load * 100)} %). ${fix}` });
      ctx.log(`Panne de ${p.name}, serveurs saturés`, 'product');
    }
  }
}

export function productsDay(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  const live = s.products.filter((p) => p.stage === 'live');

  // sales work spent today, shared between the live products
  let salesPerProduct = 0;
  if (s.salesPush) {
    const spent = s.salesPush * SALES_SPEND;
    s.salesPush -= spent;
    if (s.salesPush < 0.01) s.salesPush = 0;
    if (live.length) salesPerProduct = (spent * SALES_USERS) / live.length;
  }

  // market of each type as it stands this morning
  const markets = new Map<string, MarketContext>();
  const marketOf = (p: Product): MarketContext | null => {
    let m = markets.get(p.typeId);
    if (!m) {
      const type = productType(data, p.typeId);
      if (!type) return null;
      m = buildContext(s, data, type, marketActors(s, type, (x) => productActor(s, data, x)));
      markets.set(p.typeId, m);
    }
    return m;
  };

  for (const p of s.products) {
    if (p.stage === 'building') {
      p.quality = qualityTarget(s, data, p);
      continue;
    }
    if (p.stage !== 'live') continue;
    // outages: saturated servers, and the incidents still open (ops.ts)
    p.downtime = Math.min(1, (p.outageHours ?? 0) / 12 + incidentDowntime(p));
    p.outageHours = 0;

    // the work success brings: support tickets, bug reports (with use, more with debt), incidents; users who
    // waited too long for an answer leave
    const leaving = opsDay(s, ctx, p);
    p.quality += (qualityTarget(s, data, p) - p.quality) * 0.25;

    const m = marketOf(p);
    const before = p.users;
    const campaigns = campaignsDay(s, ctx, p);
    if (m) {
      // the portfolio: users of the company's other products who discover this one, the wave of a new market
      const portfolio = portfolioUsers(s, data, p, m.potential);
      const flow = dailyFlow(productActor(s, data, p), m, ctx.rng, salesPerProduct + portfolio, campaigns.reduce((a, x) => a + x.base, 0));
      p.users = Math.max(0, Math.round(p.users + flow.gain - flow.lost - leaving));
      campaignsCredit(s, ctx, p, campaigns, flow.campaign);
      countOutageLoss(p, flow.gain, flow.lost);
    }
    p.gain = p.users - before;
    milestones(s, ctx, p, before);

    const revenue = (p.users * revenuePerUser(s, data, p) * (1 - p.downtime)) / daysInMonth(s.clock.day);
    if (revenue > 0) {
      ctx.book('revenue', revenue);
      p.monthRevenue += revenue;
    }
    // signed contracts pay on top (sales pipeline)
    dealsDay(s, ctx, p);
    // living features (usage, satisfaction) and the monetization's annoyance, read tomorrow by the satisfaction
    featuresDay(s, ctx, p);
    monetizationDay(s, ctx, p);
    adviseQueues(s, ctx, p, openLeads(p).length);

    p.load = computeLoad(data, p);
    saturation(s, ctx, p);
    p.support = (p.support ?? 0) * SUPPORT_KEEP;
    if (p.support < 0.01) p.support = 0;
  }

  // boards: ideas the team makes up, ideas from the users, the product managers' autopilot
  for (const p of s.products) {
    if (p.stage === 'closed') continue;
    teamIdeas(s, ctx, p);
    boardDay(s, ctx, p, (x) => pilotPass(s, ctx, x));
    // races against the competitors: they ship the features the player has not finished in time (pace.ts)
    racesDay(s, ctx, p);
    cleanupInventions(p);
  }
  // breakthrough innovations: arrivals in the world, copies of the player's
  innovationsDay(s, ctx);
}

export function productsMonth(s: GameState, ctx: Ctx): void {
  // a market that runs out of new customers (before the counters of the month go)
  portfolioMonth(s, ctx);
  const month = monthIndex(s.clock.day) - 1;
  for (const p of s.products) {
    if (p.stage === 'live' || p.monthRevenue > 0) {
      p.history.push({ month, users: p.users, revenue: Math.round(p.monthRevenue * 100) / 100, quality: Math.round(p.quality) });
    }
    p.monthRevenue = 0;
    if (p.ops) p.ops.month = undefined;
    if (p.stage === 'live') p.debt = Math.min(100, p.debt + debtDrift(s, ctx.data, p));
  }
}

/** debt that piles up by itself each month: a live codebase ages, faster on a declining technology */
export function debtDrift(s: GameState, data: GameData, p: Product): number {
  let drift = 0.3;
  try {
    const stage = techStage(s, techDef(data, p.stack.lang));
    if (stage === 'declining') drift += 1.5;
    if (stage === 'obsolete') drift += 3;
  } catch {
    // unknown technology: no extra drift
  }
  return drift;
}

function milestones(_s: GameState, ctx: Ctx, p: Product, before: number): void {
  const alerts = (p.alerts ??= {});
  const reached = alerts.users ?? 0;
  const next = USER_MILESTONES.filter((n) => n > reached && n <= p.users && n > before).pop();
  if (!next) return;
  alerts.users = next;
  ctx.notify(`${p.name} passe le cap des ${formatNumber(next)} utilisateurs.`, 'product', { tab: 'produits', id: p.id });
  ctx.log(`${p.name} : ${formatNumber(next)} utilisateurs`, 'milestone');
}

function saturation(s: GameState, ctx: Ctx, p: Product): void {
  const alerts = (p.alerts ??= {});
  if (p.load < LOAD_REARM) {
    delete alerts.saturation;
    return;
  }
  if (p.load >= LOAD_WARN && alerts.saturation === undefined) {
    alerts.saturation = s.clock.day;
    if (infraDelegated(s)) return;
    // infra: on the company's machines, or a hosting offer at its limit, the advice leads to the Infrastructure screen
    const infra = !!p.host || p.servers >= OFFER_PLAN_CAP;
    ctx.notify(infra
      ? `Les serveurs de ${p.name} sont chargés à ${Math.round(p.load * 100)} % : ${p.host ? 'ajoute une machine' : `ton offre d’hébergement est au maximum, installe ${p.name} sur ta propre infrastructure`} avant la panne.`
      : `Les serveurs de ${p.name} sont chargés à ${Math.round(p.load * 100)} % : ajoute un serveur avant la panne.`, 'product', { tab: 'produits', id: infra ? `infra:product:${p.id}` : p.id }, { level: 'act', key: `saturation:${p.id}` });
  }
}

/** users an outage cost today: the extra departures (churn x (1 + 4 x downtime), market model) and the sign-ups that
 *  failed (gain x (1 - 0.7 x downtime)); kept on the product and in the month (infrastructure report, portfolio) */
export function countOutageLoss(p: Product, gain: number, lost: number): number {
  const d = p.downtime ?? 0;
  if (d <= 0) return 0;
  const departed = (lost * 4 * d) / (1 + 4 * d);
  const missed = d < 1 ? (gain * 0.7 * d) / (1 - 0.7 * d) : 0;
  const n = departed + missed;
  const o = ensureOps(p);
  o.outageLost = (o.outageLost ?? 0) + n;
  const m = monthOps(p);
  m.outage = (m.outage ?? 0) + n;
  return n;
}
