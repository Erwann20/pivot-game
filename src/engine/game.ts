// The engine entry points: create a game, advance it hour by hour, apply the player's commands.
// Everything here mutates the GameState in place; the UI store (src/game) handles re-rendering and saving.
import type { Command, CommandResult, FinanceCommand, WorldCommand } from './core/commands';
import { fail } from './core/commands';
import { makeCtx, type System } from './core/ctx';
import type { Difficulty, GameData, GameState, Id, Look, SkillMap } from './core/types';
import { dateToDay, FOUNDER_ID, isFirstOfMonth, monthIndex } from './core/util';
import { DATA } from './data';
import { financeSystem, handleFinanceCommand } from './systems/finance';
import { marketSystem } from './systems/market';
import { platformsSystem } from './systems/platforms';
import { handleProductCommand, productsSystem } from './systems/products';
import { handleTeamCommand, teamSystem } from './systems/team';
import { handleWorldCommand, worldSystem } from './systems/world';
import { handleInfraCommand, infraSystem } from './systems/infra';
import { crisesSystem, handleCrisisCommand, isCrisisCommand } from './systems/crises';
import { ambitionGate, ambitionSystem, handleAmbitionCommand, isAmbitionCommand } from './systems/ambition';
import { messagesSystem } from './systems/messages';
import { handleWealthCommand, isWealthCommand, wealthSystem } from './systems/wealth';
import { handleIdentityCommand, identitySystem, isIdentityCommand } from './systems/identity';

/** hour and day order: work first, then what it produces, then the market, money and the world */
const SYSTEMS: System[] = [teamSystem, infraSystem, productsSystem, platformsSystem, marketSystem, financeSystem, worldSystem, crisesSystem, ambitionSystem, wealthSystem, identitySystem, messagesSystem];
/** month order: finance first, it books the recurring costs and closes the previous month; the messages last, they sum
 *  up the month that closed */
const MONTH_ORDER: System[] = [financeSystem, teamSystem, infraSystem, productsSystem, platformsSystem, marketSystem, worldSystem, ambitionSystem, wealthSystem, identitySystem, messagesSystem];

export const START_DAY = dateToDay(2000, 1, 3); // Monday 3 January 2000

export interface NewGameSetup {
  founderName: string;
  companyName: string;
  look: Look;
  /** points per skill, 0..10 each (the start screen distributes 15 points) */
  skills: SkillMap;
  country: Id;
  region: Id;
  difficulty: Difficulty;
  /** personal money put into the company at the start, € (at most the country's savings) */
  investment: number;
  seed?: number;
}

export function newGame(setup: NewGameSetup, data: GameData = DATA): GameState {
  const country = data.countries.find((c) => c.id === setup.country) ?? data.countries[0];
  const investment = Math.max(0, Math.min(setup.investment, country.savings));
  const seed = setup.seed ?? Math.floor(Math.random() * 2 ** 31);
  const day = START_DAY;
  const s: GameState = {
    version: 1,
    seed,
    rng: seed,
    seq: 0,
    difficulty: setup.difficulty,
    country: country.id,
    region: setup.region,
    clock: { day, hour: 8 },
    status: 'playing',
    founder: { personId: FOUNDER_ID, name: setup.founderName, cash: country.savings - investment, reputation: 30, bankruptcies: 0 },
    company: {
      name: setup.companyName,
      foundedDay: day,
      cash: 0,
      office: 'garage',
      capTable: [{ id: FOUNDER_ID, name: setup.founderName, kind: 'founder', shares: 1_000_000 }],
      loans: [],
      offers: [],
      requests: [],
      months: [],
      current: { month: monthIndex(day), lines: {} },
      lastPostMoney: null,
      negativeMonths: 0,
    },
    people: [
      {
        id: FOUNDER_ID,
        name: setup.founderName,
        role: 'founder',
        seniority: 'confirmed',
        founder: true,
        look: setup.look,
        skills: { ...setup.skills },
        tech: {},
        traits: [],
        salary: 0,
        energy: 100,
        morale: 85,
        task: null,
        desk: 0,
        hiredDay: day,
      },
    ],
    candidates: [],
    jobs: [],
    products: [],
    competitors: [],
    techs: {},
    news: [],
    notices: [],
    log: [],
    event: null,
    fired: {},
    history: [],
    settings: { autoPause: true },
  };
  const ctx = makeCtx(s, data);
  ctx.book('equity', investment);
  ctx.log(`Création de ${setup.companyName} avec ${Math.round(investment)} € d’apport`, 'milestone');
  for (const sys of SYSTEMS) sys.start?.(s, ctx);
  return s;
}

