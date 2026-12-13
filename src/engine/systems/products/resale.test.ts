// Selling one product: refusals, buyers and their offers, the price by era, and what an accepted offer does (money in,
// a competitor held by the buyer, the dedicated team dissolved, the servers freed).
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { Crisis } from '../../core/crisisTypes';
import type { GameState, Person, Product } from '../../core/types';
import { dateToDay } from '../../core/util';
import { DATA } from '../../data';
import { dispatch } from '../../game';
import { game, run } from './testkit';
import { onSale, pendingOffers, productSaleRefusal, productValue, resaleDay, SALE_ARRIVAL, SALE_OFFER_DAYS } from './resale';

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
function hire(s: GameState, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `rs${++n}`,
    name: 'Lina Perrin',
    role: 'developer',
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

/** lets the buyers come: every planned offer arrives */
function buyersCome(s: GameState, p: Product): void {
  s.clock.day = Math.max(...p.sale!.arrivals);
  resaleDay(s, makeCtx(s, DATA));
}

describe('selling a product', () => {
  it('cannot sell a product in construction, nor during a crisis about it', () => {
    const s = game();
    const type = DATA.productTypes.find((t) => t.id === 'classifieds')!;
    const id = run(s, { type: 'product/create', name: 'Chantier', typeId: 'classifieds', stack: STACK, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: type.revenueModels[0] });
    const building = s.products.find((x) => x.id === id)!;
    const r = dispatch(s, { type: 'product/putOnSale', productId: building.id });
    expect(r.ok).toBe(false);
    expect(productSaleRefusal(s, building)).toContain('en construction');

    const p = live(s, 'forum', 30_000);
    s.crises = { list: [{ id: 'cr1', title: 'Fuite de données', tone: 'bad', status: 'open', productId: p.id } as Crisis], effects: [], focus: null, fired: {}, flags: {} };
    expect(dispatch(s, { type: 'product/putOnSale', productId: p.id }).ok).toBe(false);
    expect(productSaleRefusal(s, p)).toContain('Fuite de données');
    s.crises.list[0].status = 'answered';
    expect(productSaleRefusal(s, p)).toBeNull();
  });

  it('puts a product up for sale: one to three buyers come within two to six weeks, each offer open for a while', () => {
    const s = game();
    s.clock.day = dateToDay(2003, 6, 2);
    const p = live(s, 'classifieds', 60_000, 'Troczone');
    p.history.push({ month: 40, users: 40_000, revenue: 6000, quality: 60 }, { month: 41, users: 50_000, revenue: 7000, quality: 62 }, { month: 42, users: 60_000, revenue: 8000, quality: 65 });
    const start = s.clock.day;
    run(s, { type: 'product/putOnSale', productId: p.id });
    expect(onSale(p)).toBe(true);
    expect(dispatch(s, { type: 'product/putOnSale', productId: p.id }).ok).toBe(false);
    const arrivals = [...p.sale!.arrivals];
    expect(arrivals.length).toBeGreaterThanOrEqual(1);
    expect(arrivals.length).toBeLessThanOrEqual(3);
    for (const d of arrivals) {
      expect(d - start).toBeGreaterThanOrEqual(SALE_ARRIVAL[0]);
      expect(d - start).toBeLessThanOrEqual(SALE_ARRIVAL[1]);
    }
    buyersCome(s, p);
    const offers = pendingOffers(p);
    expect(offers.length).toBe(arrivals.length);
    expect(new Set(offers.map((o) => o.buyerId)).size).toBe(offers.length);
    for (const o of offers) {
      expect(['rival', 'giant', 'fund']).toContain(o.kind);
      expect(o.price).toBeGreaterThan(0);
      expect(o.expiresDay).toBe(o.day + SALE_OFFER_DAYS);
    }
    // the offers reach the bell, with the sale screen as target
    expect(s.notices.some((x) => x.target?.id === `${p.id}:sale` && x.level === 'act')).toBe(true);
    // they expire
    s.clock.day += SALE_OFFER_DAYS + 1;
    resaleDay(s, makeCtx(s, DATA));
    expect(pendingOffers(p)).toHaveLength(0);
    expect(onSale(p)).toBe(false);
    // and the product can be put up for sale again
    expect(dispatch(s, { type: 'product/putOnSale', productId: p.id }).ok).toBe(true);
  });

  it('the price follows the era: dear in the bubble, low after the crash and in 2008', () => {
    const value = (day: number) => {
      const s = game();
      s.clock.day = day;
      const p = live(s, 'classifieds', 50_000);
      p.history.push({ month: 0, users: 50_000, revenue: 10_000, quality: 65 });
      return productValue(s, DATA, p).value;
    };
    const bubble = value(dateToDay(2000, 2, 1));
    const crash = value(dateToDay(2002, 6, 1));
    const calm = value(dateToDay(2007, 6, 1));
    const crisis = value(dateToDay(2008, 11, 1));
    expect(bubble).toBeGreaterThan(crash * 4);
    expect(calm).toBeGreaterThan(crash * 1.5);
    expect(crisis).toBeLessThan(calm * 0.85);
  });

  it('growth, market share, quality and margin raise the price', () => {
    const s = game();
    s.clock.day = dateToDay(2005, 3, 1);
    const p = live(s, 'classifieds', 50_000);
    p.history.push({ month: 60, users: 50_000, revenue: 10_000, quality: 65 });
    const base = productValue(s, DATA, p).value;
    p.quality = 95;
    expect(productValue(s, DATA, p).value).toBeGreaterThan(base);
    p.quality = 65;
    p.history.unshift({ month: 58, users: 25_000, revenue: 6000, quality: 60 }, { month: 59, users: 35_000, revenue: 8000, quality: 62 });
    expect(productValue(s, DATA, p).value).toBeGreaterThan(base);
  });

  it('an accepted offer: money in, the product becomes a competitor held by its buyer, its team is freed', () => {
    const s = game();
    s.clock.day = dateToDay(2004, 3, 1);
    const p = live(s, 'classifieds', 80_000, 'Troczone');
    const other = live(s, 'forum', 5000, 'Causerie');
    p.history.push({ month: 50, users: 80_000, revenue: 12_000, quality: 65 });
    const lead = hire(s, { role: 'product' });
    const dev = hire(s, { task: { kind: 'board', productId: p.id } });
    const helper = hire(s, { task: { kind: 'board', productId: other.id } });
    const teamId = run(s, { type: 'team/createTeam', name: 'Équipe Troczone', leadId: lead.id, memberIds: [dev.id], productId: p.id });
    const subId = run(s, { type: 'team/createTeam', name: 'Mobile', leadId: null, memberIds: [helper.id], parentId: teamId });
    p.host = 'cloud';
    run(s, { type: 'product/putOnSale', productId: p.id });
    buyersCome(s, p);
    const o = pendingOffers(p)[0];
    const cash = s.company.cash;
    const rep = s.founder.reputation;
    const people = s.people.length;
    const competitors = s.competitors.length;
    run(s, { type: 'product/answerSale', productId: p.id, offerId: o.id, accept: true });
    // the money, on its own ledger line
    expect(s.company.cash).toBeCloseTo(cash + o.price, 0);
    expect(s.company.current.lines.productSale).toBe(o.price);
    // the product leaves, with its users, as a competitor of the buyer
    expect(p.stage).toBe('closed');
    expect(p.users).toBe(0);
    expect(p.sold).toEqual({ buyer: o.buyer, price: o.price, day: s.clock.day });
    expect(s.competitors).toHaveLength(competitors + 1);
    const c = s.competitors.at(-1)!;
    expect(c).toMatchObject({ name: 'Troczone', typeId: 'classifieds', users: 80_000, owner: o.buyer, alive: true });
    // the team: dissolved, its people stay, their work on the product stops, its sub-team moves up
    expect(s.people).toHaveLength(people);
    expect(s.org!.teams!.some((t) => t.id === teamId)).toBe(false);
    expect(dev.task).toBeNull();
    expect(dev.teamId).toBeUndefined();
    expect(s.org!.teams!.find((t) => t.id === subId)!.parent).toBeUndefined();
    expect(helper.task).toEqual({ kind: 'board', productId: other.id });
    // the servers: detached from its host
    expect(p.host).toBeUndefined();
    // the other offers are closed, the founder gains a little reputation on a good sale, news and notice
    expect(pendingOffers(p)).toHaveLength(0);
    expect(s.founder.reputation).toBeGreaterThanOrEqual(rep);
    expect(s.news[0].title).toBe(`${o.buyer} rachète ton produit Troczone`);
    expect(s.notices.some((x) => x.text.startsWith(`${o.buyer} rachète ton produit Troczone`))).toBe(true);
    // the other products go on
    expect(other.stage).toBe('live');
  });

  it('a refused offer stays refused; taking the product off the market turns the others down', () => {
    const s = game();
    s.clock.day = dateToDay(2004, 3, 1);
    const p = live(s, 'classifieds', 80_000);
    p.history.push({ month: 50, users: 80_000, revenue: 12_000, quality: 65 });
    run(s, { type: 'product/putOnSale', productId: p.id });
    buyersCome(s, p);
    const [first] = pendingOffers(p);
    run(s, { type: 'product/answerSale', productId: p.id, offerId: first.id, accept: false });
    expect(first.status).toBe('rejected');
    expect(dispatch(s, { type: 'product/answerSale', productId: p.id, offerId: first.id, accept: true }).ok).toBe(false);
    if (onSale(p)) run(s, { type: 'product/stopSale', productId: p.id });
    expect(onSale(p)).toBe(false);
    expect(p.stage).toBe('live');
  });
});
