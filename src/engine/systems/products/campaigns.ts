// Marketing campaigns: a channel of the era (directories, press, partnerships, fairs, banners, then paid search, social
// networks...), a budget and a duration. Someone from marketing prepares it (marketing work on the « marketing » task),
// then steers it every day while it runs; a campaign nobody steers wastes much of its budget. Campaigns bring users and
// build a lasting notoriety that raises the organic growth. Each ends with a report: users won, cost per user.
// Without anyone from marketing, only the basic advertising budget (Product.marketing) is possible, with a poor return.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type { Campaign, CampaignChannelDef, GameData, GameState, Person, Product } from '../../core/types';
import { clamp, curveAt, formatMoney, formatNumber, yearOf } from '../../core/util';
import { recordOutput } from '../team/output';
import { craftMul } from './crafts';
import { CPA_TREND, MARKETING_KNEE, countryScale } from '../market/model';
import { addAwareness, hasRole } from './ops';

/** campaigns prepared or running at once on a product */
export const MAX_ACTIVE = 2;
/** marketing points a day to steer a running campaign fully */
export const STEER_PTS = 1.5;
/** share of a campaign's effect left when nobody steers it */
export const UNSTEERED = 0.35;
export const CAMPAIGN_DAYS = [14, 30, 60, 90];
/** notoriety per marketing point left once the campaigns are prepared and steered (content, community) */
export const LEFTOVER_AWARENESS = 0.015;

export function channelsOf(data: GameData): CampaignChannelDef[] {
  return data.campaignChannels ?? [];
}

/** channels open this year */
export function openChannels(s: GameState, data: GameData): CampaignChannelDef[] {
  const y = yearOf(s.clock.day);
  return channelsOf(data).filter((c) => c.fromYear <= y && (c.toYear === undefined || y < c.toYear));
}

/** budget range of a channel today (prices follow the era and the country) */
export function channelBudget(s: GameState, data: GameData, ch: CampaignChannelDef): [number, number] {
  const k = (curveAt(CPA_TREND, yearOf(s.clock.day)) / curveAt(CPA_TREND, 2000)) * countryScale(s, data).money;
  const r = (v: number) => Math.round((v * k) / 100) * 100;
  return [r(ch.budget[0]), r(ch.budget[1])];
}

/** cost of one user won on a channel today, € (before the market and the steering) */
export function channelCpa(s: GameState, data: GameData, ch: CampaignChannelDef): number {
  return curveAt(CPA_TREND, yearOf(s.clock.day)) * ch.cpa * countryScale(s, data).money;
}

/** users a day a running campaign brings before the market (attraction, room left) and the steering */
export function campaignBase(s: GameState, data: GameData, c: Campaign): number {
  const ch = channelsOf(data).find((x) => x.id === c.channel);
  if (!ch) return 0;
  const daily = c.budget / Math.max(1, c.days);
  const monthly = (daily * 30) / countryScale(s, data).money;
  return daily / channelCpa(s, data, ch) / Math.sqrt(1 + monthly / MARKETING_KNEE);
}

/** users a campaign should bring over its whole run, at full steering, before the market (shown before launching) */
export function campaignForecast(s: GameState, data: GameData, ch: CampaignChannelDef, budget: number, days: number): number {
  return campaignBase(s, data, { id: '', channel: ch.id, budget, days, status: 'prep', prep: ch.prep, prepDone: 0, createdDay: 0, startDay: null, spent: 0, users: 0, awareness: 0 }) * days;
}

export function activeCampaigns(p: Product): Campaign[] {
  return (p.campaigns ?? []).filter((c) => c.status === 'prep' || c.status === 'running');
}

/** why a campaign can't be launched, null if it can */
export function campaignRefusal(s: GameState, data: GameData, p: Product, channelId: string, budget: number, days: number): string | null {
  if (p.stage !== 'live') return `Lance d’abord ${p.name} : une campagne fait venir des utilisateurs sur un produit en ligne.`;
  if (!hasRole(s, 'marketing')) return 'Il faut quelqu’un du marketing pour préparer et piloter une campagne : recrutes-en un dans l’onglet Équipe. En attendant, seul le budget de publicité basique est possible.';
  const ch = openChannels(s, data).find((c) => c.id === channelId);
  if (!ch) return 'Ce canal n’existe pas à cette époque.';
  if (activeCampaigns(p).length >= MAX_ACTIVE) return `${p.name} a déjà ${MAX_ACTIVE} campagnes en préparation ou en cours.`;
  if (!CAMPAIGN_DAYS.includes(days)) return 'Choisis une durée de 14, 30, 60 ou 90 jours.';
  const [lo, hi] = channelBudget(s, data, ch);
  if (!Number.isFinite(budget) || budget < lo || budget > hi) return `${ch.name} : un budget entre ${formatMoney(lo)} et ${formatMoney(hi)}.`;
  if (budget > s.company.cash) return `Pas assez de trésorerie pour ce budget (${formatMoney(budget)}).`;
  return null;
}

type CampaignCommand = Extract<ProductCommand, { type: 'product/launchCampaign' | 'product/stopCampaign' }>;

