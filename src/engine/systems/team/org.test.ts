// Organisation: the org chart (anyone can lead a team, at a cost in production), the founder's load, the heads of
// domain, and the pace of a card in a race against a competitor.
import { describe, expect, it } from 'vitest';
import { dispatch } from '../../game';
import type { GameState, Person, Product, Role } from '../../core/types';
import { makeCtx } from '../../core/ctx';
import { DATA } from '../../data';
import { simulateDays } from '../../game';
import { applyWork, boardCards, paceView, pilotOf } from '../products';
import { game, run } from '../products/testkit';
import { founderLoad, isLead, leadEffect, leadOf, orgShare, reportsOf, spanOf } from '.';

let n = 0;
function hire(s: GameState, role: Role, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `o${++n}`,
    name: 'Inès Moreau',
    role,
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 6, design: 2, sales: 4, management: 3 },
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 2000,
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

function launched(s: GameState): Product {
  const id = run(s, { type: 'product/create', name: 'Troczone', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: ['listings', 'search'], revenueModel: 'ads' });
  const p = s.products.find((x) => x.id === id)!;
  const ctx = makeCtx(s, DATA);
  for (const f of p.features) for (let i = 0; i < 20; i++) applyWork(s, ctx, s.people[0], { kind: 'feature', productId: p.id, featureId: f.id }, { dev: 50, design: 50 });
  p.bugs = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

describe('org chart', () => {
  it('a developer made team lead loses production time and his people work better', () => {
    const s = game();
    const lead = hire(s, 'developer', { skills: { dev: 6, design: 2, sales: 3, management: 6 } });
    const a = hire(s, 'developer');
    const b = hire(s, 'designer');
    expect(isLead(lead)).toBe(false);
    expect(orgShare(s, lead)).toBe(0);
    run(s, { type: 'team/setLead', personId: lead.id, on: true });
    run(s, { type: 'team/setReportsTo', personId: a.id, leadId: lead.id });
    run(s, { type: 'team/setReportsTo', personId: b.id, leadId: lead.id });
    expect(reportsOf(s, lead).map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
    expect(orgShare(s, lead)).toBeGreaterThan(0.05);
    const e = leadEffect(s, a);
    expect(e.speed).toBeGreaterThan(1);
    expect(e.bugs).toBeLessThan(1);
    expect(e.learning).toBeGreaterThan(1);
    // no cycles, and the founder stays on top
    expect(dispatch(s, { type: 'team/setLead', personId: a.id, on: true }).ok).toBe(true);
    expect(dispatch(s, { type: 'team/setReportsTo', personId: lead.id, leadId: a.id }).ok).toBe(false);
    expect(dispatch(s, { type: 'team/setReportsTo', personId: s.people[0].id, leadId: lead.id }).ok).toBe(false);
    // stepping down: his people go up to his own lead
    run(s, { type: 'team/setLead', personId: lead.id, on: false });
    expect(leadOf(s, b)?.founder).toBe(true);
  });

  it('a lead with more people than he can follow slows his whole team', () => {
    const s = game();
    const lead = hire(s, 'developer', { skills: { dev: 6, design: 2, sales: 3, management: 2 } });
    run(s, { type: 'team/setLead', personId: lead.id, on: true });
    const team = Array.from({ length: spanOf(lead) + 3 }, () => hire(s, 'developer'));
    for (const x of team) run(s, { type: 'team/setReportsTo', personId: x.id, leadId: lead.id });
    const e = leadEffect(s, team[0]);
    expect(e.over).toBe(3);
    expect(e.speed).toBeLessThan(1);
    expect(e.morale).toBeLessThan(0);
  });

  it('an old save without org chart loads: everyone ends up under the founder or a manager', () => {
    const s = game();
    const m = hire(s, 'manager');
    const d = hire(s, 'developer');
    delete s.org;
    delete m.reportsTo;
    delete d.reportsTo;
    simulateDays(s, 2);
    expect(leadOf(s, m)?.founder).toBe(true);
    expect(leadOf(s, d)).toBeDefined();
    expect(s.status).toBe('playing');
  });
});

describe('placer les autres (team/arrangeOrg)', () => {
  it('keeps the people the player placed and only places the ones left under the founder or beyond a span', () => {
    const s = game();
    const a = hire(s, 'developer', { lead: true });
    const b = hire(s, 'developer', { lead: true });
    const x = hire(s, 'designer');
    const y = hire(s, 'developer');
    const z = hire(s, 'developer');
    const f = s.people[0];
    expect(dispatch(s, { type: 'team/setReportsTo', personId: x.id, leadId: b.id }, DATA).ok).toBe(true);
    expect(dispatch(s, { type: 'team/setReportsTo', personId: y.id, leadId: f.id }, DATA).ok).toBe(true);
    expect(dispatch(s, { type: 'team/setReportsTo', personId: z.id, leadId: f.id }, DATA).ok).toBe(true);
    expect(dispatch(s, { type: 'team/arrangeOrg' }, DATA).ok).toBe(true);
    // x stays under b, though a has the same room and leads nobody
    expect(leadOf(s, x)).toBe(b);
    expect(leadOf(s, y)).not.toBe(f);
    expect(leadOf(s, z)).not.toBe(f);
    // a second time changes nothing
    const before = s.people.map((p) => p.reportsTo);
    dispatch(s, { type: 'team/arrangeOrg' }, DATA);
    expect(s.people.map((p) => p.reportsTo)).toEqual(before);
    expect([a, b].every(isLead)).toBe(true);
  });
});

describe('folders (teams are the org chart)', () => {
  it('a new folder, people slid in, a lead, a folder in a folder, a loop refused, everything undone', () => {
    const s = game();
    const f = s.people[0];
    const a = hire(s, 'developer');
    const b = hire(s, 'developer');
    const c = hire(s, 'designer');
    const t1 = dispatch(s, { type: 'team/createTeam', name: '', leadId: null, memberIds: [], parentId: null }, DATA);
    expect(t1.ok).toBe(true);
    const one = s.org!.teams!.find((t) => t1.ok && t.id === t1.id)!;
    expect(one.name).toBe('Équipe 1');
    const snap = { teams: s.org!.teams!.map((t) => ({ ...t })), placement: s.people.map((p) => ({ id: p.id, teamId: p.teamId })) };
    dispatch(s, { type: 'team/joinTeam', personId: b.id, teamId: one.id }, DATA);
    dispatch(s, { type: 'team/joinTeam', personId: c.id, teamId: one.id }, DATA);
    // no lead yet: they report to the founder
    expect(leadOf(s, b)).toBe(f);
    dispatch(s, { type: 'team/setTeamLead', teamId: one.id, personId: b.id }, DATA);
    expect(isLead(b)).toBe(true);
    expect(leadOf(s, c)).toBe(b);
    const t2 = dispatch(s, { type: 'team/createTeam', name: 'Socle', leadId: a.id, memberIds: [], parentId: null }, DATA);
    const two = s.org!.teams!.find((t) => t2.ok && t.id === t2.id)!;
    expect(dispatch(s, { type: 'team/moveTeam', teamId: one.id, parentId: two.id }, DATA).ok).toBe(true);
    expect(leadOf(s, b)).toBe(a);
    // the team that holds the other cannot go inside it
    expect(dispatch(s, { type: 'team/moveTeam', teamId: two.id, parentId: one.id }, DATA).ok).toBe(false);
    // the lead slid into another folder no longer leads the first one
    dispatch(s, { type: 'team/joinTeam', personId: b.id, teamId: two.id }, DATA);
    expect(one.lead).toBeNull();
    expect(leadOf(s, c)).toBe(a);
    expect(dispatch(s, { type: 'team/resetOrg' }, DATA).ok).toBe(true);
    expect(s.org!.teams).toEqual([]);
    expect(s.people.filter((p) => !p.founder).every((p) => leadOf(s, p) === f && !isLead(p))).toBe(true);
    dispatch(s, { type: 'team/restoreOrg', ...snap }, DATA);
    expect(s.org!.teams!.map((t) => t.id)).toEqual([one.id]);
    expect([a, b, c].every((p) => leadOf(s, p) === f)).toBe(true);
    expect(isLead(a)).toBe(false);
  });
});

describe('founder load', () => {
  it('grows with the users, and a support takes most of it', () => {
    const s = game();
    const p = launched(s);
    p.users = 1000;
    const small = founderLoad(s).items.find((x) => x.key === 'users')!.share;
    p.users = 40000;
    s.seq++;
    const big = founderLoad(s);
    const users = big.items.find((x) => x.key === 'users')!.share;
    expect(users).toBeGreaterThan(small * 2);
    expect(big.production).toBeCloseTo(1 - big.total, 5);
    hire(s, 'support');
    expect(founderLoad(s).items.find((x) => x.key === 'users')!.share).toBeLessThan(users / 2);
  });
});

describe('heads of domain', () => {
  it('the head of product pilots a board that has no product manager', () => {
    const s = game();
    const p = launched(s);
    const x = hire(s, 'developer', { skills: { dev: 6, design: 2, sales: 3, management: 5 } });
    expect(pilotOf(s, p)).toBeUndefined();
    run(s, { type: 'team/setHead', domain: 'product', personId: x.id });
    expect(pilotOf(s, p)?.id).toBe(x.id);
    expect(orgShare(s, x)).toBeGreaterThan(0.1);
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true });
    expect(p.board?.auto).toBe(true);
  });
});

