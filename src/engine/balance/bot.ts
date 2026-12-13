// A scripted player used to check the balance of the economy: it plays whole games through commands only,
// like the UI would, with a few simple strategies.
import type { Command } from '../core/commands';
import type { GameData, GameState, Person, Product, Role, Task } from '../core/types';
import { FOUNDER_ID } from '../core/util';
import { DATA } from '../data';
import { dispatch, newGame, simulateDays, type NewGameSetup } from '../game';
import { fortune, monthlyCosts, monthlyRevenue, runwayMonths } from '../systems/finance';
import { countryScale } from '../systems/market';
import {
  activeCampaigns,
  boardCards,
  boardTaskFor,
  cardRefusal,
  channelBudget,
  contractRevenue,
  innovationsFor,
  homeProduct,
  MANAGER_PRODUCTS,
  marketView,
  MAX_REDESIGN,
  openMarkets,
  nextReturn,
  openChannels,
  openLeads,
  pickPace,
  suggestName,
  waitDays,
} from '../systems/products';
import { founderLoad, isLead, reportsOf, spanOf } from '../systems/team';
import { yearOf } from '../core/util';
import type { InventionAngle } from '../core/types';
import { platformBotDay, platformTask, playerBrick } from './platform-bot';
import { advertiserContracts, moneySettings } from '../systems/monetization';
import { infraBotDay } from './infraBot';
import { infraDelegated, infraManager, infraOf } from '../systems/infra';
import { isBrick } from '../systems/platforms/rules';
import { botCrises, crisisSummary, type CrisisSummary } from './crisisBot';
import { crisesOf } from '../systems/crises';
import { ambitionBotDay, ambitionTeam, GROWTH_ROLES, type AmbitionTemper } from './ambitionBot';
import { ambitionOf } from '../systems/ambition';
import { corporateBotDay, type CorporateTemper } from './corporateBot';

/** salary the bot expects to pay a new hire (confirmed developer, press ad), € per month */
const HIRE_SALARY = 2700;
/** salary the aggressive bot offers a product manager (confirmed), € per month */
const PM_SALARY = 3500;

/** inventor: a prudent player who, once the catalogue is built and improved, invents features and researches the innovations
 *  within reach (success chance of 45 % or more) */
export type Strategy = 'passive' | 'prudent' | 'aggressive' | 'inventor'
  /** the founder alone, never hires */
  | 'solo'
  /** eight hires of every role, at the aggressive pace */
  | 'balanced'
  /** eight developers, at the aggressive pace */
  | 'devs'
  /** ecosystem: a prudent player who builds an ad server for his product once it has an audience, then sells it to
   *  other companies (platform-bot.ts) */
  | 'platform';

const INVENTOR_ANGLES: InventionAngle[] = ['attract', 'retain', 'segment', 'monetize', 'reliability'];

/** a feature card for an invented feature or a research project (not a catalogue feature) */
const invented = (p: Product, featureId?: string) => !!featureId && !!p.inventions?.some((x) => x.id === featureId);

/** the inventor's moves of the day on a live product whose catalogue is built and improved: a research project (or a
 *  late innovation), else an invented feature */
function inventorDay(s: GameState, data: GameData, productId: string): void {
  const p = s.products.find((x) => x.id === productId);
  // the founder alone sells: the inventions wait for a first hire
  if (!p || p.stage !== 'live' || s.people.length < 2) return;
  const cards = boardCards(p);
  const running = cards.some((c) => p.inventions?.some((x) => x.id === c.featureId && x.innovationId));
  if (!running && cards.length < 4) {
    const views = innovationsFor(s, data, p);
    const research = views.find((v) => v.mode === 'research' && !v.reason && v.chance >= 0.45);
    const late = views.find((v) => v.mode === 'catchup');
    const pick = research ?? late;
    if (pick && run(s, { type: 'product/research', productId: p.id, innovationId: pick.def.id }, data).ok) return;
  }
  if (boardCards(p).some((c) => c.kind === 'feature' || c.kind === 'improve')) return;
  const type = data.productTypes.find((t) => t.id === p.typeId)!;
  const n = p.inventions?.length ?? 0;
  // the angle with the best returns left; nothing when every angle is worn out
  const angle = [...INVENTOR_ANGLES].sort((a, z) => nextReturn(data, p, z, []) - nextReturn(data, p, a, []))[0];
  if (nextReturn(data, p, angle, []) < 0.25) return;
  const segment = [...type.segments].sort((a, z) => nextReturn(data, p, angle, [z.id]) * z.share - nextReturn(data, p, angle, [a.id]) * a.share)[0];
  const aimed = angle === 'attract' || angle === 'segment' ? [segment.id] : [];
  run(s, { type: 'product/invent', productId: p.id, name: suggestName(data, p, angle, yearOf(s.clock.day), n), angle, ambition: 'medium', segments: aimed }, data);
}

export const BOT_SETUP: NewGameSetup = {
  founderName: 'Bot',
  companyName: 'Botcorp',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short', outfit: 'hoodie', top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal',
  investment: 25000,
};

function run(s: GameState, cmd: Command, data: GameData) {
  return dispatch(s, cmd, data);
}

/** the live feature most worth improving (highest total value, weighted by its usage), or null */
function bestImprovement(s: GameState, data: GameData, productId: string): string | null {
  const p = s.products.find((x) => x.id === productId);
  const type = p && data.productTypes.find((t) => t.id === p.typeId);
  if (!p || !type) return null;
  const used = (id: string) => 0.4 + 1.2 * (p.features.find((f) => f.id === id)?.life?.use ?? 0.5);
  const value = (id: string) => Object.values(type.features.find((d) => d.id === id)?.value ?? {}).reduce((a, v) => a + v, 0) * used(id);
  const options = p.features.filter((f) => !cardRefusal(s, data, p, 'improve', f.id)).sort((a, b) => value(b.id) - value(a.id));
  return options[0]?.id ?? null;
}

