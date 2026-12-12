import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { Crisis } from '../../core/crisisTypes';
import type { GameState, Person, Product } from '../../core/types';
import { dateToDay, FOUNDER_ID } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays, START_DAY, step } from '../../game';
import { isBrick } from '../platforms/rules';
import { CRISES, crisisDef, crisisPace, eligibleCrises, expireCrises, leakRisk, maybeCrisis, openCrisis, outageRisk } from './index';
import { crisesOf, openCrises } from './rules';
import { ambitionOf } from '../ambition/state';

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
  seed: 42,
};

function employee(s: GameState, id: string, over: Partial<Person> = {}): Person {
  const p: Person = {
    id,
    name: `Léa ${id}`,
    role: 'developer',
    seniority: 'confirmed',
    founder: false,
    look: setup.look,
    skills: { dev: 7, design: 2, sales: 1, management: 1 },
    tech: { php4: 5 },
    traits: [],
    salary: 2500,
    energy: 80,
    morale: 70,
    task: null,
    desk: s.people.length,
    hiredDay: s.clock.day - 400,
    ...over,
  };
  s.people.push(p);
  return p;
}

function product(s: GameState, over: Partial<Product> = {}): Product {
  const p: Product = {
    id: `p${s.products.length + 1}`,
    name: 'Petit Marché',
    typeId: 'classifieds',
    stage: 'live',
    createdDay: s.clock.day - 900,
    launchDay: s.clock.day - 800,
    stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' },
    features: [{ id: 'listings', status: 'live', mode: 'careful', total: { dev: 10 }, done: { dev: 10 }, level: 3 }],
    quality: 70,
    bugs: 5,
    debt: 10,
    users: 150_000,
    revenueModel: 'ads',
    price: 2,
    marketing: 2000,
    servers: 4,
    load: 0.6,
    monthRevenue: 0,
    history: [{ month: 100, users: 140_000, revenue: 40_000, quality: 70 }],
    ops: { tickets: 5, incidents: [], satisfaction: 70, awareness: 30, ticketsIn: 10, bugsIn: 1, incidentsRecent: 0 },
    money: { targeting: 'behavioral' },
    ...over,
  };
  s.products.push(p);
  return p;
}

/** a company in 2019 where every crisis is possible: a team of 7, a big ads product and a second one, a platform brick
 *  with a client, rivals of every kind */
function richGame(seed = 7, day = dateToDay(2019, 3, 4)): GameState {
  const s = newGame({ ...setup, seed });
  s.clock.day = day;
  s.company.foundedDay = START_DAY;
  s.company.cash = 3_000_000;
  s.company.months = [{ month: 229, lines: { revenue: 300_000 } }, { month: 230, lines: { revenue: 320_000 } }, { month: 231, lines: { revenue: 350_000 } }, { month: 232, lines: { revenue: 380_000 } }];
  for (let i = 1; i <= 6; i++) employee(s, `e${i}`, i === 3 ? { role: 'designer', skills: { dev: 2, design: 8, sales: 1, management: 1 } } : {});
  product(s);
  product(s, { name: 'Le Forum des Curieux', typeId: 'forum', users: 40_000, money: undefined });
  product(s, { name: 'Régie Maison', typeId: 'pf-ad-server', users: 0, deals: [{ id: 'd1', kind: 'business', name: 'Annonces & Co', value: 4000, work: 10, done: 10, status: 'won', day: s.clock.day - 100, expiresDay: s.clock.day, endDay: s.clock.day + 300, client: 'c9' }] });
  const rival = (id: string, name: string, over: Partial<GameState['competitors'][number]>) =>
    s.competitors.push({ id, name, typeId: 'classifieds', color: '#3F6FE0', users: 140_000, quality: 60, priceLevel: 0.5, marketing: 20_000, cash: 2_000_000, techId: 'php4', foundedDay: 0, alive: true, lastMove: null, ...over });
  rival('rv1', 'Bazardo', {});
  rival('rv2', 'Annoncia', { users: 30_000, cash: 400_000 });
  rival('rv3', 'Petitprix', { users: 20_000, cash: 1000, marketing: 30_000 });
  // already a startup: the ambition system does not reward the stages it would climb on the first day
  ambitionOf(s).stage = 'startup';
  return s;
}

/** the rich company grown into a group: a dominant product used by millions, funds at the board losing patience (the
 *  crises of the big companies, size.ts) */
