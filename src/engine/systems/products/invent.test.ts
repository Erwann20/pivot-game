// Inventions: invented features (cost, diminishing returns, outcome), the team's ideas, the product manager who invents,
// breakthrough innovations (research, effect, copies, patent, early market, arrival without the player), old saves.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, InventedFeature, Person, Product } from '../../core/types';
import { dateToDay, yearOf } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, simulateDays, step } from '../../game';
import { potentialAt } from '../market/model';
import { boardCards, boardTaskFor, cardTitle } from './board';
import { createInvention, inventionOdds, teamIdeas } from './invent';
import { AMBITION_POWER, DECAY, INVENTED_CAPS, inventionEffects, inventionWork, nextReturn, OUTCOME_POWER, outcomeOdds, outcomeOf, UNIT } from './invent-rules';
import { advanceOf, ensureLab, innovationView, innovationsDay, researchChance, researchDone, researchWork } from './innovations';
import { productActor, revenuePerUser } from './rules';
import { game, HOURS_PER_DAY, play, run } from './testkit';

/** a live classifieds product with its two core features, launched on the game's day */
function liveProduct(s: GameState, typeId = 'classifieds', revenueModel = 'ads'): Product {
  const type = DATA.productTypes.find((t) => t.id === typeId)!;
  const id = run(s, { type: 'product/create', name: `Testo ${s.products.length + 1}`, typeId, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel });
  const p = s.products.find((x) => x.id === id)!;
  for (const f of p.features) {
    f.done = { ...f.total };
    f.status = 'live';
  }
  run(s, { type: 'product/launch', productId: id });
  return p;
}

/** a live invention put straight into a product (bypassing the work) */
function liveInvention(s: GameState, p: Product, o: Partial<InventedFeature> & Pick<InventedFeature, 'angle'>, day: number): InventedFeature {
  const ctx = makeCtx(s, DATA);
  const inv = createInvention(s, ctx, p, { name: `Idée ${day}`, angle: o.angle, ambition: o.ambition ?? 'medium', segments: o.segments ?? [], author: 'player' });
  Object.assign(inv, o, { liveDay: day, revealed: true });
  p.features.push({ id: inv.id, status: 'live', mode: 'careful', total: { ...inv.work }, done: { ...inv.work } });
  return inv;
}

const founder = (s: GameState): Person => s.people[0];

