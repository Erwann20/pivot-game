import { describe, expect, it } from 'vitest';
import type { FeatureDef, GameState, Product, ProductTypeDef } from '../../core/types';
import { dateToDay, yearOf } from '../../core/util';
import { DATA } from '../../data';
import { simulateDays } from '../../game';
import { game, run } from '../products/testkit';
import { marketShares, potentialUsers, productAttraction } from '.';
import { competitorFundingChance, competitorMonthlyResult } from './competitors';
import { dailyFlow, featureAudience, featureLevels, featureOpen, freshness, FRESH_YEARS, MAX_AUDIENCE, rivalAdoption, segmentAttraction, type Actor } from './model';

/** runs the game until a date */
function until(s: GameState, year: number, month1: number, date = 1) {
  simulateDays(s, dateToDay(year, month1, date) - s.clock.day);
}

function liveProduct(s: GameState) {
  const id = run(s, { type: 'product/create', name: 'Petitpaquet', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, featureIds: ['listings', 'search'], revenueModel: 'options' });
  const p = s.products.find((x) => x.id === id)!;
  for (const f of p.features) f.status = 'live';
  run(s, { type: 'product/launch', productId: id });
  return p;
}

describe('market', () => {
  it('potential = internet users of the country × reach of the type', () => {
    const s = game();
    expect(potentialUsers(s, DATA, 'classifieds')).toBeCloseTo(8.5e6 * 0.15, -4);
    expect(potentialUsers(s, DATA, 'nope')).toBe(0);
    s.clock.day = dateToDay(2004, 1, 1);
    // 23 M internet users, reach 0.15 -> 0.3 between 2000 and 2005
    expect(potentialUsers(s, DATA, 'classifieds')).toBeCloseTo(23e6 * 0.27, -4);
  });

  it('starts with the competitors present in 2000, the others appear on their date', () => {
    const s = game();
    // every market has its competitors from the start; on classifieds, only those present in 2000
    const classifieds = () => s.competitors.filter((c) => c.typeId === 'classifieds');
    expect(classifieds().map((c) => c.name)).toEqual(['Bazardo', 'Annoncia']);
    for (const t of DATA.productTypes) {
      const due = t.competitors.filter((c) => Math.max(t.fromYear, c.fromYear ?? -Infinity) <= 2000).map((c) => c.name);
      expect(s.competitors.filter((c) => c.typeId === t.id).map((c) => c.name)).toEqual(due);
    }
    // present at the start: no announcement
    expect(s.news.filter((n) => n.tag === 'competitor')).toHaveLength(0);
    until(s, 2000, 6);
    const grenier = s.competitors.find((c) => c.name === 'Le Grenier');
    expect(grenier).toBeDefined();
    expect(yearOf(grenier!.foundedDay)).toBeGreaterThanOrEqual(2000.4);
    expect(s.news.some((n) => n.title === 'Le Grenier se lance' && n.tag === 'competitor')).toBe(true);
    // nobody created twice
    until(s, 2000, 8);
    expect(classifieds()).toHaveLength(3);
  });

  it('competitors grow with the market over the years', () => {
    const s = game();
    const start = s.competitors.map((c) => c.users);
    until(s, 2001, 1);
    const [bazardo, annoncia] = s.competitors;
    expect(bazardo.users).toBeGreaterThan(start[0] * 1.5);
    expect(bazardo.users).toBeLessThan(start[0] * 6);
    expect(annoncia.users).toBeGreaterThan(start[1]);
    until(s, 2005, 1);
    const total = marketShares(s, DATA, 'classifieds').reduce((a, m) => a + m.users, 0);
    expect(total).toBeLessThanOrEqual(potentialUsers(s, DATA, 'classifieds'));
    expect(total).toBeGreaterThan(potentialUsers(s, DATA, 'classifieds') * 0.2);
    expect(s.competitors.every((c) => c.lastMove !== undefined)).toBe(true);
  });

  it('shares the market between the player and the competitors', () => {
    const s = game();
    const p = liveProduct(s);
    p.users = 10000;
    const shares = marketShares(s, DATA, 'classifieds');
    expect(shares.map((m) => m.name)).toEqual(['Bazardo', 'Annoncia', 'Petitpaquet']);
    expect(shares.find((m) => m.player)?.id).toBe(p.id);
    expect(shares.reduce((a, m) => a + m.share, 0)).toBeCloseTo(1, 9);
    expect(shares[2].share).toBeCloseTo(10000 / (10000 + 60000 + 25000), 9);
  });

  it('attraction follows the segments: quality, features, price', () => {
    const seg = DATA.productTypes[0].segments[0];
    const base: Actor = { users: 0, quality: 60, features: { individuals: 0.5, pros: 0.5 }, priceLevel: 0.5, marketing: 0, downtime: 0, support: 0 };
    expect(segmentAttraction({ ...base, quality: 80 }, seg)).toBeGreaterThan(segmentAttraction(base, seg));
    expect(segmentAttraction({ ...base, features: { individuals: 0.9 } }, seg)).toBeGreaterThan(segmentAttraction(base, seg));
    expect(segmentAttraction({ ...base, priceLevel: 0.9 }, seg)).toBeLessThan(segmentAttraction(base, seg));

    const s = game();
    const p = liveProduct(s);
    p.quality = 75;
    const good = productAttraction(s, DATA, p.id);
    p.quality = 40;
    expect(productAttraction(s, DATA, p.id)).toBeLessThan(good);
    run(s, { type: 'product/setPrice', productId: p.id, price: 25 });
    expect(productAttraction(s, DATA, p.id)).toBeLessThan(good / 2);
  });

  it('a competitor out of cash cuts its spending, maybe raises money, or dies', () => {
    let died = 0;
    let raised = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = game(seed);
      // after the crash, investors are scarce
      s.clock.day = dateToDay(2001, 1, 1);
      liveProduct(s);
      const annoncia = s.competitors[1];
      annoncia.cash = 30000;
      annoncia.marketing = 9000;
      until(s, 2002, 6);
      if (!annoncia.alive) {
        died++;
        expect(annoncia.users).toBe(0);
        expect(annoncia.lastMove).toBe('ferme ses portes');
        expect(s.news.some((n) => n.title === 'Annoncia ferme ses portes')).toBe(true);
        expect(s.notices.some((n) => n.text.startsWith('Annoncia ferme') && n.target?.id === `competitor:${annoncia.id}`)).toBe(true);
        expect(marketShares(s, DATA, 'classifieds').some((m) => m.name === 'Annoncia')).toBe(false);
      }
      if (s.news.some((n) => n.title.startsWith('Annoncia lève'))) raised++;
    }
    expect(died).toBeGreaterThan(0);
    expect(died + raised).toBeGreaterThanOrEqual(5);
  });

  it('raises money more easily once the market recovers', () => {
    // the investors' climate is the world's: lowest in late 2002, recovering in 2005
    expect(competitorFundingChance(dateToDay(2005, 7, 1))).toBeGreaterThan(competitorFundingChance(dateToDay(2002, 10, 1)) * 4);
    expect(competitorFundingChance(dateToDay(2000, 2, 1))).toBeGreaterThan(competitorFundingChance(dateToDay(2000, 10, 1)) * 3);
    const raisedIn = (year: number, month1: number) => {
      let raised = 0;
      for (let seed = 1; seed <= 24; seed++) {
        const s = game(seed);
        s.clock.day = dateToDay(year, month1, 1);
        const c = s.competitors[0];
        c.users = 100000;
        c.marketing = 60000;
        c.cash = 100000;
        simulateDays(s, 62);
        if (s.news.some((n) => n.title.startsWith('Bazardo lève'))) raised++;
      }
      return raised;
    };
    const late = raisedIn(2005, 7);
    expect(late).toBeGreaterThanOrEqual(3);
    expect(late).toBeGreaterThan(raisedIn(2002, 10));
  });

  it('a big competitor is profitable later on, a small one burns cash', () => {
    const s = game();
    const [bazardo] = s.competitors;
    expect(competitorMonthlyResult(DATA, { ...bazardo, users: 8000, marketing: 500 }, s.clock.day)).toBeLessThan(0);
    expect(competitorMonthlyResult(DATA, { ...bazardo, users: 1_000_000 }, dateToDay(2004, 1, 1))).toBeGreaterThan(0);
  });

  it('losing competitors end up cutting their prices', () => {
    // a monthly chance: over two years, nearly every losing competitor has cut its prices (not always the same seeds)
    let cut = 0;
    for (const seed of [11, 12, 13, 14, 15]) {
      const s = game(seed);
      const annoncia = s.competitors[1];
      annoncia.quality = 30;
      const before = annoncia.priceLevel;
      until(s, 2002, 1);
      if (annoncia.priceLevel < before) cut++;
    }
    expect(cut).toBeGreaterThanOrEqual(4);
  });

  it('is deterministic for a seed', () => {
    const a = game(9);
    const b = game(9);
    until(a, 2002, 1);
    until(b, 2002, 1);
    expect(JSON.stringify(a.competitors)).toBe(JSON.stringify(b.competitors));
    expect(JSON.stringify(a.news)).toBe(JSON.stringify(b.news));
  });
});

