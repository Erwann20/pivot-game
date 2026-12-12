// What one hour of a person's work does to a product: features, bug fixing, debt, support, sales.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState, Person, Product, Skill, SkillMap, Task } from '../../core/types';
import { SKILLS } from '../../core/types';
import { clamp } from '../../core/util';
import { featureDef, missingCore } from './rules';
import { finishCard } from './board';
import { featureWentLive } from './featureLife';
import { inventionLive, noteCraft } from './invent';
import { inventionOf } from './invent-rules';
import { researchDone } from './innovations';
import { craftMul, debtMul, roleBugMul } from './crafts';
import { answerTickets } from './ops';
import { workDeals } from './deals';
import { workCampaign } from './campaigns';
import { recordOutput } from '../team/output';
import { leadEffect } from '../team/org';
import { founderRush } from '../team/load';
import { raceFinished } from './pace';

/** fast mode: progress multiplier */
export const FAST_SPEED = 1.35;
/** bugs created per point of feature progress (careful mode, skill-5 person who masters the stack, no debt) */
export const BUG_RATE = 0.03;
export const FAST_BUGS = 2.2;
/** improving a live feature leaves half the bugs of building it (the code is known) */
export const IMPROVE_BUGS = 0.5;
/** debt added per point of feature progress */
export const DEBT_RATE = { careful: 0.004, fast: 0.03 } as const;
/** work points to fix one bug */
export const POINTS_PER_BUG = 3;
/** debt removed per work point */
export const DEBT_PER_POINT = 0.2;
/** efficiency when a person works outside the skills they produce in (a developer doing some design) */
const OFF_SKILL = 0.5;

/** points usable for a kind of work: the best of the wanted skills, else half of the person's best skill */
export function usable(points: Partial<SkillMap>, wanted: Skill[]): { skill: Skill; amount: number } {
  let best: { skill: Skill; amount: number } | null = null;
  for (const k of wanted) {
    const v = points[k] ?? 0;
    if (v > 0 && (!best || v > best.amount)) best = { skill: k, amount: v };
  }
  if (best) return best;
  let max = 0;
  for (const k of SKILLS) max = Math.max(max, points[k] ?? 0);
  return { skill: wanted[0], amount: max * OFF_SKILL };
}

/** multiplier on the bugs a person leaves: traits, skill level, mastery of the product's language */
export function bugFactor(data: GameData, person: Person, p: Product, skill: Skill): number {
  let traits = 1;
  for (const id of person.traits) traits *= data.traits.find((t) => t.id === id)?.effects.bugs ?? 1;
  const level = clamp(1.5 - (person.skills[skill] ?? 5) / 10, 0.7, 1.5);
  const mastery = clamp(1.2 - 0.05 * (person.tech[p.stack.lang] ?? 0), 0.75, 1.2);
  return traits * level * mastery;
}

/** bugs a person leaves because of the organisation: a good lead catches some, an overloaded founder codes in a hurry */
export function orgBugMul(s: GameState, person: Person): number {
  return person.founder ? founderRush(s) : leadEffect(s, person).bugs;
}

/** development speed left by the technical debt */
export function debtSlowdown(p: Product): number {
  return 1 / (1 + p.debt / 100);
}