/** simple monetization settings, like a player who reads the Monetization screen once in a while: sponsored links once
 *  they exist, the house sales team once advertiser contracts come in, a trial and a yearly plan for a subscription,
 *  paid boosts for the sellers of a marketplace. The pressure and the price stay at their usual level. */
function botMoney(s: GameState, data: GameData, p: Product): void {
  const st = moneySettings(p);
  const set = (settings: Parameters<typeof moneySettings>[0]['money']) => run(s, { type: 'product/setMonetization', productId: p.id, settings: settings ?? {} }, data);
  if (p.revenueModel === 'ads') {
    if (yearOf(s.clock.day) >= 2002 && !st.formats.includes('sponsored')) set({ formats: [...st.formats, 'sponsored'] });
    const seller = s.people.some((x) => x.role === 'sales' && x.hiredDay <= s.clock.day);
    if (st.sales === 'network' && seller && advertiserContracts(p, s.clock.day) >= 2) set({ sales: 'house' });
  } else if (p.revenueModel === 'subscription') {
    if (st.trialDays !== 14 || st.annual !== 0.2) set({ trialDays: 14, annual: 0.2 });
  } else if (p.revenueModel === 'commission') {
    if (!st.options.includes('boost')) set({ options: [...st.options, 'boost'] });
  }
}

/** what the bot builds: a product type and its revenue model (default: classifieds with ads) */
export interface BotProduct {
  typeId: string;
  revenueModel: string;
}

export const BOT_PRODUCT: BotProduct = { typeId: 'classifieds', revenueModel: 'ads' };

/** the type's revenue model that pays the most per user (what a player looking for money would pick) */
export function bestRevenueModel(data: GameData, typeId: string): string {
  const type = data.productTypes.find((t) => t.id === typeId)!;
  const arpu = (id: string) => data.revenueModels.find((m) => m.id === id)?.arpu ?? 0;
  return [...type.revenueModels].sort((a, b) => arpu(b) - arpu(a))[0];
}

/** roles each strategy hires, in order (the prudent player waits for the revenue, the aggressive one does not) */
export const HIRE_PLANS: Record<Strategy, Role[]> = {
  passive: [],
  solo: [],
  prudent: ['developer', 'support', 'marketing', 'sales', 'designer', 'developer', 'support', 'manager', 'developer', 'marketing', 'developer', 'designer'],
  inventor: ['developer', 'designer', 'support', 'marketing', 'sales', 'developer', 'manager', 'support', 'developer', 'designer', 'developer', 'marketing'],
  aggressive: ['developer', 'developer', 'support', 'product', 'designer', 'marketing', 'sales', 'sysadmin', 'developer', 'manager', 'support', 'developer'],
  balanced: ['developer', 'support', 'designer', 'marketing', 'sales', 'developer', 'manager', 'support'],
  devs: ['developer', 'developer', 'developer', 'developer', 'developer', 'developer', 'developer', 'developer'],
  platform: ['developer', 'developer', 'sales', 'support', 'marketing', 'developer', 'designer', 'support', 'manager', 'developer', 'sales', 'developer'],
};

/** extra options of a bot game: `plus` turns the solo founder into « founder + one role », hired once the product
 *  has an audience */
export interface BotOptions {
  plus?: Role;
  /** roles hired after the strategy's plan */
  also?: Role[];
  /** a game without crises (to measure what they cost) */
  noCrises?: boolean;
  /** difficulty of the game (default: normal) */
  difficulty?: NewGameSetup['difficulty'];
  /** ambition system: the bot also raises funds, opens countries, buys companies, goes public (ambitionBot.ts), and
   *  hires up to the next stage's team */
  ambition?: AmbitionTemper;
  /** ambition decisions taken (command types), filled when given */
  decisions?: string[];
  /** big company spending (corporateBot.ts): projects, payouts and placed money. Default: the strategy's temper for
   *  prudent and aggressive players (false turns it off, to measure without it) */
  corporate?: CorporateTemper | false;
  /** the infrastructure stays in the bot's own hands (infraBot.ts): no head of technology, no delegation (the
   *  « before » of the delegation report) */
  manualInfra?: boolean;
  /** a single product all game long (the « before » of the portfolio: no second product) */
  oneProduct?: boolean;
}

/** the team strategies hire as fast as the aggressive player and spend like it (same pace, different roles) */
const fastHiring = (st: Strategy) => st === 'aggressive' || st === 'balanced' || st === 'devs';

/** the role that would relieve the company most today (the prudent players look before they hire), or null */
export function pressingRole(s: GameState): Role | null {
  const p = s.products.find((x) => x.stage === 'live');
  if (!p) return null;
  const count = (r: Role) => s.people.filter((x) => x.role === r).length;
  const staff = s.people.filter((x) => !x.founder).length;
  const score: Partial<Record<Role, number>> = {
    support: count('support') < 3 ? waitDays(p) / 2 / (1 + count('support')) : 0,
    developer: (p.bugs / 20 + (p.ops?.incidents.length ?? 0) * 0.5 + (boardCards(p).some((c) => c.kind === 'feature') ? 0.6 : 0.2)) / (1 + count('developer')),
    sales: count('sales') ? 0 : openLeads(p).length / 3,
    marketing: count('marketing') ? 0 : (p.ops?.satisfaction ?? 0) >= 60 && waitDays(p) < 2 ? 1 : 0.3,
    designer: count('designer') ? 0 : p.quality < 65 ? 0.8 : 0.4,
    manager: count('manager') === 0 && staff >= 5 ? 1.5 : 0,
    // infra: a system administrator once the company runs a dozen machines of its own
    sysadmin: count('sysadmin') === 0 && infraOf(s).machines.filter((m) => !m.rented).length >= 12 ? 0.9 : 0,
  };
  const best = (Object.entries(score) as [Role, number][]).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 0.5 ? best[0] : null;
}