describe('features on the market', () => {
  // a small type: ten features of value 5 for its only segment, the last two of a new wave (2008)
  const feature = (i: number, fromYear?: number): FeatureDef => ({ id: `f${i}`, name: `F${i}`, work: { dev: 10 }, value: { all: 5 }, blurb: '', ...(fromYear ? { fromYear } : {}) });
  const type: ProductTypeDef = {
    id: 'test',
    name: 'Test',
    blurb: '',
    fromYear: 2000,
    reach: [[2000, 0.1]],
    segments: [{ id: 'all', name: 'Tous', share: 1, wants: { price: 0.5, quality: 0.5, features: 0.5 } }],
    features: [...Array.from({ length: 8 }, (_, i) => feature(i)), feature(8, 2008), feature(9, 2008)],
    revenueModels: ['ads'],
    competitors: [],
  };
  const product = (live: number[]): Product => ({ features: live.map((i) => ({ id: `f${i}`, status: 'live', mode: 'careful', total: {}, done: {} })) }) as unknown as Product;
  const level = (live: number[], year: number) => featureLevels(type, product(live), year).all;

  it('gives less and less to each new feature', () => {
    const gains = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => level([...Array(n).keys()], 2005) - level([...Array(n - 1).keys()], 2005));
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]);
    expect(level([...Array(8).keys()], 2005)).toBeCloseTo(1, 5);
    // a quarter of the features already gives half of the level
    expect(level([0, 1], 2005)).toBeCloseTo(0.5, 5);
  });

  it('weighs a new wave more for a few years, and the competitors adopt it late', () => {
    const old = [...Array(8).keys()];
    // the wave lowers who ignores it, more right after it appears than four years later
    expect(level(old, 2008)).toBeLessThan(level(old, 2012));
    expect(level([...old, 8, 9], 2008)).toBeCloseTo(1, 5);
    const gainNow = level([...old, 8, 9], 2008) - level(old, 2008);
    const gainLater = level([...old, 8, 9], 2013) - level(old, 2013);
    expect(gainNow).toBeGreaterThan(1.5 * gainLater);
    // competitors miss most of a wave that has just appeared, and catch up within FRESH_YEARS
    expect(rivalAdoption(type, 2008).all).toBeLessThan(0.75);
    expect(rivalAdoption(type, 2012).all).toBeCloseTo(1, 5);
    expect(freshness(type.features[8], 2010)).toBeCloseTo(1 - 2 / FRESH_YEARS, 5);
  });

  it('closes features whose era is over, and opens new markets with languages', () => {
    expect(featureOpen({ ...type.features[0], toYear: 2008 }, 2007.9)).toBe(true);
    expect(featureOpen({ ...type.features[0], toYear: 2008 }, 2008)).toBe(false);
    expect(featureOpen(type.features[8], 2007.9)).toBe(false);
    const withLanguages: ProductTypeDef = { ...type, features: type.features.map((f, i) => (i < 2 ? { ...f, audience: 0.1 } : f)) };
    expect(featureAudience(withLanguages, product([0]))).toBeCloseTo(0.1, 5);
    expect(featureAudience(withLanguages, product([0, 1]))).toBeCloseTo(Math.min(0.2, MAX_AUDIENCE), 5);
    const base: Actor = { users: 1000, quality: 60, features: { all: 0.5 }, priceLevel: 0.5, marketing: 0, downtime: 0, support: 0.5 };
    const m = { typeId: 'test', type, day: 0, year: 2000, potential: 1e6, totalUsers: 1000, room: 1, avg: { all: 1 } };
    expect(dailyFlow({ ...base, audience: 0.1 }, m, null).gain).toBeCloseTo(1.1 * dailyFlow(base, m, null).gain, 5);
  });
});
