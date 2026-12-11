// Ecosystem: the catalogue of bricks, their creation, their effects by level and scale, dependency and outages,
// business clients and their contracts, prices too high, cutting a competitor's access, outside providers, old saves.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { Deal, GameState, Person, Product } from '../../core/types';
import { curveAt, dateToDay } from '../../core/util';
import { DATA } from '../../data';
import { BRICKS, BRICK_TYPES, USAGE_MODEL } from '../../data/platforms';
import { dispatch, newGame, simulateDays } from '../../game';
import { productActor } from '../products/rules';
import { clientsMonth, cutReputation, handleClientAccess, inquiryChance, leaveChance, newClientLead } from './clients';
import { NEUTRAL_EFFECTS, platformEffects } from './effects';
import { brickCreateBlock, brickPower, brickStrength, clearThirdPartyMemo, thirdParty, usageValue } from './rules';
import { SETUP } from '../products/testkit';

// ——— helpers ———

function game(seed = 7, year = 2000, month = 3): GameState {
  const s = newGame({ ...SETUP, seed });
  if (year !== 2000 || month !== 1) {
    s.clock.day = dateToDay(year, month, 6);
    // the competitors due by then (as the market system does every day)
    simulateDays(s, 1);
  }
  s.company.cash = 400000;
  return s;
}

/** a consumer product with its core built, live, with some users */
function liveProduct(s: GameState, users = 20000, typeId = 'classifieds', revenueModel = 'ads'): Product {
  const type = DATA.productTypes.find((t) => t.id === typeId)!;
  const r = dispatch(s, { type: 'product/create', name: `Site ${s.products.length + 1}`, typeId, stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel });
  if (!r.ok) throw new Error(r.reason);
  const p = s.products.find((x) => x.id === r.id)!;
  for (const f of p.features) (f.done = { ...f.total }), (f.status = 'live');
  dispatch(s, { type: 'product/launch', productId: p.id });
  p.users = users;
  p.servers = 50;
  return p;
}

function addPeople(s: GameState, n: number, role: Person['role'] = 'developer'): void {
  const f = s.people[0];
  for (let i = 0; i < n; i++) s.people.push({ ...f, id: `x${s.people.length}`, name: `Recrue ${i}`, role, founder: false, desk: s.people.length, salary: 2500, skills: { dev: 6, design: 4, sales: 7, management: 3 }, task: null, hiredDay: s.clock.day - 1 });
}

/** a live brick: core built (all features when full), plugged into the given products */
function brick(s: GameState, typeId: string, links: Product[] = [], opts: { full?: boolean; quality?: number } = {}): Product {
  const type = DATA.productTypes.find((t) => t.id === typeId)!;
  const r = dispatch(s, { type: 'product/create', name: `Brique ${s.products.length + 1}`, typeId, stack: { lang: 'java', db: 'mysql', hosting: 'own-servers' }, featureIds: type.features.filter((f) => f.core || (opts.full && (f.fromYear ?? 0) <= 2000 + (s.clock.day - dateToDay(2000, 1, 1)) / 365)).map((f) => f.id), revenueModel: 'usage' });
  if (!r.ok) throw new Error(r.reason);
  const b = s.products.find((x) => x.id === r.id)!;
  for (const f of b.features) (f.done = { ...f.total }), (f.status = 'live');
  dispatch(s, { type: 'product/launch', productId: b.id });
  b.quality = opts.quality ?? 75;
  b.servers = 20;
  for (const p of links) dispatch(s, { type: 'product/link', productId: b.id, targetId: p.id, on: true });
  return b;
}

/** a ready company: a live product and a team of three */
function company(seed = 7, year = 2000, month = 3): { s: GameState; p: Product } {
  const s = game(seed, year, month);
  const p = liveProduct(s);
  addPeople(s, 2);
  return { s, p };
}

function wonDeal(s: GameState, b: Product, extra: Partial<Deal> = {}): Deal {
  const d: Deal = { id: `d-${(b.deals ?? []).length}-${extra.name ?? 'x'}`, kind: 'business', name: 'Groupe Test', value: 0, work: 26, done: 26, status: 'won', day: s.clock.day - 200, expiresDay: s.clock.day, endDay: s.clock.day + 300, volume: 50000, ...extra };
  d.value = usageValue(s, b, d.volume ?? 0);
  (b.deals ??= []).unshift(d);
  return d;
}