/** advances the game by one hour (8 h -> 20 h, then the next day at 8 h). Does nothing while a decision is open. */
export function step(s: GameState, data: GameData = DATA): void {
  if (s.status !== 'playing' || s.event) return;
  const ctx = makeCtx(s, data);
  for (const sys of SYSTEMS) sys.hour?.(s, ctx);
  s.clock.hour++;
  if (s.clock.hour < 20) return;
  for (const sys of SYSTEMS) sys.day?.(s, ctx);
  s.clock.day++;
  s.clock.hour = 8;
  if (isFirstOfMonth(s.clock.day)) for (const sys of MONTH_ORDER) sys.month?.(s, ctx);
}

/** runs whole days without pausing for decisions (they are resolved with their first choice). For tests and balancing. */
export function simulateDays(s: GameState, days: number, data: GameData = DATA, onDay?: (s: GameState) => void): void {
  const end = s.clock.day + days;
  while (s.clock.day < end && s.status === 'playing') {
    if (s.event) dispatch(s, { type: 'world/choose', eventId: s.event.id, choiceId: s.event.choices[0].id }, data);
    const d = s.clock.day;
    step(s, data);
    if (s.clock.day !== d) onDay?.(s);
  }
}

export function dispatch(s: GameState, cmd: Command, data: GameData = DATA): CommandResult {
  const ctx = makeCtx(s, data);
  const family = cmd.type.split('/')[0];
  // after a bankruptcy (normal difficulty) or the sale of the company the personal money is still the founder's:
  // investments, way of life, gifts; after a sale he founds a new company or retires
  const between = s.status === 'bankrupt' || s.status === 'sold';
  const allowed = family === 'world' || cmd.type === 'finance/restart' || (between && family === 'wealth') || (s.status === 'sold' && cmd.type === 'finance/retire');
  if (s.status !== 'playing' && !allowed) return fail('La partie est arrêtée.');
  // ambition system: what the company's stage does not allow yet (offices)
  const gate = ambitionGate(s, data, cmd);
  if (gate) return gate;
  switch (family) {
    case 'team':
      return handleTeamCommand(s, ctx, cmd as Extract<Command, { type: `team/${string}` }>);
    case 'product':
      return handleProductCommand(s, ctx, cmd as Extract<Command, { type: `product/${string}` }>);
    case 'finance':
      if (isAmbitionCommand(cmd)) return handleAmbitionCommand(s, ctx, cmd);
      return handleFinanceCommand(s, ctx, cmd as FinanceCommand);
    case 'world':
      // crises (systems/crises) share the world's prefix
      if (isCrisisCommand(cmd)) return handleCrisisCommand(s, ctx, cmd);
      return handleWorldCommand(s, ctx, cmd as WorldCommand);
    case 'infra':
      return handleInfraCommand(s, ctx, cmd as Extract<Command, { type: `infra/${string}` }>);
    case 'wealth':
      if (isWealthCommand(cmd)) return handleWealthCommand(s, ctx, cmd);
      break;
    case 'brand':
    case 'decor':
      if (isIdentityCommand(cmd)) return handleIdentityCommand(s, ctx, cmd);
      break;
  }
  return fail('Commande inconnue.');
}
