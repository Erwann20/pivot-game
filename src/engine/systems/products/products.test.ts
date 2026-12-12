import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product } from '../../core/types';
import { DATA } from '../../data';
import { dispatch, simulateDays } from '../../game';
import { applyWork, capacity, featureOptions, featureProgress, monthlyMarketing, monthlyServerCost, revenuePerUser, supportCoverage, taskIsOpen } from '.';
import { churnRate } from '../market/model';
import { FIRST_HIRE, GARAGE_MOMENTS } from '../crises/garage';
import { crisesOf } from '../crises/rules';
import { productActor } from './rules';
import { game, HOURS_PER_DAY, nextFeature, play, run } from './testkit';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

function create(s: GameState, extra: Partial<{ name: string; featureIds: string[]; stack: typeof STACK; revenueModel: string }> = {}): Product {
  const id = run(s, { type: 'product/create', name: 'Petitpaquet', typeId: 'classifieds', stack: STACK, featureIds: ['listings', 'search'], revenueModel: 'options', ...extra });
  return s.products.find((p) => p.id === id)!;
}

function work(s: GameState, person: Person, p: Product, featureId: string, points: Partial<Record<'dev' | 'design' | 'sales', number>>, hours = 1) {
  const ctx = makeCtx(s, DATA);
  for (let i = 0; i < hours; i++) applyWork(s, ctx, person, { kind: 'feature', productId: p.id, featureId }, points);
}

/** builds every planned feature right away with big chunks of work */
function buildAll(s: GameState, p: Product) {
  for (const f of p.features) work(s, s.people[0], p, f.id, { dev: 50, design: 50 }, 20);
}