// ——— the catalogue ———

describe('the catalogue of bricks', () => {
  it('has every family, from the web era to the 2020s, as product types of their own category', () => {
    const families = new Set(BRICKS.map((b) => b.family));
    for (const f of ['ads', 'payment', 'hosting', 'analytics', 'identity', 'reco', 'messaging', 'ai']) expect(families.has(f as never), f).toBe(true);
    const ids = BRICK_TYPES.map((t) => t.id);
    for (const id of ['pf-ad-server', 'pf-ad-network', 'pf-ssp', 'pf-dsp', 'pf-ad-exchange', 'pf-dmp', 'pf-gateway', 'pf-wallet', 'pf-mobile-pay', 'pf-hosting', 'pf-cloud', 'pf-cdn', 'pf-audience', 'pf-analytics', 'pf-identity', 'pf-reco', 'pf-messaging', 'pf-ai-models', 'pf-ai-api'])
      expect(ids).toContain(id);
    const year = (id: string) => BRICK_TYPES.find((t) => t.id === id)!.fromYear;
    expect(year('pf-ad-server')).toBe(2000);
    expect(year('pf-dsp')).toBe(2008);
    expect(year('pf-cloud')).toBe(2006);
    expect(year('pf-ai-models')).toBeGreaterThanOrEqual(2020);
    expect(DATA.productCategories?.some((c) => c.id === 'platform' && c.name === 'Plateformes et infrastructures')).toBe(true);
    expect(DATA.revenueModels).toContainEqual(USAGE_MODEL);
    for (const t of BRICK_TYPES) {
      expect(DATA.productTypes.find((x) => x.id === t.id)?.category, t.id).toBe('platform');
      expect(t.revenueModels).toEqual(['usage']);
    }
  });

  it('keeps the data sound: features, requirements, segments, rivals and the chain', () => {
    const techs = new Map(DATA.techs.map((t) => [t.id, t]));
    for (const t of BRICK_TYPES) {
      expect(t.features.length, t.id).toBeGreaterThanOrEqual(10);
      expect(t.segments.reduce((a, g) => a + g.share, 0)).toBeCloseTo(1, 5);
      const ids = new Set(t.features.map((f) => f.id));
      expect(ids.size, t.id).toBe(t.features.length);
      for (const f of t.features) {
        for (const r of f.requires ?? []) {
          expect(ids.has(r), `${t.id}/${f.id}`).toBe(true);
          if (f.core) expect(t.features.find((x) => x.id === r)?.core, `${t.id}/${f.id}`).toBe(true);
        }
        if (f.core) expect((f.fromYear ?? 0) <= t.fromYear, `${t.id}/${f.id}`).toBe(true);
        for (const g of t.segments) expect(f.value[g.id], `${t.id}/${f.id}`).toBeTypeOf('number');
        expect(f.blurb).not.toMatch(/'/);
        expect(f.name).not.toMatch(/'/);
      }
      expect(t.competitors.length, t.id).toBeGreaterThanOrEqual(2);
      for (const c of t.competitors) {
        expect(c.fromYear === undefined ? t.fromYear <= 2000 : c.fromYear >= t.fromYear, c.name).toBe(true);
        const year = Math.max(2000, c.fromYear ?? 2000, t.fromYear);
        expect(curveAt(techs.get(c.techId)!.curve, year), `${c.name} on ${c.techId}`).toBeGreaterThanOrEqual(0.02);
      }
      const def = BRICKS.find((b) => b.typeId === t.id)!;
      for (const n of def.needs ?? []) expect(BRICK_TYPES.find((x) => x.id === n)!.fromYear, `${t.id} needs ${n}`).toBeLessThanOrEqual(t.fromYear);
      for (const e of def.enablers ?? []) expect(DATA.enablers?.some((x) => x.id === e), e).toBe(true);
    }
  });

  it('costs two to three times a consumer product of 2000 at least to launch', () => {
    const coreDev = (id: string) => DATA.productTypes.find((t) => t.id === id)!.features.filter((f) => f.core).reduce((a, f) => a + (f.work.dev ?? 0), 0);
    const consumer = DATA.productTypes.filter((t) => t.fromYear <= 2000 && t.category !== 'platform').map((t) => coreDev(t.id));
    const avg = consumer.reduce((a, v) => a + v, 0) / consumer.length;
    for (const t of BRICK_TYPES) expect(coreDev(t.id), t.id).toBeGreaterThanOrEqual(2.5 * avg);
    for (const t of BRICK_TYPES) expect(coreDev(t.id), t.id).toBeGreaterThanOrEqual(2 * Math.max(...consumer));
  });
});

// ——— creation ———

describe('starting a brick', () => {
  it('is not a first product: it needs a live product, a team, the chain, the technologies of the era and money', () => {
    const s = game();
    expect(brickCreateBlock(s, DATA, 'pf-ad-server')).toMatch(/premier produit/);
    liveProduct(s);
    expect(brickCreateBlock(s, DATA, 'pf-ad-server')).toMatch(/au moins 3 personnes/);
    addPeople(s, 2);
    expect(brickCreateBlock(s, DATA, 'pf-ad-server')).toBeNull();
    expect(brickCreateBlock(s, DATA, 'classifieds')).toBeNull();
    // the chain: an ad network needs a live ad server
    s.clock.day = dateToDay(2001, 6, 4);
    expect(brickCreateBlock(s, DATA, 'pf-ad-network')).toMatch(/Serveur de publicité/);
    brick(s, 'pf-ad-server');
    expect(brickCreateBlock(s, DATA, 'pf-ad-network')).toBeNull();
    // money for the setup
    s.company.cash = 1000;
    expect(brickCreateBlock(s, DATA, 'pf-ad-network')).toMatch(/mise en place/);
  });

  it('waits for the technologies of the world (cloud on demand) and books the setup when created', () => {
    const { s } = company(7, 2006, 2);
    s.techs.cloud = { shift: 0, scale: 1 };
    expect(brickCreateBlock(s, DATA, 'pf-cloud')).toMatch(/cloud à la demande/);
    s.clock.day = dateToDay(2007, 3, 5);
    expect(brickCreateBlock(s, DATA, 'pf-cloud')).toBeNull();
    const before = s.company.current.lines.servers ?? 0;
    const r = dispatch(s, { type: 'product/create', name: 'Nuage', typeId: 'pf-cloud', stack: { lang: 'java', db: 'mysql', hosting: 'own-servers' }, featureIds: [], revenueModel: 'usage' });
    expect(r.ok).toBe(true);
    expect((s.company.current.lines.servers ?? 0) - before).toBe(60000);
    expect(s.products.at(-1)!.platform).toEqual({ links: [] });
  });

  it('plugs into the player’s products, never into itself nor into a closed product', () => {
    const { s, p } = company();
    const b = brick(s, 'pf-ad-server');
    expect(dispatch(s, { type: 'product/link', productId: b.id, targetId: p.id, on: true }).ok).toBe(true);
    expect(b.platform!.links).toEqual([p.id]);
    expect(dispatch(s, { type: 'product/link', productId: b.id, targetId: b.id, on: true }).ok).toBe(false);
    expect(dispatch(s, { type: 'product/link', productId: p.id, targetId: b.id, on: true })).toEqual({ ok: false, reason: `${p.name} n’est pas une brique.` });
    const other = brick(s, 'pf-audience');
    expect(dispatch(s, { type: 'product/link', productId: other.id, targetId: b.id, on: true }).ok).toBe(false);
    dispatch(s, { type: 'product/link', productId: b.id, targetId: p.id, on: false });
    expect(b.platform!.links).toEqual([]);
    const q = liveProduct(s, 1000, 'forum');
    dispatch(s, { type: 'product/close', productId: q.id });
    expect(dispatch(s, { type: 'product/link', productId: b.id, targetId: q.id, on: true }).ok).toBe(false);
  });
});

// ——— effects ———

describe('what a brick brings to the products plugged into it', () => {
  it('is neutral without bricks', () => {
    const { s, p } = company();
    const e = platformEffects(s, DATA, p);
    expect(e).toEqual({ ...NEUTRAL_EFFECTS, adNetworkFee: e.adNetworkFee, paymentFees: e.paymentFees, serverCost: e.serverCost });
    expect(e.conversion).toBe(1);
    expect(e.churn).toBe(1);
    expect(e.adCommission).toBeNull();
    // in 2000 the outside providers bill their normal price
    expect(e.paymentFees).toBe(1);
    expect(e.serverCost).toBe(1);
    expect(e.adNetworkFee).toBe(1);
  });

  it('grows with the level of the brick: its features and its quality', () => {
    const { s, p } = company(7, 2004, 3);
    const small = brick(s, 'pf-ad-server', [p]);
    const fresh = platformEffects(s, DATA, p);
    expect(fresh.adFill).toBeGreaterThan(1);
    expect(fresh.adPrice).toBeGreaterThan(1);
    expect(fresh.adCommission).not.toBeNull();
    dispatch(s, { type: 'product/link', productId: small.id, targetId: p.id, on: false });
    const full = brick(s, 'pf-ad-server', [p], { full: true, quality: 85 });
    expect(brickPower(s, DATA, full)).toBeGreaterThan(brickPower(s, DATA, small) + 0.2);
    const best = platformEffects(s, DATA, p);
    expect(best.adFill).toBeGreaterThan(fresh.adFill);
    expect(best.adCommission!).toBeLessThan(fresh.adCommission!);
  });

  it('grows with scale: a DSP is worth much more with millions of users behind it (the virtuous circle)', () => {
    const { s, p } = company(7, 2010, 3);
    s.products.forEach((x) => x.typeId === 'classifieds' && (x.users = 5000));
    // the chain first: ad server, then ad network
    brick(s, 'pf-ad-server');
    brick(s, 'pf-ad-network');
    const dsp = brick(s, 'pf-dsp', [p], { quality: 80 });
    const k1 = brickStrength(s, DATA, dsp);
    const e1 = platformEffects(s, DATA, p).adPrice;
    p.users = 3_000_000;
    const k2 = brickStrength(s, DATA, dsp);
    const e2 = platformEffects(s, DATA, p).adPrice;
    expect(k2).toBeGreaterThan(k1 * 3);
    expect(e2 - 1).toBeGreaterThan((e1 - 1) * 3);
    // the ad server leans little on scale
    const s2 = company(7, 2004, 3);
    const a = brick(s2.s, 'pf-ad-server', [s2.p]);
    s2.p.users = 5000;
    const small = brickStrength(s2.s, DATA, a);
    s2.p.users = 3_000_000;
    expect(brickStrength(s2.s, DATA, a)).toBeLessThan(small * 1.6);
  });

  it('turns identity into sign-ups and recommendation into users who stay, in the market', () => {
    const { s, p } = company(7, 2005, 3);
    const before = productActor(s, DATA, p);
    brick(s, 'pf-identity', [p], { full: true, quality: 85 });
    brick(s, 'pf-reco', [p], { full: true, quality: 85 });
    const after = productActor(s, DATA, p);
    expect(after.conversion!).toBeGreaterThan(before.conversion! * 1.04);
    expect(after.churn!).toBeLessThan(before.churn! * 0.95);
    // and the other numbers of the contract
    brick(s, 'pf-gateway', [p]);
    expect(platformEffects(s, DATA, p).paymentFees).toBeLessThan(0.95);
    brick(s, 'pf-audience', [p]);
    expect(platformEffects(s, DATA, p).analytics).toBeGreaterThan(0.1);
    brick(s, 'pf-hosting', [p]);
    expect(platformEffects(s, DATA, p).serverCost).toBeLessThan(1);
  });
});

describe('dependency', () => {
  it('a brick down hurts the products that depend on it', () => {
    const { s, p } = company(7, 2005, 3);
    const id = brick(s, 'pf-identity', [p], { quality: 80 });
    const up = platformEffects(s, DATA, p);
    id.downtime = 0.6;
    const down = platformEffects(s, DATA, p);
    expect(down.conversion).toBeLessThan(1);
    expect(down.churn).toBeGreaterThan(1);
    expect(down.conversion).toBeLessThan(up.conversion);
    // an outage notice for the products that depend on it
    id.outageHours = 10;
    simulateDays(s, 1);
    expect(s.notices.some((n) => n.text.includes(`${id.name} est en panne`))).toBe(true);
  });

  it('a brick of poor quality does more harm than good', () => {
    const { s, p } = company(7, 2005, 3);
    const reco = brick(s, 'pf-reco', [p], { quality: 20 });
    expect(brickPower(s, DATA, reco)).toBeLessThan(0);
    expect(platformEffects(s, DATA, p).churn).toBeGreaterThan(1);
    brick(s, 'pf-gateway', [p], { quality: 15 });
    expect(platformEffects(s, DATA, p).paymentFees).toBeGreaterThan(1);
  });
});

// ——— business clients ———

describe('business clients', () => {
  it('come as leads, the player’s competitors among them, priced by usage', () => {
    const { s } = company(7, 2002, 3);
    const b = brick(s, 'pf-ad-server', [s.products[0]], { full: true, quality: 80 });
    const ctx = makeCtx(s, DATA);
    const leads = Array.from({ length: 30 }, () => newClientLead(s, ctx, b));
    const rivals = leads.filter((d) => d.client);
    expect(rivals.length).toBeGreaterThan(5);
    expect(leads.length - rivals.length).toBeGreaterThan(5);
    for (const d of rivals) {
      const c = s.competitors.find((x) => x.id === d.client)!;
      // only competitors that sell ads need an ad server
      expect(DATA.productTypes.find((t) => t.id === c.typeId)!.revenueModels).toContain('ads');
      expect(d.volume).toBe(c.users);
      expect(d.value).toBe(usageValue(s, b, c.users));
    }
  });

  it('are signed by the salespeople through the usual pipeline, pay every month, and the competitors pay out of their cash', () => {
    const { s } = company(7, 2002, 3);
    addPeople(s, 1, 'sales');
    const b = brick(s, 'pf-ad-server', [s.products[0]], { full: true, quality: 85 });
    const seller = s.people.at(-1)!;
    dispatch(s, { type: 'team/assign', personId: seller.id, task: { kind: 'sales' } });
    s.founder.reputation = 60;
    simulateDays(s, 240);
    const won = (b.deals ?? []).filter((d) => d.status === 'won' || d.status === 'ended');
    expect(won.length).toBeGreaterThan(0);
    expect(b.history.some((m) => m.revenue > 0)).toBe(true);
    // a competitor client pays the player out of its own cash
    // (a competitor without a contract yet: otherwise it pays its other contracts in the same month)
    const c = s.competitors.find((x) => x.alive && x.users > 5000 && !x.typeId.startsWith('pf-') && !(b.deals ?? []).some((y) => y.client === x.id && y.status === 'won'))!;
    const d = wonDeal(s, b, { client: c.id, name: c.name, volume: c.users });
    const cash = c.cash;
    clientsMonth(s, makeCtx(s, DATA), b);
    if (d.status === 'won') expect(c.cash).toBeCloseTo(cash - d.value, 0);
  });

  it('leave when prices are too high', () => {
    const { s } = company(7, 2003, 3);
    const b = brick(s, 'pf-ad-server', [s.products[0]], { full: true, quality: 80 });
    const d = wonDeal(s, b);
    const normal = leaveChance(s, DATA, b, d);
    b.price = 250;
    const high = leaveChance(s, DATA, b, d);
    expect(normal).toBeLessThan(0.03);
    expect(high).toBeGreaterThan(normal * 5);
    // over a year, most clients leave at 250 %, few at the market price
    const left = (price: number) => {
      const g = company(11, 2003, 3);
      const x = brick(g.s, 'pf-ad-server', [g.s.products[0]], { full: true, quality: 80 });
      x.price = price;
      const deals = Array.from({ length: 30 }, (_, i) => wonDeal(g.s, x, { name: `Client ${i}`, endDay: g.s.clock.day + 2000 }));
      for (let m = 0; m < 12; m++) clientsMonth(g.s, makeCtx(g.s, DATA), x);
      return deals.filter((z) => z.status === 'ended').length;
    };
    expect(left(250)).toBeGreaterThan(left(100) + 8);
  });

  it('a rival cheaper and better draws the clients away', () => {
    const { s } = company(7, 2003, 3);
    const b = brick(s, 'pf-ad-server', [s.products[0]], { quality: 60 });
    const d = wonDeal(s, b);
    const before = leaveChance(s, DATA, b, d);
    for (const c of s.competitors.filter((x) => x.typeId === 'pf-ad-server')) (c.priceLevel = 0.25), (c.quality = 80);
    expect(leaveChance(s, DATA, b, d)).toBeGreaterThan(before * 1.5);
  });
});

describe('cutting a competitor’s access', () => {
  it('hurts the competitor, helps the player’s product on its market, costs reputation and may bring the regulator', () => {
    const { s, p } = company(7, 2003, 3);
    const b = brick(s, 'pf-ad-server', [p], { full: true, quality: 80 });
    const c = s.competitors.find((x) => x.alive && x.typeId === 'classifieds')!;
    c.users = 100000;
    const d = wonDeal(s, b, { client: c.id, name: c.name, volume: c.users });
    const rep = s.founder.reputation;
    const users = p.users;
    const quality = c.quality;
    const lost = cutReputation(s, b);
    expect(handleClientAccess(s, makeCtx(s, DATA), b, d.id, 'cut').ok).toBe(true);
    expect(d.status).toBe('ended');
    expect(d.cutDay).toBe(s.clock.day);
    expect(c.users).toBe(88000);
    expect(c.quality).toBe(quality - 8);
    expect(p.users).toBe(users + 4800);
    expect(s.founder.reputation).toBe(rep - lost);
    // a fictional client can't be cut, a cut client can't be cut twice
    const f = wonDeal(s, b, { name: 'Groupe Fictif' });
    expect(handleClientAccess(s, makeCtx(s, DATA), b, f.id, 'cut').ok).toBe(false);
    expect(handleClientAccess(s, makeCtx(s, DATA), b, d.id, 'cut').ok).toBe(false);
    // the other competitor clients fear being next
    const other = s.competitors.find((x) => x.alive && x.id !== c.id && x.typeId === 'classifieds')!;
    const o = wonDeal(s, b, { client: other.id, name: other.name, volume: other.users });
    const calm = leaveChance({ ...s, ecosystem: { inquiries: [], marks: {} } }, DATA, b, o);
    expect(leaveChance(s, DATA, b, o)).toBeGreaterThan(calm + 0.05);
  });

  it('brings the regulator more often for a dominant brick, and a fine unless access comes back', () => {
    const { s, p } = company(7, 2003, 3);
    const b = brick(s, 'pf-ad-server', [p], { full: true, quality: 80 });
    b.users = 100;
    const weak = inquiryChance(s, b);
    b.users = 50000;
    expect(inquiryChance(s, b)).toBeGreaterThan(weak + 0.4);
    // cut until an inquiry opens
    const rivals = s.competitors.filter((x) => x.alive && !x.typeId.startsWith('pf-') && x.users > 2000).slice(0, 6);
    for (const c of rivals) {
      const d = wonDeal(s, b, { client: c.id, name: c.name, volume: c.users });
      handleClientAccess(s, makeCtx(s, DATA), b, d.id, 'cut');
      if (s.ecosystem!.inquiries.length) break;
    }
    const q = s.ecosystem!.inquiries[0];
    expect(q.status).toBe('open');
    const other = s.company.current.lines.other ?? 0;
    simulateDays(s, 95);
    expect(q.status).toBe('fined');
    const fines = s.company.months.reduce((a, m) => a + (m.lines.other ?? 0), 0) + (s.company.current.lines.other ?? 0) - other;
    expect(fines).toBeGreaterThanOrEqual(q.fine!);
    expect(q.fine!).toBeGreaterThanOrEqual(20000);
  });

  it('giving access back drops the inquiry and the client pays again', () => {
    const { s, p } = company(7, 2003, 3);
    const b = brick(s, 'pf-ad-server', [p], { full: true, quality: 80 });
    b.users = 80000;
    const c = s.competitors.find((x) => x.alive && x.typeId === 'classifieds')!;
    const d = wonDeal(s, b, { client: c.id, name: c.name, volume: c.users });
    handleClientAccess(s, makeCtx(s, DATA), b, d.id, 'cut');
    s.ecosystem!.inquiries.unshift({ id: 'q-test', brickId: b.id, dealId: d.id, client: d.name, day: s.clock.day, endDay: s.clock.day + 90, status: 'open' });
    expect(dispatch(s, { type: 'product/platformClient', productId: b.id, dealId: d.id, action: 'restore' }).ok).toBe(true);
    expect(d.status).toBe('won');
    expect(d.cutDay).toBeUndefined();
    expect(s.ecosystem!.inquiries.every((q) => q.status !== 'open')).toBe(true);
    simulateDays(s, 95);
    expect(s.ecosystem!.inquiries.some((q) => q.status === 'fined')).toBe(false);
  });
});

// ——— outside providers ———

describe('outside providers', () => {
  it('bill their normal price early on, then squeeze as one of them dominates a mature market', () => {
    const s = game(7, 2010, 3);
    liveProduct(s);
    clearThirdPartyMemo();
    const early = game(7, 2000, 3);
    expect(thirdParty(early, 'payment').markup).toBe(1);
    const pay = s.competitors.filter((c) => c.alive && c.typeId.startsWith('pf-gateway'));
    pay[0].users = 90000;
    for (const c of pay.slice(1)) c.users = 5000;
    clearThirdPartyMemo();
    const t = thirdParty(s, 'payment');
    expect(t.name).toBe(pay[0].name);
    expect(t.markup).toBeGreaterThan(1.12);
    // the player's products pay it where they have no brick of their own
    expect(platformEffects(s, DATA, s.products[0]).paymentFees).toBeCloseTo(t.markup, 5);
  });

  it('are kept in check by a brick of the player that holds a real share, and skipped by the products it serves', () => {
    const { s, p } = company(7, 2010, 3);
    const pay = s.competitors.filter((c) => c.alive && c.typeId === 'pf-gateway');
    pay[0].users = 90000;
    clearThirdPartyMemo();
    const squeezed = thirdParty(s, 'payment').markup;
    const g = brick(s, 'pf-gateway', [p], { quality: 80 });
    g.users = 80000;
    clearThirdPartyMemo();
    expect(thirdParty(s, 'payment').markup).toBeLessThan(squeezed - 0.05);
    const e = platformEffects(s, DATA, p);
    expect(e.paymentFees).toBeLessThan(1);
    // ads: no ad-tech of his own, the outside network takes more
    expect(e.adNetworkFee).toBeGreaterThan(1);
    brick(s, 'pf-ad-server', [p]);
    expect(platformEffects(s, DATA, p).adNetworkFee).toBe(1);
  });
});

// ——— saves ———

describe('an older save', () => {
  it('loads without the ecosystem and goes on: rivals appear, effects are neutral, bricks can be built', () => {
    const s0 = game(5, 2000, 2);
    const p0 = liveProduct(s0, 8000);
    simulateDays(s0, 20);
    // what a save made before the ecosystem looks like
    const old = JSON.parse(JSON.stringify(s0)) as GameState;
    old.competitors = old.competitors.filter((c) => !c.typeId.startsWith('pf-'));
    delete old.ecosystem;
    for (const p of old.products) delete p.platform;
    for (const p of old.products) for (const d of p.deals ?? []) (delete d.client, delete d.volume, delete d.cutDay);
    const s = JSON.parse(JSON.stringify(old)) as GameState;
    const p = s.products.find((x) => x.id === p0.id)!;
    const e = platformEffects(s, DATA, p);
    expect(e.conversion).toBe(1);
    expect(e.churn).toBe(1);
    simulateDays(s, 5);
    expect(s.competitors.some((c) => c.typeId === 'pf-ad-server')).toBe(true);
    addPeople(s, 2);
    s.company.cash = 100000;
    const r = dispatch(s, { type: 'product/create', name: 'Régie', typeId: 'pf-ad-server', stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, featureIds: [], revenueModel: 'usage' });
    if (!r.ok) throw new Error(r.reason);
    expect(dispatch(s, { type: 'product/link', productId: r.id!, targetId: p.id, on: true }).ok).toBe(true);
    simulateDays(s, 40);
    expect(s.status).toBe('playing');
  });
});
