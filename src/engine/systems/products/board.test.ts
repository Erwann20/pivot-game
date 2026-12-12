import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product, Seniority, Task } from '../../core/types';
import { DATA } from '../../data';
import { dispatch, simulateDays, step } from '../../game';
import { featureLevels, productType } from '../market/model';
import { applyWork, boardCards, boardTaskFor, capacity, cardWork, featureLevel, judgement, workScore } from '.';
import { ensureBoard, newBoard } from './board';
import { pilotPass } from './pilot';
import { game, run } from './testkit';
import { yearOf } from '../../core/util';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

function create(s: GameState, featureIds = ['listings', 'search'], name = 'Petitpaquet'): Product {
  const id = run(s, { type: 'product/create', name, typeId: 'classifieds', stack: STACK, featureIds, revenueModel: 'options' });
  return s.products.find((p) => p.id === id)!;
}

function workOn(s: GameState, _p: Product, task: Task, points: Partial<Record<'dev' | 'design' | 'sales' | 'management', number>>, hours = 1) {
  const ctx = makeCtx(s, DATA);
  for (let i = 0; i < hours; i++) applyWork(s, ctx, s.people[0], task, points);
}

/** a live product with its core features built */
function launched(s: GameState): Product {
  const p = create(s);
  for (const f of [...p.features]) workOn(s, p, { kind: 'feature', productId: p.id, featureId: f.id }, { dev: 50, design: 50 }, 20);
  p.bugs = 0;
  p.debt = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

function hire(s: GameState, role: Person['role'], skills: Person['skills'], seniority: Seniority = 'confirmed'): Person {
  const person: Person = {
    id: `e${s.people.length}`,
    name: `${role === 'product' ? 'Léa' : 'Karim'} Test${s.people.length}`,
    role,
    seniority,
    founder: false,
    look: s.people[0].look,
    skills,
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 2500,
    energy: 100,
    morale: 80,
    task: null,
    desk: s.people.length,
    hiredDay: s.clock.day,
  };
  s.people.push(person);
  return person;
}

const assign = (s: GameState, personId: string, task: Task | null) => run(s, { type: 'team/assign', personId, task });

/** runs whole work days (the team system works, the products system lives) */
function days(s: GameState, n: number) {
  simulateDays(s, n);
}

describe('product board: cards and priorities', () => {
  it('lists the planned features as cards, also for products from older saves', () => {
    const s = game();
    const p = create(s, ['listings', 'search', 'accounts']);
    expect(p.board?.cards.map((c) => c.featureId)).toEqual(['listings', 'search', 'accounts']);
    // an older save: no board at all
    delete p.board;
    expect(boardCards(p).map((c) => c.featureId)).toEqual(['listings', 'search', 'accounts']);
    const loaded = JSON.parse(JSON.stringify(s)) as GameState;
    const q = loaded.products[0];
    expect(dispatch(loaded, { type: 'product/moveCard', productId: q.id, cardId: 'f:accounts', to: 'top' }).ok).toBe(true);
    expect(q.board?.cards.map((c) => c.featureId)).toEqual(['accounts', 'listings', 'search']);
  });

  it('a save made before the board loads and keeps running', () => {
    const s = game();
    const p = launched(s);
    p.users = 3000;
    delete p.board;
    delete p.perf;
    for (const f of p.features) delete f.level;
    const loaded = JSON.parse(JSON.stringify(s)) as GameState;
    simulateDays(loaded, 30);
    const q = loaded.products[0];
    expect(q.board).toBeDefined();
    expect(q.board?.auto).toBe(false);
    expect(featureLevel(q.features[0])).toBe(1);
    expect(loaded.status).toBe('playing');
  });

  it('the team takes the work in the order of « À faire », each on their own skills', () => {
    const s = game();
    const p = create(s, ['listings', 'search']);
    const designer = hire(s, 'designer', { dev: 1, design: 7, sales: 1, management: 1 });
    run(s, { type: 'product/moveCard', productId: p.id, cardId: 'f:search', to: 'top' });
    assign(s, 'founder', { kind: 'board', productId: p.id });
    assign(s, designer.id, { kind: 'board', productId: p.id });
    expect(boardTaskFor(s, DATA, s.people[0], p.id)).toEqual({ kind: 'feature', productId: p.id, featureId: 'search' });
    days(s, 3);
    const search = p.features.find((f) => f.id === 'search')!;
    const listings = p.features.find((f) => f.id === 'listings')!;
    // the first card gets the work: the founder on its development, the designer on its design
    expect(search.done.dev ?? 0).toBeGreaterThan(5);
    expect(search.done.design ?? 0).toBeGreaterThan(5);
    expect(listings.done.dev ?? 0).toBe(0);
    // once the design of the first card is done, the designer goes on with the design of the next one
    days(s, 6);
    expect(search.done.design).toBe(search.total.design);
    expect(listings.done.design ?? 0).toBeGreaterThan(0);
    expect(listings.done.dev ?? 0).toBe(0);
  });

  it('moves cards up, down, back to the ideas and out', () => {
    const s = game();
    const p = create(s, ['listings', 'search', 'accounts']);
    const ids = () => boardCards(p).map((c) => c.featureId);
    run(s, { type: 'product/moveCard', productId: p.id, cardId: 'f:accounts', to: 'up' });
    expect(ids()).toEqual(['listings', 'accounts', 'search']);
    run(s, { type: 'product/moveCard', productId: p.id, cardId: 'f:listings', to: 'down' });
    expect(ids()).toEqual(['accounts', 'listings', 'search']);
    expect(dispatch(s, { type: 'product/moveCard', productId: p.id, cardId: 'f:accounts', to: 'up' }).ok).toBe(false);
    // started work comes back when the idea returns to « À faire »
    workOn(s, p, { kind: 'feature', productId: p.id, featureId: 'accounts' }, { dev: 10 }, 2);
    run(s, { type: 'product/moveCard', productId: p.id, cardId: 'f:accounts', to: 'ideas' });
    expect(p.features.some((f) => f.id === 'accounts')).toBe(false);
    const idea = p.board!.ideas[0];
    expect(idea.featureId).toBe('accounts');
    run(s, { type: 'product/promoteIdea', productId: p.id, ideaId: idea.id });
    expect(p.features.find((f) => f.id === 'accounts')?.done.dev).toBeCloseTo(20, 1);
    expect(ids()).toEqual(['listings', 'search', 'accounts']);
    // a feature others need can't leave
    run(s, { type: 'product/planCard', productId: p.id, kind: 'feature', featureId: 'messaging' });
    const r = dispatch(s, { type: 'product/removeCard', productId: p.id, cardId: 'f:accounts' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('Messagerie');
    run(s, { type: 'product/removeCard', productId: p.id, cardId: 'f:messaging' });
    expect(ids()).toEqual(['listings', 'search', 'accounts']);
    // the mode is chosen on the card
    run(s, { type: 'product/setCardMode', productId: p.id, cardId: 'f:search', mode: 'fast' });
    expect(p.features.find((f) => f.id === 'search')?.mode).toBe('fast');
  });

  it('a card waits for its prerequisites: the team skips it', () => {
    const s = game();
    const p = create(s, ['listings']);
    run(s, { type: 'product/planCard', productId: p.id, kind: 'feature', featureId: 'photos' });
    run(s, { type: 'product/moveCard', productId: p.id, cardId: 'f:photos', to: 'top' });
    expect(boardTaskFor(s, DATA, s.people[0], p.id)).toEqual({ kind: 'feature', productId: p.id, featureId: 'listings' });
  });
});

describe('product board: improvements, fixes, refactoring, performance', () => {
  it('improves a live feature level by level up to 5, for less work and some more value', () => {
    const s = game();
    const p = launched(s);
    const type = productType(DATA, p.typeId)!;
    const before = featureLevels(type, p, yearOf(s.clock.day));
    expect(dispatch(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: 'accounts' }).ok).toBe(false);
    const id = run(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: 'listings' });
    const card = p.board!.cards.find((c) => c.id === id)!;
    expect(card.level).toBe(2);
    // half of the feature's own work
    expect(card.total).toEqual({ dev: 105, design: 25 });
    expect(dispatch(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: 'listings' }).ok).toBe(false);
    workOn(s, p, { kind: 'card', productId: p.id, cardId: id }, { dev: 20, design: 20 }, 10);
    const f = p.features.find((x) => x.id === 'listings')!;
    expect(f.level).toBe(2);
    expect(p.board!.cards.some((c) => c.id === id)).toBe(false);
    const after = featureLevels(type, p, yearOf(s.clock.day));
    expect(after.individuals).toBeGreaterThan(before.individuals);
    // +25 % of the feature's value: less than a new feature brings
    expect(after.individuals - before.individuals).toBeLessThan(0.2 * before.individuals);
    const id3 = run(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: 'listings' });
    expect(p.board!.cards.find((c) => c.id === id3)?.level).toBe(3);
    workOn(s, p, { kind: 'card', productId: p.id, cardId: id3 }, { dev: 30, design: 30 }, 10);
    expect(f.level).toBe(3);
    // living features: up to level 5, each level dearer
    for (const level of [4, 5]) {
      const idn = run(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: 'listings' });
      expect(p.board!.cards.find((c) => c.id === idn)?.level).toBe(level);
      workOn(s, p, { kind: 'card', productId: p.id, cardId: idn }, { dev: 60, design: 60 }, 10);
      expect(f.level).toBe(level);
    }
    const r = dispatch(s, { type: 'product/planCard', productId: p.id, kind: 'improve', featureId: 'listings' });
    expect(r.ok).toBe(false);
  });

  it('fixes a set number of bugs, pays back the debt, adds server capacity', () => {
    const s = game();
    const p = launched(s);
    p.bugs = 12.4;
    p.debt = 30;
    const bugs = run(s, { type: 'product/planCard', productId: p.id, kind: 'bugs' });
    expect(p.board!.cards.find((c) => c.id === bugs)).toMatchObject({ amount: 12, total: { dev: 36 } });
    workOn(s, p, { kind: 'card', productId: p.id, cardId: bugs }, { dev: 5 }, 2);
    expect(p.bugs).toBeLessThan(12.4);
    expect(p.bugs).toBeGreaterThan(5);
    workOn(s, p, { kind: 'card', productId: p.id, cardId: bugs }, { dev: 10 }, 10);
    expect(p.bugs).toBe(0);
    expect(p.board!.cards.some((c) => c.id === bugs)).toBe(false);
    expect(dispatch(s, { type: 'product/planCard', productId: p.id, kind: 'bugs' }).ok).toBe(false);

    const debt = run(s, { type: 'product/planCard', productId: p.id, kind: 'debt' });
    workOn(s, p, { kind: 'card', productId: p.id, cardId: debt }, { dev: 10 }, 20);
    expect(p.debt).toBe(0);

    const cap = capacity(DATA, p);
    const perf = run(s, { type: 'product/planCard', productId: p.id, kind: 'perf' });
    expect(cardWork(p, p.board!.cards.find((c) => c.id === perf)!).total).toEqual({ dev: 60 });
    workOn(s, p, { kind: 'card', productId: p.id, cardId: perf }, { dev: 10 }, 7);
    expect(p.perf).toBe(1);
    expect(capacity(DATA, p)).toBeCloseTo(cap * 1.25);
  });
});

