import { describe, expect, it } from 'vitest';
import type { AmbitionState } from '../../core/ambitionTypes';
import { makeCtx } from '../../core/ctx';
import type { Competitor, GameState, Person, Product } from '../../core/types';
import { FOUNDER_ID } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays } from '../../game';
import { founderShare } from '../finance';
import { totalShares } from '../finance/selectors';
import {
  acquisitionPrice,
  ambitionOf,
  boardMonth,
  companyMetrics,
  exitsDay,
  expansionReach,
  founderProceeds,
  newBoard,
  RAMP_DAYS,
  ranking,
  readAmbition,
  roundNice,
  stockDay,
} from '.';

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
  seed: 11,
};

function addProduct(s: GameState, over: Partial<Product> = {}): Product {
  const p: Product = {
    id: `pr${s.products.length + 1}`,
    name: 'Brocante.fr',
    typeId: 'classifieds',
    stage: 'live',
    createdDay: s.clock.day,
    launchDay: s.clock.day,
    stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' },
    features: [],
    quality: 60,
    bugs: 0,
    debt: 0,
    users: 0,
    revenueModel: 'ads',
    price: 2,
    marketing: 0,
    servers: 0,
    load: 0,
    monthRevenue: 0,
    history: [],
    ...over,
  };
  s.products.push(p);
  return p;
}

/** n people beyond the founder (no desk: the tests do not run the office) */
function addPeople(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    const p: Person = {
      ...s.people[0],
      id: `t${s.people.length}`,
      name: `Collègue ${i}`,
      role: 'developer',
      founder: false,
      salary: 0,
      task: null,
      desk: -1,
      hiredDay: s.clock.day,
    };
    s.people.push(p);
  }
}

/** closed months with these revenues (the last one is the « monthly revenue ») */
function revenues(s: GameState, list: number[]): void {
  s.company.months = list.map((revenue, i) => ({ month: i - list.length, lines: { revenue } }));
}

function addCompetitor(s: GameState, over: Partial<Competitor> = {}): Competitor {
  const c: Competitor = { id: `c${s.competitors.length + 1}`, name: 'Annoncia', typeId: 'classifieds', color: '#2B6', users: 40000, quality: 55, priceLevel: 0.5, marketing: 3000, cash: 50000, techId: 'php4', foundedDay: s.clock.day, alive: true, lastMove: null, ...over };
  s.competitors.push(c);
  return c;
}

function at(s: GameState, stage: AmbitionState['stage']): AmbitionState {
  const a = ambitionOf(s);
  a.stage = stage;
  a.reached[stage] = s.clock.day;
  return a;
}

describe('stages', () => {
  it('starts in the garage and climbs to the startup when the conditions are met', () => {
    const s = newGame(setup);
    expect(ambitionOf(s).stage).toBe('garage');
    addProduct(s, { users: 6000 });
    revenues(s, [4000]);
    simulateDays(s, 1);
    expect(ambitionOf(s).stage).toBe('garage'); // team of 1: three are needed
    addPeople(s, 2);
    simulateDays(s, 1);
    const a = ambitionOf(s);
    expect(a.stage).toBe('startup');
    expect(a.reached.startup).toBeDefined();
    expect(s.log.some((l) => l.text.includes('étape Startup'))).toBe(true);
    // a scale-up asks much more
    expect(companyMetrics(s).team).toBe(3);
    simulateDays(s, 1);
    expect(ambitionOf(s).stage).toBe('startup');
  });

  it('keeps the big offices for the later stages', () => {
    const s = newGame(setup);
    s.company.cash = 10_000_000;
    const r = dispatch(s, { type: 'team/moveOffice', officeId: 'campus' });
    expect(r.ok).toBe(false);
    at(s, 'group');
    expect(dispatch(s, { type: 'team/moveOffice', officeId: 'tower' }).ok).toBe(false);
  });
});

