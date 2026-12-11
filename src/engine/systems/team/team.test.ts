import { describe, expect, it, vi } from 'vitest';
import type { Ctx } from '../../core/ctx';
import type { GameState, Person, Product, SkillMap, Task } from '../../core/types';
import { dateToDay, isWeekend } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays, step } from '../../game';
import { hourlyPoints, freeDesks, marketSalary, founderManagementShare, randomLook, moraleTarget, personFactor, leadEffect } from '.';
import { FOUNDER_ADMIN } from './load';

// Stand-in for the products system, with its contract: the hour goes to the needed skill the person produces most in
// (hourlyPoints gives alternatives, not amounts to add up); the feature goes live when complete.
vi.mock('../products', async (importOriginal) => {
  const mod = await importOriginal<typeof import('../products')>();
  return {
    ...mod,
    applyWork: vi.fn((s: GameState, _ctx: Ctx, _p: Person, task: Task, points: Partial<SkillMap>) => {
      if (task.kind !== 'feature') return;
      const f = s.products.find((p) => p.id === task.productId)?.features.find((x) => x.id === task.featureId);
      if (!f) return;
      const needed = (Object.entries(points) as [keyof SkillMap, number][]).filter(([k]) => (f.done[k] ?? 0) < (f.total[k] ?? 0));
      const best = needed.sort((a, b) => b[1] - a[1])[0];
      if (best) f.done[best[0]] = Math.min(f.total[best[0]] ?? 0, (f.done[best[0]] ?? 0) + best[1]);
      if ((Object.entries(f.total) as [keyof SkillMap, number][]).every(([k, v]) => (f.done[k] ?? 0) >= v)) f.status = 'live';
    }),
  };
});

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
  seed: 7,
};

function addProduct(s: GameState, featureIds = ['listings', 'search']): Product {
  const type = DATA.productTypes[0];
  const p: Product = {
    id: 'pr1',
    name: 'Brocante.fr',
    typeId: type.id,
    stage: 'building',
    createdDay: s.clock.day,
    launchDay: null,
    stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' },
    features: featureIds.map((id) => {
      const def = type.features.find((f) => f.id === id)!;
      return { id, status: 'planned' as const, mode: 'careful' as const, total: { ...def.work }, done: {} };
    }),
    quality: 50,
    bugs: 0,
    debt: 0,
    users: 0,
    revenueModel: 'ads',
    price: 2,
    marketing: 0,
    servers: 0,
    load: 0,
    monthRevenue: 0,
    history: [],
  };
  s.products.push(p);
  return p;
}

let n = 0;
function addPerson(s: GameState, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `t${++n}`,
    name: 'Karim Benali',
    role: 'developer',
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 6, design: 1, sales: 1, management: 1 },
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 2500,
    energy: 100,
    morale: 70,
    task: null,
    desk: freeDesks(s, DATA)[0],
    hiredDay: s.clock.day,
    ...over,
  };
  s.people.push(p);
  return p;
}

const founder = (s: GameState) => s.people.find((p) => p.founder)!;

/** runs until the clock reaches a day (8 h) */
function runTo(s: GameState, day: number) {
  simulateDays(s, day - s.clock.day);
}

describe('founder at the start', () => {
  it('knows the popular technologies of 2000 according to his development level', () => {
    const s = newGame(setup);
    const f = founder(s);
    expect(f.energy).toBe(100);
    expect(f.morale).toBe(85);
    const langs = DATA.techs.filter((t) => t.category === 'lang').map((t) => f.tech[t.id] ?? 0);
    expect(Math.max(...langs)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...langs)).toBeLessThanOrEqual(7);
    expect(f.tech['own-servers']).toBeUndefined();
    const weak = newGame({ ...setup, skills: { dev: 1, design: 6, sales: 4, management: 4 } });
    expect(Math.max(...DATA.techs.map((t) => founder(weak).tech[t.id] ?? 0))).toBeLessThanOrEqual(2);
  });
});