function bigGame(): GameState {
  const s = richGame();
  const a = ambitionOf(s);
  a.stage = 'group';
  a.exposure = 1.2;
  a.pressure = 0.6;
  a.board = { seats: 2, confidence: 30, target: null, misses: 1, saleDay: null, frozenUntil: null, stakes: [], rounds: 1 };
  s.products[0].users = 2_000_000;
  s.products[0].ops!.satisfaction = 50;
  return s;
}

const SIZE_IDS = new Set(['antitrust', 'class-action', 'activist']);

function open(s: GameState, id: string): Crisis {
  const c = openCrisis(s, makeCtx(s, DATA), crisisDef(id)!);
  if (!c) throw new Error(`${id} did not open`);
  return c;
}

const respond = (s: GameState, c: Crisis, responseId: string) => dispatch(s, { type: 'world/respond', crisisId: c.id, responseId });

describe('crises catalogue', () => {
  it('can build every crisis and apply every answer, the fallback included', () => {
    expect(isBrick({ typeId: 'pf-ad-server' })).toBe(true);
    for (const def of CRISES) {
      const base = SIZE_IDS.has(def.id) ? bigGame() : richGame();
      // the garage moments come at their own pace in a young company (garage.test.ts): built here all the same
      if (!def.moment) expect(def.weight(base, DATA), def.id).toBeGreaterThan(0);
      const opened = structuredClone(base);
      const c = open(opened, def.id);
      expect(c.responses.length, def.id).toBeGreaterThanOrEqual(2);
      expect(c.responses.length, def.id).toBeLessThanOrEqual(4);
      // at least one answer costs nothing up front: a player short of money is never stuck
      expect(c.responses.some((r) => r.cost === 0), def.id).toBe(true);
      for (const r of [...c.responses, c.fallback]) {
        expect(r.detail.length, `${def.id}/${r.id}`).toBeGreaterThan(0);
        expect(`${c.title}${c.body}${r.label}${r.detail}`.includes("'"), `${def.id}/${r.id}`).toBe(false);
        const s = structuredClone(opened);
        const cash = s.company.cash;
        const k = s.crises!.list.find((x) => x.id === c.id)!;
        if (r === c.fallback) {
          s.clock.day = k.deadline;
          expireCrises(s, makeCtx(s, DATA));
          expect(k.status).toBe('expired');
        } else {
          expect(respond(s, k, r.id).ok, `${def.id}/${r.id}`).toBe(true);
          expect(k.status).toBe('answered');
          if (r.cost > 0) expect(s.company.cash).toBeLessThan(cash);
        }
        expect(k.outcome.length, `${def.id}/${r.id}`).toBeGreaterThan(0);
        // a few days of lasting effects and follow-ups run without trouble
        simulateDays(s, 3);
        for (const p of s.people) expect(p.energy >= 0 && p.energy <= 100 && p.morale >= 0 && p.morale <= 100).toBe(true);
        for (const p of s.products) expect(p.users >= 0 && Number.isFinite(p.users)).toBe(true);
        expect(s.people.some((p) => p.id === FOUNDER_ID)).toBe(true);
        expect(Number.isFinite(s.company.cash)).toBe(true);
      }
    }
  });

  it('has bad crises and good surprises, rival moves and dated crashes', () => {
    expect(CRISES.filter((d) => d.tone === 'good').length).toBeGreaterThanOrEqual(5);
    expect(CRISES.filter((d) => d.tone === 'bad').length).toBeGreaterThanOrEqual(12);
    expect(CRISES.filter((d) => d.window).length).toBe(3);
    expect(new Set(CRISES.map((d) => d.id)).size).toBe(CRISES.length);
  });
});