describe('objectives', () => {
  it('offers objectives from the start and rewards the ones reached', () => {
    const s = newGame(setup);
    simulateDays(s, 1);
    const a = ambitionOf(s);
    expect(a.objectives.length).toBeGreaterThanOrEqual(1);
    expect(a.objectives.length).toBeLessThanOrEqual(3);
    expect(a.objectives.some((o) => o.kind === 'launch')).toBe(true);
    const rep = s.founder.reputation;
    addProduct(s, { users: 10 });
    simulateDays(s, 1);
    expect(a.past.some((o) => o.kind === 'launch' && o.status === 'done')).toBe(true);
    expect(s.founder.reputation).toBeGreaterThan(rep);
    expect(a.objectives.length).toBeGreaterThanOrEqual(2);
  });

  it('rounds the targets to readable numbers', () => {
    expect(roundNice(3_100_000)).toBe(4_000_000);
    expect(roundNice(2_400)).toBe(2_500);
    expect(roundNice(110_000)).toBe(120_000);
  });

  it('ranks the founder among the tech fortunes', () => {
    const s = newGame(setup);
    const rows = ranking(s, DATA);
    const me = rows.find((r) => r.player)!;
    expect(me.rank).toBe(rows.length);
    expect(rows[0].fortune).toBeGreaterThan(1e9);
  });
});

describe('venture funds', () => {
  it('a round: request, term sheets, dilution, board seats and a growth target', () => {
    const s = newGame(setup);
    addProduct(s, { users: 300_000 });
    revenues(s, [50_000, 70_000, 100_000]);
    s.founder.reputation = 60;
    expect(dispatch(s, { type: 'finance/requestRound', amount: 1_000_000 }).ok).toBe(false); // the garage does not interest them
    const a = at(s, 'scaleup');
    expect(dispatch(s, { type: 'finance/requestRound', amount: 1_000_000 }).ok).toBe(true);
    a.request!.readyDay = s.clock.day;
    simulateDays(s, 1);
    const sheets = a.sheets.filter((t) => t.status === 'pending');
    expect(sheets.length).toBeGreaterThan(0);
    const t = sheets[0];
    const cash = s.company.cash;
    const share = founderShare(s);
    expect(dispatch(s, { type: 'finance/acceptSheet', sheetId: t.id }).ok).toBe(true);
    expect(s.company.cash).toBeCloseTo(cash + t.amount, 0);
    expect(founderShare(s)).toBeLessThan(share);
    expect(a.board!.seats).toBe(t.seats);
    expect(a.board!.target!.revenue).toBeGreaterThan(100_000);
    expect(a.board!.stakes[0].invested).toBe(t.amount);
  });

  it('a missed target costs shares; the second one with investors in majority means the sale', () => {
    const s = newGame(setup);
    const a = at(s, 'scaleup');
    revenues(s, [10_000]);
    s.company.capTable.push({ id: 'fund-x', name: 'Fonds X', kind: 'fund', shares: 2_000_000 });
    a.board = { ...newBoard(), seats: 2, confidence: 40, stakes: [{ holderId: 'fund-x', name: 'Fonds X', invested: 1_000_000, preference: 1 }], rounds: 1 };
    a.board.target = { revenue: 100_000, from: 10_000, startDay: s.clock.day - 400, deadline: s.clock.day, series: 'A' };
    const ctx = makeCtx(s, DATA);
    const before = s.company.capTable.find((h) => h.id === 'fund-x')!.shares;
    boardMonth(s, ctx, a);
    expect(a.board.misses).toBe(1);
    expect(s.company.capTable.find((h) => h.id === 'fund-x')!.shares).toBeCloseTo(before * 1.12, 0);
    expect(a.board.saleDay).toBeNull();
    expect(a.board.frozenUntil).toBeGreaterThan(s.clock.day);
    // a year later, missed again
    s.clock.day = a.board.target!.deadline;
    boardMonth(s, ctx, a);
    expect(a.board.misses).toBe(2);
    expect(a.board.saleDay).toBe(s.clock.day + 90);
    s.clock.day = a.board.saleDay!;
    exitsDay(s, ctx, a);
    // the board sold the company: the founder may found a new one, or retire
    expect(s.status).toBe('sold');
    expect(s.career!.exits.at(-1)!.reason).toBe('ousted');
    expect(dispatch(s, { type: 'finance/retire' }).ok).toBe(true);
    expect(s.status).toBe('over');
    expect(a.end!.reason).toBe('ousted');
  });
});

