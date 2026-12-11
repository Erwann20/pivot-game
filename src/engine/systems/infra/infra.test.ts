import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Product } from '../../core/types';
import { DATA } from '../../data';
import { COLO_RACK, MACHINES } from '../../data/machines';
import { dispatch, simulateDays } from '../../game';
import { applyWork, monthlyServerCost } from '../products';
import { qualityTarget, slowdown } from '../products/rules';
import { game, run } from '../products/testkit';
import {
  breakMachine, cloudPrice, cloudView, failureOdds, hostView, infraMonthlyCost, infraOf, infraWork, machinePower, OFFER_PLAN_CAP,
  refreshInfra, siteBill, siteMetrics,
} from '.';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

/** a launched product */
function launched(s: GameState): Product {
  const id = run(s, { type: 'product/create', name: 'Petitpaquet', typeId: 'classifieds', stack: STACK, featureIds: ['listings', 'search'], revenueModel: 'options' });
  const p = s.products.find((x) => x.id === id)!;
  const ctx = makeCtx(s, DATA);
  for (const f of p.features) for (let i = 0; i < 20; i++) applyWork(s, ctx, s.people[0], { kind: 'feature', productId: p.id, featureId: f.id }, { dev: 50, design: 50 });
  p.bugs = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

/** machines ready at once (no installation to wait for) */
function ready(s: GameState) {
  for (const m of infraOf(s).machines) if (m.job?.kind === 'install') m.job = undefined;
  refreshInfra(s, DATA);
}

/** a site with the product moved onto it right away */
function hostOn(s: GameState, p: Product, siteId: string) {
  run(s, { type: 'infra/host', productId: p.id, host: siteId });
  const ctx = makeCtx(s, DATA);
  for (let i = 0; i < 20 && infraOf(s).moves.length; i++) infraWork(s, ctx, s.people[0], 2);
  expect(p.host).toBe(siteId);
}

const role = (s: GameState, p: Product, r: string) => hostView(s, DATA, p)!.roles.find((x) => x.role === r)!;

describe('infrastructure', () => {
  it('an old save without infrastructure loads and plays on as before', () => {
    const s = game();
    const p = launched(s);
    p.users = 3000;
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    delete old.infra;
    for (const x of old.products) { delete x.host; delete x.hostState; }
    simulateDays(old, 40);
    expect(old.status).toBe('playing');
    expect(old.infra).toBeUndefined();
    expect(infraMonthlyCost(old, DATA)).toBe(0);
    expect(old.products[0].host).toBeUndefined();
    // the hosting offer still grows plan by plan, up to its limit
    const q = old.products[0];
    q.servers = OFFER_PLAN_CAP;
    const r = dispatch(old, { type: 'product/addServer', productId: q.id });
    expect(r.ok).toBe(false);
  });

  it('measures the load of each role and finds the bottleneck', () => {
    const s = game();
    s.company.cash = 200000;
    const p = launched(s);
    const site = run(s, { type: 'infra/openSite', kind: 'dedicated' });
    run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    ready(s);
    hostOn(s, p, site);
    p.users = 10000;
    refreshInfra(s, DATA);
    // no database server: the web server does the work of the database and the storage
    expect(role(s, p, 'db').onWeb).toBe(true);
    const alone = role(s, p, 'web').load;
    run(s, { type: 'infra/buy', siteId: site, model: 'db-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'storage-1' });
    ready(s);
    expect(role(s, p, 'db').onWeb).toBeUndefined();
    expect(role(s, p, 'web').load).toBeLessThan(alone);
    // saturation: the web server is the bottleneck, the product slows down
    p.users = 60000;
    refreshInfra(s, DATA);
    const v = hostView(s, DATA, p)!;
    expect(v.bottleneck).toBe('web');
    expect(v.load).toBeGreaterThan(1);
    expect(p.load).toBeCloseTo(v.load);
    expect(slowdown(p)).toBeGreaterThan(0);
    const slow = qualityTarget(s, DATA, p);
    run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    ready(s);
    expect(hostView(s, DATA, p)!.load).toBeLessThan(v.load);
    expect(qualityTarget(s, DATA, p)).toBeGreaterThanOrEqual(slow);
  });

  it('heats a room without air conditioning and trips the breaker without a UPS', () => {
    const s = game();
    s.company.cash = 500000;
    s.company.office = 'small-office';
    const site = run(s, { type: 'infra/openSite', kind: 'room' });
    s.clock.day += 10;
    run(s, { type: 'infra/place', siteId: site, x: 0, y: 0, model: 'rack-1' });
    for (let i = 0; i < 6; i++) run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    ready(s);
    const room = infraOf(s).sites[0];
    const hot = siteMetrics(s, room);
    expect(hot.maxHeat).toBeGreaterThan(1);
    // an air conditioner next to the rack
    run(s, { type: 'infra/place', siteId: site, x: 1, y: 0, model: 'cooling-1' });
    expect(siteMetrics(s, room).maxHeat).toBeLessThan(1);
    // an air conditioner out of reach does nothing for it
    const far = game();
    far.company.cash = 500000;
    far.company.office = 'floor';
    const fs = run(far, { type: 'infra/openSite', kind: 'room' });
    far.clock.day += 10;
    run(far, { type: 'infra/place', siteId: fs, x: 0, y: 0, model: 'rack-1' });
    for (let i = 0; i < 6; i++) run(far, { type: 'infra/buy', siteId: fs, model: 'web-1' });
    run(far, { type: 'infra/place', siteId: fs, x: 3, y: 2, model: 'cooling-1' });
    ready(far);
    expect(siteMetrics(far, infraOf(far).sites[0]).maxHeat).toBeGreaterThan(1);

    // too much draw: three full racks and two air conditioners on a 7 kW line
    run(s, { type: 'infra/place', siteId: site, x: 2, y: 0, model: 'rack-1' });
    run(s, { type: 'infra/place', siteId: site, x: 0, y: 1, model: 'rack-1' });
    run(s, { type: 'infra/place', siteId: site, x: 1, y: 1, model: 'cooling-1' });
    for (let i = 0; i < 18; i++) run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    ready(s);
    const m = siteMetrics(s, room);
    expect(m.draw).toBeGreaterThan(m.capacity);
    const p = launched(s);
    run(s, { type: 'infra/host', productId: p.id, host: site });
    for (let i = 0; i < 20 && infraOf(s).moves.length; i++) infraWork(s, makeCtx(s, DATA), s.people[0], 2);
    const before = p.outageHours ?? 0;
    simulateDays(s, 10);
    // without a UPS the breaker trips about one day in three
    expect((p.outageHours ?? 0) - before + (p.downtime ?? 0)).toBeGreaterThan(0);
  });

  it('old, hot and overloaded machines fail more often; two machines per role avoid the cut', () => {
    const s = game();
    s.company.cash = 200000;
    s.company.office = 'small-office';
    const site = run(s, { type: 'infra/openSite', kind: 'room' });
    s.clock.day += 10;
    run(s, { type: 'infra/place', siteId: site, x: 0, y: 0, model: 'rack-1' });
    const id = run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    ready(s);
    const m = infraOf(s).machines.find((x) => x.id === id)!;
    const fresh = failureOdds(s, m, 0.5, 0.5).chance;
    m.boughtDay -= 365 * 6;
    expect(failureOdds(s, m, 0.5, 0.5).chance).toBeCloseTo(fresh * 5);
    m.boughtDay += 365 * 6;
    expect(failureOdds(s, m, 1.3, 0.5).chance).toBeGreaterThan(fresh * 3);
    expect(failureOdds(s, m, 0.5, 1.5).chance).toBeGreaterThan(fresh * 1.8);

    // one web server: its failure cuts the product off and opens a server incident
    const p = launched(s);
    hostOn(s, p, site);
    p.users = 5000;
    refreshInfra(s, DATA);
    const ctx = makeCtx(s, DATA);
    const single = p.hostState!.risk;
    breakMachine(s, ctx, m, 'wear');
    expect(m.incident).toBe(true);
    expect(p.ops?.incidents.length).toBe(1);
    // the incident solved, the machine comes back
    p.ops!.incidents = [];
    simulateDays(s, 1);
    expect(m.broken).toBe(false);

    // two web servers and two database servers: one failure waits for a repair, the product keeps running
    run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'db-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'db-1' });
    ready(s);
    expect(hostView(s, DATA, p)!.redundant).toBe(true);
    expect(p.hostState!.risk).toBeLessThan(single);
    breakMachine(s, ctx, m, 'wear');
    expect(m.incident).toBeUndefined();
    expect(m.job?.kind).toBe('repair');
    expect(p.ops?.incidents.length ?? 0).toBe(0);
  });

  it('upgrades an owned machine, not a rented one', () => {
    const s = game();
    s.company.cash = 200000;
    s.company.office = 'small-office';
    const room = run(s, { type: 'infra/openSite', kind: 'room' });
    s.clock.day += 10;
    run(s, { type: 'infra/place', siteId: room, x: 0, y: 0, model: 'rack-1' });
    const id = run(s, { type: 'infra/buy', siteId: room, model: 'web-1' });
    ready(s);
    const m = infraOf(s).machines.find((x) => x.id === id)!;
    const power = machinePower(m);
    const cash = s.company.cash;
    run(s, { type: 'infra/upgrade', machineId: id, kind: 'cpu' });
    expect(s.company.cash).toBeCloseTo(cash - 2600 * 0.3);
    expect(m.job?.kind).toBe('cpu');
    const ctx = makeCtx(s, DATA);
    for (let i = 0; i < 10 && m.job; i++) infraWork(s, ctx, s.people[0], 2);
    expect(m.upgrades.cpu).toBe(1);
    expect(machinePower(m)).toBeCloseTo(power * 1.35);
    run(s, { type: 'infra/upgrade', machineId: id, kind: 'cpu' });
    for (let i = 0; i < 10 && m.job; i++) infraWork(s, ctx, s.people[0], 2);
    expect(dispatch(s, { type: 'infra/upgrade', machineId: id, kind: 'cpu' }).ok).toBe(false);

    const ded = run(s, { type: 'infra/openSite', kind: 'dedicated' });
    const rented = run(s, { type: 'infra/buy', siteId: ded, model: 'web-1' });
    ready(s);
    expect(dispatch(s, { type: 'infra/upgrade', machineId: rented, kind: 'ram' }).ok).toBe(false);
  });

  it('bills each tier its own way, purchases on the infra line', () => {
    const s = game();
    s.company.cash = 1000000;
    s.company.office = 'small-office';
    const books = () => s.company.current.lines.infra ?? 0;
    // dedicated: the rent of each machine, nothing to buy
    const ded = run(s, { type: 'infra/openSite', kind: 'dedicated' });
    run(s, { type: 'infra/buy', siteId: ded, model: 'web-1' });
    run(s, { type: 'infra/buy', siteId: ded, model: 'db-1' });
    const web = MACHINES.find((x) => x.id === 'web-1')!;
    const db = MACHINES.find((x) => x.id === 'db-1')!;
    expect(siteBill(s, infraOf(s).sites[0]).total).toBe(web.rent + db.rent);
    expect(books()).toBe(300);
    // colocation: racks rented by the month, machines bought
    const colo = run(s, { type: 'infra/openSite', kind: 'colo' });
    run(s, { type: 'infra/buy', siteId: colo, model: 'web-1' });
    ready(s);
    const coloSite = infraOf(s).sites.find((x) => x.id === colo)!;
    expect(siteBill(s, coloSite).rent).toBe(COLO_RACK.rent);
    expect(siteBill(s, coloSite).power).toBe(0);
    expect(books()).toBe(300 + 1500 + web.price);
    // own room: the electricity
    const room = run(s, { type: 'infra/openSite', kind: 'room' });
    s.clock.day += 10;
    run(s, { type: 'infra/place', siteId: room, x: 0, y: 0, model: 'rack-1' });
    run(s, { type: 'infra/buy', siteId: room, model: 'web-1' });
    ready(s);
    const roomSite = infraOf(s).sites.find((x) => x.id === room)!;
    const bill = siteBill(s, roomSite);
    expect(bill.rent).toBe(0);
    expect(bill.power).toBeGreaterThan(0);
    expect(bill.power).toBeLessThan(50);
    // all of it in the monthly server costs
    expect(monthlyServerCost(s, DATA)).toBeCloseTo(infraMonthlyCost(s, DATA));
    // selling gives some money back on the same line
    const id = infraOf(s).machines.find((m) => m.siteId === room)!.id;
    const before = books();
    run(s, { type: 'infra/sell', machineId: id });
    expect(books()).toBeLessThan(before);
    // the datacenter: a fixed bill once built
    const dc = run(s, { type: 'infra/openSite', kind: 'dc' });
    const dcSite = infraOf(s).sites.find((x) => x.id === dc)!;
    expect(siteBill(s, dcSite).fixed).toBe(0);
    s.clock.day += 90;
    expect(siteBill(s, dcSite).fixed).toBe(3000);
  });

  it('opens the cloud in 2006: elastic, but dearer than renting the same power', () => {
    const s = game();
    s.company.cash = 200000;
    const p = launched(s);
    expect(dispatch(s, { type: 'infra/host', productId: p.id, host: 'cloud' }).ok).toBe(false);
    s.clock.day = 365 * 7 + 2;
    run(s, { type: 'infra/host', productId: p.id, host: 'cloud' });
    for (let i = 0; i < 20 && infraOf(s).moves.length; i++) infraWork(s, makeCtx(s, DATA), s.people[0], 2);
    expect(p.host).toBe('cloud');
    p.users = 1000000;
    refreshInfra(s, DATA);
    const v = cloudView(s, DATA, p);
    expect(v.load).toBeLessThan(0.6);
    expect(p.load).toBeCloseTo(v.load);
    p.users = 2000000;
    expect(cloudView(s, DATA, p).cloudCost!).toBeCloseTo(v.cloudCost! * 2);
    // the cloud web server costs 2.2 times the rent of the same power
    const newest = MACHINES.filter((x) => x.role === 'web' && x.fromYear <= 2007).at(-1)!;
    expect(cloudPrice('web', s.clock.day)).toBeCloseTo((newest.rent / newest.power) * 2.2);
    expect(infraMonthlyCost(s, DATA)).toBeCloseTo(cloudView(s, DATA, p).cloudCost!);
  });

  it('refuses more plans on the hosting offer past its limit and points to the infrastructure', () => {
    const s = game();
    s.company.cash = 200000;
    const p = launched(s);
    p.servers = OFFER_PLAN_CAP;
    const r = dispatch(s, { type: 'product/addServer', productId: p.id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/nfrastructure/);
  });
});
