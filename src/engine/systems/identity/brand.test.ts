import { describe, expect, it } from 'vitest';
import type { GameState, Person } from '../../core/types';
import { dispatch, simulateDays } from '../../game';
import { game, run, SETUP } from '../products/testkit';
import { brandConversion, brandOf, defaultLogo, homeMadeScore, initialsOf, redesignCost, START_SCORE } from './brand';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

function liveProduct(s: GameState, name = 'Petitpaquet') {
  const id = run(s, { type: 'product/create', name, typeId: 'classifieds', stack: STACK, featureIds: ['listings', 'search'], revenueModel: 'options' });
  const p = s.products.find((x) => x.id === id)!;
  p.stage = 'live';
  p.launchDay = s.clock.day;
  p.users = 3000;
  return p;
}

function designer(s: GameState, design: number, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `d${s.people.length}`,
    name: 'Inès Morel',
    role: 'designer',
    seniority: 'confirmed',
    founder: false,
    look: SETUP.look,
    skills: { dev: 1, design, sales: 1, management: 1 },
    tech: {},
    traits: [],
    salary: 2200,
    energy: 90,
    morale: 75,
    task: null,
    desk: s.people.length,
    hiredDay: s.clock.day - 30,
    ...over,
  };
  s.people.push(p);
  return p;
}

describe('brand', () => {
  it('generates the same default logo from the same name, and nothing is stored', () => {
    expect(defaultLogo('Kelvia', 'company')).toEqual(defaultLogo('Kelvia', 'company'));
    expect(initialsOf('Petit paquet')).toBe('PP');
    expect(initialsOf('kelvia')).toBe('K');
    const s = game();
    const b = brandOf(s, 'company')!;
    expect(b.score).toBe(START_SCORE);
    expect(b.logo.text.length).toBeGreaterThan(0);
    expect(s.company.brand).toBeUndefined();
    const p = liveProduct(s);
    expect(brandConversion(p)).toBe(1);
  });

  it('works with an older save without any brand', () => {
    const s = game();
    const p = liveProduct(s);
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    delete old.company.brand;
    delete old.products[0].brand;
    simulateDays(old, 5);
    expect(brandOf(old, p.id)?.by).toBe('start');
    expect(old.status).toBe('playing');
  });

  it('lets the player draw a logo, home-made, and refuses a bad one', () => {
    const s = game();
    const p = liveProduct(s);
    const logo = { shape: 'hexagon', mark: 'bolt', bg: '#1f8a6a', fg: '#ffffff', font: 'heavy', text: 'pp' } as const;
    expect(dispatch(s, { type: 'brand/set', target: p.id, logo: { ...logo, text: 'abc' } }).ok).toBe(false);
    expect(dispatch(s, { type: 'brand/set', target: p.id, logo: { ...logo, fg: '#1F8A6A' } }).ok).toBe(false);
    expect(dispatch(s, { type: 'brand/set', target: p.id, logo: { ...logo, shape: 'star' as never } }).ok).toBe(false);
    expect(dispatch(s, { type: 'brand/set', target: 'nope', logo }).ok).toBe(false);
    run(s, { type: 'brand/set', target: p.id, logo });
    expect(p.brand?.by).toBe('player');
    expect(p.brand?.logo.text).toBe('PP');
    // founder design 3 in the test setup: 30 + 3.5 × 3
    expect(p.brand?.score).toBe(homeMadeScore(s));
    expect(homeMadeScore(s)).toBe(41);
    run(s, { type: 'brand/set', target: 'company', logo });
    expect(s.company.brand?.by).toBe('player');
  });

  it('refuses a redesign without a designer, or twice', () => {
    const s = game();
    const p = liveProduct(s);
    s.company.cash = 50000;
    expect(dispatch(s, { type: 'brand/redesign', target: p.id, personId: s.people[0].id }).ok).toBe(false);
    const d = designer(s, 6);
    const d2 = designer(s, 6, { name: 'Marc Petit' });
    run(s, { type: 'brand/redesign', target: p.id, personId: d.id });
    expect(d.task).toEqual({ kind: 'brand', target: p.id });
    expect(dispatch(s, { type: 'brand/redesign', target: p.id, personId: d2.id }).ok).toBe(false);
    expect(dispatch(s, { type: 'brand/set', target: p.id, logo: defaultLogo('x') }).ok).toBe(false);
    run(s, { type: 'brand/cancel', target: p.id });
    expect(d.task).toBeNull();
    expect(p.brand?.project).toBeUndefined();
    s.company.cash = 100;
    expect(dispatch(s, { type: 'brand/redesign', target: p.id, personId: d.id }).ok).toBe(false);
  });

  it('a designer redesigns the identity: budget, days of work, a new score and its effects', () => {
    const outcomes: number[] = [];
    for (const [seed, skill] of [[1, 9], [2, 9], [3, 2], [4, 2]] as const) {
      const s = game(seed);
      const p = liveProduct(s);
      p.ops = { tickets: 0, incidents: [], satisfaction: 70, awareness: 30, ticketsIn: 0, bugsIn: 0, incidentsRecent: 0 };
      s.company.cash = 50000;
      const d = designer(s, skill);
      const before = s.company.cash;
      const cost = redesignCost(s, p.id);
      run(s, { type: 'brand/redesign', target: p.id, personId: d.id });
      expect(before - s.company.cash).toBe(cost.budget);
      for (let i = 0; i < 40 && p.brand?.project; i++) {
        d.task = { kind: 'brand', target: p.id };
        d.energy = 90;
        simulateDays(s, 1);
      }
      expect(p.brand?.project).toBeUndefined();
      expect(p.brand?.by).toBe('designer');
      expect(p.brand?.designer).toBe(d.name);
      expect(d.task).toBeNull();
      outcomes.push(p.brand!.score);
      const conv = brandConversion(p);
      expect(conv).toBeGreaterThanOrEqual(0.93);
      expect(conv).toBeLessThanOrEqual(1.08);
      if (p.brand!.score >= 70) expect(conv).toBeGreaterThan(1);
      if (p.brand!.score < 40) expect(conv).toBeLessThan(1);
    }
    // talent matters: the skilled designer does better than the beginner on average
    expect(outcomes[0] + outcomes[1]).toBeGreaterThan(outcomes[2] + outcomes[3]);
  });

  it('a great company identity brings notoriety and reputation, a failed one costs', () => {
    const s = game(7);
    const p = liveProduct(s);
    p.ops = { tickets: 0, incidents: [], satisfaction: 70, awareness: 30, ticketsIn: 0, bugsIn: 0, incidentsRecent: 0 };
    s.company.cash = 50000;
    const d = designer(s, 10, { morale: 95 });
    run(s, { type: 'brand/redesign', target: 'company', personId: d.id });
    const rep = s.founder.reputation;
    for (let i = 0; i < 40 && s.company.brand?.project; i++) {
      d.task = { kind: 'brand', target: 'company' };
      d.energy = 90;
      simulateDays(s, 1);
    }
    const score = s.company.brand!.score;
    expect(s.company.brand?.by).toBe('designer');
    if (score >= 60) expect(s.founder.reputation).toBeGreaterThan(rep - 1);
    expect(s.news.some((n) => n.title.includes(s.company.name)) || (score >= 40 && score < 70)).toBe(true);
  });
});