/** the role to hire next, or null */
function nextRole(s: GameState, strategy: Strategy, opts: BotOptions): Role | null {
  if (opts.plus) return s.people.some((x) => x.role === opts.plus) ? null : opts.plus;
  // prudent players hire for what presses most, then follow their plan
  if ((strategy === 'prudent' || strategy === 'inventor' || strategy === 'platform') && s.people.length < 9) {
    const r = pressingRole(s);
    if (r) return r;
  }
  // a big infrastructure: one more system administrator for each fifty machines of the company's own
  if (!opts.manualInfra && strategy !== 'solo') {
    const own = infraOf(s).machines.filter((m) => !m.rented).length;
    if (own > 50 * (1 + s.people.filter((x) => x.role === 'sysadmin').length)) return 'sysadmin';
  }
  // a later product nobody can lead: a product manager
  const first = s.products[0];
  if (first && laterProducts(s, first).some((q) => !q.board?.managerId) && !freePilot(s) && !s.people.some((x) => x.role === 'product' && x.hiredDay > s.clock.day)) return 'product';
  const plan = [...HIRE_PLANS[strategy], ...(opts.also ?? [])];
  const have: Partial<Record<Role, number>> = {};
  for (const x of s.people) if (!x.founder) have[x.role] = (have[x.role] ?? 0) + 1;
  const need: Partial<Record<Role, number>> = {};
  for (const r of plan) {
    need[r] = (need[r] ?? 0) + 1;
    if ((have[r] ?? 0) < need[r]!) return r;
  }
  return null;
}

/** the next marketing channel: the press now and then, else the channel with the best users for the money */
function pickChannel(s: GameState, data: GameData, p: Product): string | null {
  const open = openChannels(s, data).filter((c) => c.id !== 'fair' || s.company.cash > 60000);
  if (!open.length) return null;
  const lastPress = (p.campaigns ?? []).find((c) => c.channel === 'press');
  if (open.some((c) => c.id === 'press') && (!lastPress || s.clock.day - lastPress.createdDay > 90)) return 'press';
  const recent = new Set((p.campaigns ?? []).slice(0, 2).map((c) => c.channel));
  const sorted = [...open].sort((a, b) => a.cpa - b.cpa);
  return (sorted.find((c) => !recent.has(c.id)) ?? sorted[0]).id;
}

/** the founder's task of the day on a live product: what presses most among the queues he handles himself */
function founderTask(s: GameState, data: GameData, strategy: Strategy, p: Product, person: Person): Task | null {
  if (p.stage !== 'live') return boardTaskFor(s, data, person, p.id) ? { kind: 'board', productId: p.id } : null;
  const has = (r: Role) => s.people.some((x) => x.role === r && x.hiredDay <= s.clock.day);
  const tickets = p.ops?.tickets ?? 0;
  // what presses most among what nobody else does: users waiting for an answer, bugs, new features
  const features = boardCards(p).some((c) => c.kind === 'feature' && !invented(p, c.featureId)) && !!boardTaskFor(s, data, person, p.id);
  const support = !has('support') && tickets >= 10 ? waitDays(p) / 2 : 0;
  const bugs = !has('developer') && p.bugs >= 10 ? p.bugs / 15 : 0;
  const build = features ? 1 : 0;
  const top = Math.max(support, bugs, build);
  if (top >= 1) {
    if (top === support) return { kind: 'support', productId: p.id };
    if (top === bugs) return { kind: 'bugs', productId: p.id };
    return { kind: 'board', productId: p.id };
  }
  if (!has('sales') && openLeads(p).length) return { kind: 'sales' };
  // a big enough company: the founder leads it
  if (s.people.length >= 6) return { kind: 'lead' };
  if (!has('support') && tickets >= 3) return { kind: 'support', productId: p.id };
  return strategy === 'devs' || !has('sales') ? { kind: 'sales' } : { kind: 'lead' };
}

/** the races against the competitors: an idea seen at a competitor goes to the top of « À faire » while there is time,
 *  at the normal pace unless only going fast ships it first; the paces of the race cards are checked again every day */
const rushed = new WeakMap<GameState, Set<string>>();
function botRaces(s: GameState, data: GameData, p: Product): void {
  for (const i of [...(p.board?.ideas ?? [])]) {
    if (!i.race || i.race.day - s.clock.day < 10 || i.kind !== 'feature') continue;
    if (cardRefusal(s, data, p, 'feature', i.featureId)) continue;
    const r = run(s, { type: 'product/promoteIdea', productId: p.id, ideaId: i.id }, data);
    if (r.ok && r.id) run(s, { type: 'product/moveCard', productId: p.id, cardId: r.id, to: 'top' }, data);
  }
  for (const c of boardCards(p)) {
    if (!c.race) continue;
    const want = pickPace(s, data, p, c);
    const now = c.kind === 'feature' ? p.features.find((f) => f.id === c.featureId)?.mode : c.mode;
    if (now && now !== want && run(s, { type: 'product/setCardMode', productId: p.id, cardId: c.id, mode: want }, data).ok && want === 'fast') {
      if (!rushed.has(s)) rushed.set(s, new Set());
      rushed.get(s)!.add(`${p.id}:${c.featureId ?? c.id}`);
    }
  }
}

/** the organisation: once the founder has more people than he can follow, the one with the best management skill
 *  becomes a team lead (a developer if need be) and the team is spread among the leads */
