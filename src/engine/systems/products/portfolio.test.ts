// The portfolio: several products, their synergies, a market that runs out of customers, the course of each product,
// sale and merge, and the team and marketing spread among the products.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product, Role } from '../../core/types';
import { dateToDay } from '../../core/util';
import { DATA } from '../../data';
import { dispatch } from '../../game';
import { game, run } from './testkit';
import { marketingSplit, marketView, mergeShare, portfolioChurn, portfolioMonth, portfolioRow, portfolioUsers, saleOffer, spreadTeam, stanceOf, dedicatedTeam } from './portfolio';
import { headsDay } from '../team/heads';
import { potentialAt } from '../market/model';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' };

function live(s: GameState, typeId: string, users: number, name = `P${s.products.length}`): Product {
  const type = DATA.productTypes.find((t) => t.id === typeId)!;
  const id = run(s, { type: 'product/create', name, typeId, stack: STACK, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: type.revenueModels[0] });
  const p = s.products.find((x) => x.id === id)!;
  for (const f of p.features) {
    f.done = { ...f.total };
    f.status = 'live';
  }
  run(s, { type: 'product/launch', productId: p.id });
  p.users = users;
  p.quality = 65;
  return p;
}

let n = 0;
function hire(s: GameState, role: Role, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `pf${++n}`,
    name: 'Lina Perrin',
    role,
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 5, design: 3, sales: 5, management: 4 },
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 2500,
    energy: 100,
    morale: 70,
    task: null,
    desk: -1,
    hiredDay: s.clock.day,
    ...over,
  };
  s.people.push(p);
  return p;
}

