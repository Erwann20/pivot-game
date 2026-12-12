// Hourly work: what each person produces during work hours, energy spent, training, recruiting effort,
// and the founder's interviews. Product tasks and sales go to the products system through applyWork().
import type { Ctx } from '../../core/ctx';
import type { FeatureState, GameData, GameState, Person, Product, Skill, SkillMap, Task } from '../../core/types';
import { SKILLS } from '../../core/types';
import { clamp, isWorkHour } from '../../core/util';
import { addAwareness, applyWork, boardIdle, boardTaskFor, workIncident, workOf } from '../products';
import { hasArrived, traitMul } from './rules';
import { leadEffect, orgShare } from './org';
import { founderLoad, founderStrain } from './load';
import { recordOutput } from './output';
import { interviewHour, revealCandidate } from './recruiting';
import { infraWork } from '../infra/life';
import { brandTaskOver, brandWork } from '../identity/brand';

// ——— tuning ———

/** energy lost per hour of work (before traits) */
export const DRAIN_PER_HOUR = 1.4;
/** energy regained per hour on the `rest` task */
export const REST_PER_HOUR = 4;
/** energy regained per work hour without any task */
export const IDLE_PER_HOUR = 0.5;
/** below this energy a person is exhausted */
export const EXHAUSTED = 20;
/** cost of one hour of training (books, courses), booked `training` */
export const TRAINING_COST_PER_HOUR = 25;
/** progress (points) needed to go from mastery level L to L + 1 */
export const masteryStep = (level: number) => 8 + 4 * level;
/** mastery a person can reach just by practising a technology on a product (training goes up to 10) */
export const PRACTICE_CAP = 7;

// ——— factors ———

/** 1 when rested (50 and above), down to 0.5 when empty */
export function energyFactor(energy: number): number {
  return energy >= 50 ? 1 : 0.5 + energy / 100;
}

/** 1 at morale 60, up to 1.1 at 100, down to 0.55 at 0 */
export function moraleFactor(morale: number): number {
  return morale >= 60 ? 1 + (morale - 60) / 400 : 0.55 + (0.45 * morale) / 60;
}

/** how well a person knows a product's stack: 0.45 (unknown) .. 1 (mastery 6 or more), language weighs 65 %, database 35 % */
export function masteryFactor(p: Person, product: Product): number {
  const m = 0.65 * (p.tech[product.stack.lang] ?? 0) + 0.35 * (p.tech[product.stack.db] ?? 0);
  return 0.45 + 0.55 * Math.min(1, m / 6);
}

/** development speed of a stack: product of the devSpeed of its technologies */
export function stackSpeed(data: GameData, product: Product): number {
  return Object.values(product.stack).reduce((m, id) => m * (data.techs.find((t) => t.id === id)?.devSpeed ?? 1), 1);
}

/** share of an hour that goes to the person's own work: the founder loses what his load takes (load.ts), a team lead
 *  the time spent on their people, a head of domain the time spent deciding (org.ts) */
export function availableShare(s: GameState, p: Person): number {
  return p.founder ? founderLoad(s).production : 1 - orgShare(s, p);
}

/** multiplier common to every skill: energy x morale x traits x available time x their lead (a good lead speeds their
 *  people up, a lead with too many people slows them down, org.ts) */
export function personFactor(s: GameState, data: GameData, p: Person): number {
  return energyFactor(p.energy) * moraleFactor(p.morale) * traitMul(data, p, 'output') * availableShare(s, p) * leadEffect(s, p).speed;
}

export function productOf(s: GameState, task: Task): Product | undefined {
  return 'productId' in task ? s.products.find((x) => x.id === task.productId) : undefined;
}

export function featureOf(product: Product | undefined, task: Task): FeatureState | undefined {
  return task.kind === 'feature' ? product?.features.find((f) => f.id === task.featureId) : undefined;
}

