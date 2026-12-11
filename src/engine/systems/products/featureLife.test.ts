import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Product } from '../../core/types';
import { dateToDay } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, simulateDays } from '../../game';
import { applyWork } from './work';
import {
  AI_YEAR,
  FLAGSHIP_IDS,
  featureHealth,
  featureLoadFactor,
  featureView,
  featuresDay,
  levelName,
  MAX_LEVEL,
  retireOutcome,
  satTarget,
  usageTarget,
} from './featureLife';
import { blurred, featureMood, usagePrecision } from './featureSignals';
import { pilotPass } from './pilot';
import { revenuePerUser } from './rules';
import { game, run } from './testkit';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

/** a live classifieds product with these features built */
function live(s: GameState, featureIds = ['listings', 'search', 'accounts', 'photos', 'moderation', 'featured']): Product {
  const id = run(s, { type: 'product/create', name: 'Petitpaquet', typeId: 'classifieds', stack: STACK, featureIds, revenueModel: 'ads' });
  const p = s.products.find((x) => x.id === id)!;
  for (const f of p.features) {
    f.done = { ...f.total };
    f.status = 'live';
  }
  run(s, { type: 'product/launch', productId: p.id });
  p.users = 20000;
  p.bugs = 0;
  p.debt = 0;
  p.quality = 65;
  return p;
}

const ctxOf = (s: GameState) => makeCtx(s, DATA);
const feature = (p: Product, id: string) => p.features.find((f) => f.id === id)!;

describe('living features: levels and names', () => {
  it('names each level: dedicated names for the flagship features, the family’s word for the others, AI at the top late', () => {
    const type = DATA.productTypes.find((t) => t.id === 'classifieds')!;
    const search = type.features.find((f) => f.id === 'search')!;
    expect(levelName(search, 1, 2001)).toBe('Recherche par catégorie');
    expect(levelName(search, 2, 2001)).toBe('Recherche avancée');
    expect(levelName(search, 3, 2001)).toBe('Recherche instantanée');
    expect(levelName(search, 5, 2005)).toBe('Recherche intelligente');
    expect(levelName(search, 5, AI_YEAR + 1)).toBe('Recherche par IA');
    const moderation = type.features.find((f) => f.id === 'moderation')!;
    expect(levelName(moderation, 3, 2003)).toBe('Modération des annonces, version avancée');
    expect(levelName(moderation, 9, 2003)).toBe(levelName(moderation, MAX_LEVEL, 2003));
    // every flagship id exists in some product type
    const ids = new Set(DATA.productTypes.flatMap((t) => t.features.map((f) => f.id)));
    for (const id of FLAGSHIP_IDS) expect(ids.has(id), id).toBe(true);
  });

  it('a feature used by many is improved for more value and more satisfaction, with diminishing returns', () => {
    const s = game();
    const p = live(s);
    featuresDay(s, ctxOf(s), p);
    const f = feature(p, 'listings');
    const sat1 = satTarget(s, p, f);
    const use1 = usageTarget(s, DATA, p, feature(p, 'moderation'));
    const gains: number[] = [];
    let prev = featureView(s, DATA, p, f)!.value;
    for (let level = 2; level <= MAX_LEVEL; level++) {
      f.level = level;
      const v = featureView(s, DATA, p, f)!.value;
      gains.push(v - prev);
      prev = v;
    }
    expect(gains.every((g) => g > 0.04)).toBe(true);
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]);
    expect(satTarget(s, p, f)).toBeGreaterThan(sat1 + 10);
    // a better level makes a minor feature easier to find
    feature(p, 'moderation').level = 3;
    expect(usageTarget(s, DATA, p, feature(p, 'moderation'))).toBeGreaterThan(use1);
  });
});

describe('living features: usage', () => {
  it('core features are used by most, minor ones by few; a feature added live is adopted over weeks', () => {
    const s = game();
    const p = live(s);
    featuresDay(s, ctxOf(s), p);
    const listings = feature(p, 'listings').life!;
    const featured = feature(p, 'featured').life!;
    expect(listings.use).toBeGreaterThan(0.6);
    expect(featured.use).toBeLessThan(listings.use / 2);
    // a feature built while the product is live starts low and ramps up
    run(s, { type: 'product/addFeature', productId: p.id, featureId: 'messaging', mode: 'careful' });
    const m = feature(p, 'messaging');
    for (let i = 0; i < 40; i++) applyWork(s, ctxOf(s), s.people[0], { kind: 'feature', productId: p.id, featureId: 'messaging' }, { dev: 30, design: 30 });
    expect(m.status).toBe('live');
    expect(m.life?.liveDay).toBe(s.clock.day);
    expect(m.life!.use).toBeLessThan(0.1);
    simulateDays(s, 60);
    expect(m.life!.use).toBeGreaterThan(0.2);
  });

  it('usage figures are blurred without a measuring tool, precise with one', () => {
    const s = game();
    const p = live(s);
    featuresDay(s, ctxOf(s), p);
    expect(usagePrecision(s, DATA, p)).toBe(0);
    const v = featureView(s, DATA, p, feature(p, 'listings'))!;
    expect(v.useShown.exact).toBe(false);
    expect(v.useShown.lo).toBeLessThanOrEqual(v.use);
    expect(v.useShown.hi).toBeGreaterThanOrEqual(v.use);
    expect(v.useShown.hi - v.useShown.lo).toBeGreaterThanOrEqual(0.2);
    // an analytics dashboard online: the true figures
    p.features.push({ id: 'x-analytics', status: 'live', mode: 'careful', total: { dev: 125 }, done: { dev: 125 } });
    expect(usagePrecision(s, DATA, p)).toBeGreaterThanOrEqual(0.6);
    p.features.push({ id: 'x-ab-testing', status: 'live', mode: 'careful', total: { dev: 110 }, done: { dev: 110 } });
    expect(blurred(0.42, usagePrecision(s, DATA, p), 'k').exact).toBe(true);
  });

  it('the product manager improves what is used before what is not', () => {
    const s = game();
    const p = live(s);
    featuresDay(s, ctxOf(s), p);
    const pm = { ...s.people[0], id: 'pm1', founder: false, role: 'product' as const, seniority: 'senior' as const, skills: { dev: 2, design: 6, sales: 3, management: 10 }, task: { kind: 'pm' as const } };
    s.people.push(pm);
    run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'quality' });
    // every catalogue feature already online (little used): only improvements are left
    p.features = p.features.filter((f) => f.status === 'live');
    p.board!.cards = [];
    for (const d of DATA.productTypes.find((t) => t.id === 'classifieds')!.features) if (!p.features.some((f) => f.id === d.id)) p.features.push({ id: d.id, status: 'live', mode: 'careful', total: { ...d.work }, done: { ...d.work }, life: { use: 0.03, sat: 60, base: 60 } });
    pilotPass(s, ctxOf(s), p);
    const improved = p.board!.cards.filter((c) => c.kind === 'improve').map((c) => c.featureId);
    expect(improved.length).toBeGreaterThan(0);
    expect(improved[0]).toBeDefined();
    expect(feature(p, improved[0]!).life!.use).toBeGreaterThan(0.3);
  });
});

