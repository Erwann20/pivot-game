// The product manager's autopilot: every weekday they keep « À faire » full with the work that best serves the
// heading the player chose (users, revenue, quality, debt), sort the ideas, and once a week reorder the list.
// Their judgement comes from their skills and seniority: a junior sometimes gets the priorities wrong.
import type { Ctx } from '../../core/ctx';
import type { BoardCard, BoardIdea, CardKind, FeatureDef, GameData, GameState, Heading, Person, Product, Seniority, Skill } from '../../core/types';
import { clamp, yearOf } from '../../core/util';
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
  MAX_LEVEL,
  pilotOf,
  MAX_PERF,
  MAX_REDESIGN,
  PERF_WORK,
  REDESIGN_WORK,
  remainingOf,
  reworkRefusal,
} from './board';
import { featureHealth, featureSignal, REWORK_WORK } from './featureLife';
import { featureBlock, featureDef, typeOf } from './rules';
import { inventionBenefit, pmInvent } from './invent';
import { inventionOf } from './invent-rules';
import { steerPaces } from './pace';

/** unstarted cards the product manager keeps in « À faire » */
export const PM_QUEUE = 3;
/** the product manager doesn't fill the list beyond this many cards */
const PM_MAX_CARDS = 7;
/** ideas the product manager keeps (the least useful go) */
const PM_MAX_IDEAS = 5;
const SENIORITY_BONUS: Record<Seniority, number> = { junior: 0, confirmed: 0.1, senior: 0.2 };