function launched(s: GameState): Product {
  const p = create(s);
  buildAll(s, p);
  p.bugs = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

describe('product commands', () => {
  it('creates a product in development with the chosen features', () => {
    const s = game();
    const p = create(s);
    expect(p.stage).toBe('building');
    expect(p.features.map((f) => [f.id, f.status, f.mode])).toEqual([
      ['listings', 'planned', 'careful'],
      ['search', 'planned', 'careful'],
    ]);
    expect(p.features[0].total).toEqual({ dev: 210, design: 50 });
    expect(p.price).toBe(5);
    expect(p.servers).toBe(0);
    expect(s.company.cash).toBe(25000);
    expect(s.log.at(-1)?.text).toContain('Petitpaquet');
  });

  it('refuses bad products with a French reason', () => {
    const s = game();
    const bad = (cmd: Partial<Parameters<typeof create>[1]> & { typeId?: string }) => {
      const r = dispatch(s, { type: 'product/create', name: 'X', typeId: 'classifieds', stack: STACK, featureIds: [], revenueModel: 'options', ...cmd } as never);
      expect(r.ok).toBe(false);
      return r.ok ? '' : r.reason;
    };
    expect(bad({ name: '  ' })).toMatch(/nom/);
    expect(bad({ typeId: 'nope' })).toMatch(/n’existe pas/);
    expect(bad({ stack: { lang: 'mysql', db: 'mysql', hosting: 'own-servers' } })).toMatch(/langage/);
    expect(bad({ featureIds: ['photos'] })).toMatch(/demande d’abord « Publication d’annonces »/);
    expect(bad({ revenueModel: 'subscription' })).toMatch(/modèle de revenus/);
    create(s, { name: 'X' });
    expect(bad({ name: 'x' })).toMatch(/déjà un produit/);
  });

  it('bills stack licences at creation and refuses them without cash', () => {
    const s = game();
    create(s, { stack: { lang: 'php4', db: 'oracle', hosting: 'own-servers' } });
    expect(s.company.cash).toBe(10000);
    expect(s.company.current.lines.servers).toBe(15000);
    const r = dispatch(s, { type: 'product/create', name: 'Deux', typeId: 'classifieds', stack: { lang: 'php4', db: 'oracle', hosting: 'own-servers' }, featureIds: [], revenueModel: 'ads' });
    expect(r.ok).toBe(false);
  });

  it('adds and removes features with prerequisites', () => {
    const s = game();
    const p = create(s, { featureIds: ['listings'] });
    expect(dispatch(s, { type: 'product/addFeature', productId: p.id, featureId: 'messaging', mode: 'fast' })).toMatchObject({ ok: false });
    expect(dispatch(s, { type: 'product/addFeature', productId: p.id, featureId: 'accounts', mode: 'careful' }).ok).toBe(true);
    expect(dispatch(s, { type: 'product/addFeature', productId: p.id, featureId: 'messaging', mode: 'fast' }).ok).toBe(true);
    expect(p.features.find((f) => f.id === 'messaging')?.mode).toBe('fast');
    expect(dispatch(s, { type: 'product/addFeature', productId: p.id, featureId: 'accounts', mode: 'fast' })).toMatchObject({ ok: false });
    // accounts is needed by messaging
    const r = dispatch(s, { type: 'product/removeFeature', productId: p.id, featureId: 'accounts' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Messagerie/);
    expect(dispatch(s, { type: 'product/removeFeature', productId: p.id, featureId: 'messaging' }).ok).toBe(true);
    expect(dispatch(s, { type: 'product/removeFeature', productId: p.id, featureId: 'accounts' }).ok).toBe(true);
    expect(p.features.map((f) => f.id)).toEqual(['listings']);
  });

  it('launches only when the core features are live', () => {
    const s = game();
    const p = create(s, { featureIds: ['listings'] });
    const r = dispatch(s, { type: 'product/launch', productId: p.id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Publication d’annonces.*Recherche par catégorie/);
    run(s, { type: 'product/addFeature', productId: p.id, featureId: 'search', mode: 'careful' });
    buildAll(s, p);
    run(s, { type: 'product/launch', productId: p.id });
    expect(p.stage).toBe('live');
    expect(p.launchDay).toBe(s.clock.day);
    expect(p.servers).toBe(1);
    expect(s.company.cash).toBe(25000 - 2500);
    expect(p.users).toBeGreaterThan(0);
    expect(s.notices[0].target).toEqual({ tab: 'produits', id: p.id });
    expect(dispatch(s, { type: 'product/launch', productId: p.id }).ok).toBe(false);
  });

  it('sets price, revenue model and marketing within bounds', () => {
    const s = game();
    const p = create(s);
    expect(dispatch(s, { type: 'product/setPrice', productId: p.id, price: 50 }).ok).toBe(false);
    run(s, { type: 'product/setPrice', productId: p.id, price: 9 });
    expect(p.price).toBe(9);
    run(s, { type: 'product/setRevenueModel', productId: p.id, revenueModel: 'ads' });
    expect([p.revenueModel, p.price]).toEqual(['ads', 2]);
    expect(dispatch(s, { type: 'product/setMarketing', productId: p.id, budget: -5 }).ok).toBe(false);
    run(s, { type: 'product/setMarketing', productId: p.id, budget: 1500 });
    expect(p.marketing).toBe(1500);
  });

  it('buys and removes servers, bills the setup, keeps one on a live product', () => {
    const s = game();
    const p = launched(s);
    run(s, { type: 'product/addServer', productId: p.id });
    expect(p.servers).toBe(2);
    expect(s.company.current.lines.servers).toBe(5000);
    expect(capacity(DATA, p)).toBe(30000);
    run(s, { type: 'product/removeServer', productId: p.id });
    const r = dispatch(s, { type: 'product/removeServer', productId: p.id });
    expect(r.ok).toBe(false);
    s.company.cash = 100;
    expect(dispatch(s, { type: 'product/addServer', productId: p.id }).ok).toBe(false);
  });

  it('closes a product', () => {
    const s = game();
    const p = launched(s);
    run(s, { type: 'product/setMarketing', productId: p.id, budget: 1000 });
    run(s, { type: 'product/close', productId: p.id });
    expect([p.stage, p.users, p.servers, p.marketing]).toEqual(['closed', 0, 0, 0]);
    expect(dispatch(s, { type: 'product/setPrice', productId: p.id, price: 5 }).ok).toBe(false);
    expect(taskIsOpen(s, { kind: 'support', productId: p.id })).toBe(false);
  });

  it('gives the finance the monthly server and marketing costs', () => {
    const s = game();
    const p = launched(s);
    run(s, { type: 'product/addServer', productId: p.id });
    run(s, { type: 'product/setMarketing', productId: p.id, budget: 2000 });
    create(s, { name: 'Autre', stack: { lang: 'php4', db: 'oracle', hosting: 'shared-hosting' }, featureIds: [] });
    const other = s.products[1];
    run(s, { type: 'product/addServer', productId: other.id });
    run(s, { type: 'product/setMarketing', productId: other.id, budget: 700 });
    // 2 own servers at 150 + 1 shared plan at 40 with an Oracle licence at 300; marketing only for live products
    expect(monthlyServerCost(s, DATA)).toBe(2 * 150 + 340);
    expect(monthlyMarketing(s, DATA)).toBe(2000);
  });
});

describe('work on a product', () => {
  it('advances a feature skill by skill, then puts it online with a notice', () => {
    const s = game();
    const p = create(s);
    const founder = s.people[0];
    work(s, founder, p, 'listings', { dev: 1.2, design: 0.6 }, 10);
    const f = p.features[0];
    expect(f.status).toBe('building');
    expect(f.done.dev).toBeCloseTo(12, 1);
    expect(f.done.design ?? 0).toBe(0);
    expect(p.bugs).toBeGreaterThan(0);
    // a developer with no design points helps on the design at half speed once the dev is done
    work(s, founder, p, 'listings', { dev: 10 }, 25);
    expect(f.done.dev).toBe(210);
    expect(f.done.design).toBeGreaterThan(10);
    expect(f.done.design).toBeLessThan(30);
    expect(f.status).toBe('building');
    work(s, founder, p, 'listings', { dev: 10 }, 10);
    expect(f.status).toBe('live');
    expect(featureProgress(f)).toBe(1);
    expect(s.notices[0].text).toMatch(/Publication d’annonces/);
    expect(s.notices[0].target).toEqual({ tab: 'produits', id: p.id });
    expect(taskIsOpen(s, { kind: 'feature', productId: p.id, featureId: 'listings' })).toBe(false);
    expect(taskIsOpen(s, { kind: 'feature', productId: p.id, featureId: 'search' })).toBe(true);
  });

  it('fast mode goes about 35 % faster but leaves more bugs and debt', () => {
    const s = game();
    const careful = create(s, { name: 'A', featureIds: [] });
    const fast = create(s, { name: 'B', featureIds: [] });
    run(s, { type: 'product/addFeature', productId: careful.id, featureId: 'listings', mode: 'careful' });
    run(s, { type: 'product/addFeature', productId: fast.id, featureId: 'listings', mode: 'fast' });
    work(s, s.people[0], careful, 'listings', { dev: 1 }, 50);
    work(s, s.people[0], fast, 'listings', { dev: 1 }, 50);
    const ratio = (fast.features[0].done.dev ?? 0) / (careful.features[0].done.dev ?? 1);
    expect(ratio).toBeGreaterThan(1.3);
    expect(ratio).toBeLessThan(1.4);
    expect(fast.bugs).toBeGreaterThan(careful.bugs * 2.5);
    expect(fast.debt).toBeGreaterThan(careful.debt * 5);
  });

  it('debt slows development, careful people leave fewer bugs', () => {
    const s = game();
    const a = create(s, { name: 'A' });
    const b = create(s, { name: 'B' });
    b.debt = 50;
    const founder = s.people[0];
    work(s, founder, a, 'listings', { dev: 1 }, 30);
    work(s, founder, b, 'listings', { dev: 1 }, 30);
    expect((b.features[0].done.dev ?? 0) / (a.features[0].done.dev ?? 1)).toBeCloseTo(1 / 1.5, 2);

    const careful: Person = { ...founder, id: 'x', traits: ['careful'] };
    const quick: Person = { ...founder, id: 'y', traits: ['fast'] };
    const c = create(s, { name: 'C' });
    const d = create(s, { name: 'D' });
    work(s, careful, c, 'listings', { dev: 1 }, 30);
    work(s, quick, d, 'listings', { dev: 1 }, 30);
    expect(d.bugs).toBeCloseTo(c.bugs * (1.3 / 0.6), 5);
  });

  it('fixes bugs, pays back debt, supports users and prospects', () => {
    const s = game();
    const p = launched(s);
    const ctx = makeCtx(s, DATA);
    const founder = s.people[0];
    p.bugs = 10;
    p.debt = 0;
    for (let i = 0; i < 9; i++) applyWork(s, ctx, founder, { kind: 'bugs', productId: p.id }, { dev: 1 });
    expect(p.bugs).toBeCloseTo(7, 5);
    p.debt = 10;
    for (let i = 0; i < 50; i++) applyWork(s, ctx, founder, { kind: 'debt', productId: p.id }, { dev: 1 });
    expect(p.debt).toBe(0);
    expect(taskIsOpen(s, { kind: 'debt', productId: p.id })).toBe(false);

    p.users = 5000;
    const before = churnRate(productActor(s, DATA, p), 1);
    for (let i = 0; i < 40; i++) applyWork(s, ctx, founder, { kind: 'support', productId: p.id }, { sales: 1 });
    expect(supportCoverage(p)).toBeGreaterThan(0.9);
    expect(churnRate(productActor(s, DATA, p), 1)).toBeLessThan(before * 0.7);

    for (let i = 0; i < 9; i++) applyWork(s, ctx, founder, { kind: 'sales' }, { sales: 1 });
    expect(s.salesPush).toBe(9);
  });

  it('a founder alone builds the core features in 2 to 3 months', () => {
    const s = game();
    const p = create(s);
    const start = s.clock.day;
    while (p.features.some((f) => f.status !== 'live') && s.clock.day < start + 200) play(s, HOURS_PER_DAY, (st) => nextFeature(st, p.id));
    const days = s.clock.day - start;
    // 2 to 3 months (the same rule through the real team system: src/engine/integration.test.ts)
    expect(days).toBeGreaterThanOrEqual(60);
    expect(days).toBeLessThanOrEqual(92);
    // careful work leaves a handful of bugs, little debt
    expect(p.bugs).toBeGreaterThan(5);
    expect(p.bugs).toBeLessThan(25);
    expect(p.debt).toBeLessThan(5);
  });
});

describe('a product online', () => {
  /** founder builds, launches with 2 000 € of marketing, then fixes bugs and supports; buys servers when needed */
  function career(seed: number, months: number, opts: { marketing?: number; buyServers?: boolean; hosting?: string } = {}) {
    const s = game(seed);
    const p = create(s, { stack: { ...STACK, hosting: opts.hosting ?? 'own-servers' } });
    // the product and its founder alone: the garage moments (crises/garage.ts) are measured by the balance bot
    for (const d of [...GARAGE_MOMENTS, FIRST_HIRE]) crisesOf(s).fired[d.id] = s.clock.day;
    const snapshots: { day: number; users: number }[] = [];
    const end = s.clock.day + Math.round(months * 30.4);
    while (s.clock.day < end && s.status === 'playing') {
      play(s, HOURS_PER_DAY, (st) => (p.stage === 'building' ? nextFeature(st, p.id) : p.bugs > 3 ? { kind: 'bugs', productId: p.id } : { kind: 'support', productId: p.id }));
      if (p.stage === 'building' && p.features.every((f) => f.status === 'live')) {
        run(s, { type: 'product/launch', productId: p.id });
        run(s, { type: 'product/setMarketing', productId: p.id, budget: opts.marketing ?? 2000 });
      }
      if ((opts.buyServers ?? true) && p.stage === 'live' && p.load > 0.8) run(s, { type: 'product/addServer', productId: p.id });
      if (p.launchDay !== null) snapshots.push({ day: s.clock.day - p.launchDay, users: p.users });
    }
    const after = (days: number) => {
      const snap = snapshots.find((x) => x.day >= days);
      if (!snap) throw new Error(`the career stops before ${days} days online`);
      return snap.users;
    };
    return { s, p, after };
  }

  it('grows to a few thousand users in 3 months, then a founder alone plateaus under a few tens of thousands', () => {
    for (const seed of [1, 42, 2024]) {
      const { p, after } = career(seed, 16);
      expect(after(90)).toBeGreaterThan(2000);
      expect(after(90)).toBeLessThan(15000);
      expect(after(365)).toBeGreaterThan(5000);
      expect(after(365)).toBeLessThan(40000);
      // the tickets, the bugs and the incidents take all his time: the second half of the year barely grows
      // (a race lost to a competitor around the 9th month can make the 270-day point dip: hence the margin)
      expect(after(365)).toBeLessThan(after(270) * 1.45);
      // alone, part of his day goes to the users and the servers (team/load.ts): the quality slips a little
      expect(p.quality).toBeGreaterThan(50);
      expect(p.quality).toBeLessThan(90);
    }
  });

  it('without marketing it grows slower: a few thousand users after some months', () => {
    const { after } = career(42, 16, { marketing: 0 });
    const paid = career(42, 16).after;
    expect(after(180)).toBeGreaterThan(2000);
    expect(after(180)).toBeLessThan(10000);
    expect(after(365)).toBeLessThan(paid(365) * 0.7);
  });

  it('books revenue every day and keeps a monthly history', () => {
    const { s, p } = career(42, 10);
    const months = p.history;
    expect(months.length).toBeGreaterThan(5);
    const last = months.at(-1)!;
    // ~0.15 € per user and per month with options at the default price in 2000, a bit more as the years pass
    expect(last.revenue / last.users).toBeGreaterThan(0.1);
    expect(last.revenue / last.users).toBeLessThan(0.3);
    expect(revenuePerUser(s, DATA, p)).toBeGreaterThan(0.15);
    const booked = s.company.months.reduce((a, m) => a + (m.lines.revenue ?? 0), 0) + (s.company.current.lines.revenue ?? 0);
    const earned = months.reduce((a, m) => a + m.revenue, 0) + p.monthRevenue;
    expect(booked).toBeCloseTo(earned, 0);
    // monthRevenue restarted with the month
    expect(p.monthRevenue).toBeLessThan(last.revenue);
  });

  it('warns before the servers saturate, then breaks down and loses users', () => {
    const { s, p } = career(42, 9, { buyServers: false, hosting: 'shared-hosting', marketing: 3000 });
    expect(capacity(DATA, p)).toBe(3000);
    expect(p.load).toBeGreaterThan(1);
    const texts = s.notices.map((n) => n.text);
    const warn = texts.findIndex((t) => t.includes('chargés à'));
    // the outages of a fortnight are merged into one notice (systems/messages): count what they stand for
    const outages = s.notices.map((n, i) => (n.key === `outage:${p.id}` ? i : -1)).filter((i) => i >= 0);
    expect(warn).toBeGreaterThan(-1);
    expect(outages.reduce((a, i) => a + (s.notices[i].count ?? 1), 0)).toBeGreaterThan(3);
    // notices are newest first: the warning came before the first outage
    expect(warn).toBeGreaterThan(Math.max(...outages));
    expect(p.downtime).toBeGreaterThan(0);
    // stuck near the capacity: outages and churn hold it back
    expect(p.users).toBeLessThan(9000);
    expect(p.quality).toBeLessThan(65);
  });

  it('is deterministic for a seed', () => {
    const a = career(7, 8).s;
    const b = career(7, 8).s;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('keeps running inside the whole game for years without a product', () => {
    const s = game(3);
    simulateDays(s, 365 * 3);
    expect(s.status).toBe('playing');
  });
});

describe('common features', () => {
  it('can be added, planned and built like the features of the type', () => {
    const s = game();
    const p = create(s, { featureIds: ['listings', 'search', 'x-english'] });
    expect(p.features.map((f) => f.id)).toContain('x-english');
    // the common feature on accounts points to the type's own accounts
    expect(DATA.productTypes.find((t) => t.id === 'classifieds')!.features.find((f) => f.id === 'x-social-login')?.requires).toEqual(['accounts']);
    const ids = featureOptions(s, DATA, p).map((o) => o.def.id);
    expect(ids).toContain('x-referral');
    expect(ids).not.toContain('x-accounts');
    // later waves are listed but blocked until their date; a feature whose era is over is no longer offered
    expect(featureOptions(s, DATA, p).find((o) => o.def.id === 'x-mobile-app')?.blocked).toBe('« Application mobile » ne sera possible qu’à partir de septembre 2008.');
    expect(ids).toContain('x-rss');
    s.clock.day += 365 * 17;
    expect(featureOptions(s, DATA, p).map((o) => o.def.id)).not.toContain('x-rss');
    expect(dispatch(s, { type: 'product/addFeature', productId: p.id, featureId: 'x-rss', mode: 'careful' }).ok).toBe(false);
    expect(dispatch(s, { type: 'product/addFeature', productId: p.id, featureId: 'x-mobile-app', mode: 'careful' }).ok).toBe(true);
  });
});