export function handleCampaign(s: GameState, ctx: Ctx, p: Product, cmd: CampaignCommand): CommandResult {
  const data = ctx.data;
  if (cmd.type === 'product/stopCampaign') {
    const c = (p.campaigns ?? []).find((x) => x.id === cmd.campaignId);
    if (!c || (c.status !== 'prep' && c.status !== 'running')) return fail('Cette campagne n’est plus en cours.');
    endCampaign(s, ctx, p, c, 'stopped');
    return ok(c.id);
  }
  const refusal = campaignRefusal(s, data, p, cmd.channel, cmd.budget, cmd.days);
  if (refusal) return fail(refusal);
  const ch = channelsOf(data).find((c) => c.id === cmd.channel)!;
  const c: Campaign = { id: ctx.id('m'), channel: ch.id, budget: Math.round(cmd.budget), days: cmd.days, status: 'prep', prep: ch.prep, prepDone: 0, createdDay: s.clock.day, startDay: null, spent: 0, users: 0, awareness: 0 };
  (p.campaigns ??= []).unshift(c);
  if (p.campaigns.length > 20) p.campaigns.length = 20;
  ctx.log(`${p.name} : campagne « ${ch.name} » en préparation (${formatMoney(c.budget)} sur ${c.days} jours)`, 'product');
  return ok(c.id);
}

/** one hour of marketing work on a product: prepares the campaign in preparation, else steers the running ones */
export function workCampaign(s: GameState, ctx: Ctx, person: Person, p: Product, salesPoints: number): void {
  if (salesPoints <= 0) return;
  let pts = salesPoints * craftMul(person, 'campaign');
  const prep = (p.campaigns ?? []).filter((c) => c.status === 'prep').reverse()[0];
  const running = (p.campaigns ?? []).filter((c) => c.status === 'running');
  // steering first (a little every day), then the preparation
  for (const c of running) {
    const need = STEER_PTS * 1.2 - (c.steer ?? 0);
    if (need <= 0) continue;
    const used = Math.min(need, pts);
    c.steer = (c.steer ?? 0) + used;
    pts -= used;
  }
  if (prep && pts > 0) {
    const used = Math.min(pts, prep.prep - prep.prepDone);
    prep.prepDone += used;
    pts -= used;
    if (prep.prepDone >= prep.prep - 1e-6) startCampaign(s, ctx, p, prep);
  }
  // time left: content, newsletters, community — a little notoriety
  if (pts > 0 && p.stage === 'live') addAwareness(p, pts * LEFTOVER_AWARENESS);
  // who steers: the campaigns' users are credited to them at the end of the day
  for (const c of running) c.by = person.id;
  if (prep) prep.by = person.id;
}

function startCampaign(s: GameState, ctx: Ctx, p: Product, c: Campaign): void {
  c.status = 'running';
  c.startDay = s.clock.day;
  c.endDay = s.clock.day + c.days;
  const ch = channelsOf(ctx.data).find((x) => x.id === c.channel);
  ctx.notify(`Campagne « ${ch?.name ?? c.channel} » lancée pour ${p.name}`, 'product', { tab: 'produits', id: `${p.id}:campaigns` }, { fact: 'campaign' });
}

/** users a day the running campaigns of a product bring before the market, with their steering; also spends their
 *  budget of the day and adds notoriety. Returns the base per campaign (to share the users won among them). */
export function campaignsDay(s: GameState, ctx: Ctx, p: Product): { c: Campaign; base: number }[] {
  const out: { c: Campaign; base: number }[] = [];
  for (const c of p.campaigns ?? []) {
    if (c.status !== 'running') continue;
    const ch = channelsOf(ctx.data).find((x) => x.id === c.channel);
    const steer = clamp((c.steer ?? 0) / STEER_PTS, 0, 1.2);
    const eff = UNSTEERED + (1 - UNSTEERED) * steer;
    c.craft = ((c.craft ?? 0) * (c.runDays ?? 0) + eff) / ((c.runDays ?? 0) + 1);
    c.runDays = (c.runDays ?? 0) + 1;
    c.steer = 0;
    const spend = Math.min(c.budget - c.spent, c.budget / Math.max(1, c.days));
    if (spend > 0) {
      ctx.book('marketing', spend);
      c.spent += spend;
    }
    if (ch) {
      const aw = ((spend / countryScale(s, ctx.data).money) / 1000) * ch.awareness * eff;
      addAwareness(p, aw);
      c.awareness += aw;
    }
    out.push({ c, base: campaignBase(s, ctx.data, c) * eff });
  }
  return out;
}

/** the users the market let through, shared among the running campaigns; campaigns that are over end */
export function campaignsCredit(s: GameState, ctx: Ctx, p: Product, parts: { c: Campaign; base: number }[], users: number): void {
  const total = parts.reduce((a, x) => a + x.base, 0);
  for (const { c, base } of parts) {
    const won = total > 0 ? (users * base) / total : 0;
    c.users += won;
    const by = s.people.find((x) => x.id === c.by);
    recordOutput(s, by, 'campaignUsers', won);
    if (s.clock.day >= (c.endDay ?? Infinity) || c.spent >= c.budget - 0.5) endCampaign(s, ctx, p, c, 'done');
  }
}

function endCampaign(s: GameState, ctx: Ctx, p: Product, c: Campaign, status: 'done' | 'stopped'): void {
  c.status = status;
  c.endDay = s.clock.day;
  const ch = channelsOf(ctx.data).find((x) => x.id === c.channel);
  const name = ch?.name ?? c.channel;
  const by = s.people.find((x) => x.id === c.by);
  recordOutput(s, by, 'campaigns', 1);
  if (c.startDay === null) {
    ctx.log(`${p.name} : campagne « ${name} » abandonnée avant son lancement`, 'product');
    return;
  }
  const users = Math.round(c.users);
  const cpa = users > 0 ? c.spent / users : 0;
  const text = `Bilan de la campagne « ${name} » pour ${p.name} : ${formatNumber(users)} utilisateurs pour ${formatMoney(c.spent)}${users > 0 ? ` (${cpa.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} € par utilisateur)` : ''}, notoriété +${formatNumber(c.awareness)}.`;
  // a line of the month's summary; every result stays in the Campaigns screen
  ctx.notify(text, 'product', { tab: 'produits', id: `${p.id}:campaigns` }, { fact: 'campaignEnd' });
  ctx.log(text, 'product');
}
