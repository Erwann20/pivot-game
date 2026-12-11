import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product } from '../../core/types';
import { dateToDay } from '../../core/util';
import { DATA } from '../../data';
import { dispatch } from '../../game';
import { adsClimate, arpuTrend, priceFactorOf, priceLevelOf, revenueModel } from '../market/model';
import { productActor, revenuePerUser } from '../products/rules';
import { game, run } from '../products/testkit';
import { adMarket, adsView, CONSENT, moneyEffects, moneySettings, monetizationDay, previewMoney, subView } from '.';
import { NEUTRAL_EFFECTS } from '../platforms/effects';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

/** a live product of a type with its core features built, on a given day */
function live(s: GameState, typeId: string, model: string, day = dateToDay(2001, 3, 1)): Product {
  s.clock.day = day;
  const type = DATA.productTypes.find((t) => t.id === typeId)!;
  const id = run(s, { type: 'product/create', name: `P${s.products.length}`, typeId, stack: STACK, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: model });
  const p = s.products.find((x) => x.id === id)!;
  for (const f of p.features) {
    f.done = { ...f.total };
    f.status = 'live';
  }
  run(s, { type: 'product/launch', productId: p.id });
  p.users = 30000;
  p.quality = 65;
  return p;
}

/** a live feature added without building it (catalogue or common feature id) */
function addLive(p: Product, id: string) {
  p.features.push({ id, status: 'live', mode: 'careful', total: { dev: 100 }, done: { dev: 100 } });
}

function hireSales(s: GameState): Person {
  const x: Person = { ...s.people[0], id: `s${s.people.length}`, founder: false, role: 'sales', seniority: 'confirmed', task: { kind: 'sales' }, hiredDay: s.clock.day - 1 };
  s.people.push(x);
  return x;
}

const set = (s: GameState, p: Product, settings: object) => dispatch(s, { type: 'product/setMonetization', productId: p.id, settings });

describe('monetization: the defaults earn what the price alone earned', () => {
  it('ads, subscription, commission, options: multiplier 1 and the old price position', () => {
    const s = game();
    for (const [typeId, model] of [['classifieds', 'ads'], ['dating', 'subscription'], ['auctions', 'commission'], ['classifieds', 'options'], ['ecommerce', 'sale']]) {
      const p = live(s, typeId, model);
      const e = moneyEffects(s, DATA, p);
      const m = revenueModel(DATA, model)!;
      expect(e.arpu, model).toBeCloseTo(1, 10);
      expect(e.priceLevel, model).toBeCloseTo(priceLevelOf(m, p.price), 10);
      expect(e.mood, model).toBe(0);
      // a dearer price: the same position as before
      p.price = m.maxPrice;
      expect(moneyEffects(s, DATA, p).priceLevel, model).toBeCloseTo(priceLevelOf(m, p.price), 10);
    }
  });

  it('an older save (no monetization state) earns exactly the old formula', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    p.price = 3;
    const loaded = JSON.parse(JSON.stringify(s)) as GameState;
    const q = loaded.products[0];
    expect(q.money).toBeUndefined();
    const m = revenueModel(DATA, 'ads')!;
    const day = loaded.clock.day;
    const old = m.arpu * priceFactorOf(m, q.price) * arpuTrend(day) * adsClimate('ads', day);
    expect(revenuePerUser(loaded, DATA, q)).toBeCloseTo(old, 10);
    monetizationDay(loaded, makeCtx(loaded, DATA), q);
    expect(revenuePerUser(loaded, DATA, q)).toBeCloseTo(old, 10);
  });
});