describe('invented features: cost and diminishing returns', () => {
  it('work grows with the ambition, the era and the segments aimed at', () => {
    const small = inventionWork('attract', 'small', 1, 2000);
    const medium = inventionWork('attract', 'medium', 1, 2000);
    const large = inventionWork('attract', 'large', 1, 2000);
    expect(small).toEqual({ dev: 60, design: 35 });
    expect(medium.dev!).toBeGreaterThan(small.dev!);
    expect(large.dev!).toBeGreaterThan(medium.dev!);
    expect(inventionWork('attract', 'medium', 1, 2010).dev!).toBeGreaterThan(medium.dev!);
    expect(inventionWork('attract', 'medium', 2, 2000).dev!).toBeGreaterThan(medium.dev!);
    // the angle decides which skills work on it
    expect(Object.keys(inventionWork('reliability', 'small', 1, 2000))).toEqual(['dev']);
    expect(inventionWork('monetize', 'small', 1, 2000).sales).toBeGreaterThan(0);
  });

  it('the fifth « attract » invention on a segment brings far less than the first', () => {
    const s = game();
    const p = liveProduct(s);
    const per = UNIT.attract * AMBITION_POWER.small * OUTCOME_POWER.hit;
    const values: number[] = [];
    for (let k = 0; k < 5; k++) {
      const before = inventionEffects(DATA, p).attract.individuals ?? 0;
      liveInvention(s, p, { angle: 'attract', ambition: 'small', segments: ['individuals'], outcome: 'hit' }, 100 + k);
      values.push((inventionEffects(DATA, p).attract.individuals ?? 0) - before);
    }
    expect(values[0]).toBeCloseTo(per, 5);
    expect(values[4]).toBeCloseTo(per * DECAY ** 4, 5);
    expect(values[4] / values[0]).toBeLessThan(0.15);
    // the other segment is untouched, and its first invention gets the full effect
    expect(inventionEffects(DATA, p).attract.pros ?? 0).toBe(0);
    expect(nextReturn(DATA, p, 'attract', ['pros'])).toBe(1);
    expect(nextReturn(DATA, p, 'attract', ['individuals'])).toBeCloseTo(DECAY ** 5, 5);
    // other angles have their own returns
    liveInvention(s, p, { angle: 'monetize', outcome: 'hit' }, 200);
    expect(inventionEffects(DATA, p).arpu).toBeCloseTo(UNIT.monetize * AMBITION_POWER.medium, 5);
    // however many, invented features alone never go beyond their ceiling
    for (let k = 0; k < 4; k++) liveInvention(s, p, { angle: 'attract', ambition: 'large', segments: ['pros'], outcome: 'hit' }, 220 + k);
    expect(inventionEffects(DATA, p).attract.pros).toBeCloseTo(INVENTED_CAPS.attract, 5);
  });

  it('invented features reach the market: attraction, churn, revenue per user, servers', () => {
    const s = game();
    const p = liveProduct(s);
    const before = productActor(s, DATA, p);
    const arpu = revenuePerUser(s, DATA, p);
    liveInvention(s, p, { angle: 'attract', segments: ['individuals'], outcome: 'hit' }, 10);
    liveInvention(s, p, { angle: 'retain', outcome: 'hit' }, 11);
    liveInvention(s, p, { angle: 'monetize', outcome: 'fair' }, 12);
    const after = productActor(s, DATA, p);
    expect(after.features.individuals).toBeGreaterThan(before.features.individuals);
    expect(after.churn!).toBeLessThan(1);
    expect(revenuePerUser(s, DATA, p)).toBeGreaterThan(arpu);
  });
});

describe('invented features: outcome', () => {
  it('better craft and lead mean more successes and fewer flops', () => {
    const base = { management: 4, reputation: 30, ambition: 'medium' as const, fast: false, demand: false };
    const weak = outcomeOdds({ ...base, craft: 3 });
    const strong = outcomeOdds({ ...base, craft: 8, management: 8 });
    expect(strong.hit).toBeGreaterThan(weak.hit + 0.2);
    expect(strong.flop).toBeLessThan(weak.flop);
    for (const o of [weak, strong]) expect(o.hit + o.fair + o.flop).toBeCloseTo(1, 6);
    // the same roll turns into a better outcome with a better team
    const roll = weak.hit + 0.01;
    expect(outcomeOf(roll, weak)).not.toBe('hit');
    expect(outcomeOf(roll, strong)).toBe('hit');
    // big and rushed ideas are riskier
    expect(outcomeOdds({ ...base, craft: 5, ambition: 'large', fast: true }).flop).toBeGreaterThan(outcomeOdds({ ...base, craft: 5, ambition: 'small' }).flop);
  });

  it('an invention is a card like the others: worked on, drawn with the craft of who built it, revealed to the users', () => {
    const s = game();
    const p = liveProduct(s);
    const id = run(s, { type: 'product/invent', productId: p.id, name: 'Parrainage entre membres', angle: 'attract', ambition: 'small', segments: ['individuals'] });
    const card = boardCards(p).find((c) => c.featureId === id)!;
    expect(card.kind).toBe('feature');
    expect(cardTitle(DATA, p, card)).toBe('Parrainage entre membres');
    expect(boardTaskFor(s, DATA, founder(s), p.id)).toEqual({ kind: 'feature', productId: p.id, featureId: id });
    const inv = p.inventions!.find((x) => x.id === id)!;
    expect(inv.outcome).toBeUndefined();
    // the board task is resolved by the team system; here the founder works on the card directly
    play(s, HOURS_PER_DAY * 40, (g) => boardTaskFor(g, DATA, founder(g), p.id));
    expect(p.features.find((f) => f.id === id)?.status).toBe('live');
    expect(inv.outcome).toBeDefined();
    expect(inv.revealed).toBe(true);
    expect(inv.craft!.pts).toBeGreaterThan(90);
    expect(s.notices.some((n) => n.text.includes('Parrainage entre membres'))).toBe(true);
  });

  it('refuses a missing name, a name taken, or an aimed angle without a segment', () => {
    const s = game();
    const p = liveProduct(s);
    const base = { type: 'product/invent' as const, productId: p.id, angle: 'attract' as const, ambition: 'small' as const, segments: ['individuals'] };
    expect(dispatch(s, { ...base, name: '  ' }).ok).toBe(false);
    expect(dispatch(s, { ...base, name: 'Publication d’annonces' }).ok).toBe(false);
    expect(dispatch(s, { ...base, name: 'Truc', segments: [] }).ok).toBe(false);
    expect(dispatch(s, { ...base, name: 'Truc', angle: 'retain', segments: [] }).ok).toBe(true);
  });

  it('the odds read the team on the board when nobody worked on the card yet', () => {
    const s = game();
    const p = liveProduct(s);
    const inv = { ambition: 'medium' as const, angle: 'attract' as const, segments: ['individuals'] };
    const before = inventionOdds(s, DATA, p, inv);
    founder(s).skills.design = 9;
    founder(s).skills.dev = 9;
    expect(inventionOdds(s, DATA, p, inv).hit).toBeGreaterThan(before.hit);
  });
});

