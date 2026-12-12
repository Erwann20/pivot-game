// Big company spending (projects.ts), money to the shareholders and placed (payouts.ts), the pressure of the end of the
// game (pressure.ts), the crises scaled by the stage (crises/rules.ts, size.ts) and the corporate tax (finance/close.ts).
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product } from '../../core/types';
import { dateToDay, FOUNDER_ID } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays } from '../../game';
import { founderShare, valuation } from '../finance';
import { payCorporateTax, taxOn, taxableYears } from '../finance/close';
import { crisisPace } from '../crises';
import { sizeWeight } from '../crises/index';
import { researchWork } from '../products/innovations';
import {
  acquisitionRefusal,
  ambitionOf,
  antitrustRisk,
  followsShift,
  integrationOdds,
  marketDecline,
  placedCash,
  pressureDay,
  projectDef,
  projectRefusal,
  readAmbition,
  researchWorkMul,
  SHIFTS,
  WITHDRAW_DAYS,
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
  seed: 21,
};

function addProduct(s: GameState, over: Partial<Product> = {}): Product {
  const p: Product = {
    id: `pr${s.products.length + 1}`,
    name: 'Brocante.fr',
    typeId: 'classifieds',
    stage: 'live',
    createdDay: s.clock.day - 900,
    launchDay: s.clock.day - 800,
    stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' },
    features: [{ id: 'listings', status: 'live', mode: 'careful', total: { dev: 10 }, done: { dev: 10 }, level: 2 }],
    quality: 70,
    bugs: 0,
    debt: 0,
    users: 2_000_000,
    revenueModel: 'ads',
    price: 2,
    marketing: 0,
    servers: 0,
    load: 0.5,
    monthRevenue: 600_000,
    history: [],
    ops: { tickets: 0, incidents: [], satisfaction: 70, awareness: 40, ticketsIn: 0, bugsIn: 0, incidentsRecent: 0 },
    ...over,
  };
  s.products.push(p);
  return p;
}

function addPeople(s: GameState, n: number): void {
  for (let i = 0; i < n; i++) {
    const p: Person = { ...s.people[0], id: `t${s.people.length}`, name: `Collègue ${i}`, role: 'developer', founder: false, salary: 3000, task: null, desk: -1, morale: 70, hiredDay: s.clock.day - 300 };
    s.people.push(p);
  }
}

/** a group in 2006 with 2 million users, 600 000 € a month and 20 M€ in cash */
function group(day = dateToDay(2006, 3, 6)): GameState {
  const s = newGame(setup);
  s.clock.day = day;
  s.company.cash = 20_000_000;
  s.company.months = Array.from({ length: 12 }, (_, i) => ({ month: 60 + i, lines: { revenue: 600_000, salaries: 150_000 } }));
  addPeople(s, 40);
  addProduct(s);
  s.competitors.push({ id: 'c1', name: 'Bazardo', typeId: 'classifieds', color: '#333', users: 400_000, quality: 60, priceLevel: 0.5, marketing: 20_000, cash: 2_000_000, techId: 'php4', foundedDay: 0, alive: true, lastMove: null });
  const a = ambitionOf(s);
  a.stage = 'group';
  a.reached = { garage: 0, startup: 1, scaleup: 2, group: 3 };
  a.exposure = 1.2;
  s.crises = { list: [], effects: [], focus: null, fired: {}, flags: { calm: 1e9 } };
  return s;
}