describe('stock market and exits', () => {
  it('an IPO: preparation, listing, lock-up, then selling shares', () => {
    const s = newGame(setup);
    s.company.cash = 5_000_000;
    revenues(s, [900_000, 1_000_000]);
    expect(dispatch(s, { type: 'finance/ipo' }).ok).toBe(false); // a garage does not go public
    const a = at(s, 'group');
    expect(dispatch(s, { type: 'finance/ipo' }).ok).toBe(true);
    a.ipo!.day = s.clock.day;
    const shares = totalShares(s);
    stockDay(s, makeCtx(s, DATA), a);
    expect(a.ipo!.status).toBe('listed');
    expect(a.ipo!.raised).toBeGreaterThan(0);
    expect(s.company.current.lines.fees).toBeGreaterThan(0);
    expect(s.company.capTable.find((h) => h.id === 'public')!.shares / totalShares(s)).toBeCloseTo(0.2, 2);
    expect(totalShares(s)).toBeGreaterThan(shares);
    expect(dispatch(s, { type: 'finance/sellShares', fraction: 0.1 }).ok).toBe(false); // lock-up
    a.ipo!.lockupDay = s.clock.day;
    const cash = s.founder.cash;
    const mine = s.company.capTable.find((h) => h.id === FOUNDER_ID)!.shares;
    expect(dispatch(s, { type: 'finance/sellShares', fraction: 0.1 }).ok).toBe(true);
    expect(s.founder.cash).toBeGreaterThan(cash);
    expect(s.company.capTable.find((h) => h.id === FOUNDER_ID)!.shares).toBeCloseTo(mine * 0.9, 0);
  });

  it('liquidation preferences come before the founder', () => {
    const s = newGame(setup);
    const a = ambitionOf(s);
    s.company.capTable.push({ id: 'fund-x', name: 'Fonds X', kind: 'fund', shares: 1_000_000 });
    a.board = { ...newBoard(), stakes: [{ holderId: 'fund-x', name: 'Fonds X', invested: 3_000_000, preference: 1.5 }] };
    // the fund owns half; at 4 M€ it takes its 4.5 M€ preference capped by the price: nothing left
    expect(founderProceeds(s, 4_000_000)).toBe(0);
    // at 20 M€ half of the price is worth more than the preference: shared pro rata
    expect(founderProceeds(s, 20_000_000)).toBeCloseTo(10_000_000, 0);
  });

  it('accepting a buyout pays the founder; retiring then ends the career with a summary', () => {
    const s = newGame(setup);
    const a = at(s, 'startup');
    a.buyouts.push({ id: 'bo1', buyer: 'Orbis', buyerId: 'hallberg', price: 2_000_000, day: s.clock.day, expiresDay: s.clock.day + 30, status: 'pending' });
    const cash = s.founder.cash;
    expect(dispatch(s, { type: 'finance/acceptBuyout', offerId: 'bo1' }).ok).toBe(true);
    // the game goes on: the founder chooses what comes next
    expect(s.status).toBe('sold');
    expect(a.end).toBeNull();
    expect(s.founder.cash).toBe(cash + 2_000_000);
    expect(dispatch(s, { type: 'finance/retire' }).ok).toBe(true);
    expect(s.status).toBe('over');
    expect(a.end!.reason).toBe('sold');
    expect(a.end!.price).toBe(2_000_000);
    expect(a.end!.fortune).toBe(s.founder.cash);
  });
});