describe('ideas made up by the team', () => {
  it('a live product with nothing left in the catalogue gets invented ideas', () => {
    const s = game();
    const p = liveProduct(s);
    const ctx = makeCtx(s, DATA);
    for (let d = 0; d < 400; d++) {
      teamIdeas(s, ctx, p);
      s.clock.day++;
    }
    const invented = p.board!.ideas.filter((i) => p.inventions?.some((x) => x.id === i.featureId));
    expect(invented.length).toBeGreaterThan(0);
    expect(invented.length).toBeLessThanOrEqual(2);
    const inv = p.inventions!.find((x) => x.id === invented[0].featureId)!;
    expect(inv.name.length).toBeGreaterThan(3);
    // promoted like any idea
    run(s, { type: 'product/promoteIdea', productId: p.id, ideaId: invented[0].id });
    expect(boardCards(p).some((c) => c.featureId === inv.id)).toBe(true);
  });

  it('a product manager on autopilot invents when nothing is left to build', () => {
    const s = game();
    const p = liveProduct(s);
    const type = DATA.productTypes.find((t) => t.id === p.typeId)!;
    // every catalogue feature already live
    for (const d of type.features) if (!p.features.some((f) => f.id === d.id)) p.features.push({ id: d.id, status: 'live', mode: 'careful', total: { ...d.work }, done: { ...d.work } });
    s.people.push({ ...founder(s), id: 'pm1', name: 'Léa Martin', role: 'product', founder: false, seniority: 'senior', skills: { dev: 2, design: 6, sales: 4, management: 8 }, task: { kind: 'pm' }, desk: 1 });
    run(s, { type: 'product/setManager', productId: p.id, personId: 'pm1' });
    run(s, { type: 'product/setAutopilot', productId: p.id, on: true, heading: 'growth' });
    const invented = boardCards(p).filter((c) => p.inventions?.some((x) => x.id === c.featureId));
    expect(invented.length).toBe(1);
    expect(invented[0].by).toBe('pm');
    expect(p.board!.decisions.some((d) => d.text.startsWith('invente'))).toBe(true);
  });
});

