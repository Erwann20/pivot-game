// A scripted player used to check the balance of the economy: it plays whole games through commands only,
// like the UI would, with a few simple strategies.
import type { Command } from '../core/commands';
import type { GameData, GameState, Skill, Task } from '../core/types';
import { FOUNDER_ID } from '../core/util';
import { DATA } from '../data';
import { dispatch, newGame, simulateDays, type NewGameSetup } from '../game';
import { fortune, monthlyCosts, monthlyRevenue, runwayMonths } from '../systems/finance';
import { countryScale } from '../systems/market';

/** salary the bot expects to pay a new hire (confirmed developer, press ad), € per month */
const HIRE_SALARY = 2700;

export type Strategy = 'passive' | 'prudent' | 'aggressive';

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

/** the next unfinished feature of the first product, or null */
function nextFeatureTask(s: GameState, skill: Skill): Task | null {
  for (const p of s.products) {
    if (p.stage === 'closed') continue;
    for (const f of p.features) {
      if (f.status === 'live') continue;
      const left = (f.total[skill] ?? 0) - (f.done[skill] ?? 0);
      if (left > 0) return { kind: 'feature', productId: p.id, featureId: f.id };
    }
  }
  return null;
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

/** one decision pass, called once per in-game day */
export function botDay(s: GameState, strategy: Strategy, data: GameData = DATA, product: BotProduct = BOT_PRODUCT): void {
  if (strategy === 'passive') return;
  const type = data.productTypes.find((t) => t.id === product.typeId)!;
  if (!s.products.length) {
    run(s, { type: 'product/create', name: 'Troczone', typeId: type.id, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: product.revenueModel }, data);
  }
  const p = s.products[0];
  if (!p) return;
  if (p.stage === 'building' && p.features.filter((f) => type.features.find((d) => d.id === f.id)?.core).every((f) => f.status === 'live')) {
    run(s, { type: 'product/launch', productId: p.id }, data);
  }
  if (p.stage === 'live') {
    // keep a backlog of features
    if (!p.features.some((f) => f.status !== 'live')) {
      const next = type.features.find((f) => !p.features.some((x) => x.id === f.id) && (f.requires ?? []).every((r) => p.features.some((x) => x.id === r && x.status === 'live')));
      if (next) run(s, { type: 'product/addFeature', productId: p.id, featureId: next.id, mode: 'careful' }, data);
    }
    if (p.load > 0.85) run(s, { type: 'product/addServer', productId: p.id }, data);
    const budget = Math.round((strategy === 'aggressive' ? 3000 : 800) * countryScale(s, data).money);
    if (p.marketing !== budget && s.company.cash > budget * 4) run(s, { type: 'product/setMarketing', productId: p.id, budget }, data);
  }
  // work: everyone on features, bugs when there are many (the founder fixes them while there is no developer)
  const hasDeveloper = s.people.some((x) => x.role === 'developer');
  for (const person of s.people) {
    const skill = person.skills.design > person.skills.dev ? 'design' : 'dev';
    const fixer = person.role === 'developer' || (person.founder && !hasDeveloper);
    let task: Task | null = p.bugs > 25 && fixer ? { kind: 'bugs', productId: p.id } : nextFeatureTask(s, skill) ?? nextFeatureTask(s, skill === 'dev' ? 'design' : 'dev') ?? nextFeatureTask(s, 'sales') ?? nextFeatureTask(s, 'management');
    if (!task && p.stage === 'live') task = person.founder ? { kind: 'sales' } : { kind: 'bugs', productId: p.id };
    if (person.energy < 15) task = { kind: 'rest' };
    if (JSON.stringify(task) !== JSON.stringify(person.task)) run(s, { type: 'team/assign', personId: person.id, task }, data);
  }
  // hiring
  const runway = runwayMonths(s, data);
  const maxTeam = strategy === 'aggressive' ? 12 : p.stage === 'live' ? Math.max(2, Math.floor(p.monthRevenue / 1500) + 2) : 1;
  // checked again after each hire (hiring every interviewed candidate of a post at once is not prudent);
  // the prudent player only hires when 9 months of runway remain with the new salary
  const affordable = () => {
    const burn = monthlyCosts(s, data) + HIRE_SALARY - monthlyRevenue(s);
    return burn <= 0 || s.company.cash / burn > 9;
  };
  const wanted = () => s.people.length < maxTeam && (strategy === 'aggressive' || affordable());
  if (wanted() && !s.jobs.length && !s.candidates.length) {
    run(s, { type: 'team/postJob', role: s.people.length % 3 === 2 ? 'designer' : 'developer', seniority: 'confirmed', techId: 'php4', salaryMax: HIRE_SALARY, channel: 'press' }, data);
  }
  for (const c of [...s.candidates]) {
    if (!wanted()) break;
    if (!c.interviewed && c.interviewDay === null) run(s, { type: 'team/interview', candidateId: c.id }, data);
    else if (c.interviewed) run(s, { type: 'team/hire', candidateId: c.id, salary: c.ask }, data);
  }
  if (s.people.length >= 4 && s.company.office === 'garage' && s.company.cash > 20000) run(s, { type: 'team/moveOffice', officeId: 'small-office' }, data);
  // money (not while an offer waits for an answer)
  const pendingOffer = s.company.offers.some((o) => o.status === 'pending');
  // the prudent player borrows once the product is live, to afford its first hire
  const growthLoan = strategy === 'prudent' && p.stage === 'live' && s.people.length < maxTeam && !s.company.loans.length;
  if ((runway < 4 || growthLoan) && !s.company.requests.length && !pendingOffer) {
    if (!s.company.loans.length) run(s, { type: 'finance/requestLoan', amount: 40000, months: 48 }, data);
    else run(s, { type: 'finance/requestAngels', amount: 150000, preMoney: 450000 }, data);
  }
  for (const o of s.company.offers) if (o.status === 'pending') run(s, { type: 'finance/acceptOffer', offerId: o.id }, data);
  // last resort before a negative close: the founder's own savings
  if (strategy === 'prudent' && runwayMonths(s, data) < 1 && s.founder.cash >= 1000) run(s, { type: 'finance/invest', amount: Math.min(s.founder.cash, 10000) }, data);
}

export interface BotReport {
  strategy: Strategy;
  seed: number;
  status: GameState['status'];
  endDay: number;
  launchDay: number | null;
  rows: { year: number; cash: number; users: number; revenue: number; people: number; fortune: number }[];
}

/** plays `years` years with a strategy and returns one line per year */
export function playBot(strategy: Strategy, seed: number, years = 5, data: GameData = DATA, product: BotProduct = BOT_PRODUCT): BotReport {
  const s = newGame({ ...BOT_SETUP, seed }, data);
  const rows: BotReport['rows'] = [];
  for (let y = 0; y < years && s.status === 'playing'; y++) {
    for (let d = 0; d < 365 && s.status === 'playing'; d++) {
      botDay(s, strategy, data, product);
      simulateDays(s, 1, data);
    }
    const users = s.products.reduce((a, p) => a + p.users, 0);
    const last = s.company.months[s.company.months.length - 1];
    rows.push({ year: 2000 + y, cash: Math.round(s.company.cash), users: Math.round(users), revenue: Math.round(last?.lines.revenue ?? 0), people: s.people.length, fortune: Math.round(fortune(s, data)) });
  }
  return { strategy, seed, status: s.status, endDay: s.clock.day, launchDay: s.products[0]?.launchDay ?? null, rows };
}

export const isFounder = (id: string) => id === FOUNDER_ID;