describe('big company spending', () => {
  it('older saves load without the new fields', () => {
    const s = group();
    const a = s.ambition!;
    delete a.projects;
    delete a.treasury;
    delete a.payouts;
    delete a.endgame;
    delete a.integrations;
    expect(readAmbition(s).projects).toEqual([]);
    simulateDays(s, 40);
    const b = ambitionOf(s);
    expect(b.projects).toEqual([]);
    expect(b.treasury?.placed).toBe(0);
  });

  it('a project opens at its stage, costs its price and gives a result drawn when delivered', () => {
    const s = group();
    const a = ambitionOf(s);
    a.stage = 'startup';
    expect(projectRefusal(s, DATA, a, projectDef('lab'))).toMatch(/Scale-up/);
    a.stage = 'group';
    const before = s.company.cash;
    const r = dispatch(s, { type: 'finance/startProject', projectId: 'lab' });
    expect(r.ok).toBe(true);
    const run = a.projects![0];
    expect(s.company.cash).toBeLessThan(before);
    expect(s.company.current.lines.projects).toBeGreaterThan(0);
    expect(run.status).toBe('running');
    // a second lab cannot start while the first runs
    expect(dispatch(s, { type: 'finance/startProject', projectId: 'lab' }).ok).toBe(false);
    simulateDays(s, projectDef('lab')!.days + 2);
    expect(run.status).toBe('done');
    expect(run.strength).toBeGreaterThan(0);
    // the lab shortens the research projects
    expect(researchWorkMul(s)).toBeLessThan(1);
    const def = DATA.innovations?.[0];
    if (def) {
      const withLab = researchWork(s, DATA, def);
      run.status = 'stopped';
      const without = researchWork(s, DATA, def);
      expect((withLab.dev ?? 0)).toBeLessThan(without.dev ?? 0);
    }
  });

  it('refuses a project the cash cannot pay', () => {
    const s = group();
    s.company.cash = 100_000;
    const r = dispatch(s, { type: 'finance/startProject', projectId: 'hq' });
    expect(r.ok).toBe(false);
  });

  it('a television campaign brings users while it runs', () => {
    const base = group();
    const s = structuredClone(base);
    const p = s.products[0];
    expect(dispatch(s, { type: 'finance/startProject', projectId: 'brand-tv' }).ok).toBe(true);
    simulateDays(s, 60);
    const calm = structuredClone(base);
    simulateDays(calm, 60);
    expect(s.products[0].users).toBeGreaterThan(calm.products[0].users);
    expect(p.ops!.awareness).toBeGreaterThanOrEqual(calm.products[0].ops!.awareness);
  });

  it('a failed bet costs less the next time; a won bet makes every product follow its shift', () => {
    const s = group(dateToDay(2004, 8, 2));
    const a = ambitionOf(s);
    const def = projectDef('bet-web2')!;
    const cost = def.cost(s, DATA);
    a.projects = [{ id: 'x', defId: 'bet-web2', startDay: s.clock.day - 200, readyDay: s.clock.day - 20, status: 'failed', spent: cost, monthly: 0, strength: 0, untilDay: s.clock.day - 20, outcome: [] }];
    expect(def.cost(s, DATA)).toBeLessThan(cost);
    const shift = SHIFTS.find((x) => x.id === 'web2')!;
    expect(followsShift(s, shift, s.products[0])).toBe(false);
    a.projects[0].status = 'done';
    expect(followsShift(s, shift, s.products[0])).toBe(true);
  });
});

describe('money to the shareholders, money placed', () => {
  it('a dividend reaches the founder after tax and leaves the company', () => {
    const s = group();
    const cash = s.company.cash;
    const mine = s.founder.cash;
    expect(dispatch(s, { type: 'finance/payout', kind: 'dividend', amount: 1_000_000 }).ok).toBe(true);
    expect(s.company.cash).toBe(cash - 1_000_000);
    expect(s.founder.cash - mine).toBe(Math.round(1_000_000 * founderShare(s) * 0.7));
    // twice in a row: refused
    expect(dispatch(s, { type: 'finance/payout', kind: 'dividend', amount: 1_000_000 }).ok).toBe(false);
    // never below the cushion
    expect(dispatch(s, { type: 'finance/payout', kind: 'buyback', amount: s.company.cash }).ok).toBe(false);
  });

  it('a buyback raises the founder’s share', () => {
    const s = group();
    s.company.capTable.push({ id: 'fund-x', name: 'Fonds X', kind: 'fund', shares: 500_000 });
    const before = founderShare(s);
    expect(dispatch(s, { type: 'finance/payout', kind: 'buyback', amount: 2_000_000 }).ok).toBe(true);
    expect(founderShare(s)).toBeGreaterThan(before);
    expect(s.company.current.lines.buyback).toBeGreaterThan(0);
  });

  it('placed money earns interest, still counts in the value, and comes back after a notice', () => {
    const s = group();
    const value = valuation(s, DATA);
    expect(dispatch(s, { type: 'finance/placeCash', amount: 10_000_000 }).ok).toBe(true);
    expect(s.company.cash).toBe(10_000_000);
    expect(placedCash(s)).toBe(10_000_000);
    expect(valuation(s, DATA)).toBeCloseTo(value, -3);
    simulateDays(s, 40);
    expect(ambitionOf(s).treasury!.earned).toBeGreaterThan(0);
    expect(dispatch(s, { type: 'finance/withdrawCash', amount: 4_000_000 }).ok).toBe(true);
    const cash = s.company.cash;
    simulateDays(s, WITHDRAW_DAYS + 1);
    expect(s.company.cash).toBeGreaterThan(cash + 3_000_000);
  });
});