describe('breakthrough innovations', () => {
  const at = (s: GameState, y: number, m = 1) => {
    s.clock.day = dateToDay(y, m, 7);
  };

  it('research takes longer and is riskier the further ahead of its time, impossible without its technology', () => {
    const s = game();
    const video = DATA.innovations!.find((d) => d.id === 'video-streaming')!;
    at(s, 2004);
    const near = researchWork(s, DATA, video);
    const nearChance = researchChance(s, DATA, video, 5, 4);
    at(s, 2002, 6);
    const far = researchWork(s, DATA, video);
    const farChance = researchChance(s, DATA, video, 5, 4);
    expect(far.dev!).toBeGreaterThan(near.dev!);
    expect(farChance).toBeLessThan(nearChance);
    // a better team raises the chance
    expect(researchChance(s, DATA, video, 8, 7)).toBeGreaterThan(farChance);
    // without broadband yet (but less than three years away), it is possible, very long and very risky
    at(s, 2000);
    const webzine = liveProduct(s, 'webzine');
    const early = innovationView(s, DATA, webzine, video);
    expect(early.mode).toBe('research');
    expect(early.work.dev!).toBeGreaterThan(far.dev! * 2);
    expect(early.chance).toBeLessThan(0.2);
    // far too early, or a technology more than three years away: impossible
    expect(innovationView(s, DATA, webzine, DATA.innovations!.find((d) => d.id === 'generative-ai')!).mode).toBe('blocked');
    expect(dispatch(s, { type: 'product/research', productId: webzine.id, innovationId: 'generative-ai' }).ok).toBe(false);
    at(s, 2003);
    const tones = liveProduct(s, 'ringtones');
    const store = innovationView(s, DATA, tones, DATA.innovations!.find((d) => d.id === 'app-store')!);
    expect(store.mode).toBe('blocked');
    expect(store.reason).toContain('smartphones');
  });

  it('a success applies the effect, makes the news, lifts the reputation, opens a market early; copies come later, a patent delays them', () => {
    const s = game();
    s.company.cash = 100_000;
    at(s, 2002, 9);
    const p = liveProduct(s, 'webzine');
    const reach = productActor(s, DATA, p).reach ?? 1;
    const id = run(s, { type: 'product/research', productId: p.id, innovationId: 'video-streaming' });
    const inv = p.inventions!.find((x) => x.id === id)!;
    expect(inv.research).toBe(true);
    expect(boardCards(p).some((c) => c.featureId === id)).toBe(true);
    const f = p.features.find((x) => x.id === id)!;
    f.done = { ...f.total };
    const ctx = makeCtx(s, DATA);
    ctx.rng = { ...ctx.rng, chance: () => true };
    const rep = s.founder.reputation;
    expect(researchDone(s, ctx, p, inv)).toBe('live');
    f.status = 'live';
    const st = s.lab!.states['video-streaming'];
    expect(st.by).toBe('player');
    expect(s.founder.reputation).toBeGreaterThan(rep);
    expect(s.news.some((n) => n.title.includes('invente'))).toBe(true);
    expect(productActor(s, DATA, p).reach!).toBeGreaterThan(reach + 0.5);
    // the video market opens for the player alone, years ahead
    expect(yearOf(s.clock.day)).toBeLessThan(2005);
    expect(potentialAt(s, DATA, 'video')).toBeGreaterThan(0);
    run(s, { type: 'product/create', name: 'Vidéo', typeId: 'video', stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: [], revenueModel: DATA.productTypes.find((t) => t.id === 'video')!.revenueModels[0] });
    // copies: further ahead, later; a patent pushes them a year away
    const copyDay = st.copyDay!;
    expect(copyDay - s.clock.day).toBeGreaterThan(200);
    const cash = s.company.cash;
    run(s, { type: 'product/patent', productId: p.id, innovationId: 'video-streaming' });
    expect(s.company.cash).toBeLessThan(cash);
    expect(st.copyDay!).toBeGreaterThan(copyDay + 300);
    expect(dispatch(s, { type: 'product/patent', productId: p.id, innovationId: 'video-streaming' }).ok).toBe(false);
    const strong = productActor(s, DATA, p).reach!;
    s.clock.day = st.copyDay!;
    innovationsDay(s, makeCtx(s, DATA));
    expect(st.copied).toBe(true);
    expect(productActor(s, DATA, p).reach!).toBeLessThan(strong);
  });

  it('a failure loses part of the work, the next try is shorter and likelier', () => {
    const s = game();
    at(s, 2003);
    const p = liveProduct(s, 'webzine');
    const video = DATA.innovations!.find((d) => d.id === 'video-streaming')!;
    const work = researchWork(s, DATA, video);
    const chance = researchChance(s, DATA, video, 5, 4);
    const id = run(s, { type: 'product/research', productId: p.id, innovationId: video.id });
    const inv = p.inventions!.find((x) => x.id === id)!;
    const ctx = makeCtx(s, DATA);
    ctx.rng = { ...ctx.rng, chance: () => false };
    expect(researchDone(s, ctx, p, inv)).toBe('failed');
    expect(p.features.some((f) => f.id === id)).toBe(false);
    expect(boardCards(p).some((c) => c.featureId === id)).toBe(false);
    expect(s.lab!.states[video.id]).toBeUndefined();
    expect(researchWork(s, DATA, video).dev!).toBeLessThan(work.dev!);
    expect(researchChance(s, DATA, video, 5, 4)).toBeGreaterThan(chance);
  });

  it('without the player, innovations arrive through a competitor on their year, then anyone can add them, weaker', () => {
    const s = game();
    simulateDays(s, 160);
    const st = s.lab?.states['link-ranking'];
    expect(st?.by).toBe('world');
    expect(s.news.some((n) => n.title.toLowerCase().includes('classement des résultats'))).toBe(true);
    // innovations older than the game are simply there, without news
    expect(s.lab!.states['reviews'].by).toBe('world');
    expect(s.news.some((n) => n.title.toLowerCase().includes('avis des clients'))).toBe(false);
    // a search engine can add it as an ordinary feature
    const p = liveProduct(s, 'search');
    const v = innovationView(s, DATA, p, DATA.innovations!.find((d) => d.id === 'link-ranking')!);
    expect(v.mode).toBe('catchup');
    const id = run(s, { type: 'product/research', productId: p.id, innovationId: 'link-ranking' });
    const inv = p.inventions!.find((x) => x.id === id)!;
    expect(inv.research).toBeUndefined();
    expect(inv.strength).toBeLessThan(0.5);
  });

  it('the competitors of the market get users when an innovation arrives', () => {
    const s = game();
    simulateDays(s, 60);
    const search = s.competitors.filter((c) => c.typeId === 'search' && c.alive);
    const before = Math.max(...search.map((c) => c.users));
    s.clock.day = dateToDay(2000, 4, 25);
    delete ensureLab(s).states['link-ranking'];
    innovationsDay(s, makeCtx(s, DATA));
    expect(Math.max(...search.map((c) => c.users))).toBeGreaterThan(before * 1.03);
  });

  it('advance is never negative, and an innovation of its time is a short, safe research', () => {
    const s = game();
    at(s, 2006, 10);
    const feed = DATA.innovations!.find((d) => d.id === 'news-feed')!;
    expect(advanceOf(s, feed)).toBe(0);
    expect(researchChance(s, DATA, feed, 5, 4)).toBeGreaterThan(0.8);
  });
});

