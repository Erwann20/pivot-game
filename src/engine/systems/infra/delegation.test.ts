// Delegation of the infrastructure: a manager (head of technology or system administrator) buys, cools, moves up a
// tier within the envelope and the reliability the player sets; alerts become a monthly report; big spending is asked.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product, Role } from '../../core/types';
import { DATA } from '../../data';
import { dispatch, simulateDays } from '../../game';
import { applyWork } from '../products';
import { game, run } from '../products/testkit';
import { founderLoad } from '../team';
import { delegationMode, infraDelegated, infraManager, infraOf, OFFER_PLAN_CAP, refreshInfra, stewardJudgement, stewardView } from '.';
import { stewardDay } from './steward';

let n = 0;
function hire(s: GameState, role: Role, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `d${++n}`,
    name: 'Sophie Arnaud',
    role,
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 6, design: 2, sales: 3, management: 3 },
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 2800,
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

/** a launched product on the shared hosting */
function launched(s: GameState, name = 'Troczone', typeId = 'classifieds'): Product {
  const id = run(s, { type: 'product/create', name, typeId, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: DATA.productTypes.find((t) => t.id === typeId)!.features.filter((f) => f.core).map((f) => f.id), revenueModel: 'ads' });
  const p = s.products.find((x) => x.id === id)!;
  const ctx = makeCtx(s, DATA);
  for (const f of p.features) for (let i = 0; i < 20; i++) applyWork(s, ctx, s.people[0], { kind: 'feature', productId: p.id, featureId: f.id }, { dev: 50, design: 50 });
  p.bugs = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

/** a product that outgrew its hosting offer */
function outgrown(s: GameState): Product {
  const p = launched(s);
  p.servers = OFFER_PLAN_CAP;
  p.users = 90000;
  p.load = 1.4;
  p.ops = { tickets: 0, incidents: [], satisfaction: 70, awareness: 10, ticketsIn: 0, bugsIn: 0, incidentsRecent: 0 };
  return p;
}

const bell = (s: GameState, re: RegExp) => s.notices.filter((x) => re.test(x.text)).length;

describe('delegation of the infrastructure', () => {
  it('nobody to delegate to: the player runs it and gets the alerts as before', () => {
    const s = game();
    s.company.cash = 300000;
    const p = outgrown(s);
    expect(infraManager(s)).toBeNull();
    expect(infraDelegated(s)).toBe(false);
    simulateDays(s, 6);
    expect(p.host).toBeUndefined();
    expect(bell(s, /saturés|chargés à/)).toBeGreaterThan(0);
  });

  it('a system administrator moves a product that outgrew its offer to the company machines, without alerts', () => {
    const s = game();
    s.company.cash = 300000;
    const p = outgrown(s);
    hire(s, 'sysadmin');
    expect(delegationMode(s)).toBe('approve');
    expect(infraDelegated(s)).toBe(true);
    simulateDays(s, 20);
    expect(p.host).toBeDefined();
    expect(infraOf(s).machines.length).toBeGreaterThan(0);
    // the idle administrator is put on the machines
    expect(s.people.find((x) => x.role === 'sysadmin')!.task?.kind).toBe('infra');
    // no alert about the servers in the bell, the decisions are in the manager's log
    expect(bell(s, /saturés|chargés à|en panne|trop chaud/)).toBe(0);
    expect(stewardView(s, DATA).log.length).toBeGreaterThan(0);
    // the founder's day is lighter
    expect(founderLoad(s).items.find((x) => x.key === 'servers')?.relief).toContain('rapport');
  });

  it('sends one report a month with what was done, spent and lost', () => {
    const s = game();
    s.company.cash = 300000;
    outgrown(s);
    hire(s, 'sysadmin');
    simulateDays(s, 70);
    const reports = s.notices.filter((x) => x.text.startsWith('Rapport de l’infrastructure'));
    expect(reports.length).toBeGreaterThanOrEqual(2);
    expect(reports.length).toBeLessThanOrEqual(3);
    const r = infraOf(s).delegation!.reports[0];
    expect(r.manager).toBe('Sophie Arnaud');
    expect(r.uptime).toBeGreaterThan(0.5);
    expect(r.budget).toBeGreaterThan(0);
  });

  it('manual mode: the manager does nothing, the alerts come back', () => {
    const s = game();
    s.company.cash = 300000;
    const p = outgrown(s);
    hire(s, 'sysadmin');
    run(s, { type: 'infra/delegate', mode: 'manual' });
    expect(infraDelegated(s)).toBe(false);
    simulateDays(s, 10);
    expect(p.host).toBeUndefined();
    expect(bell(s, /saturés|chargés à/)).toBeGreaterThan(0);
  });

  it('refuses to delegate when nobody can run the machines', () => {
    const s = game();
    const r = dispatch(s, { type: 'infra/delegate', mode: 'auto' });
    expect(r.ok).toBe(false);
  });

  it('an empty envelope puts the purchases off', () => {
    const s = game();
    s.company.cash = 300000;
    const p = outgrown(s);
    hire(s, 'sysadmin');
    run(s, { type: 'infra/delegate', budget: 0 });
    infraOf(s).delegation!.bank = 0;
    const ctx = makeCtx(s, DATA);
    for (let i = 0; i < 5; i++) {
      stewardDay(s, ctx);
      s.clock.day++;
    }
    expect(infraOf(s).machines.length).toBe(0);
    expect(p.host).toBeUndefined();
    expect(infraOf(s).delegation!.month.deferred).toBeGreaterThan(0);
  });

  it('judgement: skills and a team on the machines make a better manager', () => {
    const s = game();
    const weak = hire(s, 'developer', { skills: { dev: 2, design: 1, sales: 1, management: 0 } });
    const strong = hire(s, 'developer', { skills: { dev: 9, design: 1, sales: 1, management: 6 } });
    const w = stewardJudgement(s, { person: weak, as: 'head' });
    const st = stewardJudgement(s, { person: strong, as: 'head' });
    expect(st).toBeGreaterThan(w + 0.3);
    hire(s, 'sysadmin', { task: { kind: 'infra' } });
    hire(s, 'sysadmin', { task: { kind: 'infra' } });
    expect(stewardJudgement(s, { person: weak, as: 'head' })).toBeGreaterThan(w + 0.1);
    // the head of technology runs it when there is one
    run(s, { type: 'team/setHead', domain: 'tech', personId: strong.id });
    expect(infraManager(s)?.person.id).toBe(strong.id);
  });

  it('approve mode: a full colocation leads to a proposal for a datacenter; accepting it builds one', () => {
    const s = game();
    s.company.cash = 2_000_000;
    const p = outgrown(s);
    hire(s, 'sysadmin', { task: { kind: 'infra' } });
    const site = run(s, { type: 'infra/openSite', kind: 'colo' });
    const colo = infraOf(s).sites.find((x) => x.id === site)!;
    // the cage is full of racks
    for (let y = 0; y < colo.rows; y++) for (let x = 0; x < colo.cols; x++) if (!colo.cells.some((c) => c.x === x && c.y === y)) run(s, { type: 'infra/place', siteId: site, x, y, model: 'rack-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'web-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'db-1' });
    run(s, { type: 'infra/buy', siteId: site, model: 'storage-1' });
    for (const m of infraOf(s).machines) m.job = undefined;
    p.host = site;
    p.servers = 0;
    p.users = 400000;
    // nothing fits any more: all the racks are taken by machines
    for (const c of colo.cells) for (let i = 0; i < 8; i++) infraOf(s).machines.push({ id: `f${c.id}${i}`, model: 'storage-1', siteId: site, rackId: c.id, productId: 'nobody', boughtDay: s.clock.day, rented: false, upgrades: {} });
    refreshInfra(s, DATA);
    const ctx = makeCtx(s, DATA);
    stewardDay(s, ctx);
    const d = infraOf(s).delegation!;
    const q = d.proposals.find((x) => x.kind === 'dc');
    expect(q).toBeDefined();
    expect(s.notices[0].text).toContain('datacenter');
    expect(infraOf(s).sites.some((x) => x.kind === 'dc')).toBe(false);
    const cash = s.company.cash;
    run(s, { type: 'infra/proposal', proposalId: q!.id, accept: true });
    expect(infraOf(s).sites.some((x) => x.kind === 'dc')).toBe(true);
    expect(s.company.cash).toBeLessThan(cash - 200000);
  });

  it('an old save without delegation loads and runs', () => {
    const s = game();
    s.company.cash = 300000;
    outgrown(s);
    hire(s, 'sysadmin');
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    delete old.infra;
    simulateDays(old, 35);
    expect(old.status).toBe('playing');
    expect(infraOf(old).delegation?.mode).toBe('approve');
  });
});