function botOrg(s: GameState, data: GameData): void {
  const f = s.people.find((x) => x.founder);
  if (!f) return;
  const direct = reportsOf(s, f).length;
  if (direct <= spanOf(f)) return;
  const leads = s.people.filter((x) => !x.founder && isLead(x) && x.hiredDay <= s.clock.day);
  const room = leads.some((l) => reportsOf(s, l).length < spanOf(l));
  if (!room) {
    const best = s.people.filter((x) => !x.founder && !isLead(x) && x.hiredDay <= s.clock.day).sort((a, b) => b.skills.management - a.skills.management)[0];
    if (best) run(s, { type: 'team/setLead', personId: best.id, on: true }, data);
  }
  run(s, { type: 'team/arrangeOrg' }, data);
}

/** delegation: once the company has a few people, the best developer becomes head of technology and runs the
 *  infrastructure (systems/infra/steward.ts) on their own (fast players) or asking before the big spending (the bot
 *  accepts a datacenter it can afford three times over, and the cloud) */
function botDelegate(s: GameState, data: GameData, strategy: Strategy): void {
  const arrived = s.people.filter((x) => !x.founder && x.hiredDay <= s.clock.day);
  if (!s.org?.heads.tech && arrived.length >= 4) {
    const best = arrived.filter((x) => x.role === 'developer' || x.role === 'sysadmin').sort((a, b) => b.skills.dev + b.skills.management - (a.skills.dev + a.skills.management))[0];
    if (best) run(s, { type: 'team/setHead', domain: 'tech', personId: best.id }, data);
  }
  if (!infraManager(s)) return;
  const mode = fastHiring(strategy) ? 'auto' : 'approve';
  const d = s.infra?.delegation;
  if (!d || d.mode !== mode) run(s, { type: 'infra/delegate', mode, reliability: 'balanced' }, data);
  for (const q of [...(s.infra?.delegation?.proposals ?? [])]) {
    const yes = q.kind === 'dc' ? s.company.cash > q.cost * 3 : s.company.cash > q.monthly * 6;
    run(s, { type: 'infra/proposal', proposalId: q.id, accept: yes }, data);
  }
}

/** marketing of a live product: campaigns when someone from marketing works on it, else the basic budget */
function botMarketing(s: GameState, data: GameData, strategy: Strategy, p: Product, marketer: boolean): void {
  const monthly = Math.round((fastHiring(strategy) ? 3000 : 800) * countryScale(s, data).money);
  if (marketer) {
    if (p.marketing !== 0) run(s, { type: 'product/setMarketing', productId: p.id, budget: 0 }, data);
    const active = activeCampaigns(p);
    const budgetMonthly = monthly * 1.5;
    // a careful player only spends on campaigns with half a year of runway left
    const spare = fastHiring(strategy) || runwayMonths(s, data) > 6;
    if (spare && active.length < 2 && !active.some((c) => c.status === 'prep') && s.company.cash > budgetMonthly * 4) {
      const channel = pickChannel(s, data, p);
      const ch = channel ? openChannels(s, data).find((c) => c.id === channel) : undefined;
      if (ch) {
        const [lo, hi] = channelBudget(s, data, ch);
        const days = ch.days;
        const budget = Math.round(Math.min(hi, Math.max(lo, (budgetMonthly * days) / 30)) / 100) * 100;
        run(s, { type: 'product/launchCampaign', productId: p.id, channel: ch.id, budget, days }, data);
      }
    }
  } else if (p.marketing !== monthly && s.company.cash > monthly * 4) run(s, { type: 'product/setMarketing', productId: p.id, budget: monthly }, data);
}

/** someone from marketing runs the campaigns of this product */
const marketers = (s: GameState, x: Product) => s.people.some((y) => y.role === 'marketing' && y.task?.kind === 'marketing' && y.task.productId === x.id);

/** the bot's products after the first (not the platform bricks), open */
const laterProducts = (s: GameState, first: Product) => s.products.filter((x) => x !== first && x.stage !== 'closed' && !isBrick(x));

/** a product manager who can lead one more product (a confirmed one leads two), or undefined */
function freePilot(s: GameState): Person | undefined {
  return s.people.find((x) => x.role === 'product' && x.hiredDay <= s.clock.day && s.products.filter((p) => p.stage !== 'closed' && p.board?.managerId === x.id).length < MANAGER_PRODUCTS[x.seniority]);
}

/** names of the bot's later products */
const LATER_NAMES = ['Botzone', 'Clicmalin', 'Webpilote', 'Netgalerie'];

/** the portfolio of a growing company: once the first product has an audience and the market gets crowded (or a new
 *  wave opens), a team of eight and the money, a second product in the best open market (a wave first: openMarkets),
 *  on the same stack with the revenue model paying the most; a product manager leads it on autopilot; the newcomer is
 *  invested in, the first product maintained (harvested once its market runs out of steam), and the team is spread
 *  among them every week (team/spread). The ambitious bot goes up to three products. */