describe('production', () => {
  it('follows skill, energy, morale, mastery and stack speed', () => {
    const s = newGame(setup);
    addProduct(s);
    const dev = addPerson(s, { morale: 60 });
    const task: Task = { kind: 'bugs', productId: 'pr1' };
    // dev 6, mastery 6 on php4 / mysql, stack php4 x mysql x own-servers = 1.15 x 1.05 x 1, a little faster thanks to
    // the founder who follows him (org.ts)
    const lead = leadEffect(s, dev).speed;
    expect(lead).toBeGreaterThan(1);
    expect(lead).toBeLessThan(1.05);
    expect(hourlyPoints(s, DATA, dev, task).dev).toBeCloseTo((6 / 5) * 1.15 * 1.05 * lead, 5);
    dev.energy = 20;
    expect(hourlyPoints(s, DATA, dev, task).dev).toBeCloseTo((6 / 5) * 1.15 * 1.05 * 0.7 * lead, 5);
    dev.energy = 100;
    dev.morale = 30;
    expect(hourlyPoints(s, DATA, dev, task).dev!).toBeLessThan((6 / 5) * 1.15 * 1.05 * 0.85);
    dev.morale = 60;
    dev.tech = {};
    expect(hourlyPoints(s, DATA, dev, task).dev).toBeCloseTo((6 / 5) * 1.15 * 1.05 * 0.45 * lead, 5);
    dev.tech = { php4: 6, mysql: 6 };
    dev.traits = ['fast'];
    expect(hourlyPoints(s, DATA, dev, task).dev).toBeCloseTo((6 / 5) * 1.15 * 1.05 * 1.15 * lead, 5);
    // on a feature: what a full hour gives in each skill still needed (the products system spends it on one of them)
    const f = founder(s);
    const pts = hourlyPoints(s, DATA, f, { kind: 'feature', productId: 'pr1', featureId: 'listings' });
    expect(pts.design).toBeCloseTo((3 / 5) * personFactor(s, DATA, f), 5);
    expect(pts.dev!).toBeGreaterThan(pts.design! * 2);
    expect(pts.sales).toBeUndefined();
    s.products[0].features[0].done = { dev: 1000 };
    expect(Object.keys(hourlyPoints(s, DATA, f, { kind: 'feature', productId: 'pr1', featureId: 'listings' }))).toEqual(['design']);
  });

  it('lets a lone founder (dev 6) build the core features in 2 to 3 months', () => {
    const s = newGame(setup);
    const product = addProduct(s);
    const next = () => product.features.find((f) => f.status !== 'live');
    dispatch(s, { type: 'team/assign', personId: 'founder', task: { kind: 'feature', productId: 'pr1', featureId: next()!.id } });
    let doneDay = 0;
    simulateDays(s, 150, DATA, (st) => {
      const f = founder(st);
      if (!f.task && next()) dispatch(st, { type: 'team/assign', personId: 'founder', task: { kind: 'feature', productId: 'pr1', featureId: next()!.id } });
      if (!next() && !doneDay) doneDay = st.clock.day;
    });
    const days = doneDay - dateToDay(2000, 1, 3);
    expect(days).toBeGreaterThanOrEqual(60);
    expect(days).toBeLessThanOrEqual(92);
  });

  it('takes the founder’s time for management as the team grows', () => {
    const s = newGame(setup);
    expect(founderManagementShare(s)).toBe(FOUNDER_ADMIN);
    addProduct(s);
    const alone = newGame(setup);
    addProduct(alone);
    const before = founderManagementShare(s);
    for (let i = 0; i < 3; i++) addPerson(s);
    const share = founderManagementShare(s);
    // three people report to him: about 7 % of his day each
    expect(share - before).toBeGreaterThan(0.18);
    const task: Task = { kind: 'bugs', productId: 'pr1' };
    const f = founder(s);
    expect(hourlyPoints(s, DATA, f, task).dev).toBeCloseTo((hourlyPoints(alone, DATA, founder(alone), task).dev! * (1 - share)) / (1 - before), 5);
  });

  it('books training and raises mastery', () => {
    const s = newGame(setup);
    const f = founder(s);
    const before = f.tech.java ?? 0;
    dispatch(s, { type: 'team/assign', personId: 'founder', task: { kind: 'training', techId: 'java' } });
    simulateDays(s, 14);
    expect(f.tech.java).toBeGreaterThanOrEqual(before + 2);
    expect(s.company.current.lines.training).toBe(10 * 9 * 25);
  });
});