describe('product board: ideas', () => {
  it('a live product gets ideas from its users, with a demand, counted in the month’s summary (no notice)', () => {
    const s = game(3);
    const p = launched(s);
    p.users = 8000;
    p.servers = 3;
    const noticesBefore = s.notices.length;
    days(s, 60);
    const b = p.board!;
    const all = [...b.ideas, ...b.cards.filter((c) => c.source)];
    expect(all.length).toBeGreaterThan(2);
    expect(b.ideas.length).toBeLessThanOrEqual(8);
    expect(b.ideas.some((i) => i.source === 'users' && i.demand > 0 && i.segment)).toBe(true);
    // the ideas are no notice of their own: a line of the month's summary (systems/messages)
    expect(s.notices.slice(0, s.notices.length - noticesBefore).filter((n) => n.text.includes('idée') && n.key !== 'summary')).toHaveLength(0);
    const summed = s.notices.some((n) => n.key === 'summary' && n.lines?.some((l) => l.includes('idées')));
    expect(summed || (s.digest?.facts.ideas?.n ?? 0) > 0).toBe(true);
    // the player can drop one
    const idea = b.ideas[0];
    run(s, { type: 'product/dismissIdea', productId: p.id, ideaId: idea.id });
    expect(b.ideas.includes(idea)).toBe(false);
  });
});

