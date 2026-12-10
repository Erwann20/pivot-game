import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { FundingRequest, GameState, Person, Product } from '../../core/types';
import { dateToDay, FOUNDER_ID } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays, step } from '../../game';
import { freeDesks } from '../team';
import { answerAngels, angelView, loanMonthly } from './funding';
import { founderShare, fortune, monthlyCosts, runwayMonths, valuation } from '.';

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
    id: 'pr1',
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

function addPerson(s: GameState, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `t${s.people.length}`,
    name: 'Karim Benali',
    role: 'developer',
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 6, design: 1, sales: 1, management: 1 },
    tech: { php4: 6 },
    traits: [],
    salary: 2500,
    energy: 100,
    morale: 70,
    task: null,
    desk: freeDesks(s, DATA)[0],
    hiredDay: s.clock.day,
    ...over,
  };
  s.people.push(p);
  return p;
}

describe('month close', () => {
  it('books salaries pro rata, rent, servers, marketing, and closes the month', () => {
    const s = newGame(setup);
    dispatch(s, { type: 'finance/setFounderSalary', amount: 1000 });
    addPerson(s, { salary: 3100, hiredDay: dateToDay(2000, 1, 17) });
    addProduct(s, { servers: 2, marketing: 500, stage: 'live', launchDay: s.clock.day }); // marketing is only billed for live products
    simulateDays(s, 29); // Monday 3 January -> Tuesday 1 February
    const jan = s.company.months[0];
    expect(jan.month).toBe(0);
    expect(jan.lines.salaries).toBe(1500 + Math.round((1000 * 29) / 31));
    expect(jan.lines.rent).toBe(450);
    expect(jan.lines.servers).toBe(300);
    expect(jan.lines.marketing).toBe(500);
    expect(s.founder.cash).toBe(15000 + Math.round((1000 * 29) / 31));
    expect(s.company.cash).toBeCloseTo(25000 - (1500 + 935 + 450 + 300 + 500) + (jan.lines.revenue ?? 0), 6); // a live product also earns a little
    expect(s.company.current).toEqual({ month: 1, lines: {} });
    expect(s.history).toHaveLength(1);
    expect(s.history[0]).toMatchObject({ month: 0, cash: s.company.cash, headcount: 2, costs: 1500 + 935 + 450 + 300 + 500 });
    // February: full month for everyone
    simulateDays(s, 29);
    expect(s.company.months[1].lines.salaries).toBe(4100);
  });

  it('applies the region cost index to the rent', () => {
    const s = newGame({ ...setup, region: 'idf' });
    simulateDays(s, 29);
    expect(s.company.months[0].lines.rent).toBe(Math.round(450 * 1.25));
  });

  it('gives costs, runway, valuation and fortune', () => {
    const s = newGame(setup);
    expect(fortune(s, DATA)).toBe(40000);
    expect(valuation(s, DATA)).toBe(25000);
    expect(runwayMonths(s, DATA)).toBeCloseTo(25000 / 450, 5);
    dispatch(s, { type: 'finance/setFounderSalary', amount: 2000 });
    addPerson(s);
    expect(monthlyCosts(s, DATA)).toBe(450 + 2000 + 2500);
    expect(runwayMonths(s, DATA)).toBeCloseTo(25000 / 4950, 5);
    // revenue above the costs: infinite runway, and a revenue multiple in the valuation
    s.company.months.push({ month: 0, lines: { revenue: 6000 } });
    expect(runwayMonths(s, DATA)).toBe(Infinity);
    expect(valuation(s, DATA)).toBeGreaterThan(25000 + 6000 * 12);
    // never below the cash
    s.company.months.push({ month: 1, lines: { revenue: 0 } });
    s.company.cash = 80000;
    expect(valuation(s, DATA)).toBe(80000);
  });
});