describe('monetization: ads', () => {
  it('formats come with their era; pop-ups pay but annoy, and die with the blockers', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads', dateToDay(2001, 3, 1));
    expect(set(s, p, { formats: ['banner', 'sponsored'] }).ok).toBe(false);
    expect(set(s, p, { formats: ['banner', 'video'] }).ok).toBe(false);
    expect(set(s, p, { formats: [] }).ok).toBe(false);
    const base = moneyEffects(s, DATA, p);
    run(s, { type: 'product/setMonetization', productId: p.id, settings: { formats: ['banner', 'popup'] } });
    const pop = moneyEffects(s, DATA, p);
    expect(pop.arpu).toBeGreaterThan(base.arpu * 1.8);
    expect(pop.priceLevel).toBeGreaterThan(base.priceLevel + 0.3);
    expect(pop.mood).toBeLessThan(-3);
    expect(pop.ads!.annoy).toBeGreaterThan(base.ads!.annoy * 2);
    // the satisfaction feels it
    monetizationDay(s, makeCtx(s, DATA), p);
    expect(p.money!.mood).toBe(pop.mood);
    // 2002: sponsored links, discreet and well paid
    s.clock.day = dateToDay(2003, 1, 1);
    run(s, { type: 'product/setMonetization', productId: p.id, settings: { formats: ['banner', 'sponsored'] } });
    const sponsored = moneyEffects(s, DATA, p);
    expect(sponsored.arpu).toBeGreaterThan(1.2);
    expect(sponsored.priceLevel).toBeLessThan(0.65);
    // 2011: pop-ups are blocked and pay nothing any more
    s.clock.day = dateToDay(2011, 1, 1);
    expect(set(s, p, { formats: ['banner', 'sponsored', 'popup'] }).ok).toBe(false);
    expect(adsView(s, DATA, p).formats.find((f) => f.def.id === 'popup')!.reason).not.toBeNull();
    // mobile ads need an application
    expect(set(s, p, { formats: ['banner', 'mobile'] }).ok).toBe(false);
    addLive(p, 'x-mobile-app');
    expect(set(s, p, { formats: ['banner', 'mobile'] }).ok).toBe(true);
  });

  it('the pressure trades revenue against departures, with an annoyance gauge', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    const r2 = revenuePerUser(s, DATA, p);
    const a2 = adsView(s, DATA, p).annoy;
    const prev = previewMoney(s, DATA, p, { price: 4.5 });
    expect(prev.revenue).toBeGreaterThan(0.6);
    expect(prev.churn).toBeGreaterThan(0.1);
    expect(prev.arrivals).toBeLessThan(-0.1);
    p.price = 4.5;
    expect(revenuePerUser(s, DATA, p)).toBeGreaterThan(r2 * 1.6);
    expect(adsView(s, DATA, p).annoy).toBeGreaterThan(a2 * 2);
    expect(moneyEffects(s, DATA, p).mood).toBeLessThan(0);
    // fewer ads: users come back
    expect(previewMoney(s, DATA, p, { price: 1 }).churn).toBeLessThan(0);
  });

  it('the house sales team sells dearer than a network, needs a salesperson, and falls back when it leaves', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    const r = set(s, p, { sales: 'house' });
    expect(r.ok).toBe(false);
    const seller = hireSales(s);
    run(s, { type: 'product/setMonetization', productId: p.id, settings: { sales: 'house' } });
    const one = moneyEffects(s, DATA, p).arpu;
    expect(one).toBeGreaterThan(1.04);
    // advertiser contracts signed by the sales team: more slots sold at the house price
    p.deals = [0, 1, 2].map((i) => ({ id: `d${i}`, kind: 'advertiser' as const, name: 'A', value: 500, work: 10, done: 10, status: 'won' as const, day: s.clock.day, expiresDay: s.clock.day, endDay: s.clock.day + 300 }));
    expect(moneyEffects(s, DATA, p).arpu).toBeGreaterThan(one + 0.04);
    // the salesperson leaves: back to the network
    s.people = s.people.filter((x) => x !== seller);
    monetizationDay(s, makeCtx(s, DATA), p);
    expect(p.money!.sales).toBe('network');
    expect(moneyEffects(s, DATA, p).arpu).toBeCloseTo(1, 10);
  });

  it('a dearer outside network (adNetworkFee of the platforms) costs the network and favours the house sales team', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    const fx = { ...NEUTRAL_EFFECTS, adNetworkFee: 1.4 };
    const v = adsView(s, DATA, p, undefined, undefined, fx);
    expect(v.network.commission).toBeCloseTo(0.63, 10);
    expect(v.salesRel).toBeLessThan(0.7);
    expect(adsView(s, DATA, p).network.rel).toBe(1);
    hireSales(s);
    const house = adsView(s, DATA, p, { ...moneySettings(p), sales: 'house' }, undefined, fx);
    expect(house.salesRel).toBeGreaterThan(v.salesRel + 0.1);
  });

  it('own ad-tech is greyed out without the player’s ad platform', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    const v = adsView(s, DATA, p);
    expect(v.own.available).toBe(false);
    expect(v.own.reason).toBe('Nécessite ta propre régie publicitaire');
    const r = set(s, p, { sales: 'own' });
    expect(r.ok).toBe(false);
  });

  it('behavioural targeting pays with data: accounts and analytics raise the price', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    const poor = adsView(s, DATA, p);
    addLive(p, 'accounts');
    addLive(p, 'x-analytics');
    const rich = adsView(s, DATA, p);
    expect(rich.data).toBeGreaterThan(poor.data + 0.4);
    expect(rich.behavioralRel).toBeGreaterThan(poor.behavioralRel);
    const contextual = moneyEffects(s, DATA, p).arpu;
    run(s, { type: 'product/setMonetization', productId: p.id, settings: { targeting: 'behavioral' } });
    const e = moneyEffects(s, DATA, p);
    expect(e.arpu).toBeGreaterThan(contextual * 1.3);
    // users feel watched
    expect(e.priceLevel).toBeGreaterThan(0.5);
  });

  it('the GDPR cuts behavioural targeting in Europe; the blockers eat the banners in the 2010s', () => {
    const s = game();
    const p = live(s, 'classifieds', 'ads');
    s.clock.day = dateToDay(2017, 6, 1);
    addLive(p, 'accounts');
    run(s, { type: 'product/setMonetization', productId: p.id, settings: { targeting: 'behavioral' } });
    const before = adsView(s, DATA, p);
    expect(before.consent).toBe(1);
    s.clock.day = dateToDay(2018, 9, 1);
    const after = adsView(s, DATA, p);
    expect(adMarket(s, DATA).gdpr).toBe(true);
    expect(after.consent).toBe(CONSENT.without);
    expect(after.targetingRel).toBeLessThan(before.targetingRel);
    // a privacy feature: more users consent
    addLive(p, 'x-privacy');
    expect(adsView(s, DATA, p).consent).toBe(CONSENT.withPrivacy);
    // outside Europe, no consent needed
    const us = { ...s, country: 'us' };
    expect(adsView(us, DATA, p).consent).toBe(1);
    // ad blockers: banners earn less in 2016 than in 2008
    s.clock.day = dateToDay(2008, 1, 1);
    const b2008 = adsView(s, DATA, p).formatsRel;
    s.clock.day = dateToDay(2016, 1, 1);
    expect(adMarket(s, DATA).blockers).toBeGreaterThan(0.2);
    expect(adsView(s, DATA, p).formatsRel).toBeLessThan(b2008 * 0.85);
  });
});

