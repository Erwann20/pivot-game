// The serial entrepreneur: selling the company does not end the game. The founder founds a new company (what is reset,
// what follows him), or retires; the non-compete clause; a track record that pleases the investors; older saves.
import { describe, expect, it } from 'vitest';
import type { AmbitionState } from '../../core/ambitionTypes';
import { makeCtx } from '../../core/ctx';
import type { GameState, Product } from '../../core/types';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays } from '../../game';
import { angelView } from '../finance';
import { ambitionOf, careerSummary, exitsDay, fundsView, NON_COMPETE_DAYS, serialBonus } from '.';
import { wealthOf } from '../wealth';

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'hard' as const,
  investment: 25_000,
  seed: 7,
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
    users: 50_000,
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

/** a scale-up with a product, people, a team, a board, a server room, a crisis, a project and a subsidiary */
function bigCompany(): { s: GameState; a: AmbitionState } {
  const s = newGame(setup);
  simulateDays(s, 3);
  const a = ambitionOf(s);
  a.stage = 'scaleup';
  a.reached.scaleup = s.clock.day;
  const p = addProduct(s);
  s.people.push({ ...s.people[0], id: 'dev1', name: 'Lina Perrin', role: 'developer', founder: false, salary: 3000, task: { kind: 'board', productId: p.id }, desk: -1, teamId: 'team-x' });
  s.org = { heads: { tech: 'dev1' }, decisions: [], marks: {}, teams: [{ id: 'team-x', name: 'Équipe Brocante', lead: 'dev1', productId: p.id }], folders: true };
  s.infra = { sites: [], machines: [], moves: [] } as unknown as GameState['infra'];
  s.crises = { list: [], effects: [], focus: null, fired: {}, flags: {} };
  s.company.office = 'floor';
  s.company.capTable.push({ id: 'fund-x', name: 'Fonds X', kind: 'fund', shares: 250_000 });
  a.board = { seats: 1, confidence: 60, target: null, misses: 0, saleDay: null, frozenUntil: null, stakes: [{ holderId: 'fund-x', name: 'Fonds X', invested: 500_000, preference: 1 }], rounds: 1 };
  a.subsidiaries.push({ competitorId: 'c-sub', boughtDay: s.clock.day, price: 100_000, mode: 'steady', baseMarketing: 1000 });
  a.markets.push({ country: 'be', day: s.clock.day, monthly: 5000, setup: 10_000 });
  a.projects = [{ id: 'pj', defId: 'lab', startDay: s.clock.day, readyDay: s.clock.day + 100, status: 'running', spent: 0, monthly: 10_000, strength: 0, untilDay: null, outcome: [] }];
  s.notices.unshift({ id: 'n-act', day: s.clock.day, hour: 9, text: 'Une offre attend', kind: 'money', read: false, level: 'act' });
  a.buyouts.push({ id: 'bo1', buyer: 'Orbis', buyerId: 'hallberg', price: 20_000_000, day: s.clock.day, expiresDay: s.clock.day + 30, status: 'pending' });
  return { s, a };
}