/** points of one skill per full hour: (skill / 5), plus stack mastery and speed for development */
function skillRate(data: GameData, p: Person, skill: Skill, product: Product | undefined): number {
  const base = p.skills[skill] / 5;
  if (skill === 'dev' && product) return base * masteryFactor(p, product) * stackSpeed(data, product);
  return base;
}

/** work points a person could produce in one hour on a product task or sales (empty for other tasks).
 *  On a feature: for each skill the feature still needs, what a full hour in that skill gives. The products system
 *  (applyWork) spends the hour on one of them only (the one the person produces most in), so these are alternatives,
 *  not amounts to add up. Splitting the hour here as well lost the share given to the skills applyWork did not pick. */
export function hourlyPoints(s: GameState, data: GameData, p: Person, task: Task): Partial<SkillMap> {
  const k = personFactor(s, data, p);
  const product = productOf(s, task);
  switch (task.kind) {
    case 'feature':
    case 'card': {
      const f = workOf(product, task);
      if (!f) return {};
      const out: Partial<SkillMap> = {};
      for (const sk of SKILLS) {
        if ((f.total[sk] ?? 0) - (f.done[sk] ?? 0) <= 0 || p.skills[sk] <= 0) continue;
        out[sk] = skillRate(data, p, sk, product) * k;
      }
      return out;
    }
    case 'bugs':
    case 'debt':
      return product ? { dev: skillRate(data, p, 'dev', product) * k } : {};
    case 'support':
    case 'marketing':
      return product ? { sales: skillRate(data, p, 'sales', product) * k } : {};
    case 'sales':
      return { sales: skillRate(data, p, 'sales', undefined) * k };
    default:
      return {};
  }
}

/** recruiting points per hour: average of sales and management, over 5 */
export function recruitingRate(s: GameState, data: GameData, p: Person): number {
  return ((p.skills.sales + p.skills.management) / 2 / 5) * personFactor(s, data, p);
}

/** reputation and notoriety the founder adds per hour when leading the company (task « lead ») */
export const LEAD_REPUTATION = 0.012;
export const LEAD_AWARENESS = 0.012;
/** the founder's reputation stops rising by itself here */
export const LEAD_REPUTATION_CAP = 85;

/** what a person drops everything for this hour: an incident on a product they work on (developers and the founder),
 *  or, for the founder, an incident on a product no developer looks after */
export function incidentFor(s: GameState, p: Person): Product | null {
  if (p.skills.dev < 3 || (p.role !== 'developer' && p.role !== 'sysadmin' && !p.founder)) return null;
  const task = p.task;
  if (!task || task.kind === 'rest' || task.kind === 'training') return null;
  for (const product of s.products) {
    if (product.stage !== 'live' || !product.ops?.incidents.length) continue;
    if ('productId' in task && task.productId === product.id) return product;
    // infra: system administrators look after every product's servers
    if (p.role === 'sysadmin') return product;
    if (p.founder) {
      const devs = s.people.some((x) => (x.role === 'sysadmin' || (x.role === 'developer' && x.task && 'productId' in x.task && x.task.productId === product.id)) && hasArrived(s, x));
      if (!devs) return product;
    }
  }
  return null;
}

/** true when a task can no longer be worked on (product closed or gone, feature finished or removed, unknown tech) */
export function taskIsOver(s: GameState, data: GameData, task: Task): boolean {
  if ('productId' in task) {
    const product = productOf(s, task);
    if (!product || product.stage === 'closed') return true;
    if (task.kind === 'feature') {
      const f = featureOf(product, task);
      return !f || f.status === 'live';
    }
    if (task.kind === 'card') return !product.board?.cards.some((c) => c.id === task.cardId);
    return false;
  }
  if (task.kind === 'training') return !data.techs.some((t) => t.id === task.techId);
  if (task.kind === 'brand') return brandTaskOver(s, task.target);
  return false;
}