describe('energy and morale', () => {
  it('energy drops during the week and comes back on the weekend, over several weeks', () => {
    const s = newGame(setup);
    addProduct(s, ['listings', 'search', 'accounts', 'photos', 'messaging', 'pro-pages']);
    const dev = addPerson(s, { task: { kind: 'bugs', productId: 'pr1' } });
    const samples: { day: number; e: number }[] = [];
    simulateDays(s, 35, DATA, (st) => samples.push({ day: st.clock.day, e: dev.energy }));
    const friday = samples.filter((x) => new Date(Date.UTC(2000, 0, 1) + x.day * 864e5).getUTCDay() === 6); // values at Saturday 8 h = after Friday
    const monday = samples.filter((x) => new Date(Date.UTC(2000, 0, 1) + x.day * 864e5).getUTCDay() === 1);
    expect(Math.min(...samples.map((x) => x.e))).toBeGreaterThan(EXHAUSTED_FLOOR);
    expect(Math.max(...friday.map((x) => x.e))).toBeLessThan(Math.min(...monday.map((x) => x.e)));
    // rest brings energy back
    dev.energy = 30;
    dev.task = { kind: 'rest' };
    runTo(s, nextWeekday(s.clock.day) + 1);
    expect(dev.energy).toBeGreaterThan(60);
  });

  it('morale follows salary, office and company results', () => {
    const s = newGame(setup);
    addProduct(s);
    const paid = addPerson(s, { salary: 3000, task: { kind: 'bugs', productId: 'pr1' } });
    const under = addPerson(s, { name: 'Léa Marchand', salary: 1700, task: { kind: 'bugs', productId: 'pr1' } });
    expect(moraleTarget(s, DATA, paid)).toBeGreaterThan(moraleTarget(s, DATA, under) + 20);
    simulateDays(s, 28);
    expect(paid.morale).toBeGreaterThan(60);
    expect(under.morale).toBeLessThan(55);
    // a raise lifts morale right away
    const m = under.morale;
    dispatch(s, { type: 'team/setSalary', personId: under.id, salary: 2500 });
    expect(under.morale).toBeGreaterThan(m + 10);
    // cash in the red weighs on everyone
    const t = moraleTarget(s, DATA, paid);
    s.company.cash = -1000;
    expect(moraleTarget(s, DATA, paid)).toBeLessThan(t - 5);
  });

  it('an unhappy employee ends up resigning: notice, log and free desk', () => {
    const s = newGame(setup);
    // badly paid, demanding and anxious, nothing to do: a small chance every weekday, over most of a year
    const p = addPerson(s, { salary: 1200, morale: 10, traits: ['demanding', 'anxious'] });
    s.company.cash = 200000;
    const desk = p.desk;
    simulateDays(s, 300);
    expect(s.people.some((x) => x.id === p.id)).toBe(false);
    expect(s.notices.some((x) => x.text.includes('démissionne'))).toBe(true);
    expect(s.log.some((x) => x.text.startsWith('Démission'))).toBe(true);
    expect(freeDesks(s, DATA)).toContain(desk);
    expect(founder(s).morale).toBeGreaterThanOrEqual(0);
  });
});

const EXHAUSTED_FLOOR = 30;
function nextWeekday(day: number) {
  let d = day;
  while (isWeekend(d)) d++;
  return d;
}

