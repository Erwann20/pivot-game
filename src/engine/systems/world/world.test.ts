import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import { availableTechs, techPopularity } from '../../core/techs';
import type { GameState, Person, Product } from '../../core/types';
import { dateToDay, FOUNDER_ID } from '../../core/util';
import { DATA, HISTORY } from '../../data';
import { dispatch, newGame, simulateDays, START_DAY, step } from '../../game';
import { EVENTS, eligibleEvents, openEvent, techSignal, worldFactor } from './index';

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

/** runs the game up to 8 h on a given day (decisions resolved with their first choice) */
function runTo(s: GameState, day: number): void {
  simulateDays(s, day - s.clock.day);
  expect(s.clock.day, 'the game stopped early (bankruptcy?)').toBe(day);
}

/** a game that lasts for years while the player does nothing: an idle company pays its rent and would go bankrupt
 *  around 2003-2004, which stops the clock */
function longGame(over: Partial<typeof setup> = {}): GameState {
  const s = newGame({ ...setup, ...over });
  s.company.cash = 5_000_000;
  return s;
}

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
    hiredDay: s.clock.day - 200,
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
    createdDay: s.clock.day - 300,
    launchDay: s.clock.day - 250,
    stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' },
    features: [],
    quality: 60,
    bugs: 5,
    debt: 10,
    users: 12000,
    revenueModel: 'ads',
    price: 2,
    marketing: 500,
    servers: 1,
    load: 0.6,
    monthRevenue: 0,
    history: [{ month: 10, users: 11000, revenue: 2500, quality: 60 }],
    ...over,
  };
  s.products.push(p);
  return p;
}

/** a game a few years in, with two employees, a good and a buggy live product, a weak competitor and some revenue */
function richGame(seed = 7): GameState {
  const s = newGame({ ...setup, seed });
  s.clock.day = dateToDay(2004, 3, 3);
  s.company.foundedDay = START_DAY;
  s.company.cash = 80000;
  s.company.months = [{ month: 40, lines: { revenue: 30000 } }];
  employee(s, 'e1');
  employee(s, 'e2', { skills: { dev: 4, design: 6, sales: 2, management: 2 }, role: 'designer' });
  product(s);
  product(s, { name: 'Le Forum des Curieux', typeId: 'forum', quality: 40, bugs: 30, users: 1500 });
  s.competitors.push({ id: 'c1', name: 'Annoncia', typeId: 'classifieds', color: '#3F6FE0', users: 5000, quality: 50, priceLevel: 0.5, marketing: 0, cash: 20000, techId: 'perl', foundedDay: 0, alive: true, lastMove: null });
  return s;
}

describe('technology variation', () => {
  it('draws a variation per technology, bounded by its uncertainty', () => {
    const s = newGame(setup);
    for (const t of DATA.techs) {
      const v = s.techs[t.id];
      expect(v, t.id).toBeDefined();
      expect(v.shift).toBeGreaterThanOrEqual(-t.uncertainty - 1e-9);
      expect(v.shift).toBeLessThanOrEqual(2 * t.uncertainty + 1e-9);
      expect(v.scale).toBeGreaterThanOrEqual(0.35);
      expect(v.scale).toBeLessThanOrEqual(1.8);
    }
  });

  it('changes from one game to another, mostly on uncertain technologies', () => {
    const games = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => newGame({ ...setup, seed }));
    const spread = (id: string) => {
      const v = games.map((g) => g.techs[id].scale);
      return Math.max(...v) - Math.min(...v);
    };
    expect(spread('rails')).toBeGreaterThan(spread('own-servers'));
    expect(new Set(games.map((g) => g.techs.rails.shift)).size).toBeGreaterThan(1);
  });

  it('keeps the starting stack available in every game', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = newGame({ ...setup, seed });
      const ids = availableTechs(s, DATA).map((t) => t.id);
      expect(ids).toEqual(expect.arrayContaining(['php4', 'mysql', 'own-servers', 'shared-hosting']));
      expect(ids).not.toContain('rails');
      expect(ids).not.toContain('cloud');
    }
  });
});