describe('monetization: subscription and commission', () => {
  it('tiers: trial, yearly plan, strict free tier and a pro tier each have a figure and a revers', () => {
    const s = game();
    const p = live(s, 'dating', 'subscription');
    const m = revenueModel(DATA, 'subscription')!;
    const base = subView(s, DATA, p, m);
    expect(base.arpu).toBeCloseTo(1, 10);
    expect(base.conversion).toBeCloseTo(m.arpu / m.defaultPrice, 10);
    // a 14-day trial: more conversions, a little revenue given away
    expect(previewMoney(s, DATA, p, { settings: { trialDays: 14 } }).revenue).toBeGreaterThan(0.03);
    expect(dispatch(s, { type: 'product/setMonetization', productId: p.id, settings: { trialDays: 10 } }).ok).toBe(false);
    // yearly plan at -20 %: worth it; -30 % gives too much away compared with -20 %
    const y20 = previewMoney(s, DATA, p, { settings: { annual: 0.2 } }).revenue;
    expect(y20).toBeGreaterThan(0.02);
    expect(previewMoney(s, DATA, p, { settings: { annual: 0.3 } }).revenue).toBeLessThan(y20);
    // a strict free tier converts more, but fewer come
    const strict = previewMoney(s, DATA, p, { settings: { freeTier: 'strict' } });
    expect(strict.revenue).toBeGreaterThan(0.25);
    expect(strict.arrivals).toBeLessThan(0);
    // a pro tier sells when the features are advanced
    expect(dispatch(s, { type: 'product/setMonetization', productId: p.id, settings: { pro: p.price } }).ok).toBe(false);
    const plain = previewMoney(s, DATA, p, { settings: { pro: p.price * 3 } }).revenue;
    for (const f of p.features) f.level = 3;
    const advanced = previewMoney(s, DATA, p, { settings: { pro: p.price * 3 } }).revenue;
    expect(advanced).toBeGreaterThan(plain + 0.1);
    // ads settings don't apply to a subscription
    expect(dispatch(s, { type: 'product/setMonetization', productId: p.id, settings: { formats: ['banner'] } }).ok).toBe(false);
  });

  it('commission: options sold to the sellers add revenue and cost something', () => {
    const s = game();
    const p = live(s, 'auctions', 'commission', dateToDay(2005, 1, 1));
    const boost = previewMoney(s, DATA, p, { settings: { options: ['boost'] } });
    expect(boost.revenue).toBeCloseTo(0.1, 5);
    expect(boost.churn).toBeGreaterThan(0);
    const fee = previewMoney(s, DATA, p, { settings: { listingFee: true } });
    expect(fee.revenue).toBeGreaterThan(0.05);
    expect(fee.arrivals).toBeLessThan(0);
    expect(dispatch(s, { type: 'product/setMonetization', productId: p.id, settings: { options: ['seller-ads'] } }).ok).toBe(false);
    run(s, { type: 'product/setMonetization', productId: p.id, settings: { options: ['boost', 'protection'] } });
    expect(productActor(s, DATA, p).priceLevel).toBeGreaterThan(priceLevelOf(revenueModel(DATA, 'commission')!, p.price));
  });
});