function botPortfolio(s: GameState, data: GameData, strategy: Strategy, opts: BotOptions, p: Product): void {
  const later = laterProducts(s, p);
  const arrived = s.people.filter((x) => x.hiredDay <= s.clock.day).length;
  const view = marketView(s, data, p.typeId);
  const last = later[later.length - 1] ?? p;
  const ripe = (x: Product) => x.stage === 'live' && x.users >= 10000 && (x.users >= 60000 || ['mature', 'stalling'].includes(marketView(s, data, x.typeId)?.stage ?? '') || openMarkets(s, data).some((m) => m.stage === 'wave'));
  const max = opts.ambition ? 2 : 1;
  const cash = 60000 * countryScale(s, data).money;
  if (later.length < max && arrived >= 8 * (later.length + 1) && ripe(last) && s.company.cash > cash * (later.length + 1) && s.clock.day % 7 === 0) {
    const market = openMarkets(s, data).find((m) => {
      const t = data.productTypes.find((x) => x.id === m.typeId);
      return t && t.category !== 'platform' && !s.products.some((x) => x.typeId === m.typeId && x.stage !== 'closed');
    });
    const type = market && data.productTypes.find((t) => t.id === market.typeId);
    if (type) {
      const name = LATER_NAMES.find((n) => !s.products.some((x) => x.name === n)) ?? `Botzone ${s.products.length + 1}`;
      run(s, { type: 'product/create', name, typeId: type.id, stack: { ...p.stack }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: bestRevenueModel(data, type.id) }, data);
    }
  }
  const all = laterProducts(s, p);
  if (!all.length) return;
  // the stances: the newcomers are invested in, the first product maintained (harvested once its market runs out of steam)
  const firstStance = view?.stage === 'stalling' ? 'harvest' : 'steady';
  if (p.stage === 'live' && p.stance !== firstStance) run(s, { type: 'product/setStance', productId: p.id, stance: firstStance }, data);
  for (const q of all) {
    const type = data.productTypes.find((t) => t.id === q.typeId);
    if (!type) continue;
    if (q.stage === 'building' && q.features.filter((f) => type.features.find((d) => d.id === f.id)?.core).every((f) => f.status === 'live')) run(s, { type: 'product/launch', productId: q.id }, data);
    if (q.stance !== 'grow' && q.stage !== 'closed') run(s, { type: 'product/setStance', productId: q.id, stance: 'grow' }, data);
    // a product manager on autopilot (one more is hired when none can take it: nextRole)
    if (!q.board?.managerId) {
      const pm = freePilot(s);
      if (pm) run(s, { type: 'product/setManager', productId: q.id, personId: pm.id }, data);
    }
    if (q.board?.managerId && !q.board.auto) run(s, { type: 'product/setAutopilot', productId: q.id, on: true, heading: 'growth' }, data);
    if (q.stage === 'live') {
      if (q.load > 0.85 && !q.host && !infraDelegated(s)) run(s, { type: 'product/addServer', productId: q.id }, data);
      botMoney(s, data, q);
      botMarketing(s, data, strategy, q, marketers(s, q));
    }
  }
  // the team spread among the products every week
  if (s.clock.day % 7 === 3) run(s, { type: 'team/spread' }, data);
}

