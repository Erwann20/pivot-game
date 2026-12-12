// What each role brings on the team side: managers (coordination, morale), the founder leading the company, the
// developers who drop everything for an incident, the monthly report by role and what a hire would change.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product, Role } from '../../core/types';
import { DATA } from '../../data';
import { simulateDays } from '../../game';
import { applyWork, ensureOps } from '../products';
import { game, run } from '../products/testkit';
import { coordinationFactor, describeOutput, hireOutlook, incidentFor, moraleFactors, OVER_LOSS, ROLE_INFO, spanOf } from '.';
import { recordOutput } from './output';
import { teamMonth } from './roles';

let n = 0;
function hire(s: GameState, role: Role, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `m${++n}`,
    name: 'Léa Garnier',
    role,
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 6, design: 2, sales: 5, management: 5 },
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
  const id = run(s, { type: 'product/create', name: 'Troczone', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, featureIds: ['listings', 'search'], revenueModel: 'ads' });
  const p = s.products.find((x) => x.id === id)!;
  const ctx = makeCtx(s, DATA);
  for (const f of p.features) for (let i = 0; i < 20; i++) applyWork(s, ctx, s.people[0], { kind: 'feature', productId: p.id, featureId: f.id }, { dev: 50, design: 50 });
  p.bugs = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

describe('managers', () => {
  it('beyond a handful of employees reporting to the founder, the team loses time and morale', () => {
    const s = game();
    const span = spanOf(s.people[0]);
    for (let i = 0; i < span; i++) hire(s, 'developer');
    expect(coordinationFactor(s)).toBe(1);
    for (let i = 0; i < 5; i++) hire(s, 'developer');
    expect(coordinationFactor(s)).toBeCloseTo(1 - 5 * OVER_LOSS, 5);
    const dev = s.people[1];
    const crowded = moraleFactors(s, DATA, dev).find((f) => f.label.includes('trop de monde'));
    expect(crowded?.value).toBeLessThan(0);
    // a senior manager takes everyone under him: the team works at full speed again and feels it
    const m = hire(s, 'manager', { seniority: 'senior', skills: { dev: 2, design: 1, sales: 3, management: 8 } });
    run(s, { type: 'team/setReportsTo', personId: m.id, leadId: s.people[0].id });
    for (const x of s.people.filter((p) => p.role === 'developer').slice(0, spanOf(m))) run(s, { type: 'team/setReportsTo', personId: x.id, leadId: m.id });
    expect(coordinationFactor(s)).toBe(1);
    const factors = moraleFactors(s, DATA, dev);
    expect(factors.some((f) => f.label.includes('trop de monde'))).toBe(false);
    expect(factors.find((f) => f.label.includes('encadré'))?.value).toBeGreaterThan(0);
  });
});

describe('the founder leading the company', () => {
  it('raises his reputation and the notoriety of the products', () => {
    const s = game();
    const p = launched(s);
    const aware = ensureOps(p).awareness;
    const rep = s.founder.reputation;
    run(s, { type: 'team/assign', personId: s.people[0].id, task: { kind: 'lead' } });
    simulateDays(s, 20);
    expect(s.founder.reputation).toBeGreaterThan(rep + 1);
    expect(p.ops!.awareness).toBeGreaterThan(aware * 0.95 + 0.5);
  });

  it('is the founder’s task only', () => {
    const s = game();
    const dev = hire(s, 'developer');
    const r = run.bind(null, s);
    expect(() => r({ type: 'team/assign', personId: dev.id, task: { kind: 'lead' } })).toThrow(/fondateur|Seul/i);
  });
});

describe('server incidents', () => {
  it('the developers on the product drop everything; the founder only when no developer looks after it', () => {
    const s = game();
    const p = launched(s);
    ensureOps(p).incidents = [4];
    const founder = s.people[0];
    founder.task = { kind: 'sales' };
    expect(incidentFor(s, founder)?.id).toBe(p.id);
    const dev = hire(s, 'developer', { task: { kind: 'board', productId: p.id } });
    expect(incidentFor(s, dev)?.id).toBe(p.id);
    expect(incidentFor(s, founder)).toBeNull();
    const support = hire(s, 'support', { task: { kind: 'support', productId: p.id } });
    expect(incidentFor(s, support)).toBeNull();
  });
});

describe('what each role did', () => {
  it('says in plain words what a person did', () => {
    expect(describeOutput({ tickets: 412, bugs: 1 })).toEqual(['1 bug corrigé', '412 demandes traitées']);
    expect(describeOutput({ deals: 2, dealValue: 900 })[0]).toMatch(/^2 contrats signés, 900\s€ par mois$/);
  });

  it('sends a monthly report with one line per role', () => {
    const s = game();
    launched(s);
    const support = hire(s, 'support');
    recordOutput(s, support, 'tickets', 300);
    recordOutput(s, s.people[0], 'features', 1);
    simulateDays(s, 40);
    expect(s.teamReport).toBeDefined();
    const roles = s.teamReport!.lines.map((l) => l.role);
    expect(roles).toContain('founder');
    expect(roles).toContain('support');
    // a line of the month's summary (systems/messages)
    expect(s.notices.some((x) => x.key === 'summary' && !!x.lines?.some((l) => l.startsWith('L’équipe en')))).toBe(true);
    // the person keeps last month's output
    teamMonth(s, makeCtx(s, DATA));
    expect(support.lastOutput).toBeDefined();
  });

  it('tells what a hire would change, with figures from the company', () => {
    const s = game();
    const p = launched(s);
    const o = ensureOps(p);
    o.tickets = 1200;
    o.ticketsIn = 30;
    const support = hireOutlook(s, DATA, 'support').join(' ');
    expect(support).toMatch(/1\s200 demandes en attente/);
    expect(support).toMatch(/viderait la file en/);
    p.bugs = 40;
    expect(hireOutlook(s, DATA, 'developer').join(' ')).toMatch(/40 bugs ouverts/);
    expect(hireOutlook(s, DATA, 'marketing').join(' ')).toMatch(/campagnes/);
    for (const role of ['developer', 'designer', 'marketing', 'sales', 'support', 'manager'] as Role[]) expect(ROLE_INFO[role].without.length).toBeGreaterThan(20);
  });
});