describe('triggers follow the state of the game', () => {
  it('a founder alone with a small product gets no random crisis; a team does, more often when bigger or in hard', () => {
    const s = newGame(setup);
    expect(crisisPace(s).tier).toBe(0);
    expect(crisisPace(s).chance).toBe(0);
    const team = richGame();
    team.people = team.people.slice(0, 4);
    team.products[0].users = 20_000;
    team.products[1].users = 1000;
    expect(crisisPace(team).tier).toBe(1);
    const big = richGame();
    expect(crisisPace(big).tier).toBe(2);
    expect(crisisPace(big).gap).toBeLessThan(crisisPace(team).gap);
    big.difficulty = 'hard';
    expect(crisisPace(big).chance).toBeGreaterThan(crisisPace(richGame()).chance);
  });

  it('big outages come with load, debt, failing machines and incidents', () => {
    const s = richGame();
    const p = s.products[0];
    const calm = outageRisk(s, p);
    p.load = 1.05;
    expect(outageRisk(s, p)).toBeGreaterThan(calm + 0.8);
    p.debt = 70;
    p.ops!.incidentsRecent = 3;
    expect(outageRisk(s, p)).toBeGreaterThan(calm + 2.5);
  });

  it('leaks grow with the era and the debt, and fall after a security audit', () => {
    const s = richGame();
    const p = s.products[0];
    const now = leakRisk(s, p);
    const early = richGame(7, dateToDay(2002, 3, 4));
    expect(leakRisk(early, early.products[0])).toBeLessThan(now / 2);
    crisesOf(s).flags.secured = s.clock.day + 100;
    expect(leakRisk(s, p)).toBeLessThan(now * 0.4);
  });

  it('a key person may leave only after some months, more likely when morale is low', () => {
    const def = crisisDef('key-person')!;
    const s = richGame();
    for (const p of s.people) if (!p.founder) p.hiredDay = s.clock.day - 30;
    expect(def.weight(s, DATA)).toBe(0);
    for (const p of s.people) if (!p.founder) p.hiredDay = s.clock.day - 300;
    const fine = def.weight(s, DATA);
    for (const p of s.people) if (!p.founder) p.morale = 40;
    expect(def.weight(s, DATA)).toBeGreaterThan(fine);
  });

  it('lawsuits, inquiries and journalists need a company worth it, in their era', () => {
    const early = richGame(7, dateToDay(2001, 3, 5));
    expect(crisisDef('patent')!.weight(early, DATA)).toBe(0);
    expect(crisisDef('privacy')!.weight(early, DATA)).toBe(0);
    const s = richGame();
    expect(crisisDef('privacy')!.weight(s, DATA)).toBeGreaterThan(crisisDef('privacy')!.weight(richGame(7, dateToDay(2012, 3, 5)), DATA));
    s.people = s.people.slice(0, 3);
    expect(crisisDef('investigation')!.weight(s, DATA)).toBe(0);
  });

  it('rivals act only where they can: money to cut prices, a flagship feature to copy', () => {
    const s = richGame();
    for (const c of s.competitors) c.cash = 10_000;
    expect(crisisDef('price-war')!.weight(s, DATA)).toBe(0);
    expect(crisisDef('merger')!.weight(s, DATA)).toBe(0);
    const t = richGame();
    for (const p of t.products) p.features = p.features.map((f) => ({ ...f, level: 1 }));
    expect(crisisDef('copycat')!.weight(t, DATA)).toBe(0);
  });
});

