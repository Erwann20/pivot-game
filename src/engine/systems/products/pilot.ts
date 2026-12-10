// The product manager's autopilot: every weekday they keep « À faire » full with the work that best serves the
// heading the player chose (users, revenue, quality, debt), sort the ideas, and once a week reorder the list.
// Their judgement comes from their skills and seniority: a junior sometimes gets the priorities wrong.
import type { Ctx } from '../../core/ctx';
import type { BoardCard, BoardIdea, CardKind, FeatureDef, GameData, GameState, Heading, Person, Product, Seniority, Skill } from '../../core/types';
import { clamp, weekday, yearOf } from '../../core/util';
import {
  addCard,
  boardCards,
  cardBlocked,
  cardRefusal,
  cardStarted,
  cardTitle,
  cardWork,
  competentSkills,
  ensureBoard,
  featureLevel,
  IMPROVE_WORK,
  LEVEL_VALUE,
  managerOf,
  MAX_LEVEL,
  MAX_PERF,
  PERF_WORK,
  remainingOf,
} from './board';
import { featureBlock, featureDef, typeOf } from './rules';

/** unstarted cards the product manager keeps in « À faire » */
export const PM_QUEUE = 3;
/** the product manager doesn't fill the list beyond this many cards */
const PM_MAX_CARDS = 7;
/** ideas the product manager keeps (the least useful go) */
const PM_MAX_IDEAS = 5;
const SENIORITY_BONUS: Record<Seniority, number> = { junior: 0, confirmed: 0.1, senior: 0.2 };

/** what each kind of work is worth under each heading */
const WEIGHTS: Record<Heading, Record<CardKind, number>> = {
  growth: { feature: 1.4, improve: 1, bugs: 0.6, debt: 0.4, perf: 1 },
  revenue: { feature: 1, improve: 1, bugs: 0.8, debt: 0.5, perf: 1.4 },
  quality: { feature: 0.6, improve: 1.3, bugs: 1.6, debt: 1, perf: 0.9 },
  debt: { feature: 0.5, improve: 0.6, bugs: 0.8, debt: 3, perf: 0.8 },
};
/** how much the amount of work weighs against the benefit (revenue wants quick wins) */
const WORK_EXPONENT: Record<Heading, number> = { growth: 0.5, revenue: 0.8, quality: 0.6, debt: 0.6 };

/** 0..1: how well a product manager judges priorities (management, design, seniority, tiredness) */
export function judgement(pm: Person): number {
  const skill = 0.65 * pm.skills.management + 0.35 * pm.skills.design;
  const tired = pm.energy < 20 ? 0.8 : 1;
  return clamp((0.2 + 0.05 * skill + SENIORITY_BONUS[pm.seniority]) * tired, 0.15, 0.95);
}

interface Option {
  kind: CardKind;
  featureId?: string;
  level?: number;
  idea?: BoardIdea;
  card?: BoardCard;
  /** skills the work needs */
  skills: Skill[];
  score: number;
}

/** feature value gained, weighted by the segments' size and appetite for features (about 0.1 for a good feature) */
function valueGain(data: GameData, s: GameState, p: Product, def: FeatureDef, levels: number): number {
  const type = typeOf(data, p);
  if (!type) return 0;
  const year = yearOf(s.clock.day);
  let gain = 0;
  for (const seg of type.segments) {
    const all = type.features.filter((f) => (f.fromYear ?? 0) <= year).reduce((a, f) => a + (f.value[seg.id] ?? 0), 0);
    if (all > 0) gain += seg.share * (0.5 + seg.wants.features) * (((def.value[seg.id] ?? 0) * levels) / all);
  }
  return gain;
}