describe('product board: product manager on autopilot', () => {
  function withManager(seniority: Seniority = 'senior', seed = 5) {
    const s = game(seed);
    const p = launched(s);
    p.users = 5000;
    p.servers = 2;
    const pm = hire(s, 'product', { dev: 2, design: 5, sales: 3, management: 8 }, seniority);
    const dev = hire(s, 'developer', { dev: 7, design: 2, sales: 1, management: 1 });
    assign(s, dev.id, { kind: 'board', productId: p.id });
    assign(s, 'founder', { kind: 'board', productId: p.id });
    return { s, p, pm, dev };
  }

  it('needs a product manager, who leads a limited number of products', () => {
    const { s, p, pm } = withManager('junior');
    expect(dispatch(s, { type: 'product/setAutopilot', productId: p.id, on: true }).ok).toBe(false);
    expect(dispatch(s, { type: 'product/setManager', productId: p.id, personId: 'founder' }).ok).toBe(false);
    run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
    const other = create(s, ['listings'], 'Autre');
    const r = dispatch(s, { type: 'product/setManager', productId: other.id, personId: pm.id });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('junior');
    expect(dispatch(s, { type: 'team/assign', personId: 'founder', task: { kind: 'pm' } }).ok).toBe(false);
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' });
    expect(p.board!.auto).toBe(true);
    // the player takes back control at any time
    run(s, { type: 'product/setAutopilot', productId: p.id, on: false });
    expect(p.board!.auto).toBe(false);
  });

  it('keeps « À faire » full and logs its decisions once a week', () => {
    const { s, p, pm } = withManager();
    run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
    assign(s, pm.id, { kind: 'pm' });
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' });
    const logBefore = s.log.length;
    for (let week = 0; week < 8; week++) {
      days(s, 7);
      const unstarted = boardCards(p).filter((c) => !Object.values(cardWork(p, c).done).some((v) => (v ?? 0) > 0));
      expect(unstarted.length + (boardCards(p).length >= 7 ? 3 : 0)).toBeGreaterThanOrEqual(2);
    }
    expect(p.features.filter((f) => f.status === 'live').length).toBeGreaterThan(2);
    expect(p.board!.decisions.length).toBeGreaterThan(0);
    const pmLogs = s.log.slice(logBefore).filter((l) => l.text.includes('tableau de'));
    expect(pmLogs.length).toBeGreaterThan(0);
    expect(pmLogs.length).toBeLessThanOrEqual(9);
  });

  it('follows the heading: debt first on a debt heading, bugs first on a quality heading', () => {
    for (const [heading, kind] of [['debt', 'debt'], ['quality', 'bugs']] as const) {
      const { s, p, pm } = withManager('senior');
      p.debt = 45;
      p.bugs = 15;
      run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
      assign(s, pm.id, { kind: 'pm' });
      run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading });
      expect(boardCards(p)[0].kind).toBe(kind);
    }
    // on a growth heading, new features come first
    const { s, p, pm } = withManager('senior');
    p.debt = 20;
    p.bugs = 4;
    run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' });
    expect(boardCards(p)[0].kind).toBe('feature');
  });

  it('the player’s cards stay first on autopilot', () => {
    const { s, p, pm } = withManager();
    run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' });
    p.bugs = 6;
    const id = run(s, { type: 'product/planCard', productId: p.id, kind: 'bugs' });
    run(s, { type: 'product/moveCard', productId: p.id, cardId: id, to: 'top' });
    pilotPass(s, makeCtx(s, DATA), p);
    expect(boardCards(p)[0].id).toBe(id);
  });

  it('a junior gets the priorities wrong more often than a senior', () => {
    /** how often the first card is the best one, and the average worth of the first card against the best */
    const picks = (seniority: Seniority) => {
      let right = 0;
      let worth = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const { s, p, pm } = withManager(seniority, seed);
        pm.skills = seniority === 'junior' ? { dev: 1, design: 2, sales: 2, management: 4 } : { dev: 2, design: 5, sales: 3, management: 8 };
        p.bugs = 0;
        p.board = { ...newBoard(), managerId: pm.id, auto: true, heading: 'growth' };
        ensureBoard(p);
        // the worth of every possible feature on a growth heading, without errors
        const score = (id: string) => workScore(s, DATA, p, 'growth', { kind: 'feature', featureId: id });
        const open = DATA.productTypes[0].features.filter((f) => !p.features.some((x) => x.id === f.id) && !(f.requires ?? []).some((r) => !p.features.some((x) => x.id === r)) && !f.fromYear);
        const best = Math.max(...open.map((f) => score(f.id)));
        pilotPass(s, makeCtx(s, DATA), p);
        const top = boardCards(p)[0];
        const got = top?.kind === 'feature' && top.featureId ? score(top.featureId) : 0;
        if (got >= best) right++;
        worth += got / best / 40;
      }
      return { right, worth };
    };
    const junior = picks('junior');
    const senior = picks('senior');
    expect(senior.right).toBeGreaterThan(junior.right);
    expect(senior.worth).toBeGreaterThan(junior.worth);
    expect(senior.worth).toBeGreaterThan(0.85);
  });

  it('judgement grows with skills and seniority', () => {
    const { pm } = withManager('junior');
    const j = judgement({ ...pm, skills: { dev: 1, design: 2, sales: 2, management: 4 }, seniority: 'junior' });
    const sr = judgement({ ...pm, skills: { dev: 2, design: 5, sales: 3, management: 8 }, seniority: 'senior' });
    expect(j).toBeLessThan(0.5);
    expect(sr).toBeGreaterThan(0.7);
  });

  it('the board goes back to manual when the product manager leaves', () => {
    const { s, p, pm } = withManager();
    run(s, { type: 'product/setManager', productId: p.id, personId: pm.id });
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true });
    run(s, { type: 'team/fire', personId: pm.id });
    for (let i = 0; i < 13; i++) step(s);
    expect(p.board!.auto).toBe(false);
    expect(p.board!.managerId).toBeNull();
  });
});