/** one decision pass, called once per in-game day */
export function botDay(s: GameState, strategy: Strategy, data: GameData = DATA, product: BotProduct = BOT_PRODUCT, opts: BotOptions = {}): void {
  if (strategy === 'passive') return;
  // crises: answered with a simple rule (crisisBot.ts)
  botCrises(s, data);
  // ambition: more roles to hire when the next stage asks for a bigger team
  if (opts.ambition) opts = { ...opts, also: [...(opts.also ?? []), ...Array.from({ length: 16 }, () => GROWTH_ROLES).flat()] };
  const type = data.productTypes.find((t) => t.id === product.typeId)!;
  if (!s.products.length) {
    run(s, { type: 'product/create', name: 'Troczone', typeId: type.id, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: product.revenueModel }, data);
  }
  const p = s.products[0];
  if (!p) return;
  if (p.stage === 'building' && p.features.filter((f) => type.features.find((d) => d.id === f.id)?.core).every((f) => f.status === 'live')) {
    run(s, { type: 'product/launch', productId: p.id }, data);
  }
  const auto = !!p.board?.auto;
  const has = (r: Role) => s.people.some((x) => x.role === r && x.hiredDay <= s.clock.day);
  if (p.stage === 'live') {
    // a competitor prepares a feature (a race): put it first, at the pace that wins the race if any (pace.ts)
    if (!auto) botRaces(s, data, p);
    // keep a backlog on the board (the product manager does it on autopilot): the next feature, else an improvement
    if (!auto && !boardCards(p).some((c) => c.kind === 'feature' || c.kind === 'improve')) {
      const next = type.features.find((f) => !cardRefusal(s, data, p, 'feature', f.id) && (f.requires ?? []).every((r) => p.features.some((x) => x.id === r && x.status === 'live')));
      if (next) run(s, { type: 'product/addFeature', productId: p.id, featureId: next.id, mode: 'careful' }, data);
      else {
        const improve = bestImprovement(s, data, p.id);
        if (improve) run(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: improve, mode: 'careful' }, data);
        else if (strategy === 'inventor') inventorDay(s, data, p.id);
      }
    }
    // a designer on the team: a visual redesign now and then
    if (!auto && has('designer') && !boardCards(p).some((c) => c.kind === 'design') && (p.redesign ?? 0) < MAX_REDESIGN && p.users >= 3000) {
      run(s, { type: 'product/planCard', productId: p.id, kind: 'design' }, data);
    }
    // polishing (no new feature left): bugs are fixed first, as the team did before the board
    if (!auto && p.bugs >= 5 && !boardCards(p).some((c) => (c.kind === 'feature' && !invented(p, c.featureId)) || c.kind === 'bugs')) {
      const r = run(s, { type: 'product/planCard', productId: p.id, kind: 'bugs' }, data);
      if (r.ok && r.id) run(s, { type: 'product/moveCard', productId: p.id, cardId: r.id, to: 'top' }, data);
    }
    if (p.load > 0.85 && !p.host) run(s, { type: 'product/addServer', productId: p.id }, data);
    botMoney(s, data, p);
    botMarketing(s, data, strategy, p, has('marketing') && (!laterProducts(s, p).length || marketers(s, p)));
  }
  // portfolio: a second product once the company has grown (fast players and the ambitious ones)
  if (!opts.oneProduct && (fastHiring(strategy) || !!opts.ambition) && strategy !== 'platform') botPortfolio(s, data, strategy, opts, p);
  // ecosystem: the platform player's brick (start, plug in, launch, backlog)
  if (strategy === 'platform') platformBotDay(s, data);
  // work: everyone at their craft. Developers on the board (bugs when many), designers on the board, support on the
  // tickets, marketing on the campaigns, sales on the pipeline; the founder on what presses most; a product manager
  // leads the board on autopilot
  // infrastructure: at the hosting offer's limit, the bot moves to its own machines and keeps them up (infraBot.ts);
  // without a system administrator, a developer spends the day on them when work waits
  if (!opts.manualInfra && strategy !== 'solo') botDelegate(s, data, strategy);
  else if (opts.manualInfra && infraManager(s) && s.infra?.delegation?.mode !== 'manual') run(s, { type: 'infra/delegate', mode: 'manual' }, data);
  const infraBusy = p.stage === 'live' && !infraDelegated(s) && infraBotDay(s, data, fastHiring(strategy));
  const hasSysadmin = s.people.some((x) => x.role === 'sysadmin' && x.hiredDay <= s.clock.day);
  let infraDev = infraBusy && !hasSysadmin ? s.people.find((x) => x.role === 'developer' && x.hiredDay <= s.clock.day) : undefined;
  const lead = s.people.find((x) => x.role === 'product');
  const devsOnSupport = strategy === 'devs' && p.stage === 'live' && waitDays(p) >= 5 && (p.ops?.tickets ?? 0) >= 30;
  let supportDev = devsOnSupport ? s.people.find((x) => x.role === 'developer' && x.hiredDay <= s.clock.day) : undefined;
  for (const person of s.people) {
    if (person === lead && person.hiredDay <= s.clock.day) {
      if (p.board?.managerId !== person.id) run(s, { type: 'product/setManager', productId: p.id, personId: person.id }, data);
      if (!p.board?.auto) run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' }, data);
    }
    let task: Task | null;
    const live = p.stage === 'live';
    switch (person.role) {
      case 'founder':
        task = founderTask(s, data, strategy, p, person);
        break;
      case 'product':
        task = { kind: 'pm' };
        break;
      case 'support':
        task = live ? { kind: 'support', productId: p.id } : { kind: 'board', productId: p.id };
        break;
      case 'marketing':
        task = live ? { kind: 'marketing', productId: p.id } : { kind: 'board', productId: p.id };
        break;
      case 'sales':
        task = live ? { kind: 'sales' } : { kind: 'board', productId: p.id };
        break;
      case 'manager':
        task = { kind: 'recruiting' };
        break;
      case 'sysadmin':
        task = { kind: 'infra' };
        break;
      default: {
        const fixer = !auto && p.bugs > 25 && person.role === 'developer';
        task = fixer ? { kind: 'bugs', productId: p.id } : { kind: 'board', productId: p.id };
        if (task.kind === 'board' && !boardTaskFor(s, data, person, p.id)) task = live ? (person.role === 'designer' ? { kind: 'support', productId: p.id } : { kind: 'bugs', productId: p.id }) : null;
        if (person === supportDev) {
          task = { kind: 'support', productId: p.id };
          supportDev = undefined;
        } else if (person === infraDev) {
          task = { kind: 'infra' };
          infraDev = undefined;
        }
      }
    }
    if (strategy === 'platform') task = platformTask(s, data, person, task);
    // in the team of a later product (team/spread): works on it
    const home = person.founder ? undefined : homeProduct(s, person);
    if (home && home !== p && task && 'productId' in task && task.productId === p.id) {
      const onHome = person.task && 'productId' in person.task && person.task.productId === home.id;
      task = onHome ? person.task : { ...task, productId: home.id } as Task;
    }
    if (person.energy < 15) task = { kind: 'rest' };
    if (JSON.stringify(task) !== JSON.stringify(person.task)) run(s, { type: 'team/assign', personId: person.id, task }, data);
  }
  // hiring
  const runway = runwayMonths(s, data);
  const plan = opts.plus ? 2 : HIRE_PLANS[strategy].length + (opts.also?.length ?? 0) + 1;
  // « founder + one role »: hired once the product has an audience (a few thousand users, or 4 months online)
  const audience = p.stage === 'live' && (p.users >= 5000 || s.clock.day - (p.launchDay ?? s.clock.day) >= 120);
  // ambition: the team the next stage asks for (12 at least for the fast hirers)
  const cap = opts.ambition ? ambitionTeam(s, fastHiring(strategy) ? 12 : 2) : 12;
  const maxTeam = opts.plus
    ? audience ? 2 : 1
    : strategy === 'solo' ? 1
    : fastHiring(strategy) ? Math.min(plan, cap)
    : p.stage === 'live' ? Math.min(plan, opts.ambition ? cap : Infinity, Math.max(2, Math.floor(p.monthRevenue / 1500) + 2)) : 1;
  // checked again after each hire (hiring every interviewed candidate of a post at once is not prudent);
  // the prudent player only hires when 9 months of runway remain with the new salary
  const affordable = () => {
    const burn = monthlyCosts(s, data) + HIRE_SALARY - monthlyRevenue(s);
    return burn <= 0 || s.company.cash / burn > 6;
  };
  const wanted = () => s.people.length < maxTeam && (fastHiring(strategy) || !!opts.plus || affordable());
  const role = nextRole(s, strategy, opts);
  if (role && wanted() && !s.jobs.length && !s.candidates.length) {
    const salary = role === 'product' ? PM_SALARY : role === 'manager' ? 3700 : HIRE_SALARY;
    const tech = role === 'developer' || role === 'support' ? 'php4' : null;
    run(s, { type: 'team/postJob', role, seniority: 'confirmed', techId: tech, salaryMax: salary, channel: 'press' }, data);
  }
  for (const c of [...s.candidates]) {
    if (!wanted()) break;
    // only the role the plan asks for now
    if (c.role !== nextRole(s, strategy, opts)) {
      run(s, { type: 'team/reject', candidateId: c.id }, data);
      continue;
    }
    if (!c.interviewed && c.interviewDay === null) run(s, { type: 'team/interview', candidateId: c.id }, data);
    else if (c.interviewed) run(s, { type: 'team/hire', candidateId: c.id, salary: c.ask }, data);
  }
  botOrg(s, data);
  if (s.people.length >= 4 && s.company.office === 'garage' && s.company.cash > 20000) run(s, { type: 'team/moveOffice', officeId: 'small-office' }, data);
  if (s.people.length >= 8 && s.company.office === 'small-office' && s.company.cash > 60000 && plan > 8) run(s, { type: 'team/moveOffice', officeId: 'floor' }, data);
  // money (not while an offer waits for an answer)
  const pendingOffer = s.company.offers.some((o) => o.status === 'pending');
  // the prudent player borrows once the product is live, to afford its first hire
  const careful = strategy === 'prudent' || strategy === 'inventor' || strategy === 'solo' || strategy === 'platform' || !!opts.plus;
  const growthLoan = careful && p.stage === 'live' && s.people.length < maxTeam && !s.company.loans.length;
  if ((runway < 4 || growthLoan) && !s.company.requests.length && !pendingOffer) {
    if (!s.company.loans.length) run(s, { type: 'finance/requestLoan', amount: 40000, months: 48 }, data);
    else run(s, { type: 'finance/requestAngels', amount: 150000, preMoney: 450000 }, data);
  }
  for (const o of s.company.offers) if (o.status === 'pending') run(s, { type: 'finance/acceptOffer', offerId: o.id }, data);
  // last resort before a negative close: the founder's own savings
  if (careful && runwayMonths(s, data) < 1 && s.founder.cash >= 1000) run(s, { type: 'finance/invest', amount: Math.min(s.founder.cash, 10000) }, data);
  if (opts.ambition) ambitionBotDay(s, data, opts.ambition, opts.decisions);
  // big company spending, once a month
  const corporate = opts.corporate ?? opts.ambition ?? (strategy === 'aggressive' ? 'aggressive' : strategy === 'prudent' || strategy === 'inventor' ? 'prudent' : false);
  if (corporate) corporateBotDay(s, data, corporate, opts.decisions);
}

