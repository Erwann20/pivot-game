import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState } from '../../core/types';
import { dateToDay } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays, step } from '../../game';
import { fortune, founderShare, valuation } from '../finance';
import { goBankrupt } from '../finance/close';
import { ambitionOf, completeSale } from '../ambition';
import { stakeEvent } from './angels';
import { assetPrice, assetTrend, eraPrice, lifestyleCost, personalAssets, readWealth, wealthOf, wealthSystem } from '.';

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
  seed: 7,
};

function rich(cash = 2_000_000): GameState {
  const s = newGame(setup);
  s.founder.cash = cash;
  return s;
}

/** runs the game to the first day of the next month (month hooks included) */
function toNextMonth(s: GameState): void {
  const m = new Date(Date.UTC(2000, 0, 1 + s.clock.day)).getUTCMonth();
  while (new Date(Date.UTC(2000, 0, 1 + s.clock.day)).getUTCMonth() === m || s.clock.hour !== 9) {
    if (s.event) dispatch(s, { type: 'world/choose', eventId: s.event.id, choiceId: s.event.choices[0].id });
    step(s);
  }
}

describe('wealth: way of life', () => {
  it('the default flat costs nothing; a better home costs every month and refuses without money', () => {
    const s = newGame(setup);
    expect(lifestyleCost(readWealth(s), s.clock.day)).toBe(0);
    s.founder.cash = 1000;
    const r = dispatch(s, { type: 'wealth/setHome', homeId: 'house' });
    expect(r.ok).toBe(false);
    s.founder.cash = 100_000;
    expect(dispatch(s, { type: 'wealth/setHome', homeId: 'bigflat' }).ok).toBe(true);
    const before = s.founder.cash;
    toNextMonth(s);
    expect(s.founder.cash).toBeLessThan(before);
    expect(readWealth(s).last).not.toBeNull();
  });

  it('a bought home counts in the fortune; the car loses value; trips refill the energy', () => {
    const s = rich();
    const f0 = fortune(s, DATA);
    expect(dispatch(s, { type: 'wealth/setHome', homeId: 'house' }).ok).toBe(true);
    const w = readWealth(s);
    expect(w.homeValue).toBe(eraPrice(280000, s.clock.day));
    // only the fees are lost
    expect(fortune(s, DATA)).toBeCloseTo(f0 - w.homeValue * 0.07, -1);
    expect(dispatch(s, { type: 'wealth/setCar', carId: 'coupe' }).ok).toBe(true);
    const car = readWealth(s).carValue;
    toNextMonth(s);
    expect(readWealth(s).carValue).toBeLessThan(car);
    const f = s.people.find((p) => p.founder)!;
    f.energy = 20;
    expect(dispatch(s, { type: 'wealth/trip', tripId: 'sun' }).ok).toBe(true);
    expect(f.energy).toBeGreaterThan(70);
    expect(dispatch(s, { type: 'wealth/trip', tripId: 'weekend' }).ok).toBe(false);
  });

  it('a founder who cannot pay any more sells his car and leaves his home', () => {
    const s = rich(300_000);
    dispatch(s, { type: 'wealth/setHome', homeId: 'bigflat' });
    dispatch(s, { type: 'wealth/setCar', carId: 'city' });
    wealthOf(s).carValue = 0;
    s.founder.cash = 10;
    toNextMonth(s);
    const w = readWealth(s);
    expect(w.car).toBeNull();
    expect(w.home).toBe('flat');
    expect(s.notices.some((n) => n.text.includes('train de vie'))).toBe(true);
  });

  it('a flashy way of life while the company is broke is criticised', () => {
    const s = rich(30_000_000);
    dispatch(s, { type: 'wealth/setHome', homeId: 'villa' });
    dispatch(s, { type: 'wealth/setCar', carId: 'coupe' });
    s.people.push({ ...s.people[0], id: 'x1', founder: false, role: 'developer', name: 'Léa Martin', morale: 70 });
    s.company.cash = -5000;
    const rep = s.founder.reputation;
    const ctx = makeCtx(s, DATA);
    wealthSystem.month!(s, ctx);
    expect(s.founder.reputation).toBeLessThan(rep);
    expect(s.news.some((n) => n.title.includes('train de vie'))).toBe(true);
    expect(s.people.find((p) => p.id === 'x1')!.morale).toBeLessThan(70);
  });
});