/** adds progress toward the next mastery level of a technology; returns the new level when it goes up */
export function addTechProgress(p: Person, techId: string, points: number, cap = 10): number | null {
  const level = p.tech[techId] ?? 0;
  if (level >= cap) return null;
  p.training ??= {};
  const got = (p.training[techId] ?? 0) + points;
  const need = masteryStep(level);
  if (got >= need) {
    p.tech[techId] = level + 1;
    p.training[techId] = got - need;
    return level + 1;
  }
  p.training[techId] = got;
  return null;
}

/** spends energy; returns true when the person just fell under the exhaustion threshold */
function drain(s: GameState, data: GameData, p: Person, amount: number): boolean {
  // the founder's days overflow: he works late (load.ts)
  const extra = p.founder ? founderStrain(s) : 1;
  const low = p.morale < 40 ? 1.15 : 1;
  const before = p.energy;
  p.energy = clamp(p.energy - amount * traitMul(data, p, 'energyDrain') * extra * low, 0, 100);
  return before >= EXHAUSTED && p.energy < EXHAUSTED;
}

/** one hour of the team (called from teamSystem.hour) */
export function workHour(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  if (!isWorkHour(s)) return;
  const exhausted: Person[] = [];
  const tire = (p: Person, amount: number) => {
    if (drain(s, data, p, amount)) exhausted.push(p);
  };
  const interviewing = interviewHour(s);
  if (interviewing) revealCandidate(s, ctx, interviewing);

  for (const p of s.people) {
    if (!hasArrived(s, p)) continue;
    if (p.founder && interviewing) {
      tire(p, DRAIN_PER_HOUR * 0.6);
      continue;
    }
    const task = p.task;
    if (!task) {
      p.energy = clamp(p.energy + IDLE_PER_HOUR, 0, 100);
      continue;
    }
    if (taskIsOver(s, data, task)) {
      p.task = null;
      // something to do; the « À faire » list keeps showing whoever waits for a task (systems/messages)
      ctx.notify(p.founder ? 'Ta tâche est terminée : choisis la suite' : `${firstName(p)} a terminé sa tâche et attend la suite`, 'team', { tab: 'equipe', id: `task:${p.id}` }, { level: 'act', key: 'idle', every: 7, many: (n) => `${n} tâches terminées ces derniers jours : des gens attendent la suite` });
      continue;
    }
    // an incident on the servers: the developers (and the founder when nobody else) drop everything
    const fire = incidentFor(s, p);
    if (fire) {
      const pts = hourlyPoints(s, data, p, { kind: 'bugs', productId: fire.id }).dev ?? 0;
      workIncident(s, ctx, p, fire, pts);
      tire(p, DRAIN_PER_HOUR);
      continue;
    }
    const productWork = (t: Task) => {
      const points = hourlyPoints(s, data, p, t);
      applyWork(s, ctx, p, t, points);
      const product = productOf(s, t);
      if (product && (points.dev ?? 0) > 0) {
        // practice: working with a stack slowly raises its mastery
        // practice: a good lead makes their people learn faster (org.ts)
        const learn = 0.15 * traitMul(data, p, 'learning') * leadEffect(s, p).learning;
        addTechProgress(p, product.stack.lang, learn, PRACTICE_CAP);
        addTechProgress(p, product.stack.db, learn * 0.6, PRACTICE_CAP);
      }
      tire(p, DRAIN_PER_HOUR);
    };
    switch (task.kind) {
      case 'feature':
      case 'card':
      case 'bugs':
      case 'debt':
      case 'support':
      case 'sales':
      case 'marketing':
        productWork(task);
        break;
      case 'lead': {
        // the founder leads the company: investors, partners, press, senior hires (reputation, notoriety)
        const k = personFactor(s, data, p) * (0.6 + (p.skills.management + p.skills.sales) / 20);
        const before = s.founder.reputation;
        if (before < LEAD_REPUTATION_CAP) s.founder.reputation = Math.min(LEAD_REPUTATION_CAP, before + LEAD_REPUTATION * k);
        recordOutput(s, p, 'reputation', s.founder.reputation - before);
        for (const product of s.products) if (product.stage === 'live') addAwareness(product, LEAD_AWARENESS * k);
        // he meets candidates himself: the posts move faster
        const jobs = s.jobs.filter((j) => j.endsDay >= s.clock.day);
        for (const j of jobs) j.effort = (j.effort ?? 0) + (recruitingRate(s, data, p) * 0.5) / jobs.length;
        tire(p, DRAIN_PER_HOUR * 0.9);
        break;
      }
      case 'infra':
        // the machines: installations, repairs, upgrades, product moves, routine maintenance (systems/infra)
        infraWork(s, ctx, p, (p.skills.dev / 5) * personFactor(s, data, p));
        tire(p, DRAIN_PER_HOUR);
        break;
      case 'board': {
        // the board: the first card in priority order that needs this person's skills
        const sub = boardTaskFor(s, data, p, task.productId);
        if (sub) productWork(sub);
        else {
          p.energy = clamp(p.energy + IDLE_PER_HOUR, 0, 100);
          boardIdle(s, ctx, task.productId);
        }
        break;
      }
      case 'pm':
        // the product manager's day: the decisions themselves are taken by the products system (pilot.ts)
        tire(p, DRAIN_PER_HOUR * 0.8);
        break;
      case 'recruiting': {
        const jobs = s.jobs.filter((j) => j.endsDay >= s.clock.day);
        const pts = recruitingRate(s, data, p);
        for (const j of jobs) j.effort = (j.effort ?? 0) + pts / jobs.length;
        tire(p, DRAIN_PER_HOUR);
        break;
      }
      case 'training': {
        const tech = data.techs.find((t) => t.id === task.techId);
        const pts = traitMul(data, p, 'learning') * energyFactor(p.energy) * (0.8 + p.skills.dev / 25) * leadEffect(s, p).learning;
        ctx.book('training', TRAINING_COST_PER_HOUR);
        const level = addTechProgress(p, task.techId, pts);
        if (level !== null && tech) {
          ctx.notify(`${p.founder ? 'Tu maîtrises' : `${firstName(p)} maîtrise`} mieux ${tech.name} : niveau ${level}`, 'team', { tab: 'equipe', id: `person:${p.id}` }, { fact: 'tech' });
          if (level >= 10) p.task = null;
        }
        tire(p, DRAIN_PER_HOUR * 0.7);
        break;
      }
      case 'brand':
        // identity system (brand.ts): a designer redesigns the logo and the identity of a product or of the company
        brandWork(s, ctx, p, task.target, (p.skills.design / 5) * personFactor(s, data, p));
        tire(p, DRAIN_PER_HOUR * 0.9);
        break;
      case 'rest': {
        const before = p.energy;
        p.energy = clamp(p.energy + REST_PER_HOUR, 0, 100);
        if (before < 100 && p.energy >= 100) ctx.notify(p.founder ? 'Tu es en pleine forme : tu peux reprendre le travail' : `${firstName(p)} est en pleine forme et peut reprendre le travail`, 'team', { tab: 'equipe', id: `task:${p.id}` }, { level: 'act', key: 'rested', every: 7, many: (n) => `${n} personnes reposées peuvent reprendre le travail` });
        break;
      }
    }
  }
  for (const p of exhausted) {
    ctx.notify(`${p.founder ? 'Tu es épuisé' : `${firstName(p)} est épuisé`} : la production baisse, pense à une pause`, 'team', { tab: 'equipe', id: `person:${p.id}` }, { level: 'act', key: 'tired', every: 14, many: (n) => `${n} épuisements ces derniers jours, dernier en date : ${p.founder ? 'toi' : firstName(p)}. Pense aux pauses` });
  }
}

export function firstName(p: { name: string }): string {
  return p.name.split(' ')[0];
}