export function applyWork(s: GameState, ctx: Ctx, person: Person, task: Task, points: Partial<SkillMap>): void {
  if (task.kind === 'sales') {
    if (!s.products.some((p) => p.stage === 'live')) return;
    // the sales pipeline first (deals.ts); what is left goes to prospecting users
    const left = workDeals(s, ctx, person, usable(points, ['sales']).amount);
    s.salesPush = (s.salesPush ?? 0) + left;
    return;
  }
  if (!('productId' in task)) return;
  const p = s.products.find((x) => x.id === task.productId);
  if (!p || p.stage === 'closed') return;

  switch (task.kind) {
    case 'feature':
      return workFeature(s, ctx, person, p, task.featureId, points);
    case 'bugs': {
      if (p.bugs <= 0) return;
      const fixed = Math.min(p.bugs, (usable(points, ['dev']).amount / POINTS_PER_BUG) * debtSlowdown(p));
      p.bugs = Math.max(0, p.bugs - fixed);
      recordOutput(s, person, 'bugs', fixed);
      // no notice: bugs come back soon after, the message was noise (docs/gameplay-v2.md, « Messages »)
      if (p.bugs < 0.5 && fixed > 0) p.bugs = 0;
      return;
    }
    case 'debt': {
      if (p.debt <= 0) return;
      p.debt = Math.max(0, p.debt - usable(points, ['dev']).amount * DEBT_PER_POINT);
      if (p.debt < 0.5) {
        p.debt = 0;
        ctx.notify(`La dette technique de ${p.name} est remboursée.`, 'product', { tab: 'produits', id: p.id }, { fact: 'debt' });
      }
      return;
    }
    case 'support': {
      if (p.stage !== 'live') return;
      // the support work answers the users' tickets (ops.ts); the old support stock is kept for older saves
      answerTickets(s, person, p, usable(points, ['sales']).amount);
      return;
    }
    case 'marketing':
      return workCampaign(s, ctx, person, p, usable(points, ['sales']).amount);
    case 'card':
      return workCard(s, ctx, person, p, task.cardId, points);
  }
}

/** one hour on a card of the board: an improvement or performance work (built like a feature, with its bugs and
 *  debt), bug fixing or refactoring (like the bugs and debt tasks, up to the amount of the card) */
function workCard(s: GameState, ctx: Ctx, person: Person, p: Product, cardId: string, points: Partial<SkillMap>): void {
  const c = p.board?.cards.find((x) => x.id === cardId);
  if (!c || c.kind === 'feature') return;
  const total = (c.total ??= {});
  const done = (c.done ??= {});
  const needed = (Object.keys(total) as Skill[]).filter((k) => (done[k] ?? 0) < (total[k] ?? 0));
  if (!needed.length) return finishCard(s, ctx, p, c);
  let pick = usable(points, needed);
  if (!needed.some((k) => (points[k] ?? 0) > 0)) pick = { skill: needed[0], amount: pick.amount };
  if (pick.amount <= 0) return;
  const k = pick.skill;
  let progress = pick.amount;
  if (c.kind === 'bugs') {
    progress *= debtSlowdown(p);
    const fixed = Math.min(p.bugs, progress / POINTS_PER_BUG);
    p.bugs = Math.max(0, p.bugs - fixed);
    recordOutput(s, person, 'bugs', fixed);
  } else if (c.kind === 'debt') {
    p.debt = Math.max(0, p.debt - progress * DEBT_PER_POINT);
  } else if (c.kind === 'design') {
    // a visual redesign: a designer's job (crafts.ts), no bug, no debt
    progress *= craftMul(person, 'redesign');
    recordOutput(s, person, 'designPts', progress);
  } else {
    const mode = c.mode ?? 'careful';
    progress *= (mode === 'fast' ? FAST_SPEED : 1) * debtSlowdown(p);
    const polish = c.kind === 'improve' ? IMPROVE_BUGS : 1;
    p.bugs += progress * BUG_RATE * polish * (mode === 'fast' ? FAST_BUGS : 1) * bugFactor(ctx.data, person, p, k) * roleBugMul(person) * orgBugMul(s, person) * (1 + p.debt / 60);
    p.debt = Math.min(100, p.debt + progress * DEBT_RATE[mode] * debtMul(person));
    recordOutput(s, person, k === 'design' ? 'designPts' : 'devPts', progress);
  }
  done[k] = Math.min(total[k] ?? 0, (done[k] ?? 0) + progress);
  const finished = (Object.keys(total) as Skill[]).every((x) => (done[x] ?? 0) >= (total[x] ?? 0));
  if (finished || (c.kind === 'bugs' && p.bugs < 0.5) || (c.kind === 'debt' && p.debt < 0.5)) {
    if (c.kind === 'bugs' && p.bugs < 0.5) p.bugs = 0;
    if (c.kind === 'debt' && p.debt < 0.5) p.debt = 0;
    recordOutput(s, person, c.kind === 'design' ? 'designed' : 'cards', 1);
    finishCard(s, ctx, p, c);
  }
}