describe('wealth: investments', () => {
  it('investing moves personal money into assets counted in the fortune', () => {
    const s = rich(200_000);
    const f0 = fortune(s, DATA);
    expect(dispatch(s, { type: 'wealth/invest', asset: 'stocks', amount: 100_000 }).ok).toBe(true);
    expect(s.founder.cash).toBe(100_000);
    expect(personalAssets(s, DATA)).toBeCloseTo(99_500, -1);
    expect(fortune(s, DATA)).toBeCloseTo(f0 - 500, -1);
    expect(dispatch(s, { type: 'wealth/invest', asset: 'stocks', amount: 1_000_000 }).ok).toBe(false);
    expect(dispatch(s, { type: 'wealth/invest', asset: 'realestate', amount: 10_000 }).ok).toBe(false);
    expect(dispatch(s, { type: 'wealth/invest', asset: 'crypto', amount: 1000 }).ok).toBe(false);
    expect(dispatch(s, { type: 'wealth/divest', asset: 'stocks', amount: 50_000 }).ok).toBe(true);
    expect(s.founder.cash).toBeGreaterThan(149_000);
  });

  it('the crashes of 2000-2002 and 2008 lower the stocks, real estate pays rents', () => {
    const w = readWealth(newGame(setup));
    expect(assetTrend(w, 'stocks', dateToDay(2002, 10, 1))).toBeLessThan(assetTrend(w, 'stocks', dateToDay(2000, 3, 1)) * 0.6);
    expect(assetTrend(w, 'stocks', dateToDay(2009, 3, 1))).toBeLessThan(assetTrend(w, 'stocks', dateToDay(2007, 10, 1)) * 0.6);
    const s = rich(500_000);
    dispatch(s, { type: 'wealth/invest', asset: 'realestate', amount: 300_000 });
    const cash = s.founder.cash;
    toNextMonth(s);
    expect(s.founder.cash).toBeGreaterThan(cash);
  });

  it('crypto opens in 2009 with a curve of its own for each game', () => {
    const a = newGame({ ...setup, seed: 1 });
    const b = newGame({ ...setup, seed: 2 });
    for (const s of [a, b]) {
      s.clock.day = dateToDay(2009, 2, 2);
      s.founder.cash = 10_000;
      simulateDays(s, 2);
    }
    expect(readWealth(a).crypto).toBeDefined();
    expect(JSON.stringify(readWealth(a).crypto)).not.toBe(JSON.stringify(readWealth(b).crypto));
    expect(dispatch(a, { type: 'wealth/invest', asset: 'crypto', amount: 1000 }).ok).toBe(true);
    expect(assetPrice(readWealth(a), 'crypto', a.clock.day)).toBeGreaterThan(0);
  });
});

describe('wealth: business angel', () => {
  it('pitches come to a founder with money, a stake resolves into a failure, a round or a sale', () => {
    const s = rich(500_000);
    simulateDays(s, 160);
    const w = readWealth(s);
    expect(w.pitches.length + w.angels.length).toBeGreaterThan(0);
    const p = wealthOf(s).pitches[0];
    if (p) {
      expect(dispatch(s, { type: 'wealth/angel', pitchId: p.id }).ok).toBe(true);
      expect(dispatch(s, { type: 'wealth/angel', pitchId: p.id }).ok).toBe(false);
    }
    const stake = wealthOf(s).angels[0];
    const ctx = makeCtx(s, DATA);
    for (let i = 0; i < 10 && stake.status === 'alive'; i++) stakeEvent(s, ctx, wealthOf(s), stake);
    expect(stake.status).not.toBe('alive');
  });
});

describe('wealth: the company', () => {
  it('the current account lends money to the company and is paid back', () => {
    const s = rich(100_000);
    const cash = s.company.cash;
    expect(dispatch(s, { type: 'wealth/lend', amount: 40_000 }).ok).toBe(true);
    expect(s.company.cash).toBe(cash + 40_000);
    expect(personalAssets(s, DATA)).toBe(40_000);
    expect(dispatch(s, { type: 'wealth/recall', amount: 50_000 }).ok).toBe(true);
    expect(s.founder.cash).toBe(100_000);
    expect(dispatch(s, { type: 'wealth/recall', amount: 1 }).ok).toBe(false);
  });

  it('the current account is lost with a bankruptcy', () => {
    const s = rich(100_000);
    dispatch(s, { type: 'wealth/lend', amount: 40_000 });
    s.clock.day += 60;
    goBankrupt(s, makeCtx(s, DATA));
    expect(personalAssets(s, DATA)).toBe(0);
    expect(dispatch(s, { type: 'finance/restart', companyName: 'Relance', investment: 10_000 }).ok).toBe(true);
    simulateDays(s, 1);
    expect(readWealth(s).loan).toBe(0);
  });

  it('the buyer pays back the current account when the company is sold', () => {
    const s = rich(100_000);
    dispatch(s, { type: 'wealth/lend', amount: 40_000 });
    const a = ambitionOf(s);
    const ctx = makeCtx(s, DATA);
    const price = valuation(s, DATA);
    const o = { id: 'b1', buyer: 'Orbis', price, day: s.clock.day, expiresDay: s.clock.day + 30, status: 'pending' as const };
    a.buyouts.push(o as never);
    const cash = s.founder.cash;
    completeSale(s, ctx, a, a.buyouts[a.buyouts.length - 1]);
    expect(s.founder.cash).toBeGreaterThanOrEqual(cash + 40_000 + Math.round(founderShare(s) * 0) - 1);
    expect(readWealth(s).loan).toBe(0);
  });
});

describe('wealth: philanthropy', () => {
  it('a gift lowers the cash, raises the reputation (less when gifts follow each other) and is remembered', () => {
    const s = rich(1_000_000);
    const rep = s.founder.reputation;
    expect(dispatch(s, { type: 'wealth/give', cause: 'research', amount: 100_000 }).ok).toBe(true);
    const first = s.founder.reputation - rep;
    expect(first).toBeGreaterThan(1);
    expect(s.founder.cash).toBe(900_000);
    expect(dispatch(s, { type: 'wealth/give', cause: 'research', amount: 100_000 }).ok).toBe(true);
    expect(s.founder.reputation - rep - first).toBeLessThan(first);
    expect(readWealth(s).given).toBe(200_000);
    expect(dispatch(s, { type: 'wealth/foundation', amount: 10_000 }).ok).toBe(false);
    expect(dispatch(s, { type: 'wealth/foundation', amount: 300_000 }).ok).toBe(true);
    expect(readWealth(s).foundation?.endowment).toBe(300_000);
  });
});

describe('wealth: older saves', () => {
  it('a save without wealth loads and plays a month', () => {
    const s = newGame(setup);
    delete s.wealth;
    const saved: GameState = JSON.parse(JSON.stringify(s));
    expect(personalAssets(saved, DATA)).toBe(0);
    simulateDays(saved, 35);
    expect(saved.wealth).toBeDefined();
    expect(saved.status).toBe('playing');
  });
});