describe('selling the company', () => {
  it('the founder is paid, the sale is remembered, and the game goes on', () => {
    const { s, a } = bigCompany();
    const cash = s.founder.cash;
    const rep = s.founder.reputation;
    expect(dispatch(s, { type: 'finance/acceptBuyout', offerId: 'bo1' }).ok).toBe(true);
    expect(s.status).toBe('sold');
    expect(a.end).toBeNull();
    // the founder owns 80 %: 16 M€
    expect(s.founder.cash).toBeCloseTo(cash + 16_000_000, -1);
    expect(s.founder.reputation).toBeGreaterThan(rep);
    expect(s.career!.exits).toEqual([expect.objectContaining({ name: 'Kelvia', buyer: 'Orbis', price: 20_000_000, reason: 'sold', typeIds: ['classifieds'] })]);
    expect(s.career!.nonCompete[0]).toMatchObject({ company: 'Kelvia', typeIds: ['classifieds'], untilDay: s.clock.day + NON_COMPETE_DAYS });
    // time stops until the founder chooses; only the founder's own money and the choice are open
    const day = s.clock.day;
    simulateDays(s, 5);
    expect(s.clock.day).toBe(day);
    expect(dispatch(s, { type: 'team/arrangeOrg' }).ok).toBe(false);
  });

  it('a new company starts from scratch; fortune, reputation, way of life, investments and track record follow', () => {
    const { s } = bigCompany();
    const w = wealthOf(s);
    w.home = 'house';
    w.angels.push({ id: 'st1', name: 'Bullely', sector: 'web', invested: 20_000, stake: 0.1, value: 200_000, status: 'alive', quality: 60, day: s.clock.day, nextDay: s.clock.day + 300, rounds: 0 });
    const lifeBefore = JSON.stringify(s.wealth);
    const history = s.history.length;
    expect(dispatch(s, { type: 'finance/acceptBuyout', offerId: 'bo1' }).ok).toBe(true);
    const cash = s.founder.cash;
    const rep = s.founder.reputation;
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Kelvia', investment: 100_000 }).ok).toBe(false); // the buyer's name now
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Nouvelle Vague', investment: 100_000 }).ok).toBe(true);
    expect(s.status).toBe('playing');
    // what is reset
    expect(s.company.name).toBe('Nouvelle Vague');
    expect(s.company.cash).toBe(100_000);
    expect(s.company.office).toBe('garage');
    expect(s.company.capTable).toHaveLength(1);
    expect(s.products).toEqual([]);
    expect(s.people).toHaveLength(1);
    expect(s.people[0].founder).toBe(true);
    expect(s.people[0].teamId).toBeUndefined();
    expect(s.people[0].task).toBeNull();
    expect(s.org).toBeUndefined();
    expect(s.infra).toBeUndefined();
    expect(s.crises).toBeUndefined();
    const a = ambitionOf(s);
    expect(a.stage).toBe('garage');
    expect(a.board).toBeNull();
    expect(a.ipo).toBeNull();
    expect(a.buyouts).toEqual([]);
    expect(a.subsidiaries).toEqual([]);
    expect(a.markets).toEqual([]);
    expect(a.projects).toEqual([]);
    expect(a.end).toBeNull();
    expect(s.notices.some((n) => n.level === 'act')).toBe(false);
    // what follows the founder
    expect(s.founder.cash).toBe(cash - 100_000);
    expect(s.founder.reputation).toBe(rep);
    expect(JSON.stringify(s.wealth)).toBe(lifeBefore);
    expect(s.career!.exits).toHaveLength(1);
    expect(s.history.length).toBe(history);
    // the game runs again, and the summary remembers the company sold
    simulateDays(s, 40);
    expect(s.status).toBe('playing');
    expect(careerSummary(s, DATA).exits.map((x) => x.name)).toEqual(['Kelvia']);
  });

  it('retiring ends the game with the summary', () => {
    const { s, a } = bigCompany();
    expect(dispatch(s, { type: 'finance/retire' }).ok).toBe(false); // nothing sold yet
    dispatch(s, { type: 'finance/acceptBuyout', offerId: 'bo1' });
    expect(dispatch(s, { type: 'finance/retire' }).ok).toBe(true);
    expect(s.status).toBe('over');
    expect(a.end).toMatchObject({ reason: 'sold', buyer: 'Orbis', price: 20_000_000 });
    expect(careerSummary(s, DATA).line).toContain('Orbis');
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Trop tard', investment: 1000 }).ok).toBe(false);
  });

  it('after a sale imposed by the board, a new company is possible too', () => {
    const { s, a } = bigCompany();
    a.buyouts = [];
    a.board!.saleDay = s.clock.day;
    exitsDay(s, makeCtx(s, DATA), a);
    expect(s.status).toBe('sold');
    expect(s.career!.exits[0].reason).toBe('ousted');
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Rebond', investment: 10_000 }).ok).toBe(true);
    expect(s.status).toBe('playing');
  });

  it('non-compete: no product on the markets of the company sold for two years', () => {
    const { s } = bigCompany();
    dispatch(s, { type: 'finance/acceptBuyout', offerId: 'bo1' });
    dispatch(s, { type: 'finance/restart', companyName: 'Rebond', investment: 50_000 });
    const create = (typeId: string) => {
      const type = DATA.productTypes.find((t) => t.id === typeId)!;
      return dispatch(s, { type: 'product/create', name: `P${s.products.length}`, typeId, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: type.revenueModels[0] });
    };
    const r = create('classifieds');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toContain('non-concurrence');
    expect(create('forum').ok).toBe(true);
    s.clock.day += NON_COMPETE_DAYS;
    expect(create('classifieds').ok).toBe(true);
  });

  it('a good exit makes the next pitch easier: angels and funds see the founder better', () => {
    const { s } = bigCompany();
    const angels = angelView(s, DATA);
    const funds = fundsView(s, DATA, ambitionOf(s));
    expect(serialBonus(s)).toBe(0);
    s.career = { exits: [{ name: 'Kelvia', buyer: 'Orbis', price: 20_000_000, proceeds: 16_000_000, day: s.clock.day, reason: 'sold', stage: 'scaleup', typeIds: [] }], nonCompete: [] };
    expect(serialBonus(s)).toBeGreaterThan(0.1);
    expect(angelView(s, DATA).score).toBeGreaterThan(angels.score);
    expect(angelView(s, DATA).fairPreMoney).toBeGreaterThan(angels.fairPreMoney);
    expect(fundsView(s, DATA, ambitionOf(s)).score).toBeGreaterThan(funds.score);
  });
});

describe('older saves', () => {
  it('a save without the career nor the sales of products loads and plays', () => {
    const { s } = bigCompany();
    delete s.career;
    for (const p of s.products) {
      delete p.sale;
      delete p.sold;
    }
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    expect(careerSummary(old, DATA).exits).toEqual([]);
    expect(serialBonus(old)).toBe(0);
    simulateDays(old, 3);
    expect(old.status).toBe('playing');
    const p = old.products[0];
    p.history.push({ month: 1, users: 50_000, revenue: 5000, quality: 60 });
    expect(dispatch(old, { type: 'product/putOnSale', productId: p.id }).ok).toBe(true);
    expect(dispatch(old, { type: 'finance/acceptBuyout', offerId: 'bo1' }).ok).toBe(true);
    expect(old.career!.exits).toHaveLength(1);
  });

  it('an older save already over stays over', () => {
    const s = newGame(setup);
    s.status = 'over';
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    expect(dispatch(old, { type: 'finance/restart', companyName: 'X', investment: 1000 }).ok).toBe(false);
    expect(dispatch(old, { type: 'finance/retire' }).ok).toBe(false);
  });
});