describe('group', () => {
  it('buys a competitor as a subsidiary and consolidates its accounts', () => {
    const s = newGame(setup);
    revenues(s, [500_000]);
    s.company.cash = 20_000_000;
    const c = addCompetitor(s, { typeId: 'webzine' });
    expect(dispatch(s, { type: 'finance/acquire', competitorId: c.id, pay: 'cash', mode: 'keep' }).ok).toBe(false); // scale-up first
    const a = at(s, 'scaleup');
    const price = acquisitionPrice(s, DATA, c);
    expect(dispatch(s, { type: 'finance/acquire', competitorId: c.id, pay: 'cash', mode: 'merge' }).ok).toBe(false); // nothing to merge into
    expect(dispatch(s, { type: 'finance/acquire', competitorId: c.id, pay: 'cash', mode: 'keep' }).ok).toBe(true);
    expect(s.company.cash).toBe(20_000_000 - price);
    expect(s.company.current.lines.acquisitions).toBe(price);
    expect(a.subsidiaries).toHaveLength(1);
    simulateDays(s, 2);
    expect(s.company.current.lines.subsidiaries ?? 0).toBeGreaterThan(0);
    expect(a.subsidiaries[0].revenue).toBeGreaterThan(0);
    expect(companyMetrics(s).activities).toBe(1);
  });

  it('merges a competitor into a product of the same market', () => {
    const s = newGame(setup);
    revenues(s, [500_000]);
    s.company.cash = 20_000_000;
    at(s, 'scaleup');
    const p = addProduct(s, { users: 100_000 });
    const c = addCompetitor(s, { users: 40_000 });
    expect(dispatch(s, { type: 'finance/acquire', competitorId: c.id, pay: 'shares', mode: 'merge' }).ok).toBe(true);
    expect(p.users).toBe(100_000 + 26_000);
    expect(c.alive).toBe(false);
    expect(s.company.capTable.some((h) => h.id === `seller-${c.id}`)).toBe(true);
  });

  it('a foreign country costs money and brings reach over six months', () => {
    const s = newGame(setup);
    s.company.cash = 5_000_000;
    expect(dispatch(s, { type: 'finance/openCountry', country: 'be' }).ok).toBe(false);
    const a = at(s, 'scaleup');
    expect(dispatch(s, { type: 'finance/openCountry', country: 'be' }).ok).toBe(true);
    expect(s.company.current.lines.expansion).toBeGreaterThan(0);
    expect(dispatch(s, { type: 'finance/openCountry', country: 'ch' }).ok).toBe(false); // one country for a scale-up
    expect(expansionReach(s, DATA)).toBeCloseTo(0, 3);
    a.markets[0].day -= RAMP_DAYS;
    expect(expansionReach(s, DATA)).toBeGreaterThan(0);
  });

  it('the course is a choice for a year', () => {
    const s = newGame(setup);
    expect(dispatch(s, { type: 'finance/setStrategy', strategy: 'focus' }).ok).toBe(false);
    at(s, 'scaleup');
    expect(dispatch(s, { type: 'finance/setStrategy', strategy: 'focus' }).ok).toBe(true);
    expect(dispatch(s, { type: 'finance/setStrategy', strategy: 'diversify' }).ok).toBe(false);
  });
});

describe('saves and determinism', () => {
  it('an old save without ambition still loads and plays', () => {
    const s = newGame(setup);
    delete s.ambition;
    expect(readAmbition(s).stage).toBe('garage');
    expect(s.ambition).toBeUndefined(); // reading does not write
    simulateDays(s, 3);
    expect(s.ambition!.objectives.length).toBeGreaterThan(0);
  });

  it('same seed, same story', () => {
    const run = () => {
      const s = newGame(setup);
      addProduct(s, { users: 2000 });
      simulateDays(s, 120);
      return JSON.stringify(s.ambition);
    };
    expect(run()).toBe(run());
  });
});