describe('answers and their consequences', () => {
  it('a grave crisis stops the clock when the automatic pause is on, « later » lets time go on', () => {
    const s = richGame();
    const c = open(s, 'outage');
    expect(c.severity).toBe('grave');
    expect(s.crises!.focus).toBe(c.id);
    expect(dispatch(s, { type: 'world/crisisLater', crisisId: c.id }).ok).toBe(true);
    expect(s.crises!.focus).toBeNull();
    expect(c.status).toBe('open');
    const t = richGame();
    t.settings.autoPause = false;
    open(t, 'outage');
    expect(t.crises!.focus).toBeNull();
    // a minor crisis is only a notice
    const u = richGame();
    const m = open(u, 'ad-network');
    expect(m.severity).toBe('minor');
    expect(u.crises!.focus).toBeNull();
    expect(u.notices[0].target).toEqual({ tab: 'actus', id: `crise:${m.id}` });
  });

  it('without an answer the fallback applies at the deadline, and usually hurts', () => {
    const s = richGame();
    const c = open(s, 'outage');
    const users = s.products[0].users;
    const rep = s.founder.reputation;
    simulateDays(s, 3);
    expect(c.status).toBe('expired');
    expect(c.choice).toBe('none');
    expect(c.outcome[0]).toMatch(/^Sans réponse de ta part/);
    expect(s.founder.reputation).toBeLessThan(rep);
    expect(s.products[0].users).toBeLessThan(users * 0.98);
    expect(s.products[0].downtime).toBeGreaterThan(0.9);
    expect(c.tally.users).toBeLessThan(0);
  });

  it('refuses an answer the cash cannot pay, and a crisis already settled', () => {
    const s = richGame();
    const c = open(s, 'patent');
    s.company.cash = 100;
    const settle = c.responses.find((r) => r.id === 'settle')!;
    const r = respond(s, c, settle.id);
    expect(r.ok).toBe(false);
    expect(respond(s, c, 'rework').ok).toBe(true);
    expect(respond(s, c, 'settle').ok).toBe(false);
  });

  it('a lawsuit fought costs lawyers every day, then a verdict', () => {
    const s = richGame();
    const c = open(s, 'patent');
    respond(s, c, 'fight');
    const before = s.company.current.lines.crises ?? 0;
    simulateDays(s, 10);
    const lines = (s.company.current.lines.crises ?? 0) + s.company.months.slice(-1).reduce((a, m) => a + (m.lines.crises ?? 0), 0);
    expect(lines).toBeGreaterThan(before);
    simulateDays(s, 120);
    expect(c.outcome.length).toBeGreaterThanOrEqual(2);
    expect(c.outcome.at(-1)).toMatch(/tribunal/);
    expect(c.tally.money).toBeLessThan(0);
  });

  it('a leak hidden may come out later', () => {
    let revealed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = richGame(seed);
      const c = open(s, 'leak');
      respond(s, c, 'quiet');
      const rep = s.founder.reputation;
      simulateDays(s, 65);
      if (c.outcome.some((t) => t.startsWith('La presse révèle'))) {
        revealed++;
        expect(s.founder.reputation).toBeLessThan(rep - 5);
      } else expect(c.outcome.at(-1)).toBe('Personne n’a jamais su pour la fuite.');
    }
    expect(revealed).toBeGreaterThan(2);
    expect(revealed).toBeLessThan(11);
  });

  it('a price war moves the rival, is in the news, and the answers trade money against users', () => {
    const results: Record<string, { money: number; users: number }> = {};
    for (const id of ['discount', 'quality', 'marketing', 'wait']) {
      const s = richGame(3);
      const before = new Map(s.competitors.map((x) => [x.id, x.priceLevel]));
      const c = open(s, 'price-war');
      const rival = s.competitors.find((x) => x.id === c.competitorId)!;
      expect(rival.priceLevel).toBeLessThan(before.get(rival.id)!);
      expect(s.news[0].title).toMatch(/casse ses prix/);
      respond(s, c, id);
      simulateDays(s, 95);
      results[id] = { money: c.tally.money, users: c.tally.users };
      expect(c.outcome.at(-1)).toMatch(/prix|survécu/);
    }
    // giving a discount keeps the users and costs money; waiting costs users and no money
    expect(results.discount.money).toBeLessThan(0);
    expect(results.wait.money).toBe(0);
    expect(results.wait.users).toBeLessThan(results.discount.users);
    expect(results.marketing.users).toBeGreaterThan(results.wait.users);
  });

  it('a key person kept with a raise costs every month; let go, the team loses its knowledge', () => {
    const s = richGame();
    const c = open(s, 'key-person');
    const p = s.people.find((x) => x.id === c.data.personId)!;
    const salary = p.salary;
    respond(s, c, 'raise');
    expect(p.salary).toBeGreaterThan(salary * 1.15);
    const t = richGame();
    const d = open(t, 'key-person');
    const debt = t.products[0].debt;
    const leaving = t.people.find((x) => x.id === d.data.personId)!;
    const stay = t.people.find((x) => x !== leaving && !x.founder && x.morale > 10)!;
    const morale = stay.morale;
    respond(t, d, 'let-go');
    expect(t.people.some((x) => x.id === d.data.personId)).toBe(false);
    expect(stay.morale).toBeLessThan(morale);
    if (['developer', 'sysadmin', 'product'].includes(leaving.role)) expect(t.products[0].debt).toBeGreaterThan(debt);
    else expect(d.responses.find((r) => r.id === 'let-go')!.detail).not.toMatch(/dette/);
  });

  it('good surprises bring users or money, and the investor makes a real offer', () => {
    const s = richGame();
    const c = open(s, 'trend');
    respond(s, c, 'steady');
    simulateDays(s, 30);
    expect(c.tally.users).toBeGreaterThan(0);
    const t = richGame();
    const i = open(t, 'investor');
    respond(t, i, 'meet');
    const offer = t.company.offers.find((o) => o.status === 'pending');
    expect(offer?.amount).toBe(i.data.amount);
    expect(dispatch(t, { type: 'finance/acceptOffer', offerId: offer!.id }).ok).toBe(true);
  });

  it('a crash opens once in its window, whatever the size of the company', () => {
    const s = newGame(setup);
    dispatch(s, { type: 'product/create', name: 'Kelvia', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: ['listings', 'search'], revenueModel: 'ads' });
    simulateDays(s, dateToDay(2000, 4, 20) - s.clock.day);
    const crashes = (s.crises?.list ?? []).filter((c) => c.defId === 'crash-2000');
    expect(crashes.length).toBe(1);
    expect(crashes[0].day).toBe(dateToDay(2000, 4, 14));
    simulateDays(s, 60);
    expect((s.crises?.list ?? []).filter((c) => c.defId === 'crash-2000').length).toBe(1);
  });
});