describe('news', () => {
  it('opens the game with a first news', () => {
    const s = newGame(setup);
    expect(s.news.length).toBeGreaterThanOrEqual(1);
    expect(s.news[0].day).toBe(START_DAY);
    expect(s.news[0].title).toContain('an 2000');
  });

  it('publishes dated news on their day', () => {
    const s = longGame();
    const end = dateToDay(2003, 1, 1);
    runTo(s, end);
    for (const n of HISTORY) {
      const day = dateToDay(n.date[0], n.date[1], n.date[2]);
      if (day >= end || day <= START_DAY) continue;
      const item = s.news.find((x) => x.title === n.title);
      expect(item, n.id).toBeDefined();
      expect(item!.day, n.id).toBe(day);
      expect(item!.effect).toBe(n.effect);
    }
    expect(s.news.some((x) => x.title.startsWith('Krach du Nasdaq'))).toBe(true);
  });

  it('publishes afternoon events in the afternoon', () => {
    const s = newGame(setup);
    runTo(s, dateToDay(2001, 9, 11));
    const title = HISTORY.find((n) => n.id === 'sept-11')!.title;
    expect(s.news.some((n) => n.title === title)).toBe(false);
    while (s.clock.hour < 14) step(s);
    expect(s.news.some((n) => n.title === title)).toBe(false);
    while (s.clock.hour < 16) step(s);
    expect(s.news.find((n) => n.title === title)?.day).toBe(dateToDay(2001, 9, 11));
  });

  it('only shows country news where they matter', () => {
    const fr = newGame(setup);
    const us = longGame({ country: 'us', region: 'bay' });
    runTo(fr, dateToDay(2002, 1, 3));
    runTo(us, dateToDay(2002, 1, 3));
    const euro = HISTORY.find((n) => n.id === 'euro')!.title;
    expect(fr.news.some((n) => n.title === euro)).toBe(true);
    expect(us.news.some((n) => n.title === euro)).toBe(false);
  });

  it('announces new markets when they open', () => {
    const s = longGame();
    runTo(s, dateToDay(2005, 6, 1));
    expect(s.news.some((n) => n.title === 'Nouveau marché : plateforme de blogs')).toBe(true);
    expect(s.news.some((n) => n.title === 'Nouveau marché : réseau social')).toBe(true);
    expect(s.news.some((n) => n.title.includes('petites annonces'))).toBe(false);
  });

  it('publishes signals on the technologies of the game, without repeating them', () => {
    const s = longGame();
    const counts = new Map<number, number>();
    runTo(s, dateToDay(2010, 1, 1));
    const tech = s.news.filter((n) => n.tag === 'tech' && !HISTORY.some((h) => h.title === n.title));
    expect(tech.length).toBeGreaterThan(8);
    for (const n of tech) counts.set(n.day, (counts.get(n.day) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
    const appear = tech.filter((n) => n.title.startsWith('On commence à parler de') || n.title.startsWith('Nouvelle façon'));
    expect(new Set(appear.map((n) => n.title)).size).toBe(appear.length);
    // Rails appears in the news when (and only when) it becomes available in this game
    const rails = DATA.techs.find((t) => t.id === 'rails')!;
    const railsNews = appear.find((n) => n.title.includes('Ruby on Rails'));
    expect(railsNews).toBeDefined();
    expect(techPopularity(s, rails, railsNews!.day)).toBeGreaterThanOrEqual(0.02);
    expect(techPopularity(s, rails, railsNews!.day - 31)).toBeLessThan(0.02);
  }, 30_000); // simulates ten years

  it('reads signals from the past only', () => {
    const s = newGame(setup);
    // the curves as written in the content (this game's own variation aside)
    s.techs.perl = { shift: 0, scale: 1 };
    s.techs.rails = { shift: 0, scale: 1 };
    const perl = DATA.techs.find((t) => t.id === 'perl')!;
    expect(techSignal(s, perl, dateToDay(2002, 1, 1))).toBe('declining');
    const rails = DATA.techs.find((t) => t.id === 'rails')!;
    expect(techSignal(s, rails, dateToDay(2001, 1, 1))).toBeNull();
  });

  it('gives the economic climate of the era', () => {
    expect(worldFactor('investors', dateToDay(2000, 2, 1))).toBeGreaterThan(1.2);
    expect(worldFactor('investors', dateToDay(2000, 6, 1))).toBeLessThan(0.8);
    expect(worldFactor('investors', dateToDay(2002, 10, 1))).toBeLessThan(worldFactor('investors', dateToDay(2005, 6, 1)));
    expect(worldFactor('ads', dateToDay(2001, 10, 1))).toBeLessThan(worldFactor('ads', dateToDay(2000, 2, 1)));
    expect(worldFactor('credit', dateToDay(2008, 12, 1))).toBeLessThan(0.8);
  });
});

describe('events', () => {
  it('can build and apply every event and every choice', () => {
    for (const def of EVENTS) {
      const base = richGame();
      expect(def.when(base, DATA), def.id).toBe(true);
      const opened = structuredClone(base);
      expect(openEvent(opened, makeCtx(opened, DATA), def), def.id).toBe(true);
      const ev = opened.event!;
      expect(ev.defId).toBe(def.id);
      expect(ev.choices.length).toBeGreaterThanOrEqual(2);
      for (const c of ev.choices) {
        expect(c.detail.length, `${def.id}/${c.id}`).toBeGreaterThan(0);
        expect(c.detail.includes("'") || c.label.includes("'") || ev.body.includes("'") || ev.title.includes("'")).toBe(false);
        const s = structuredClone(opened);
        const logs = s.log.length;
        expect(dispatch(s, { type: 'world/choose', eventId: ev.id, choiceId: c.id }).ok, `${def.id}/${c.id}`).toBe(true);
        expect(s.event).toBeNull();
        expect(s.log.length).toBe(logs + 1);
        for (const p of s.people) {
          expect(p.energy >= 0 && p.energy <= 100 && p.morale >= 0 && p.morale <= 100).toBe(true);
        }
        for (const p of s.products) expect(p.users >= 0 && Number.isInteger(p.users)).toBe(true);
        expect(s.people.some((p) => p.id === FOUNDER_ID)).toBe(true);
      }
    }
  });

  it('applies the announced consequences', () => {
    const open = (id: string, seed = 7) => {
      const s = richGame(seed);
      openEvent(s, makeCtx(s, DATA), EVENTS.find((e) => e.id === id)!);
      return s;
    };
    const choose = (s: GameState, choiceId: string) => dispatch(s, { type: 'world/choose', eventId: s.event!.id, choiceId });

    let s = open('poached');
    let who = s.event!.data!.personId;
    choose(s, 'refuse');
    expect(s.people.some((p) => p.id === who)).toBe(false);

    s = open('poached');
    who = s.event!.data!.personId;
    const offer = s.event!.data!.offer;
    choose(s, 'match');
    expect(s.people.find((p) => p.id === who)!.salary).toBe(offer);

    s = open('press-good');
    const gain = Number(s.event!.data!.gain);
    const before = s.products[0].users;
    const rep = s.founder.reputation;
    choose(s, 'interview');
    expect(s.products[0].users).toBe(before + gain);
    expect(s.founder.reputation).toBe(rep + 3);

    s = open('outage');
    const energy = s.people.find((p) => p.id === 'e1')!.energy;
    choose(s, 'night');
    expect(s.people.find((p) => p.id === 'e1')!.energy).toBe(energy - 30);

    s = open('outage');
    const cash = s.company.cash;
    choose(s, 'spare');
    expect(s.company.cash).toBe(cash - 1200);
    expect(s.company.current.lines.servers).toBe(1200);

    s = open('buyout');
    const amount = Number(s.event!.data!.amount);
    const cash2 = s.company.cash;
    choose(s, 'sell');
    expect(s.company.cash).toBe(cash2 + amount);
    expect(s.products[0].stage).toBe('closed');
    expect(s.products[0].users).toBe(0);

    s = open('rescue');
    const price = Number(s.event!.data!.price);
    const gained = Number(s.event!.data!.gain);
    const users = s.products[0].users;
    choose(s, 'buy');
    expect(s.company.current.lines.other).toBe(price);
    expect(gained).toBe(3000);
    expect(s.products[0].users).toBe(users + gained);
    expect(s.competitors[0].alive).toBe(false);

    s = open('burglary');
    const cost = Number(s.event!.data!.cost);
    choose(s, 'replace');
    expect(s.company.current.lines.other).toBe(cost);

    s = open('training-request');
    const tech = String(s.event!.data!.techId);
    const person = s.people.find((p) => p.id === s.event!.data!.personId)!;
    const level = person.tech[tech] ?? 0;
    choose(s, 'accept');
    expect(s.people.find((p) => p.id === person.id)!.tech[tech]).toBe(level + 2);
  });

  it('refuses unknown decisions and choices', () => {
    const s = richGame();
    expect(dispatch(s, { type: 'world/choose', eventId: 'nope', choiceId: 'x' }).ok).toBe(false);
    openEvent(s, makeCtx(s, DATA), EVENTS[0]);
    expect(dispatch(s, { type: 'world/choose', eventId: s.event!.id, choiceId: 'nope' }).ok).toBe(false);
    expect(s.event).not.toBeNull();
  });

  it('respects conditions: nothing to decide for a founder alone without product', () => {
    const s = newGame(setup);
    expect(eligibleEvents(s, DATA).map((e) => e.id)).toEqual(['burglary']);
    s.clock.day = dateToDay(2004, 6, 1);
    expect(eligibleEvents(s, DATA).map((e) => e.id).sort()).toEqual(['burglary', 'custom-order', 'tax-audit']);
  });

  it('happens at a reasonable pace', () => {
    const s = richGame(11);
    s.clock.day = dateToDay(2002, 1, 7);
    const days = 3 * 365;
    let events = 0;
    const end = s.clock.day + days;
    while (s.clock.day < end) {
      if (s.event) {
        events++;
        dispatch(s, { type: 'world/choose', eventId: s.event.id, choiceId: s.event.choices[0].id });
      }
      step(s);
      // keep the company alive and the product live so events stay possible
      s.products[0].users = Math.max(s.products[0].users, 12000);
    }
    expect(events).toBeGreaterThanOrEqual(8);
    expect(events).toBeLessThanOrEqual(days / 30);
  });

  it('is deterministic', () => {
    const a = richGame(5);
    const b = richGame(5);
    simulateDays(a, 500);
    simulateDays(b, 500);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.log.filter((l) => l.kind === 'world').length).toBeGreaterThan(0);
  });
});