/** what each kind of work is worth under each heading */
const WEIGHTS: Record<Heading, Record<CardKind, number>> = {
  growth: { feature: 1.4, improve: 1, bugs: 0.9, debt: 0.5, perf: 1, design: 1.1 },
  revenue: { feature: 1, improve: 1, bugs: 0.8, debt: 0.5, perf: 1.4, design: 0.9 },
  quality: { feature: 0.6, improve: 1.3, bugs: 1.6, debt: 1, perf: 0.9, design: 1.3 },
  debt: { feature: 0.5, improve: 0.6, bugs: 0.5, debt: 3, perf: 0.8, design: 0.4 },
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
  /** living features: rebuild the feature instead of raising its level */
  rework?: boolean;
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
export function workScore(s: GameState, data: GameData, p: Product, heading: Heading, o: Pick<Option, 'kind' | 'featureId' | 'level' | 'idea' | 'card' | 'rework'>): number {
  const def = o.featureId ? featureDef(data, p, o.featureId) : undefined;
  let benefit = 0;
  let work = 1;
  switch (o.kind) {
    case 'feature': {
      if (!def) return 0;
      const inv = inventionOf(p, def.id);
      benefit = inv ? inventionBenefit(s, data, p, inv, heading) : 100 * valueGain(data, s, p, def, 1);
      work = Object.values(def.work).reduce((a, v) => a + (v ?? 0), 0);
      if (p.stage === 'building') benefit *= def.core ? 1000 : 0.3;
      break;
    }
    case 'improve': {
      if (!def) return 0;
      // living features: what is used counts more, what disappoints asks for work
      const sig = featureSignal(p, def.id);
      const used = 0.4 + 1.2 * sig.use;
      const own = Object.values(def.work).reduce((a, v) => a + (v ?? 0), 0);
      if (o.rework || o.card?.rework) {
        const f = p.features.find((x) => x.id === def.id);
        const h = f ? featureHealth(s, p, f) : { debt: 0, bugs: 0 };
        benefit = (0.25 * h.debt + 15 * sig.letdown + 0.5 * Math.min(20, h.bugs)) * used;
        work = own * REWORK_WORK;
        break;
      }
      const level = o.level ?? 2;
      const inv = inventionOf(p, def.id);
      const gain = (LEVEL_VALUE[level] ?? 0) - (LEVEL_VALUE[level - 1] ?? 0);
      benefit = (inv ? inventionBenefit(s, data, p, inv, heading) * gain : 100 * valueGain(data, s, p, def, gain)) * used * (1 + 0.5 * sig.letdown);
      work = own * (IMPROVE_WORK[level] ?? 0.5);
      break;
    }
    case 'bugs':
      // the bugs known, and those the users keep reporting (ops)
      benefit = 30 * (1 - Math.exp(-p.bugs / 20)) + (p.stage === 'live' ? 2 : 0) + 4 * Math.min(5, p.ops?.bugsIn ?? 0);
      work = Math.max(3, p.bugs * 3);
      break;
    case 'design':
      // conversion and quality of a visual redesign; worth it once the product has an audience
      benefit = p.stage !== 'live' ? 0.5 : 6 + 4 * Math.min(1, p.users / 20000);
      work = REDESIGN_WORK[o.level ?? (p.redesign ?? 0) + 1] ?? 100;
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
  // a race against a competitor (pace.ts): shipping first wins users, shipping last loses some
  const race = o.idea?.race ?? o.card?.race;
  if (race && race.day > s.clock.day) benefit *= 2;
  // what the users ask for counts more
  const demand = o.idea?.demand ?? o.card?.demand ?? 0;
  const asked = 1 + 0.5 * Math.min(1, demand / (1 + p.users * 0.005));
  return (benefit * WEIGHTS[heading][o.kind] * asked) / Math.pow(Math.max(10, work) / 100, WORK_EXPONENT[heading]);
}

function skillsOf(def: FeatureDef | undefined, kind: CardKind): Skill[] {
  if (kind === 'design') return ['design'];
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
    if (out.some((x) => x.kind === o.kind && x.featureId === o.featureId && !!x.rework === !!o.rework)) return;
    if (o.rework ? reworkRefusal(data, p, o.featureId ?? '') : cardRefusal(s, data, p, o.kind, o.featureId)) return;
    const def = o.featureId ? featureDef(data, p, o.featureId) : undefined;
    out.push({ ...o, skills: skillsOf(def, o.kind), score: workScore(s, data, p, heading, o) });
  };
  for (const idea of b.ideas) add({ kind: idea.kind, featureId: idea.featureId, level: idea.level, idea });
  for (const def of type.features) if (!have.includes(def.id) && !featureBlock(type, def, have, year)) add({ kind: 'feature', featureId: def.id });
  for (const f of p.features) if (f.status === 'live' && featureLevel(f) < MAX_LEVEL) add({ kind: 'improve', featureId: f.id, level: featureLevel(f) + 1 });
  // living features: rebuild what is used but worn (heavy debt) or disappointing
  if (p.stage === 'live') {
    for (const f of p.features) {
      if (f.status !== 'live' || !f.life || f.life.use < 0.15) continue;
      const sig = featureSignal(p, f.id);
      if (featureHealth(s, p, f).debt >= 35 || sig.letdown >= 0.4) add({ kind: 'improve', featureId: f.id, level: featureLevel(f), rework: true });
    }
  }
  if (p.bugs >= 5) add({ kind: 'bugs' });
  if (p.debt >= 10) add({ kind: 'debt' });
  // performance also when incidents keep happening (ops: fewer incidents with more performance)
  if (p.stage === 'live' && (p.load >= 0.55 || (p.ops?.incidentsRecent ?? 0) >= 3) && (p.perf ?? 0) < MAX_PERF) add({ kind: 'perf', level: (p.perf ?? 0) + 1 });
  // a visual redesign when a designer works on the board
  const designer = s.people.some((x) => x.role === 'designer' && x.task?.kind === 'board' && x.task.productId === p.id);
  if (p.stage === 'live' && designer && (p.redesign ?? 0) < MAX_REDESIGN) add({ kind: 'design', level: (p.redesign ?? 0) + 1 });
  return out;
}

/** work that can't wait, whatever the heading: many bugs, heavy debt, saturated servers (multiplier on its score) */
export function urgency(p: Product, kind: CardKind): number {
  if (kind === 'bugs' && (p.bugs >= 20 || (p.bugs >= 8 && p.quality < 45))) return 4;
  // the users report bugs faster than a week of work clears: fix them before they pile up
  if (kind === 'bugs' && p.bugs >= 10 && (p.ops?.bugsIn ?? 0) >= 1.5) return 2.5;
  if (kind === 'perf' && p.stage === 'live' && (p.ops?.incidents.length ?? 0) >= 2) return 2;
  if (kind === 'debt' && p.debt >= 50) return 3;
  if (kind === 'perf' && p.stage === 'live' && p.load >= 0.95) return 3;
  return 1;
}

/** a number from a text, 0..1 (FNV-1a, then a murmur3 finalizer so close texts give unrelated numbers) */
function hash01(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** the product manager's error on a piece of work: roughly normal, from a seed drawn once a week with ctx.rng, so
 *  the order doesn't flicker from one day to the next */
function errorOf(seed: number, key: string): number {
  let g = 0;
  for (let i = 0; i < 4; i++) g += hash01(`${seed}|${key}|${i}`);
  return (g - 2) * 1.7320508;
}

const keyOf = (o: { kind: CardKind; featureId?: string; rework?: boolean }) => `${o.kind}:${o.featureId ?? ''}${o.rework ? ':rework' : ''}`;

/** a product manager's daily pass on a board (weekdays): fills « À faire », sorts the ideas, orders the cards.
 *  Returns the decisions taken, in French. */
export function pilotPass(s: GameState, ctx: Ctx, p: Product): string[] {
  const data = ctx.data;
  const pm = pilotOf(s, p);
  const b = ensureBoard(p);
  if (!pm || !b.auto) return [];
  const heading = b.heading;
  const marks = (b.marks ??= {});
  // a new error seed every week (and when the heading changes: see setAutopilot)
  const week = Math.floor(s.clock.day / 7);
  if (marks.week !== week || marks.seed === undefined) {
    marks.week = week;
    marks.seed = ctx.rng.int(0, 1_000_000_000);
  }
  const seed = marks.seed;
  const sigma = 1.4 * (1 - judgement(pm));
  const scoreOf = (o: Pick<Option, 'kind' | 'featureId' | 'level' | 'idea' | 'card' | 'rework'>) =>
    workScore(s, data, p, heading, o) * urgency(p, o.kind) * Math.exp(sigma * errorOf(seed, keyOf(o)));
  const decisions: string[] = [];

  // 1. fill « À faire »: enough unstarted cards, work for every skill of the people on the board, urgent work first
  const workers = s.people.filter((x) => x.task?.kind === 'board' && x.task.productId === p.id);
  const wanted = new Set<Skill>();
  for (const w of workers) for (const k of competentSkills(w)) if (k === 'dev' || k === 'design') wanted.add(k);
  if (!wanted.size) wanted.add('dev');
  const unstarted = () => boardCards(p).filter((c) => !cardStarted(p, c)).length;
  const covered = (k: Skill) => boardCards(p).some((c) => !cardBlocked(data, p, c) && (remainingOf(cardWork(p, c))[k] ?? 0) > 0);
  const pool = options(s, data, p, heading).map((o) => ({ ...o, score: scoreOf(o) }));
  // nothing new left to build (no catalogue feature, no idea): the product manager invents one
  if (heading !== 'debt' && !pool.some((o) => o.kind === 'feature') && unstarted() < PM_QUEUE && boardCards(p).length < PM_MAX_CARDS) {
    const text = pmInvent(s, ctx, p, pm, heading);
    if (text) decisions.push(text);
  }
  const take = (o: Option) => {
    // the normal pace; going fast only to win a race against a competitor (pace.ts, once the order is set)
    const r = addCard(s, ctx, p, o.kind, { featureId: o.featureId, mode: 'careful', by: 'pm', from: o.idea, rework: o.rework });
    pool.splice(pool.indexOf(o), 1);
    if (typeof r !== 'string') decisions.push(`ajoute « ${cardTitle(data, p, r)} »${r.race ? ` (course contre ${r.race.rival})` : ''}`);
  };
  for (let guard = 0; guard < 6 && pool.length && boardCards(p).length < PM_MAX_CARDS; guard++) {
    const missing = [...wanted].find((k) => !covered(k));
    const urgent = pool.find((o) => urgency(p, o.kind) > 1);
    if (unstarted() >= PM_QUEUE && !missing && !urgent) break;
    const fit = urgent ? [urgent] : missing ? pool.filter((o) => o.skills.includes(missing)) : pool;
    const best = (fit.length ? fit : pool).reduce((a, o) => (o.score > a.score ? o : a));
    if (best.score <= 0.05 && !missing && !urgent) break;
    take(best);
  }

  // 2. the ideas: those not worth it go when there are too many
  if (b.ideas.length > PM_MAX_IDEAS) {
    const scored = b.ideas.map((i) => ({ i, score: scoreOf({ kind: i.kind, featureId: i.featureId, level: i.level, idea: i }) }));
    scored.sort((a, z) => a.score - z.score);
    for (const { i } of scored.slice(0, b.ideas.length - PM_MAX_IDEAS)) {
      b.ideas = b.ideas.filter((x) => x !== i);
      decisions.push(`écarte l’idée « ${cardTitle(data, p, i)} »`);
    }
  }

  // 3. the order: the player's cards first, then urgent work, then what is started, then the rest by priority
  const cards = boardCards(p);
  const before = cards[0]?.id;
  const player = cards.filter((c) => c.by === 'player');
  const mine = cards.filter((c) => c.by !== 'player');
  const urgentCards = mine.filter((c) => urgency(p, c.kind) > 1);
  const started = mine.filter((c) => !urgentCards.includes(c) && cardStarted(p, c));
  const rest = mine
    .filter((c) => !urgentCards.includes(c) && !started.includes(c))
    .map((c) => ({ c, score: scoreOf({ kind: c.kind, featureId: c.featureId, level: c.level, card: c, rework: c.rework }) }))
    .sort((a, z) => z.score - a.score)
    .map((x) => x.c);
  b.cards = [...player, ...urgentCards, ...started, ...rest];
  const top = b.cards[0];
  if (top && top.id !== before && top.by === 'pm' && !cardStarted(p, top)) decisions.push(`met « ${cardTitle(data, p, top)} » en tête`);
  // 4. the pace of the race cards: fast only when it is the only way to ship before the competitor
  decisions.push(...steerPaces(s, data, p, 'pm'));

  if (decisions.length) {
    for (const text of decisions) b.decisions.unshift({ day: s.clock.day, text });
    if (b.decisions.length > 10) b.decisions.length = 10;
    (b.pending ??= []).push(...decisions);
    if (b.pending.length > 20) b.pending.splice(0, b.pending.length - 20);
  }
  return decisions;
}