describe('recruiting', () => {
  it('goes from job post to candidates, interview, hire and arrival', () => {
    const s = newGame(setup);
    const res = dispatch(s, { type: 'team/postJob', role: 'developer', seniority: 'confirmed', techId: 'php4', salaryMax: 2600, channel: 'press' });
    expect(res.ok).toBe(true);
    expect(s.company.current.lines.recruiting).toBe(600);
    expect(s.company.cash).toBe(24400);
    simulateDays(s, 6);
    expect(s.candidates).toHaveLength(0);
    simulateDays(s, 2);
    expect(s.candidates.length).toBeGreaterThanOrEqual(2);
    const c = s.candidates[0];
    expect(c.jobId).toBe(res.ok && res.id);
    expect(DATA.names.first).toContain(c.name.split(' ')[0]);
    expect(c.tech.php4).toBeGreaterThan(0);
    expect(c.ask).toBeGreaterThan(1900);
    expect(c.ask).toBeLessThan(3600);
    expect(c.expiresDay).toBeGreaterThan(s.clock.day);
    expect(c.interviewed).toBe(false);
    // interview: next working day, skills revealed, founder busy for an hour
    expect(dispatch(s, { type: 'team/interview', candidateId: c.id }).ok).toBe(true);
    expect(c.interviewDay).toBeGreaterThan(s.clock.day);
    expect(isWeekend(c.interviewDay!)).toBe(false);
    expect(dispatch(s, { type: 'team/interview', candidateId: c.id }).ok).toBe(false);
    runTo(s, c.interviewDay! + 1);
    expect(c.interviewed).toBe(true);
    expect(c.shown).toEqual(c.skills);
    // hire at the asked salary: accepted, desk kept, arrival on availableDay
    const hired = dispatch(s, { type: 'team/hire', candidateId: c.id, salary: c.ask });
    expect(hired.ok).toBe(true);
    const p = s.people.find((x) => hired.ok && x.id === hired.id)!;
    expect(p.hiredDay).toBeGreaterThanOrEqual(Math.max(c.availableDay, s.clock.day));
    expect(p.desk).toBeGreaterThan(0);
    expect(s.candidates.some((x) => x.id === c.id)).toBe(false);
    runTo(s, p.hiredDay + 1);
    expect(s.notices.some((x) => x.text === `${p.name} arrive aujourd’hui`)).toBe(true);
  });

  it('refuses a hire without a free desk, and a low offer is turned down', () => {
    const s = newGame(setup);
    dispatch(s, { type: 'team/postJob', role: 'designer', seniority: 'junior', techId: null, salaryMax: 1800, channel: 'agency' });
    simulateDays(s, 11);
    expect(s.candidates.length).toBeGreaterThanOrEqual(2);
    const [a, b] = s.candidates;
    const low = dispatch(s, { type: 'team/hire', candidateId: a.id, salary: Math.round(a.ask * 0.7) });
    expect(low.ok).toBe(false);
    expect(!low.ok && low.reason).toContain('refuse');
    expect(s.candidates.some((x) => x.id === a.id)).toBe(false);
    for (let i = 0; i < 3; i++) addPerson(s);
    expect(freeDesks(s, DATA)).toHaveLength(0);
    const full = dispatch(s, { type: 'team/hire', candidateId: b.id, salary: b.ask });
    expect(full.ok).toBe(false);
    expect(!full.ok && full.reason).toContain('poste libre');
  });

  it('asks the grid salary with country, region and trait indexes', () => {
    const s = newGame({ ...setup, region: 'idf' });
    expect(marketSalary(s, DATA, 'developer', 'confirmed')).toBeCloseTo(2500 * 1.25, -1);
    dispatch(s, { type: 'team/postJob', role: 'developer', seniority: 'confirmed', techId: null, salaryMax: 3200, channel: 'press' });
    simulateDays(s, 8);
    for (const c of s.candidates) {
      const grid = DATA.roles.find((r) => r.id === 'developer')!.salary[c.seniority] * 1.25;
      expect(c.ask).toBeGreaterThan(grid * 0.65);
      expect(c.ask).toBeLessThan(grid * 1.6);
    }
  });

  it('brings candidates sooner when someone works on recruiting', () => {
    const lazy = newGame(setup);
    const busy = newGame(setup);
    for (const s of [lazy, busy]) dispatch(s, { type: 'team/postJob', role: 'developer', seniority: 'junior', techId: null, salaryMax: 2000, channel: 'word' });
    dispatch(busy, { type: 'team/assign', personId: 'founder', task: { kind: 'recruiting' } });
    simulateDays(lazy, 10);
    simulateDays(busy, 10);
    expect(lazy.candidates).toHaveLength(0);
    expect(busy.candidates.length).toBeGreaterThan(0);
    simulateDays(lazy, 15);
    simulateDays(busy, 15);
    // and more of them: count what the post received (the first ones may already have taken another job)
    expect(busy.jobs[0].received).toBeGreaterThan(2);
    expect(busy.jobs[0].received).toBeGreaterThan(lazy.jobs[0].received ?? 0);
  });

  it('fires with severance, moves office within the desks, and generates varied looks', () => {
    const s = newGame(setup);
    const a = addPerson(s, { hiredDay: dateToDay(2000, 1, 3) });
    const b = addPerson(s, { name: 'Inès Morel', morale: 70 });
    simulateDays(s, 14);
    const moraleB = b.morale;
    expect(dispatch(s, { type: 'team/fire', personId: a.id }).ok).toBe(true);
    expect(s.company.current.lines.other).toBe(2500);
    expect(s.company.current.lines.salaries).toBeCloseTo(Math.round(2500 * (14 / 31)), 0);
    expect(b.morale).toBeLessThan(moraleB - 5);
    expect(dispatch(s, { type: 'team/fire', personId: 'founder' }).ok).toBe(false);
    // move: small office costs 3 000 €, back to the garage refused when too many people
    expect(dispatch(s, { type: 'team/moveOffice', officeId: 'small-office' }).ok).toBe(true);
    expect(s.company.current.lines.other).toBe(2500 + 3000);
    for (let i = 0; i < 4; i++) addPerson(s);
    const back = dispatch(s, { type: 'team/moveOffice', officeId: 'garage' });
    expect(back.ok).toBe(false);
    expect(!back.ok && back.reason).toContain('Trop de monde');
    // looks
    const looks = Array.from({ length: 40 }, () => randomLook({ next: rnd, int: (a, b) => a + Math.floor(rnd() * (b - a + 1)), range: (a, b) => a + rnd() * (b - a), chance: (p) => rnd() < p, pick: (l) => l[Math.floor(rnd() * l.length)], gauss: () => 0 }));
    expect(new Set(looks.map((l) => l.top)).size).toBeGreaterThan(5);
    expect(new Set(looks.map((l) => l.hairKind)).size).toBe(4);
    for (const l of looks) expect(l.skin).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('is deterministic for a seed', () => {
    const run = () => {
      const s = newGame(setup);
      addProduct(s);
      dispatch(s, { type: 'team/postJob', role: 'developer', seniority: 'confirmed', techId: 'php4', salaryMax: 2600, channel: 'press' });
      dispatch(s, { type: 'team/assign', personId: 'founder', task: { kind: 'feature', productId: 'pr1', featureId: 'listings' } });
      simulateDays(s, 9);
      for (const c of [...s.candidates]) dispatch(s, { type: 'team/hire', candidateId: c.id, salary: Math.round(c.ask * 0.95) });
      simulateDays(s, 90);
      for (let i = 0; i < 5; i++) step(s);
      return JSON.stringify(s);
    };
    expect(run()).toBe(run());
  });
});

let seed = 1;
function rnd() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