describe('pace and journal', () => {
  it('a company gets a crisis every month or two, never an avalanche', () => {
    const s = richGame(11, dateToDay(2006, 1, 9));
    s.company.cash = 50_000_000;
    let maxOpen = 0;
    const end = s.clock.day + 2 * 365;
    while (s.clock.day < end && s.status === 'playing') {
      if (s.event) dispatch(s, { type: 'world/choose', eventId: s.event.id, choiceId: s.event.choices[0].id });
      step(s);
      maxOpen = Math.max(maxOpen, openCrises(s).length);
      // keep the company as it is so crises stay possible
      s.products[0].users = Math.max(s.products[0].users, 100_000);
    }
    const random = s.crises!.list.filter((c) => !crisisDef(c.defId)!.window);
    expect(random.length).toBeGreaterThanOrEqual(6);
    expect(random.length).toBeLessThanOrEqual(24);
    expect(maxOpen).toBeLessThanOrEqual(2);
    // two crises never open within the minimum gap
    const days = random.map((c) => c.day).sort((a, b) => a - b);
    for (let i = 1; i < days.length; i++) expect(days[i] - days[i - 1]).toBeGreaterThanOrEqual(crisisPace(s).gap - 1);
    // the journal keeps the outcome of every answer
    for (const c of s.crises!.list.filter((x) => x.status !== 'open')) expect(c.outcome.length).toBeGreaterThan(0);
  });

  it('is deterministic for a seed', () => {
    const a = richGame(5, dateToDay(2006, 1, 9));
    const b = richGame(5, dateToDay(2006, 1, 9));
    simulateDays(a, 300);
    simulateDays(b, 300);
    expect(JSON.stringify(a.crises)).toBe(JSON.stringify(b.crises));
  });

  it('loads an older save without crises and goes on', () => {
    const s = richGame(5, dateToDay(2006, 1, 9));
    delete s.crises;
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    expect(old.crises).toBeUndefined();
    expect(eligibleCrises(old, DATA).length).toBeGreaterThan(0);
    simulateDays(old, 120);
    expect(old.status).toBe('playing');
    // the state of the crises is created on the first one
    expect(open(old, 'trend').status).toBe('open');
    expect(old.crises).toBeDefined();
  });

  it('opens nothing while a decision of the world is open, nor beyond two crises', () => {
    const s = richGame();
    s.crises = { list: [], effects: [], focus: null, fired: {}, flags: {} };
    s.clock.hour = 14;
    s.event = { id: 'e1', defId: 'trade-show', day: s.clock.day, title: 'x', body: 'x', choices: [] };
    expect(maybeCrisis(s, makeCtx(s, DATA))).toBeNull();
    s.event = null;
    open(s, 'ad-network');
    open(s, 'trend');
    for (let i = 0; i < 50; i++) {
      s.crises.fired.last = -1000;
      expect(maybeCrisis(s, makeCtx(s, DATA))).toBeNull();
    }
  });

  it('does not pile a blow on a company short of cash: only good surprises then', () => {
    const s = richGame();
    s.company.cash = 1000;
    s.crises = { list: [], effects: [], focus: null, fired: {}, flags: {} };
    let opened = 0;
    for (let i = 0; i < 300; i++) {
      s.crises.list = [];
      s.crises.fired = { last: -1000 };
      s.crises.focus = null;
      const c = maybeCrisis(s, makeCtx(s, DATA));
      if (!c) continue;
      opened++;
      expect(c.tone, c.defId).toBe('good');
    }
    expect(opened).toBeGreaterThan(0);
  });
});