describe('pace', () => {
  it('going fast only when the race is tight', () => {
    const s = game();
    const p = launched(s);
    run(s, { type: 'team/assign', personId: s.people[0].id, task: { kind: 'board', productId: p.id } });
    const feature = DATA.productTypes.find((t) => t.id === 'classifieds')!.features.find((f) => !p.features.some((x) => x.id === f.id) && !(f.requires ?? []).length)!;
    run(s, { type: 'product/addFeature', productId: p.id, featureId: feature.id, mode: 'careful' });
    const c = boardCards(p).find((x) => x.featureId === feature.id)!;
    const calm = paceView(s, DATA, p, c)!;
    expect(calm.pick).toBe('careful');
    expect(calm.normal).not.toBeNull();
    expect(calm.fast!).toBeLessThan(calm.normal!);
    expect(calm.debt).toBeGreaterThan(0);
    // a competitor ships the same feature on the day the normal pace would: going fast is worth it
    c.race = { rival: 'Annoncia', day: s.clock.day + calm.normal! };
    expect(paceView(s, DATA, p, c)!.pick).toBe('fast');
    // plenty of time: no need
    c.race = { rival: 'Annoncia', day: s.clock.day + calm.normal! * 3 };
    expect(paceView(s, DATA, p, c)!.pick).toBe('careful');
    // already lost even at full speed: no point in adding debt
    c.race = { rival: 'Annoncia', day: s.clock.day + Math.max(1, calm.fast! - 2) };
    if (calm.fast! > 2) expect(paceView(s, DATA, p, c)!.pick).toBe('careful');
  });
});