/** score of a piece of work for a heading, before the product manager's errors */
export function workScore(s: GameState, data: GameData, p: Product, heading: Heading, o: Pick<Option, 'kind' | 'featureId' | 'level' | 'idea' | 'card'>): number {
  const def = o.featureId ? featureDef(data, p, o.featureId) : undefined;
  let benefit = 0;
  let work = 1;
  switch (o.kind) {
    case 'feature': {
      if (!def) return 0;
      benefit = 100 * valueGain(data, s, p, def, 1);
      work = Object.values(def.work).reduce((a, v) => a + (v ?? 0), 0);
      if (p.stage === 'building') benefit *= def.core ? 1000 : 0.3;
      break;
    }
    case 'improve': {
      if (!def) return 0;
      const level = o.level ?? 2;
      benefit = 100 * valueGain(data, s, p, def, LEVEL_VALUE[level] - LEVEL_VALUE[level - 1]);
      work = Object.values(def.work).reduce((a, v) => a + (v ?? 0), 0) * (IMPROVE_WORK[level] ?? 0.5);
      break;
    }
    case 'bugs':
      benefit = 30 * (1 - Math.exp(-p.bugs / 20)) + (p.stage === 'live' ? 2 : 0);
      work = Math.max(3, p.bugs * 3);
      break;
    case 'debt':
      // quality lost to the debt, and every development slowed down by it
      benefit = p.debt * 0.4;
      work = Math.max(5, p.debt * 5);
      break;
    case 'perf':
      benefit = p.stage !== 'live' ? 0.5 : p.load >= 0.85 ? 15 : p.load >= 0.7 ? 8 : p.load >= 0.55 ? 3 : 0.5;
      work = PERF_WORK[o.level ?? (p.perf ?? 0) + 1] ?? 100;
      break;
  }
  // what the users ask for counts more
  const demand = o.idea?.demand ?? o.card?.demand ?? 0;
  const asked = 1 + 0.5 * Math.min(1, demand / (1 + p.users * 0.005));
  return (benefit * WEIGHTS[heading][o.kind] * asked) / Math.pow(Math.max(10, work) / 100, WORK_EXPONENT[heading]);
}

function skillsOf(def: FeatureDef | undefined, kind: CardKind): Skill[] {
  if (kind === 'bugs' || kind === 'debt' || kind === 'perf' || !def) return ['dev'];
  return (Object.keys(def.work) as Skill[]).filter((k) => (def.work[k] ?? 0) > 0);
}

/** everything the product manager could put in « À faire » now: the ideas, the features, improvements and fixes */
function options(s: GameState, data: GameData, p: Product, heading: Heading): Option[] {
  const type = typeOf(data, p);
  if (!type) return [];
  const b = ensureBoard(p);
  const out: Option[] = [];
  const year = yearOf(s.clock.day);
  const have = p.features.map((f) => f.id);
  const add = (o: Omit<Option, 'score' | 'skills'>) => {
    if (out.some((x) => x.kind === o.kind && x.featureId === o.featureId)) return;
    if (cardRefusal(s, data, p, o.kind, o.featureId)) return;
    const def = o.featureId ? featureDef(data, p, o.featureId) : undefined;
    out.push({ ...o, skills: skillsOf(def, o.kind), score: workScore(s, data, p, heading, o) });
  };
  for (const idea of b.ideas) add({ kind: idea.kind, featureId: idea.featureId, level: idea.level, idea });
  for (const def of type.features) if (!have.includes(def.id) && !featureBlock(type, def, have, year)) add({ kind: 'feature', featureId: def.id });
  for (const f of p.features) if (f.status === 'live' && featureLevel(f) < MAX_LEVEL) add({ kind: 'improve', featureId: f.id, level: featureLevel(f) + 1 });
  if (p.bugs >= 5) add({ kind: 'bugs' });
  if (p.debt >= 10) add({ kind: 'debt' });
  if (p.stage === 'live' && p.load >= 0.55 && (p.perf ?? 0) < MAX_PERF) add({ kind: 'perf', level: (p.perf ?? 0) + 1 });
  return out;
}