describe('the pressure of the end of the game', () => {
  it('a product that does not follow a shift loses users, one that follows keeps them', () => {
    const s = group(dateToDay(2006, 9, 4));
    const old = s.products[0];
    const modern = addProduct(s, { name: 'Partage.fr', users: 1_000_000, features: [{ id: 'x-share', status: 'live', mode: 'careful', total: { dev: 1 }, done: { dev: 1 }, level: 1 }] });
    const before = { old: old.users, modern: modern.users };
    // only the shift's own losses: the rest of the game is not simulated here
    for (let i = 0; i < 30; i++) {
      s.clock.day++;
      pressureDay(s, makeCtx(s, DATA), ambitionOf(s));
    }
    expect(old.users).toBeLessThan(before.old);
    expect(modern.users).toBe(before.modern);
  });

  it('a saturated market declines a year later', () => {
    const s = group();
    const a = ambitionOf(s);
    expect(marketDecline(a, 'classifieds', s.clock.day)).toBe(0);
    a.endgame!.mature.classifieds = s.clock.day - 400;
    expect(marketDecline(a, 'classifieds', s.clock.day)).toBeGreaterThan(0);
  });

  it('a dominant company is watched by the regulators, and an antitrust decision freezes its acquisitions', () => {
    const s = group();
    expect(antitrustRisk(s)?.share).toBeGreaterThan(0.45);
    const a = ambitionOf(s);
    a.endgame!.antitrustUntil = s.clock.day + 100;
    expect(acquisitionRefusal(s, DATA, a, s.competitors[0], 'cash', 'keep')).toMatch(/concurrence/);
  });

  it('a big acquisition may go wrong', () => {
    const s = group();
    s.competitors[0].users = 3_000_000;
    const odds = integrationOdds(s, DATA, ambitionOf(s), s.competitors[0]);
    expect(odds.big).toBe(true);
    expect(odds.failed).toBeGreaterThan(0);
  });
});

describe('crises by size', () => {
  it('a small company keeps its pace of crises, a group gets more and heavier ones', () => {
    const s = group();
    const a = ambitionOf(s);
    a.exposure = 0.8;
    const small = crisisPace(s);
    a.exposure = 1.45;
    const big = crisisPace(s);
    expect(big.gap).toBeLessThan(small.gap);
    expect(big.chance).toBeGreaterThan(small.chance);
    expect(sizeWeight(s, 'antitrust')).toBeGreaterThan(sizeWeight(s, 'trend'));
    // lobbying halves the regulators' weight
    const w = sizeWeight(s, 'privacy');
    a.projects = [{ id: 'l', defId: 'lobby', startDay: s.clock.day - 40, readyDay: s.clock.day - 10, status: 'done', spent: 0, monthly: 200_000, strength: 1, untilDay: s.clock.day + 600, outcome: [] }];
    expect(sizeWeight(s, 'privacy')).toBeCloseTo(w / 2);
  });
});

describe('corporate tax', () => {
  it('taxes last year’s profit after the past losses, on the 1st of May', () => {
    expect(taxOn(38_120, 2005)).toBe(Math.round(38_120 * 0.15));
    expect(taxOn(1_038_120, 2005)).toBe(Math.round(38_120 * 0.15 + 1_000_000 * 0.333));
    const s = newGame(setup);
    // 2001: a loss of 100 000 €, 2002: a profit of 300 000 €
    s.company.months = [{ month: 17, lines: { revenue: 0, salaries: 100_000 } }, { month: 29, lines: { revenue: 300_000 } }, { month: 36, lines: {} }, { month: 37, lines: {} }, { month: 38, lines: {} }];
    s.company.current = { month: 39, lines: {} };
    s.company.cash = 1_000_000;
    expect(taxableYears(s).find((x) => x.year === 2002)?.taxable).toBe(200_000);
    payCorporateTax(s, makeCtx(s, DATA));
    expect(s.company.current.lines.tax).toBe(taxOn(200_000, 2002));
    expect(s.company.capTable.some((h) => h.id === FOUNDER_ID)).toBe(true);
  });

  it('leaves the early game untaxed', () => {
    const s = newGame(setup);
    s.company.months = [{ month: 17, lines: { revenue: 300_000 } }, { month: 24, lines: {} }, { month: 25, lines: {} }, { month: 26, lines: {} }];
    s.company.current = { month: 27, lines: {} };
    s.company.cash = 1_000_000;
    payCorporateTax(s, makeCtx(s, DATA));
    expect(s.company.current.lines.tax ?? 0).toBe(0);
  });
});