describe('funding', () => {
  it('personal investment moves money into the company', () => {
    const s = newGame(setup);
    expect(dispatch(s, { type: 'finance/invest', amount: 20000 }).ok).toBe(false);
    expect(dispatch(s, { type: 'finance/invest', amount: 10000 }).ok).toBe(true);
    expect(s.founder.cash).toBe(5000);
    expect(s.company.cash).toBe(35000);
    expect(s.company.current.lines.equity).toBe(35000);
  });

  it('bank loan: request, answer after a few days, money in, monthly payments, early repayment', () => {
    const s = newGame(setup);
    expect(dispatch(s, { type: 'finance/requestLoan', amount: 200000, months: 48 }).ok).toBe(false);
    expect(dispatch(s, { type: 'finance/requestLoan', amount: 20000, months: 12 }).ok).toBe(false);
    expect(dispatch(s, { type: 'finance/requestLoan', amount: 20000, months: 48 }).ok).toBe(true);
    expect(dispatch(s, { type: 'finance/requestLoan', amount: 10000, months: 48 }).ok).toBe(false);
    simulateDays(s, 2);
    expect(s.company.offers).toHaveLength(0);
    simulateDays(s, 8);
    const offer = s.company.offers[0];
    expect(offer).toMatchObject({ kind: 'loan', amount: 20000, months: 48, status: 'pending' });
    expect(offer.rate!).toBeGreaterThanOrEqual(0.06);
    expect(offer.rate!).toBeLessThanOrEqual(0.08);
    expect(offer.conditions.join(' ')).toContain('Caution personnelle');
    expect(s.notices.some((n) => n.target?.id === `offer:${offer.id}`)).toBe(true);
    const cash = s.company.cash;
    expect(dispatch(s, { type: 'finance/acceptOffer', offerId: offer.id }).ok).toBe(true);
    expect(s.company.cash).toBe(cash + 20000);
    expect(s.company.current.lines.loanIn).toBe(20000);
    const loan = s.company.loans[0];
    expect(loan.monthly).toBeCloseTo(loanMonthly(20000, offer.rate!, 48), 1);
    expect(dispatch(s, { type: 'finance/acceptOffer', offerId: offer.id }).ok).toBe(false);
    // next close: interest + principal = the monthly payment
    simulateDays(s, 30);
    const m = s.company.months[s.company.months.length - 1];
    expect(m.lines.interest! + m.lines.loanRepay!).toBeCloseTo(loan.monthly, 1);
    expect(m.lines.interest).toBeCloseTo(20000 * (offer.rate! / 12), 1);
    expect(loan.remaining).toBeCloseTo(20000 - m.lines.loanRepay!, 2);
    // early repayment with a 1 % fee
    const before = s.company.cash;
    const remaining = loan.remaining;
    expect(dispatch(s, { type: 'finance/repayLoan', loanId: loan.id }).ok).toBe(true);
    expect(s.company.cash).toBeCloseTo(before - remaining - Math.round(remaining * 0.01), 2);
    expect(s.company.loans).toHaveLength(0);
  });

  it('the bank refuses a company in the red, and offers expire', () => {
    const s = newGame(setup);
    dispatch(s, { type: 'finance/requestLoan', amount: 20000, months: 36 });
    s.company.cash = -2000;
    simulateDays(s, 10);
    expect(s.company.offers).toHaveLength(0);
    expect(s.notices.some((n) => n.text.startsWith('Refus de Banque du Confluent'))).toBe(true);
    s.company.cash = 10000;
    dispatch(s, { type: 'finance/requestLoan', amount: 20000, months: 36 });
    simulateDays(s, 10);
    expect(s.company.offers[0].status).toBe('pending');
    simulateDays(s, 16);
    expect(s.company.offers[0].status).toBe('expired');
  });

  it('angels answer in 3 to 6 weeks and turn down a company without a product', () => {
    const s = newGame(setup);
    expect(dispatch(s, { type: 'finance/requestAngels', amount: 100000, preMoney: 400000 }).ok).toBe(true);
    const req = s.company.requests[0];
    expect(req.readyDay - req.startedDay).toBeGreaterThanOrEqual(21);
    expect(req.readyDay - req.startedDay).toBeLessThanOrEqual(42);
    simulateDays(s, 43);
    expect(s.company.requests).toHaveLength(0);
    expect(s.company.offers).toHaveLength(0);
    const n = s.notices.find((x) => x.text.startsWith('Refus de Rhône Angels'));
    expect(n?.text).toContain('produit en ligne');
  });

  it('angels invest in traction: offer, dilution, cap table, post-money', () => {
    const s = newGame(setup);
    s.clock.day = dateToDay(2000, 10, 2);
    s.company.current.month = 9;
    addProduct(s, { users: 25000, history: [{ month: 6, users: 9000, revenue: 1500, quality: 60 }] });
    s.company.months.push({ month: 8, lines: { revenue: 4500 } });
    const ctx = makeCtx(s, DATA);
    const view = angelView(s, DATA);
    expect(view.score).toBeGreaterThan(0.35);
    const req: FundingRequest = { id: 'r1', kind: 'angel', amount: 150000, preMoney: 450000, startedDay: s.clock.day - 30, readyDay: s.clock.day };
    answerAngels(s, ctx, req);
    const offer = s.company.offers[0];
    expect(offer.kind).toBe('angel');
    expect(offer.amount).toBeGreaterThanOrEqual(30000);
    expect(offer.amount).toBeLessThanOrEqual(150000);
    const stake = offer.amount / (offer.preMoney! + offer.amount);
    expect(stake).toBeGreaterThan(0.05);
    expect(stake).toBeLessThanOrEqual(0.35);
    const cash = s.company.cash;
    expect(dispatch(s, { type: 'finance/acceptOffer', offerId: offer.id }).ok).toBe(true);
    expect(s.company.cash).toBe(cash + offer.amount);
    expect(s.company.current.lines.equity).toBe(25000 + offer.amount);
    expect(founderShare(s)).toBeCloseTo(1 - stake, 4);
    expect(s.company.capTable.find((h) => h.id === 'rhone-angels')?.kind).toBe('angel');
    expect(s.company.lastPostMoney).toBe(offer.preMoney! + offer.amount);
    expect(valuation(s, DATA)).toBeGreaterThanOrEqual(s.company.lastPostMoney!);
    // founder's own money after the round buys shares at the current value
    const share = founderShare(s);
    dispatch(s, { type: 'finance/invest', amount: 10000 });
    expect(founderShare(s)).toBeGreaterThan(share);
    expect(s.company.capTable.find((h) => h.id === FOUNDER_ID)!.shares).toBeGreaterThan(1_000_000);
  });

  it('angels are far more generous before the March 2000 crash', () => {
    const s = newGame(setup);
    addProduct(s, { users: 8000 });
    s.company.months.push({ month: 0, lines: { revenue: 1200 } });
    const hot = angelView(s, DATA);
    s.clock.day = dateToDay(2000, 6, 5);
    const cold = angelView(s, DATA);
    expect(hot.score).toBeGreaterThan(cold.score * 1.8);
    expect(hot.fairPreMoney).toBeGreaterThan(cold.fairPreMoney);
  });
});