describe('saves', () => {
  it('an older save without inventions or lab loads and plays on', () => {
    const s = game();
    const p = liveProduct(s);
    const old = JSON.parse(JSON.stringify(s)) as GameState;
    delete old.lab;
    for (const x of old.products) delete x.inventions;
    simulateDays(old, 30);
    expect(old.status).toBe('playing');
    expect(old.lab).toBeDefined();
    const q = old.products.find((x) => x.id === p.id)!;
    expect(dispatch(old, { type: 'product/invent', productId: q.id, name: 'Offre premium', angle: 'monetize', ambition: 'small', segments: [] }).ok).toBe(true);
  });

  it('inventions live in the saved game with unique ids and survive a JSON round trip', () => {
    const s = game();
    const p = liveProduct(s);
    const a = run(s, { type: 'product/invent', productId: p.id, name: 'Offre premium', angle: 'monetize', ambition: 'small', segments: [] });
    const b = run(s, { type: 'product/invent', productId: p.id, name: 'Programme de fidélité', angle: 'retain', ambition: 'small', segments: [] });
    expect(a).not.toBe(b);
    const copy = JSON.parse(JSON.stringify(s)) as GameState;
    const q = copy.products.find((x) => x.id === p.id)!;
    expect(q.inventions!.map((x) => x.name)).toEqual(['Offre premium', 'Programme de fidélité']);
    for (let i = 0; i < 24; i++) step(copy);
    expect(boardCards(q).filter((c) => c.featureId === a || c.featureId === b)).toHaveLength(2);
  });
});