export interface BotReport {
  strategy: Strategy;
  seed: number;
  status: GameState['status'];
  endDay: number;
  launchDay: number | null;
  rows: { year: number; cash: number; users: number; revenue: number; people: number; fortune: number; quality: number; satisfaction: number; awareness: number; contracts: number; roles: string; /** ambition: stage at the end of the year */ stage: string }[];
  /** per closed month: users and revenue (for the role scenarios) */
  months: { month: number; users: number; revenue: number; cash: number; quality: number; satisfaction: number; tickets: number; bugs: number }[];
  /** day the `plus` role arrived */
  hireDay: number | null;
  /** inventions: features invented, and the innovations the player made (or adopted late) */
  inventions: number;
  innovations: string[];
  /** platform strategy: the brick, its launch, clients and contracts at the end, and its revenue over the last month */
  brick?: { launchDay: number | null; clients: number; contracts: number; revenue: number; leads: number; lost: number } | null;
  /** pace (pace.ts): features online built at the normal pace and race cards the bot put at full speed (some go back
   *  to normal once the race is lost), races won and lost */
  paces: { careful: number; fast: number; won: number; lost: number };
  /** the founder's load at the end of each year (0.5 = half of his day) */
  loads: number[];
  /** crises of the game and what they gave */
  crises: CrisisSummary;
  /** infrastructure and portfolio: notices about the servers (by kind), hardware failures, users lost or missed because
   *  of the outages, live products (bricks aside) at the end of each year, months played */
  infra: InfraStats;
  /** ambition: day each stage was reached, decisions taken, objectives done, end of the career */
  ambition: { reached: Partial<Record<string, number>>; decisions: string[]; objectives: number; end: string | null; listed: boolean; rounds: number; countries: number; subsidiaries: number };
  /** money out of the company by ledger line, summed over each year's closed months (one record per year) */
  spend: Record<string, number>[];
}

export interface InfraStats {
  notices: Record<InfraNoticeKind, number>;
  failures: number;
  lost: number;
  months: number;
  products: number[];
}

export type InfraNoticeKind = 'overheat' | 'hot' | 'saturated' | 'failure' | 'power' | 'other';

/** the kind of a notice about the servers, null for the others */
export function infraNoticeKind(n: { text: string; target?: { id?: string | null } }): InfraNoticeKind | null {
  const t = n.text;
  if (t.includes('(surchauffe)')) return 'overheat';
  if (t.includes('trop chaud')) return 'hot';
  if (/saturent|saturés|sont chargés à/.test(t)) return 'saturated';
  if (t.includes('en panne')) return 'failure';
  if (/disjoncteur|Coupure de courant|courant disponible/.test(t)) return 'power';
  if (n.target?.id?.startsWith('infra')) return 'other';
  return null;
}