function workFeature(s: GameState, ctx: Ctx, person: Person, p: Product, featureId: string, points: Partial<SkillMap>): void {
  const f = p.features.find((x) => x.id === featureId);
  if (!f || f.status === 'live') return;
  const needed = (Object.keys(f.total) as Skill[]).filter((k) => (f.done[k] ?? 0) < (f.total[k] ?? 0));
  if (!needed.length) return finishFeature(s, ctx, p, featureId);

  // the hour goes to the needed skill the person is best at; if they produce none of them, they help at half speed
  let pick = usable(points, needed);
  if (!needed.some((k) => (points[k] ?? 0) > 0)) {
    const biggest = needed.reduce((a, k) => ((f.total[k] ?? 0) - (f.done[k] ?? 0) > (f.total[a] ?? 0) - (f.done[a] ?? 0) ? k : a), needed[0]);
    pick = { skill: biggest, amount: pick.amount };
  }
  if (pick.amount <= 0) return;

  const fast = f.mode === 'fast';
  const progress = pick.amount * (fast ? FAST_SPEED : 1) * debtSlowdown(p);
  const k = pick.skill;
  const room = Math.max(0, (f.total[k] ?? 0) - (f.done[k] ?? 0));
  f.done[k] = Math.min(f.total[k] ?? 0, (f.done[k] ?? 0) + progress);
  f.status = 'building';
  // design done by a designer gives the feature its polish (more attractive, see POLISH_VALUE)
  if (k === 'design' && person.role === 'designer') f.byDesigner = (f.byDesigner ?? 0) + Math.min(room, progress);
  noteCraft(p, featureId, person, k, progress);
  p.bugs += progress * BUG_RATE * (fast ? FAST_BUGS : 1) * bugFactor(ctx.data, person, p, k) * roleBugMul(person) * orgBugMul(s, person) * (1 + p.debt / 60);
  p.debt = Math.min(100, p.debt + progress * DEBT_RATE[f.mode] * debtMul(person));
  recordOutput(s, person, k === 'design' ? 'designPts' : 'devPts', Math.min(room, progress));

  if ((Object.keys(f.total) as Skill[]).every((x) => (f.done[x] ?? 0) >= (f.total[x] ?? 0))) {
    recordOutput(s, person, 'features', 1);
    finishFeature(s, ctx, p, featureId);
  }
}

function finishFeature(s: GameState, ctx: Ctx, p: Product, featureId: string): void {
  const f = p.features.find((x) => x.id === featureId);
  if (!f || f.status === 'live') return;
  // inventions: a research project may fail (the feature leaves the product), an invented feature gets its outcome
  const inv = inventionOf(p, f.id);
  if (inv?.research && researchDone(s, ctx, p, inv) === 'failed') return;
  f.status = 'live';
  featureWentLive(s, p, f);
  // a race against a competitor: shipping first wins users (pace.ts)
  raceFinished(s, ctx, p, f.id);
  const name = featureDef(ctx.data, p, f.id)?.name ?? f.id;
  if (inv && inventionLive(s, ctx, p, inv)) return;
  if (p.stage === 'live') {
    ctx.notify(`Nouvelle fonctionnalité en ligne sur ${p.name} : « ${name} ».`, 'product', { tab: 'produits', id: p.id }, { key: `shipped:${p.id}`, every: 14, many: (n) => `${n} nouveautés en ligne sur ${p.name}, dont « ${name} ».` });
    ctx.log(`${p.name} : « ${name} » mise en ligne`, 'product');
  } else {
    ctx.notify(`« ${name} » est terminée sur ${p.name}.`, 'product', { tab: 'produits', id: p.id }, { key: `built:${p.id}`, every: 14, many: (n) => `${n} fonctionnalités terminées sur ${p.name}, dont « ${name} ».` });
    ctx.log(`${p.name} : « ${name} » terminée`, 'product');
    const alerts = (p.alerts ??= {});
    if (missingCore(ctx.data, p).length === 0 && alerts.ready === undefined) {
      alerts.ready = s.clock.day;
      ctx.notify(`${p.name} a tout ce qu’il faut pour être lancé.`, 'product', { tab: 'produits', id: p.id }, { level: 'act', key: `ready:${p.id}` });
    }
  }
}