/** a product manager's daily pass on a board (weekdays). Returns the decisions taken, in French. */
export function pilotPass(s: GameState, ctx: Ctx, p: Product, opts: { reorder?: boolean } = {}): string[] {
  const data = ctx.data;
  const pm = managerOf(s, p);
  const b = ensureBoard(p);
  if (!pm || !b.auto) return [];
  const heading = b.heading;
  const j = judgement(pm);
  const sigma = 1.1 * (1 - j);
  const noisy = (score: number) => score * Math.exp(sigma * ctx.rng.gauss());
  const decisions: string[] = [];
  const reorder = opts.reorder ?? (weekday(s.clock.day) === 1 || b.marks?.sorted === undefined);

  // 1. fill « À faire »: enough unstarted cards, and work for every skill of the people on the board
  const workers = s.people.filter((x) => x.task?.kind === 'board' && x.task.productId === p.id);
  const wanted = new Set<Skill>();
  for (const w of workers) for (const k of competentSkills(w)) if (k === 'dev' || k === 'design') wanted.add(k);
  if (!wanted.size) wanted.add('dev');
  const unstarted = () => boardCards(p).filter((c) => !cardStarted(p, c)).length;
  const covered = (k: Skill) => boardCards(p).some((c) => !cardBlocked(data, p, c) && (remainingOf(cardWork(p, c))[k] ?? 0) > 0);
  const pool = options(s, data, p, heading).map((o) => ({ ...o, score: noisy(o.score) }));
  const take = (o: Option) => {
    const mode = heading === 'growth' && p.debt < 25 && p.stage === 'live' && o.kind !== 'bugs' && o.kind !== 'debt' ? 'fast' : 'careful';
    const r = addCard(s, ctx, p, o.kind, { featureId: o.featureId, mode, by: 'pm', from: o.idea });
    pool.splice(pool.indexOf(o), 1);
    if (typeof r !== 'string') decisions.push(`ajoute « ${cardTitle(data, p, r)} »`);
  };
  for (let guard = 0; guard < 6 && pool.length && boardCards(p).length < PM_MAX_CARDS; guard++) {
    const missing = [...wanted].find((k) => !covered(k));
    if (unstarted() >= PM_QUEUE && !missing) break;
    const fit = missing ? pool.filter((o) => o.skills.includes(missing)) : pool;
    const best = (fit.length ? fit : pool).reduce((a, o) => (o.score > a.score ? o : a));
    if (best.score <= 0.05 && !missing) break;
    take(best);
  }

  // 2. the ideas: those not worth it go when there are too many
  if (b.ideas.length > PM_MAX_IDEAS) {
    const scored = b.ideas.map((i) => ({ i, score: noisy(workScore(s, data, p, heading, { kind: i.kind, featureId: i.featureId, level: i.level, idea: i })) }));
    scored.sort((a, z) => a.score - z.score);
    for (const { i } of scored.slice(0, b.ideas.length - PM_MAX_IDEAS)) {
      b.ideas = b.ideas.filter((x) => x !== i);
      decisions.push(`écarte l’idée « ${cardTitle(data, p, i)} »`);
    }
  }

  // 3. once a week, the order: the player's cards first, then what is started, then the rest by priority
  if (reorder) {
    const cards = boardCards(p);
    const before = cards[0]?.id;
    const player = cards.filter((c) => c.by === 'player');
    const started = cards.filter((c) => c.by !== 'player' && cardStarted(p, c));
    const rest = cards
      .filter((c) => c.by !== 'player' && !cardStarted(p, c))
      .map((c) => ({ c, score: noisy(workScore(s, data, p, heading, { kind: c.kind, featureId: c.featureId, level: c.level, card: c })) }))
      .sort((a, z) => z.score - a.score)
      .map((x) => x.c);
    b.cards = [...player, ...started, ...rest];
    const top = b.cards[0];
    if (top && top.id !== before && top.by === 'pm') decisions.push(`met « ${cardTitle(data, p, top)} » en tête`);
    (b.marks ??= {}).sorted = s.clock.day;
  }

  if (decisions.length) {
    for (const text of decisions) b.decisions.unshift({ day: s.clock.day, text });
    if (b.decisions.length > 10) b.decisions.length = 10;
    (b.pending ??= []).push(...decisions);
    if (b.pending.length > 20) b.pending.splice(0, b.pending.length - 20);
  }
  return decisions;
}