describe('living features: rebuild and retire', () => {
  it('rebuilding a worn feature takes its debt away and pleases its users', () => {
    const s = game();
    const p = live(s);
    // a feature rushed long ago
    s.clock.day += 3 * 365;
    const f = feature(p, 'listings');
    f.mode = 'fast';
    p.debt = 40;
    p.bugs = 20;
    featuresDay(s, ctxOf(s), p);
    const h = featureHealth(s, p, f);
    expect(h.debt).toBeGreaterThan(40);
    const id = run(s, { type: 'product/reworkFeature', productId: p.id, featureId: f.id });
    expect(dispatch(s, { type: 'product/reworkFeature', productId: p.id, featureId: f.id }).ok).toBe(false);
    const card = p.board!.cards.find((c) => c.id === id)!;
    expect(card.rework).toBe(true);
    expect(card.level).toBe(1);
    const sat = f.life!.sat;
    for (let i = 0; i < 30 && p.board!.cards.some((c) => c.id === id); i++) applyWork(s, ctxOf(s), s.people[0], { kind: 'card', productId: p.id, cardId: id }, { dev: 20, design: 20 });
    expect(p.board!.cards.some((c) => c.id === id)).toBe(false);
    expect(f.level ?? 1).toBe(1);
    expect(f.mode).toBe('careful');
    expect(f.life!.rebuiltDay).toBe(s.clock.day);
    expect(p.debt).toBeLessThan(40 - h.debtShare * 40 * 0.5);
    expect(f.life!.sat).toBeGreaterThan(sat);
    expect(satTarget(s, p, f)).toBeGreaterThan(f.life!.base + 5);
    expect(featureHealth(s, p, f).debt).toBeLessThan(h.debt / 2);
  });

  it('retiring a feature frees load and takes its bugs and debt; few users mind when it was little used', () => {
    const s = game();
    const p = live(s);
    p.debt = 30;
    p.bugs = 12;
    featuresDay(s, ctxOf(s), p);
    const loadBefore = featureLoadFactor(DATA, p);
    const minor = retireOutcome(s, p, feature(p, 'featured'));
    const major = retireOutcome(s, p, feature(p, 'photos'));
    expect(major.lost).toBeGreaterThan(minor.lost * 3);
    expect(minor.lost).toBeLessThan(p.users * 0.005);
    const users = p.users;
    const sat = p.ops?.satisfaction ?? 70;
    run(s, { type: 'product/removeFeature', productId: p.id, featureId: 'photos' });
    expect(p.features.some((f) => f.id === 'photos')).toBe(false);
    expect(p.users).toBe(users - major.lost);
    expect(p.debt).toBeCloseTo(30 - major.debt, 5);
    expect(p.bugs).toBeCloseTo(12 - major.bugs, 5);
    expect(p.ops!.satisfaction).toBeLessThan(sat);
    expect(featureLoadFactor(DATA, p)).toBeLessThan(loadBefore);
    // the core of a live product stays
    expect(dispatch(s, { type: 'product/removeFeature', productId: p.id, featureId: 'listings' }).ok).toBe(false);
  });
});

describe('living features: older saves', () => {
  it('a save without feature life loads, gets it the next day, and earns the same', () => {
    const s = game();
    s.clock.day = dateToDay(2001, 3, 1);
    const p = live(s);
    for (const f of p.features) {
      delete f.life;
      if (f.id === 'search') f.level = 3;
    }
    delete p.money;
    const loaded = JSON.parse(JSON.stringify(s)) as GameState;
    const q = loaded.products[0];
    const before = revenuePerUser(loaded, DATA, q);
    expect(featureMood(q)).toBe(0);
    simulateDays(loaded, 1);
    expect(q.features.every((f) => f.status !== 'live' || f.life)).toBe(true);
    // the price alone, as before the monetization screen (same day: the market climate is the same)
    expect(revenuePerUser(loaded, DATA, q, loaded.clock.day)).toBeGreaterThan(0);
    expect(Math.abs(revenuePerUser(loaded, DATA, q, s.clock.day) / before - 1)).toBeLessThan(0.05);
    expect(Math.abs(featureMood(q))).toBeLessThan(3);
  });
});