/** plays `years` years with a strategy and returns one line per year */
export function playBot(strategy: Strategy, seed: number, years = 5, data: GameData = DATA, product: BotProduct = BOT_PRODUCT, opts: BotOptions = {}): BotReport {
  const s = newGame({ ...BOT_SETUP, seed, difficulty: opts.difficulty ?? BOT_SETUP.difficulty }, data);
  if (!opts.decisions) opts = { ...opts, decisions: [] };
  if (opts.noCrises) crisesOf(s).flags.calm = 1e9;
  const rows: BotReport['rows'] = [];
  const months: BotReport['months'] = [];
  let hireDay: number | null = null;
  const paces = { careful: 0, fast: 0, won: 0, lost: 0 };
  const loads: number[] = [];
  const spend: Record<string, number>[] = [];
  let seen = s.notices[0]?.id;
  const infra: InfraStats = { notices: { overheat: 0, hot: 0, saturated: 0, failure: 0, power: 0, other: 0 }, failures: 0, lost: 0, months: 0, products: [] };
  let failuresSeen = 0;
  for (let y = 0; y < years && s.status === 'playing'; y++) {
    const year: Record<string, number> = {};
    spend.push(year);
    for (let d = 0; d < 365 && s.status === 'playing'; d++) {
      botDay(s, strategy, data, product, opts);
      const closed = s.company.months.length;
      simulateDays(s, 1, data);
      // a sale of the company (the bot turns the offers down, but a board may impose one): the bot retires
      if ((s.status as GameState['status']) === 'sold') dispatch(s, { type: 'finance/retire' }, data);
      // races won and lost (notices of the day)
      for (const n of s.notices) {
        if (n.id === seen) break;
        if (n.text.startsWith('Tu sors « ')) paces.won++;
        else if (/ sort « .* » avant toi/.test(n.text)) paces.lost++;
        const kind = infraNoticeKind(n);
        if (kind) infra.notices[kind]++;
      }
      // hardware failures of the running month (the counter starts again each month)
      const f = s.infra?.month?.failures ?? 0;
      infra.failures += f >= failuresSeen ? f - failuresSeen : f;
      failuresSeen = f;
      seen = s.notices[0]?.id;
      if (hireDay === null && opts.plus && s.people.some((x) => x.role === opts.plus && x.hiredDay <= s.clock.day)) hireDay = s.clock.day;
      if (s.company.months.length > closed) {
        const p = s.products[0];
        const m = s.company.months[s.company.months.length - 1];
        for (const [k, v] of Object.entries(m.lines)) if (k !== 'revenue') year[k] = Math.round((year[k] ?? 0) + v);
        months.push({ month: m.month, users: p?.users ?? 0, revenue: Math.round(m.lines.revenue ?? 0), cash: Math.round(s.company.cash), quality: Math.round(p?.quality ?? 0), satisfaction: Math.round(p?.ops?.satisfaction ?? 0), tickets: Math.round(p?.ops?.tickets ?? 0), bugs: Math.round(p?.bugs ?? 0) });
      }
    }
    const users = s.products.reduce((a, p) => a + p.users, 0);
    const last = s.company.months[s.company.months.length - 1];
    const p = s.products[0];
    const roles = s.people.filter((x) => !x.founder).map((x) => x.role.slice(0, 3)).sort().join(',');
    loads.push(Math.round(founderLoad(s).total * 100) / 100);
    infra.products.push(s.products.filter((x) => x.stage === 'live' && !isBrick(x)).length);
    rows.push({ year: 2000 + y, cash: Math.round(s.company.cash), users: Math.round(users), revenue: Math.round(last?.lines.revenue ?? 0), people: s.people.length, fortune: Math.round(fortune(s, data)), quality: Math.round(p?.quality ?? 0), satisfaction: Math.round(p?.ops?.satisfaction ?? 0), awareness: Math.round(p?.ops?.awareness ?? 0), contracts: Math.round(p ? contractRevenue(p, s.clock.day) : 0), roles, stage: ambitionOf(s).stage });
  }
  const all = s.products.flatMap((p) => (p.inventions ?? []).filter((x) => p.features.some((f) => f.id === x.id && f.status === 'live')));
  const innovations = all.filter((x) => x.innovationId).map((x) => `${x.innovationId}${s.lab?.states[x.innovationId!]?.by === 'player' ? ' (inventée)' : ''}`);
  const b = playerBrick(s);
  const brick = b ? { launchDay: b.launchDay, clients: (b.deals ?? []).filter((d) => d.status === 'won').length, contracts: Math.round(contractRevenue(b, s.clock.day)), revenue: Math.round(b.history.at(-1)?.revenue ?? 0), leads: (b.deals ?? []).filter((d) => d.status === 'lead').length, lost: (b.deals ?? []).filter((d) => d.status === 'ended' && d.endDay !== undefined && !d.cutDay).length } : null;
  for (const p of s.products) for (const f of p.features) if (f.status === 'live' && f.mode !== 'fast') paces.careful++;
  paces.fast = rushed.get(s)?.size ?? 0;
  const a = ambitionOf(s);
  const ambition = { reached: { ...a.reached }, decisions: opts.decisions ?? [], objectives: a.past.filter((o) => o.status === 'done').length, end: a.end?.reason ?? null, listed: a.ipo?.status === 'listed', rounds: a.board?.rounds ?? 0, countries: a.markets.length, subsidiaries: a.subsidiaries.length };
  infra.lost = Math.round(s.products.reduce((a, x) => a + (x.ops?.outageLost ?? 0), 0));
  infra.months = s.company.months.length;
  return { strategy, seed, status: s.status, endDay: s.clock.day, launchDay: s.products[0]?.launchDay ?? null, rows, months, hireDay, inventions: all.filter((x) => !x.innovationId).length, innovations, brick: strategy === 'platform' ? brick : undefined, paces, loads, crises: crisisSummary(s), ambition, spend, infra };
}

export const isFounder = (id: string) => id === FOUNDER_ID;