describe('portfolio', () => {
  it('the users of a big product discover the second one; one account for everything doubles it', () => {
    const s = game();
    s.clock.day = dateToDay(2003, 3, 1);
    const big = live(s, 'classifieds', 2_000_000, 'Troczone');
    const second = live(s, 'forum', 0, 'Causerie');
    const pot = potentialAt(s, DATA, second.typeId);
    const alone = portfolioUsers(s, DATA, big, potentialAt(s, DATA, big.typeId));
    const fed = portfolioUsers(s, DATA, second, pot);
    expect(fed).toBeGreaterThan(200);
    // the small one brings little to the big one
    expect(alone).toBeLessThan(fed);
    // one account: the identity brick plugged into both
    s.products.push({ ...JSON.parse(JSON.stringify(second)), id: 'brick', name: 'Compte', typeId: 'pf-identity', stage: 'live', users: 0, platform: { links: [big.id, second.id] } });
    expect(portfolioUsers(s, DATA, second, pot)).toBeCloseTo(fed * 2, 0);
    // users of several products leave less
    expect(portfolioChurn(s, second)).toBeLessThan(1);
  });

  it('a market just opened is a wave: it brings newcomers on its own for a few years', () => {
    const s = game();
    const blog = DATA.productTypes.find((t) => t.id === 'blog')!;
    s.clock.day = dateToDay(Math.floor(blog.fromYear) + 1, 1, 1);
    const p = live(s, 'blog', 0, 'Carnet');
    expect(marketView(s, DATA, 'blog')!.stage).toBe('wave');
    expect(portfolioUsers(s, DATA, p, 1_000_000)).toBeGreaterThan(0);
    s.clock.day = dateToDay(Math.floor(blog.fromYear) + 5, 1, 1);
    expect(portfolioUsers(s, DATA, p, 1_000_000)).toBe(0);
  });

  it('a market that runs out of customers says so once, and points to a second product', () => {
    const s = game();
    s.clock.day = dateToDay(2004, 1, 1);
    const p = live(s, 'classifieds', 100000);
    // the market is full
    p.users = Math.round(potentialAt(s, DATA, 'classifieds'));
    expect(marketView(s, DATA, 'classifieds')!.stage).toBe('stalling');
    const ctx = makeCtx(s, DATA);
    portfolioMonth(s, ctx);
    portfolioMonth(s, ctx);
    const notes = s.notices.filter((x) => x.text.includes('s’essouffle'));
    expect(notes).toHaveLength(1);
    expect(notes[0].text).toContain('deuxième produit');
    expect(notes[0].target?.id).toBe('portfolio');
  });

  it('compares the products: growth, revenue, costs, margin, team', () => {
    const s = game();
    const p = live(s, 'classifieds', 20000);
    p.history.push({ month: 0, users: 10000, revenue: 1000, quality: 60 }, { month: 1, users: 15000, revenue: 2000, quality: 60 }, { month: 2, users: 20000, revenue: 3000, quality: 60 });
    const dev = hire(s, 'developer', { task: { kind: 'board', productId: p.id }, salary: 2600 });
    const row = portfolioRow(s, DATA, p);
    expect(row.growth).toBeCloseTo(1, 5);
    expect(row.revenue).toBe(3000);
    expect(row.team).toContain(dev);
    expect(row.costs.team).toBe(2600);
    expect(row.margin).toBeCloseTo(3000 - row.costs.total, 5);
    expect(stanceOf(p)).toBe('steady');
  });

  it('sells a product: the cash comes in, the buyer takes the users, the team is free', () => {
    const s = game();
    s.clock.day = dateToDay(2002, 6, 1);
    const p = live(s, 'classifieds', 50000);
    live(s, 'forum', 5000);
    p.history.push({ month: 28, users: 50000, revenue: 10000, quality: 60 });
    const dev = hire(s, 'developer', { task: { kind: 'board', productId: p.id } });
    const offer = saleOffer(s, DATA, p);
    expect(offer.price).toBeGreaterThan(0);
    const buyerUsers = offer.buyer?.users ?? 0;
    const cash = s.company.cash;
    run(s, { type: 'product/sell', productId: p.id });
    expect(p.stage).toBe('closed');
    expect(s.company.cash).toBeCloseTo(cash + offer.price, 0);
    if (offer.buyer) expect(offer.buyer.users).toBeGreaterThan(buyerUsers);
    expect(dev.task).toBeNull();
    expect(s.company.current.lines.acquisitions).toBeLessThan(0);
  });

  it('merges a product into another: part of its users follow', () => {
    const s = game();
    const a = live(s, 'classifieds', 40000);
    const b = live(s, 'classifieds', 10000);
    const share = mergeShare(s, DATA, b, a);
    expect(share).toBeGreaterThan(0.8);
    run(s, { type: 'product/merge', productId: b.id, intoId: a.id });
    expect(b.stage).toBe('closed');
    expect(a.users).toBe(40000 + Math.round(10000 * share));
    expect(dispatch(s, { type: 'product/merge', productId: a.id, intoId: a.id }).ok).toBe(false);
  });

  it('the course of a product: harvest stops its advertising, the product manager aims for revenue', () => {
    const s = game();
    const p = live(s, 'classifieds', 30000);
    p.marketing = 800;
    p.board!.auto = true;
    run(s, { type: 'product/setStance', productId: p.id, stance: 'harvest' });
    expect(p.marketing).toBe(0);
    expect(p.board!.heading).toBe('revenue');
    run(s, { type: 'product/setStance', productId: p.id, stance: 'grow' });
    expect(p.board!.heading).toBe('growth');
  });

  it('spreads the team by the course of each product', () => {
    const s = game();
    const a = live(s, 'classifieds', 30000);
    const b = live(s, 'forum', 3000);
    const devs = [0, 1, 2, 3, 4, 5].map(() => hire(s, 'developer', { task: { kind: 'board', productId: a.id } }));
    run(s, { type: 'product/setStance', productId: a.id, stance: 'harvest' });
    run(s, { type: 'product/setStance', productId: b.id, stance: 'grow' });
    const moved = spreadTeam(s);
    expect(moved.length).toBeGreaterThan(2);
    const onB = devs.filter((d) => d.task && 'productId' in d.task && d.task.productId === b.id).length;
    expect(onB).toBeGreaterThan(3);
    // the people on the machines are left alone
    const admin = hire(s, 'developer', { task: { kind: 'infra' } });
    run(s, { type: 'team/spread' });
    expect(admin.task?.kind).toBe('infra');
  });

  it('the dedicated team is the unit: one team per product, a loan comes home, the team follows a merge', () => {
    const s = game();
    const a = live(s, 'classifieds', 30000);
    const b = live(s, 'forum', 3000);
    const pm = hire(s, 'product', { task: { kind: 'pm' } });
    run(s, { type: 'product/setManager', productId: b.id, personId: pm.id });
    const devs = [0, 1, 2, 3].map(() => hire(s, 'developer', { task: { kind: 'board', productId: a.id } }));
    run(s, { type: 'team/spread' });
    const ta = dedicatedTeam(s, a)!;
    const tb = dedicatedTeam(s, b)!;
    expect(ta.name).toBe(`Équipe ${a.name}`);
    expect(tb.lead).toBe(pm.id);
    for (const d of devs) expect([ta.id, tb.id]).toContain(d.teamId);
    expect(devs.some((d) => d.teamId === tb.id)).toBe(true);
    // a developer of A lent to B for a while: the next spread brings them home
    const lent = devs.find((d) => d.teamId === ta.id)!;
    run(s, { type: 'team/assign', personId: lent.id, task: { kind: 'board', productId: b.id } });
    expect(portfolioRow(s, DATA, b).lentIn).toBe(1);
    expect(portfolioRow(s, DATA, a).lentOut).toBe(1);
    run(s, { type: 'team/spread' });
    expect(lent.task).toEqual({ kind: 'board', productId: a.id });
    expect(lent.teamId).toBe(ta.id);
    // B merges into A: its team joins A's, B's team is gone
    const ofB = devs.filter((d) => d.teamId === tb.id);
    run(s, { type: 'product/merge', productId: b.id, intoId: a.id });
    for (const d of ofB) expect(d.teamId).toBe(ta.id);
    expect(dedicatedTeam(s, b)).toBeUndefined();
  });

  it('the head of marketing splits the envelope and the marketers between the products', () => {
    const s = game();
    s.company.cash = 500000;
    const a = live(s, 'classifieds', 30000, 'Troczone');
    const b = live(s, 'forum', 3000, 'Causerie');
    run(s, { type: 'product/setStance', productId: b.id, stance: 'grow' });
    const head = hire(s, 'marketing', { skills: { dev: 1, design: 2, sales: 7, management: 6 } });
    hire(s, 'marketing');
    run(s, { type: 'team/setHead', domain: 'marketing', personId: head.id });
    run(s, { type: 'team/setMarketingBudget', amount: 6000 });
    const split = marketingSplit(s, DATA);
    expect(split[0].product.id).toBe(b.id);
    s.clock.day = dateToDay(2000, 2, 1);
    headsDay(s, makeCtx(s, DATA));
    const on = (p: Product) => s.people.filter((x) => x.task?.kind === 'marketing' && x.task.productId === p.id).length;
    expect(on(a)).toBeGreaterThan(0);
    expect(on(b)).toBeGreaterThan(0);
    expect((a.campaigns ?? []).length + (b.campaigns ?? []).length).toBeGreaterThan(0);
  });
});