describe('bankruptcy', () => {
  function broke(difficulty: 'normal' | 'hard') {
    const s = newGame({ ...setup, difficulty });
    const ctx = makeCtx(s, DATA);
    ctx.book('other', 30000); // cash -5 000
    s.company.loans.push({ id: 'l1', lender: 'Banque du Confluent', principal: 10000, remaining: 8000, rate: 0.07, monthly: 240, startDay: s.clock.day, months: 48 });
    return s;
  }

  it('warns, then liquidates after two negative closes in normal mode; the founder keeps his money and can restart', () => {
    const s = broke('normal');
    simulateDays(s, 29);
    expect(s.status).toBe('playing');
    expect(s.company.negativeMonths).toBe(1);
    expect(s.notices.some((n) => n.text.startsWith('Trésorerie négative'))).toBe(true);
    simulateDays(s, 40);
    expect(s.status).toBe('bankrupt');
    expect(s.clock.day).toBe(dateToDay(2000, 3, 1));
    expect(s.founder.bankruptcies).toBe(1);
    expect(s.founder.reputation).toBe(15);
    // 50 % guarantee on what was left of the loan after two monthly payments (7 612 €)
    expect(s.founder.cash).toBe(15000 - 3806);
    expect(s.log.some((l) => l.text.startsWith('Faillite'))).toBe(true);
    expect(fortune(s, DATA)).toBe(s.founder.cash);
    // the game is stopped
    const d = s.clock.day;
    step(s);
    expect(s.clock.day).toBe(d);
    expect(dispatch(s, { type: 'team/postJob', role: 'developer', seniority: 'junior', techId: null, salaryMax: 2000, channel: 'word' }).ok).toBe(false);
    // restart
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Relance', investment: 50000 }).ok).toBe(false);
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Relance', investment: 6000 }).ok).toBe(true);
    expect(s.status).toBe('playing');
    expect(s.company.name).toBe('Relance');
    expect(s.company.cash).toBe(6000);
    expect(s.company.months).toHaveLength(0);
    expect(s.company.capTable).toEqual([{ id: FOUNDER_ID, name: 'Toi', kind: 'founder', shares: 1_000_000 }]);
    expect(s.people).toHaveLength(1);
    expect(s.products).toHaveLength(0);
    expect(s.founder.cash).toBe(11194 - 6000);
    expect(s.clock.day).toBe(d);
    simulateDays(s, 31);
    expect(s.company.months).toHaveLength(1);
  });

  it('ends the game in hard mode', () => {
    const s = broke('hard');
    s.company.loans = [];
    simulateDays(s, 70);
    expect(s.status).toBe('over');
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Relance', investment: 5000 }).ok).toBe(false);
  });

  it('a company that hires too early without revenue goes bankrupt within a year', () => {
    const s = newGame(setup);
    for (let i = 0; i < 3; i++) addPerson(s, { salary: 2500 });
    simulateDays(s, 365);
    expect(s.status).toBe('bankrupt');
    expect(s.clock.day - dateToDay(2000, 1, 3)).toBeLessThan(365);
  });
});

describe('determinism', () => {
  it('replays the same with funding requests', () => {
    const run = () => {
      const s = newGame(setup);
      dispatch(s, { type: 'finance/requestLoan', amount: 20000, months: 48 });
      dispatch(s, { type: 'finance/requestAngels', amount: 100000, preMoney: 300000 });
      addPerson(s);
      simulateDays(s, 120);
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  });
});
