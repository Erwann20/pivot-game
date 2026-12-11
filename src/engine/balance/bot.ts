// A scripted player used to check the balance of the economy: it plays whole games through commands only,
// like the UI would, with a few simple strategies.
import type { Command } from '../core/commands';
import type { GameData, GameState, Product, Task } from '../core/types';
import { FOUNDER_ID } from '../core/util';
import { DATA } from '../data';
import { dispatch, newGame, simulateDays, type NewGameSetup } from '../game';
import { fortune, monthlyCosts, monthlyRevenue, runwayMonths } from '../systems/finance';
import { countryScale } from '../systems/market';
import { boardCards, boardTaskFor, cardRefusal, innovationsFor, nextReturn, suggestName } from '../systems/products';
import { yearOf } from '../core/util';
import type { InventionAngle } from '../core/types';

/** salary the bot expects to pay a new hire (confirmed developer, press ad), € per month */
const HIRE_SALARY = 2700;
/** salary the aggressive bot offers a product manager (confirmed), € per month */
const PM_SALARY = 3500;

/** inventor: a prudent player who, once the catalogue is built and improved, invents features and researches the innovations
 *  within reach (success chance of 45 % or more) */
export type Strategy = 'passive' | 'prudent' | 'aggressive' | 'inventor';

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

/** the live feature most worth improving (highest total value), or null */
function bestImprovement(s: GameState, data: GameData, productId: string): string | null {
  const p = s.products.find((x) => x.id === productId);
  const type = p && data.productTypes.find((t) => t.id === p.typeId);
  if (!p || !type) return null;
  const value = (id: string) => Object.values(type.features.find((d) => d.id === id)?.value ?? {}).reduce((a, v) => a + v, 0);
  const options = p.features.filter((f) => !cardRefusal(s, data, p, 'improve', f.id)).sort((a, b) => value(b.id) - value(a.id));
  return options[0]?.id ?? null;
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
  const auto = !!p.board?.auto;
  if (p.stage === 'live') {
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
    // polishing (no new feature left): bugs are fixed first, as the team did before the board
    if (!auto && p.bugs >= 5 && !boardCards(p).some((c) => (c.kind === 'feature' && !invented(p, c.featureId)) || c.kind === 'bugs')) {
      const r = run(s, { type: 'product/planCard', productId: p.id, kind: 'bugs' }, data);
      if (r.ok && r.id) run(s, { type: 'product/moveCard', productId: p.id, cardId: r.id, to: 'top' }, data);
    }
    if (p.load > 0.85) run(s, { type: 'product/addServer', productId: p.id }, data);
    const budget = Math.round((strategy === 'aggressive' ? 3000 : 800) * countryScale(s, data).money);
    if (p.marketing !== budget && s.company.cash > budget * 4) run(s, { type: 'product/setMarketing', productId: p.id, budget }, data);
  }
  // work: everyone on the product board (in priority order), developers on the bugs when there are many; the founder
  // prospects when the board has nothing for him; a product manager leads the board on autopilot (aggressive player)
  const lead = s.people.find((x) => x.role === 'product');
  const hasDeveloper = s.people.some((x) => x.role === 'developer');
  for (const person of s.people) {
    if (person === lead && person.hiredDay <= s.clock.day) {
      if (p.board?.managerId !== person.id) run(s, { type: 'product/setManager', productId: p.id, personId: person.id }, data);
      if (!p.board?.auto) run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' }, data);
    }
    // bugs when there are many (the founder fixes them while there is no developer), unless a manager leads the board
    const fixer = !auto && p.bugs > 25 && (person.role === 'developer' || (person.founder && !hasDeveloper));
    let task: Task | null = person.role === 'product' ? { kind: 'pm' } : fixer ? { kind: 'bugs', productId: p.id } : { kind: 'board', productId: p.id };
    // once the new features are built, the founder leaves the improvements to the team and prospects (as before the board)
    // (invented features and research don't keep the founder from prospecting)
    const founderDone = person.founder && p.stage === 'live' && !boardCards(p).some((c) => c.kind === 'feature' && !invented(p, c.featureId));
    if (task.kind === 'board' && (founderDone || !boardTaskFor(s, data, person, p.id))) task = p.stage === 'live' ? (person.founder ? { kind: 'sales' } : { kind: 'bugs', productId: p.id }) : null;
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
    // the aggressive player hires a product manager as fifth person and gives them the board
    const pm = strategy === 'aggressive' && s.people.length === 4 && !s.people.some((x) => x.role === 'product');
    const role = pm ? 'product' : s.people.length % 3 === 2 ? 'designer' : 'developer';
    run(s, { type: 'team/postJob', role, seniority: 'confirmed', techId: pm ? null : 'php4', salaryMax: pm ? PM_SALARY : HIRE_SALARY, channel: 'press' }, data);
  }
  for (const c of [...s.candidates]) {
    if (!wanted()) break;
    // one product manager is enough
    if (c.role === 'product' && s.people.some((x) => x.role === 'product')) {
      run(s, { type: 'team/reject', candidateId: c.id }, data);
      continue;
    }
    if (!c.interviewed && c.interviewDay === null) run(s, { type: 'team/interview', candidateId: c.id }, data);
    else if (c.interviewed) run(s, { type: 'team/hire', candidateId: c.id, salary: c.ask }, data);
  }
  if (s.people.length >= 4 && s.company.office === 'garage' && s.company.cash > 20000) run(s, { type: 'team/moveOffice', officeId: 'small-office' }, data);
  // money (not while an offer waits for an answer)
  const pendingOffer = s.company.offers.some((o) => o.status === 'pending');
  // the prudent player borrows once the product is live, to afford its first hire
  const careful = strategy === 'prudent' || strategy === 'inventor';
  const growthLoan = careful && p.stage === 'live' && s.people.length < maxTeam && !s.company.loans.length;
  if ((runway < 4 || growthLoan) && !s.company.requests.length && !pendingOffer) {
    if (!s.company.loans.length) run(s, { type: 'finance/requestLoan', amount: 40000, months: 48 }, data);
    else run(s, { type: 'finance/requestAngels', amount: 150000, preMoney: 450000 }, data);
  }
  for (const o of s.company.offers) if (o.status === 'pending') run(s, { type: 'finance/acceptOffer', offerId: o.id }, data);
  // last resort before a negative close: the founder's own savings
  if (careful && runwayMonths(s, data) < 1 && s.founder.cash >= 1000) run(s, { type: 'finance/invest', amount: Math.min(s.founder.cash, 10000) }, data);
}

export interface BotReport {
  strategy: Strategy;
  seed: number;
  status: GameState['status'];
  endDay: number;
  launchDay: number | null;
  rows: { year: number; cash: number; users: number; revenue: number; people: number; fortune: number }[];
  /** inventions: features invented, and the innovations the player made (or adopted late) */
  inventions: number;
  innovations: string[];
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
  const all = s.products.flatMap((p) => (p.inventions ?? []).filter((x) => p.features.some((f) => f.id === x.id && f.status === 'live')));
  const innovations = all.filter((x) => x.innovationId).map((x) => `${x.innovationId}${s.lab?.states[x.innovationId!]?.by === 'player' ? ' (inventée)' : ''}`);
  return { strategy, seed, status: s.status, endDay: s.clock.day, launchDay: s.products[0]?.launchDay ?? null, rows, inventions: all.filter((x) => !x.innovationId).length, innovations };
}

export const isFounder = (id: string) => id === FOUNDER_ID;
