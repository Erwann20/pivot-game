// Product board: the cards of a product in priority order (« À faire » / « En cours »), the ideas that come from the
// users once it is live, and the work that is not a new feature: improvements of live features (levels 2 and 3), bug
// fixing, refactoring (debt) and performance (server capacity). The product manager's autopilot lives in pilot.ts.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type {
  BoardCard,
  BoardIdea,
  CardKind,
  FeatureDef,
  FeatureState,
  GameData,
  GameState,
  Id,
  Person,
  Product,
  ProductBoard,
  ProductTypeDef,
  Seniority,
  Skill,
  SkillMap,
  Task,
} from '../../core/types';
import { SKILLS } from '../../core/types';
import { clamp, formatNumber, weekday, yearOf } from '../../core/util';
import { featureBlock, featureDef, PERF_CAPACITY, REDESIGN_CONVERSION, typeOf } from './rules';
import { featureOpen, LEVEL_VALUE } from '../market/model';
import { IMPROVE_WORK, levelName, MAX_LEVEL, reworkDone, reworkWork } from './featureLife';

// ——— tuning ———

/** value of a live feature for its segments, by level (index = level): see featureLevels in the market model; levels,
 *  their names and the work of each improvement live in featureLife.ts */
export { LEVEL_VALUE, MAX_LEVEL, IMPROVE_WORK };
/** days before a competitor ships the feature of an idea seen at its place (a race, pace.ts) */
export const RACE_DAYS: [number, number] = [20, 60];
/** dev points of each performance level (index = level reached) */
export const PERF_WORK = [0, 60, 100, 160];
export const MAX_PERF = 3;
/** design points of each visual redesign level (index = level reached); designers do it far better (crafts.ts) */
export const REDESIGN_WORK = [0, 70, 110, 160];
export const MAX_REDESIGN = 3;
/** cards in « À faire » and « En cours » together */
export const MAX_CARDS = 12;
export const MAX_IDEAS = 8;
/** finished cards remembered for the « En ligne » column */
const MAX_DONE = 12;
/** products a product manager can lead at once */
export const MANAGER_PRODUCTS: Record<Seniority, number> = { junior: 1, confirmed: 2, senior: 3 };
/** a skill counts as « theirs » for a person from this level (or when it is their best one) */
const COMPETENT = 4;
/** days between two « new ideas » notices of a product */
const IDEA_NOTICE_DAYS = 7;

// mirrors of work.ts (kept here to avoid an import cycle)
const POINTS_PER_BUG = 3;
const DEBT_PER_POINT = 0.2;

export function newBoard(): ProductBoard {
  return { cards: [], ideas: [], done: [], managerId: null, auto: false, heading: 'growth', decisions: [] };
}

export function featureLevel(f: Pick<FeatureState, 'level'>): number {
  return f.level ?? 1;
}

function featureCard(featureId: Id, by: BoardCard['by'], day: number): BoardCard {
  return { id: `f:${featureId}`, kind: 'feature', featureId, by, addedDay: day };
}

/** cards of the board in priority order. Pure: also works for products without a board (older saves), where the
 *  planned features are the cards in their order; planned features missing from the list go at the end, and cards
 *  whose work disappeared (feature removed or live, improvement already reached) are left out. */
export function boardCards(p: Product): BoardCard[] {
  const open = p.features.filter((f) => f.status !== 'live');
  const out: BoardCard[] = [];
  for (const c of p.board?.cards ?? []) {
    if (c.kind === 'feature') {
      if (open.some((f) => f.id === c.featureId) && !out.some((x) => x.kind === 'feature' && x.featureId === c.featureId)) out.push(c);
    } else if (c.kind === 'improve') {
      const f = p.features.find((x) => x.id === c.featureId && x.status === 'live');
      if (f && (c.rework || featureLevel(f) < (c.level ?? 2))) out.push(c);
    } else out.push(c);
  }
  for (const f of open) if (!out.some((c) => c.kind === 'feature' && c.featureId === f.id)) out.push(featureCard(f.id, 'player', 0));
  return out;
}

/** the product's board, created and brought in line with its features if needed */
export function ensureBoard(p: Product): ProductBoard {
  const b = (p.board ??= newBoard());
  b.cards = boardCards(p);
  b.ideas ??= [];
  b.done ??= [];
  b.decisions ??= [];
  return b;
}

/** work of a card: the feature's own progress for a new feature */
export function cardWork(p: Product, c: BoardCard): { total: Partial<SkillMap>; done: Partial<SkillMap> } {
  if (c.kind === 'feature') {
    const f = p.features.find((x) => x.id === c.featureId);
    return { total: f?.total ?? {}, done: f?.done ?? {} };
  }
  return { total: c.total ?? {}, done: c.done ?? {} };
}

export function remainingOf(w: { total: Partial<SkillMap>; done: Partial<SkillMap> }): Partial<SkillMap> {
  const r: Partial<SkillMap> = {};
  for (const k of SKILLS) {
    const left = (w.total[k] ?? 0) - (w.done[k] ?? 0);
    if (left > 0.001) r[k] = left;
  }
  return r;
}

export function cardStarted(p: Product, c: BoardCard): boolean {
  const w = cardWork(p, c);
  return SKILLS.some((k) => (w.done[k] ?? 0) > 0);
}

export function cardMode(p: Product, c: BoardCard): 'careful' | 'fast' | null {
  if (c.kind === 'feature') return p.features.find((f) => f.id === c.featureId)?.mode ?? 'careful';
  if (c.kind === 'improve' || c.kind === 'perf') return c.mode ?? 'careful';
  return null;
}

/** why the card can't be worked on yet (a prerequisite still to build), null if it can */
export function cardBlocked(data: GameData, p: Product, c: BoardCard): string | null {
  if (c.kind === 'feature') {
    const def = c.featureId ? featureDef(data, p, c.featureId) : undefined;
    const waiting = (def?.requires ?? []).filter((r) => p.features.find((f) => f.id === r)?.status !== 'live');
    if (!waiting.length) return null;
    return `Après ${waiting.map((r) => `« ${featureDef(data, p, r)?.name ?? r} »`).join(' et ')}`;
  }
  if (c.kind === 'improve') {
    const f = p.features.find((x) => x.id === c.featureId);
    if (!f || f.status !== 'live') return 'La fonctionnalité doit être en ligne';
    if (!c.rework && featureLevel(f) < (c.level ?? 2) - 1) return `Après le niveau ${(c.level ?? 2) - 1}`;
  }
  return null;
}

/** the task a card stands for (new features keep their own task kind) */
export function cardTask(productId: Id, c: BoardCard): Task {
  return c.kind === 'feature' && c.featureId ? { kind: 'feature', productId, featureId: c.featureId } : { kind: 'card', productId, cardId: c.id };
}

/** total and done work of a feature or card task, undefined for other tasks */
export function workOf(p: Product | undefined, task: Task): { total: Partial<SkillMap>; done: Partial<SkillMap> } | undefined {
  if (!p) return undefined;
  if (task.kind === 'feature') {
    const f = p.features.find((x) => x.id === task.featureId);
    return f ? { total: f.total, done: f.done } : undefined;
  }
  if (task.kind === 'card') {
    const c = p.board?.cards.find((x) => x.id === task.cardId);
    return c ? cardWork(p, c) : undefined;
  }
  return undefined;
}

/** skills a person is good at: 4 and above, or their best */
export function competentSkills(person: Pick<Person, 'skills'>): Skill[] {
  const best = Math.max(...SKILLS.map((k) => person.skills[k]));
  return SKILLS.filter((k) => person.skills[k] >= COMPETENT || (person.skills[k] === best && best > 0));
}

/** what a person on the board of a product works on this hour, in priority order: the first card that needs one of
 *  their skills, or that needs only skills nobody on the board has (they help outside their skills, so a card never
 *  waits forever for a designer the team doesn't have); else the first card with work left; else the open bugs. Pure. */
export function boardTaskFor(s: GameState, data: GameData, person: Pick<Person, 'skills'>, productId: Id): Task | null {
  const p = s.products.find((x) => x.id === productId);
  if (!p || p.stage === 'closed') return null;
  const mine = competentSkills(person);
  const team = new Set<Skill>(mine);
  for (const x of s.people) if (x.task?.kind === 'board' && x.task.productId === productId && x.hiredDay <= s.clock.day) for (const k of competentSkills(x)) team.add(k);
  let fallback: BoardCard | null = null;
  for (const c of boardCards(p)) {
    if (cardBlocked(data, p, c)) continue;
    const left = Object.keys(remainingOf(cardWork(p, c))) as Skill[];
    if (!left.length) continue;
    if (left.some((k) => mine.includes(k)) || !left.some((k) => team.has(k))) return cardTask(p.id, c);
    fallback ??= c;
  }
  if (fallback) return cardTask(p.id, fallback);
  if (p.stage === 'live' && p.bugs >= 0.5 && person.skills.dev >= 3) return { kind: 'bugs', productId };
  return null;
}

// ——— cards: value, work, labels ———

/** value 0..10 a card adds for each segment (an improvement adds a share of the feature's value) */
export function cardValue(data: GameData, p: Product, c: Pick<BoardCard, 'kind' | 'featureId' | 'level' | 'rework'>): Record<Id, number> {
  const def = c.featureId ? featureDef(data, p, c.featureId) : undefined;
  if (!def || c.rework) return {};
  const k = c.kind === 'improve' ? (LEVEL_VALUE[c.level ?? 2] ?? 0) - (LEVEL_VALUE[(c.level ?? 2) - 1] ?? 0) : c.kind === 'feature' ? 1 : 0;
  const out: Record<Id, number> = {};
  for (const [seg, v] of Object.entries(def.value)) out[seg] = Math.round(v * k * 10) / 10;
  return out;
}

export function improveWork(def: FeatureDef, level: number): Partial<SkillMap> {
  const share = IMPROVE_WORK[level] ?? 0.5;
  const out: Partial<SkillMap> = {};
  for (const k of SKILLS) if (def.work[k]) out[k] = Math.round((def.work[k] ?? 0) * share);
  return out;
}

/** short French name of a card: « Photos dans les annonces », « Galerie de photos (niveau 2) », « Refaire « Recherche
 *  avancée » », « Corriger 12 bugs ». The level names follow the era of the card (its day). */
export function cardTitle(
  data: GameData,
  p: Product,
  c: Pick<BoardCard, 'kind' | 'featureId' | 'level' | 'amount'> & { rework?: boolean; addedDay?: number; day?: number },
): string {
  const def = c.featureId ? featureDef(data, p, c.featureId) : undefined;
  const name = def?.name ?? c.featureId ?? '';
  const year = yearOf(c.addedDay ?? c.day ?? p.launchDay ?? p.createdDay);
  switch (c.kind) {
    case 'feature':
      return name;
    case 'improve':
      if (c.rework) return `Refaire « ${def ? levelName(def, c.level ?? 1, year) : name} »`;
      return `${def ? levelName(def, c.level ?? 2, year) : name} (niveau ${c.level ?? 2})`;
    case 'bugs':
      return c.amount ? `Corriger ${formatNumber(c.amount)} bug${c.amount > 1 ? 's' : ''}` : 'Corriger les bugs';
    case 'debt':
      return c.amount ? `Refonte (dette ${formatNumber(c.amount)})` : 'Refonte du code';
    case 'perf':
      return `Performances, niveau ${c.level ?? 1}`;
    case 'design':
      return `Refonte visuelle, niveau ${c.level ?? 1}`;
  }
}

const sameWork = (a: Pick<BoardCard, 'kind' | 'featureId' | 'level'> & { rework?: boolean }, b: Pick<BoardCard, 'kind' | 'featureId' | 'level'> & { rework?: boolean }) =>
  a.kind === b.kind && (a.featureId ?? null) === (b.featureId ?? null) && !!a.rework === !!b.rework && (a.kind !== 'improve' || (a.level ?? 2) === (b.level ?? 2));

/** null when a card of this kind can go to « À faire » now, else the reason in French */
export function cardRefusal(s: GameState, data: GameData, p: Product, kind: CardKind, featureId?: Id): string | null {
  const cards = boardCards(p);
  if (cards.length >= MAX_CARDS) return `La colonne « À faire » est pleine (${MAX_CARDS} cartes) : termine ou retire des cartes d’abord.`;
  const type = typeOf(data, p);
  if (!type) return 'Ce type de produit n’existe plus.';
  switch (kind) {
    case 'feature': {
      const def = featureId ? featureDef(data, p, featureId) : undefined;
      if (!def) return 'Cette fonctionnalité n’existe pas pour ce type de produit.';
      if (p.features.some((f) => f.id === def.id)) return `« ${def.name} » est déjà prévue dans ${p.name}.`;
      return featureBlock(type, def, p.features.map((f) => f.id), yearOf(s.clock.day));
    }
    case 'improve': {
      const f = p.features.find((x) => x.id === featureId);
      const def = featureId ? featureDef(data, p, featureId) : undefined;
      if (!f || !def) return 'Cette fonctionnalité n’est pas dans le produit.';
      if (f.status !== 'live') return `« ${def.name} » doit d’abord être en ligne pour être améliorée.`;
      if (featureLevel(f) >= MAX_LEVEL) return `« ${def.name} » est déjà au niveau ${MAX_LEVEL}, le plus haut.`;
      if (cards.some((c) => c.kind === 'improve' && c.featureId === f.id)) return `Une amélioration ou une refonte de « ${def.name} » est déjà prévue.`;
      return null;
    }
    case 'bugs':
      if (p.bugs < 1) return `${p.name} n’a pas de bug connu à corriger.`;
      if (cards.some((c) => c.kind === 'bugs')) return 'Une correction de bugs est déjà prévue.';
      return null;
    case 'debt':
      if (p.debt < 1) return `${p.name} n’a pas de dette technique à rembourser.`;
      if (cards.some((c) => c.kind === 'debt')) return 'Une refonte est déjà prévue.';
      return null;
    case 'perf':
      if ((p.perf ?? 0) >= MAX_PERF) return `Les performances de ${p.name} sont déjà au plus haut.`;
      if (cards.some((c) => c.kind === 'perf')) return 'Un travail de performance est déjà prévu.';
      return null;
    case 'design':
      if ((p.redesign ?? 0) >= MAX_REDESIGN) return `${p.name} a déjà eu toutes ses refontes visuelles.`;
      if (cards.some((c) => c.kind === 'design')) return 'Une refonte visuelle est déjà prévue.';
      return null;
  }
}

/** null when a live feature can be rebuilt now (a card « Refaire »), else the reason in French */
export function reworkRefusal(data: GameData, p: Product, featureId: Id): string | null {
  const cards = boardCards(p);
  const f = p.features.find((x) => x.id === featureId);
  const def = featureDef(data, p, featureId);
  if (!f || !def) return 'Cette fonctionnalité n’est pas dans le produit.';
  if (f.status !== 'live') return `« ${def.name} » doit d’abord être en ligne pour être refaite.`;
  if (cards.some((c) => c.kind === 'improve' && c.featureId === f.id)) return `Une amélioration ou une refonte de « ${def.name} » est déjà prévue.`;
  if (cards.length >= MAX_CARDS) return `La colonne « À faire » est pleine (${MAX_CARDS} cartes) : termine ou retire des cartes d’abord.`;
  return null;
}

/** puts a card at the end of the list; checks with cardRefusal first. Restores the work of an idea that had been started.
 *  rework: an `improve` card that rebuilds the feature at its level (living features). */
export function addCard(
  s: GameState,
  ctx: Ctx,
  p: Product,
  kind: CardKind,
  opts: { featureId?: Id; mode?: 'careful' | 'fast'; by: BoardCard['by']; from?: BoardIdea; rework?: boolean },
): BoardCard | string {
  const refusal = opts.rework && kind === 'improve' ? reworkRefusal(ctx.data, p, opts.featureId ?? '') : cardRefusal(s, ctx.data, p, kind, opts.featureId);
  if (refusal) return refusal;
  const b = ensureBoard(p);
  const mode = opts.mode === 'fast' ? 'fast' : 'careful';
  const day = s.clock.day;
  const from = opts.from;
  const extra = from ? { demand: from.demand || undefined, source: from.source, ...(from.race ? { race: { ...from.race } } : {}) } : {};
  let card: BoardCard;
  switch (kind) {
    case 'feature': {
      const def = featureDef(ctx.data, p, opts.featureId!)!;
      const f: FeatureState = { id: def.id, status: 'planned', mode, total: { ...def.work }, done: {} };
      if (from?.done && Object.keys(from.done).length) {
        f.done = { ...from.done };
        f.status = 'building';
      }
      p.features.push(f);
      card = { ...featureCard(def.id, opts.by, day), ...extra };
      break;
    }
    case 'improve': {
      const f = p.features.find((x) => x.id === opts.featureId)!;
      const def = featureDef(ctx.data, p, f.id)!;
      if (opts.rework) {
        card = { id: ctx.id('c'), kind, featureId: f.id, level: featureLevel(f), mode: 'careful', total: reworkWork(def), done: {}, by: opts.by, addedDay: day, rework: true, ...extra };
        break;
      }
      const level = featureLevel(f) + 1;
      const keep = from?.kind === 'improve' && from.level === level ? from.done : undefined;
      card = { id: ctx.id('c'), kind, featureId: f.id, level, mode, total: improveWork(def, level), done: { ...(keep ?? {}) }, by: opts.by, addedDay: day, ...extra };
      break;
    }
    case 'bugs': {
      const amount = Math.max(1, Math.round(p.bugs));
      card = { id: ctx.id('c'), kind, amount, total: { dev: amount * POINTS_PER_BUG }, done: {}, by: opts.by, addedDay: day, ...extra };
      break;
    }
    case 'debt': {
      const amount = Math.max(1, Math.round(p.debt));
      card = { id: ctx.id('c'), kind, amount, total: { dev: Math.round(amount / DEBT_PER_POINT) }, done: {}, by: opts.by, addedDay: day, ...extra };
      break;
    }
    case 'perf': {
      const level = (p.perf ?? 0) + 1;
      const keep = from?.kind === 'perf' && from.level === level ? from.done : undefined;
      card = { id: ctx.id('c'), kind, level, mode, total: { dev: PERF_WORK[level] }, done: { ...(keep ?? {}) }, by: opts.by, addedDay: day, ...extra };
      break;
    }
    case 'design': {
      const level = (p.redesign ?? 0) + 1;
      const keep = from?.kind === 'design' && from.level === level ? from.done : undefined;
      card = { id: ctx.id('c'), kind, level, total: { design: REDESIGN_WORK[level] }, done: { ...(keep ?? {}) }, by: opts.by, addedDay: day, ...extra };
      break;
    }
  }
  b.cards = boardCards(p).filter((c) => !(c.kind === 'feature' && c.featureId === card.featureId && kind === 'feature'));
  b.cards.push(card);
  // the idea it answers leaves the ideas column
  b.ideas = b.ideas.filter((i) => i !== from && !sameWork(i, card));
  return card;
}

/** a card that can't be removed (a feature others depend on), or null */
function removalBlock(data: GameData, p: Product, c: BoardCard): string | null {
  if (c.kind !== 'feature') return null;
  const name = featureDef(data, p, c.featureId!)?.name ?? c.featureId;
  const dependent = p.features.find((x) => x.status !== 'live' && featureDef(data, p, x.id)?.requires?.includes(c.featureId!));
  if (dependent) return `« ${featureDef(data, p, dependent.id)?.name ?? dependent.id} » a besoin de « ${name} » : sors-la d’abord.`;
  return null;
}

/** takes a card off the list (a new feature leaves the product's plan); returns its work done */
function takeCard(p: Product, c: BoardCard): Partial<SkillMap> {
  const b = ensureBoard(p);
  const done = { ...cardWork(p, c).done };
  if (c.kind === 'feature') p.features = p.features.filter((f) => f.id !== c.featureId);
  b.cards = b.cards.filter((x) => x.id !== c.id);
  return done;
}

/** adds an idea, or adds its demand to the same idea (or card) already there */
export function addIdea(p: Product, idea: BoardIdea): boolean {
  const b = ensureBoard(p);
  const card = b.cards.find((c) => sameWork(c, idea));
  if (card) {
    if (idea.demand) card.demand = (card.demand ?? 0) + idea.demand;
    return false;
  }
  const same = b.ideas.find((i) => sameWork(i, idea));
  if (same) {
    same.demand += idea.demand;
    same.day = idea.day;
    if (idea.source === 'users' && same.source !== 'users') {
      same.source = 'users';
      same.segment = idea.segment;
    }
    return false;
  }
  b.ideas.push(idea);
  if (b.ideas.length > MAX_IDEAS) {
    // the least asked (then the oldest) goes
    const drop = b.ideas.filter((i) => i !== idea).sort((a, z) => a.demand - z.demand || a.day - z.day)[0];
    b.ideas = b.ideas.filter((i) => i !== drop);
  }
  return true;
}

/** ideas that no longer make sense: feature already planned, level reached, nothing left to fix */
export function ideaStale(p: Product, i: BoardIdea): boolean {
  switch (i.kind) {
    case 'feature':
      // an invented idea whose record is gone is stale too
      return p.features.some((f) => f.id === i.featureId) || (!!i.featureId && /^x\d+$/.test(i.featureId) && !p.inventions?.some((x) => x.id === i.featureId));
    case 'improve': {
      const f = p.features.find((x) => x.id === i.featureId);
      return !f || f.status !== 'live' || featureLevel(f) >= (i.level ?? 2) || (i.level ?? 2) > MAX_LEVEL;
    }
    case 'bugs':
      return p.bugs < 1;
    case 'debt':
      return p.debt < 1;
    case 'perf':
      return (p.perf ?? 0) >= MAX_PERF;
    case 'design':
      return (p.redesign ?? 0) >= MAX_REDESIGN;
  }
}

// ——— commands ———

type BoardCommand = Extract<
  ProductCommand,
  { type: 'product/planCard' | 'product/promoteIdea' | 'product/dismissIdea' | 'product/moveCard' | 'product/removeCard' | 'product/setCardMode' | 'product/setManager' | 'product/setAutopilot' }
>;

export function isBoardCommand(cmd: ProductCommand): cmd is BoardCommand {
  return ['product/planCard', 'product/promoteIdea', 'product/dismissIdea', 'product/moveCard', 'product/removeCard', 'product/setCardMode', 'product/setManager', 'product/setAutopilot'].includes(cmd.type);
}

/** pace of a card in the journal */

export function handleBoardCommand(s: GameState, ctx: Ctx, p: Product, cmd: BoardCommand, pilot: (p: Product) => void): CommandResult {
  const data = ctx.data;
  const b = ensureBoard(p);
  // cards the player adds stay where they put them, even on autopilot
  const pinned = 'player';
  switch (cmd.type) {
    case 'product/planCard': {
      if (cmd.mode !== undefined && cmd.mode !== 'careful' && cmd.mode !== 'fast') return fail('Choisis une cadence : normale ou au plus vite.');
      const r = addCard(s, ctx, p, cmd.kind, { featureId: cmd.featureId, mode: cmd.mode, by: pinned });
      if (typeof r === 'string') return fail(r);
      ctx.log(`${p.name} : « ${cardTitle(data, p, r)} » ajoutée au tableau`, 'product');
      return ok(r.id);
    }

    case 'product/promoteIdea': {
      const idea = b.ideas.find((i) => i.id === cmd.ideaId);
      if (!idea) return fail('Cette idée n’est plus sur le tableau.');
      if (ideaStale(p, idea)) {
        b.ideas = b.ideas.filter((i) => i !== idea);
        return fail('Cette idée n’a plus lieu d’être : elle est retirée du tableau.');
      }
      const level = idea.kind === 'improve' ? featureLevel(p.features.find((f) => f.id === idea.featureId)!) + 1 : undefined;
      if (idea.kind === 'improve' && level !== idea.level) idea.level = level;
      const r = addCard(s, ctx, p, idea.kind, { featureId: idea.featureId, mode: cmd.mode ?? idea.mode, by: pinned, from: idea });
      if (typeof r === 'string') return fail(r);
      return ok(r.id);
    }

    case 'product/dismissIdea': {
      if (!b.ideas.some((i) => i.id === cmd.ideaId)) return fail('Cette idée n’est plus sur le tableau.');
      b.ideas = b.ideas.filter((i) => i.id !== cmd.ideaId);
      return ok(cmd.ideaId);
    }

    case 'product/moveCard': {
      const i = b.cards.findIndex((c) => c.id === cmd.cardId);
      if (i < 0) return fail('Cette carte n’est plus sur le tableau.');
      const c = b.cards[i];
      if (cmd.to === 'ideas') {
        const block = removalBlock(data, p, c);
        if (block) return fail(block);
        // a rebuild is not an idea of the users: it simply leaves the list
        if (c.rework) {
          takeCard(p, c);
          return ok(c.id);
        }
        const mode = cardMode(p, c) ?? undefined;
        const done = takeCard(p, c);
        const kept = c.kind === 'feature' || c.kind === 'improve' || c.kind === 'perf' ? done : undefined;
        addIdea(p, { id: ctx.id('i'), kind: c.kind, featureId: c.featureId, level: c.level, source: c.source ?? 'player', demand: c.demand ?? 0, day: s.clock.day, done: kept, mode, ...(c.race ? { race: c.race, competitor: c.race.rival } : {}) });
        return ok(c.id);
      }
      const to = cmd.to === 'up' ? i - 1 : cmd.to === 'down' ? i + 1 : 0;
      if (to < 0 || to >= b.cards.length) return fail(cmd.to === 'down' ? 'Cette carte est déjà la dernière.' : 'Cette carte est déjà en tête.');
      b.cards.splice(i, 1);
      b.cards.splice(to, 0, c);
      // on autopilot, a card the player moves stays where they put it
      if (b.auto) c.by = 'player';
      return ok(c.id);
    }

    case 'product/removeCard': {
      const c = b.cards.find((x) => x.id === cmd.cardId);
      if (!c) return fail('Cette carte n’est plus sur le tableau.');
      const block = removalBlock(data, p, c);
      if (block) return fail(block);
      takeCard(p, c);
      ctx.log(`${p.name} : « ${cardTitle(data, p, c)} » retirée du tableau`, 'product');
      return ok(c.id);
    }

    case 'product/setCardMode': {
      const c = b.cards.find((x) => x.id === cmd.cardId);
      if (!c) return fail('Cette carte n’est plus sur le tableau.');
      if (cmd.mode !== 'careful' && cmd.mode !== 'fast') return fail('Choisis une cadence : normale ou au plus vite.');
      if (c.kind === 'bugs' || c.kind === 'debt' || c.kind === 'design') return fail('Une correction, une refonte ou un travail de design se fait toujours au rythme normal.');
      if (c.kind === 'feature') {
        const f = p.features.find((x) => x.id === c.featureId);
        if (f) f.mode = cmd.mode;
      } else c.mode = cmd.mode;
      if (b.auto) c.by = 'player';
      ctx.log(`${p.name} : « ${cardTitle(data, p, c)} » passe ${cmd.mode === 'fast' ? 'au plus vite' : 'au rythme normal'}`, 'product');
      return ok(c.id);
    }

    case 'product/setManager': {
      if (cmd.personId === null) {
        if (!b.managerId) return ok(p.id);
        b.managerId = null;
        b.auto = false;
        ctx.log(`${p.name} : tu reprends le tableau en main`, 'product');
        return ok(p.id);
      }
      const person = s.people.find((x) => x.id === cmd.personId);
      if (!person) return fail('Personne introuvable.');
      if (person.role !== 'product') return fail(`${firstName(person)} n’est pas chef de produit.`);
      if (b.managerId === person.id) return ok(p.id);
      const led = s.products.filter((x) => x.id !== p.id && x.stage !== 'closed' && x.board?.managerId === person.id).length;
      const max = MANAGER_PRODUCTS[person.seniority];
      if (led >= max)
        return fail(`${firstName(person)} pilote déjà ${led} produit${led > 1 ? 's' : ''} : c’est le maximum pour un chef de produit ${person.seniority === 'junior' ? 'junior' : person.seniority === 'senior' ? 'senior' : 'confirmé'}.`);
      b.managerId = person.id;
      ctx.log(`${person.name} prend la tête du tableau de ${p.name}`, 'product');
      return ok(p.id);
    }

    case 'product/setAutopilot': {
      if (cmd.heading !== undefined && !['growth', 'revenue', 'quality', 'debt'].includes(cmd.heading)) return fail('Ce cap n’existe pas.');
      if (!cmd.on) {
        if (b.auto) ctx.log(`${p.name} : tu reprends la main sur le tableau`, 'product');
        b.auto = false;
        if (cmd.heading) b.heading = cmd.heading;
        return ok(p.id);
      }
      const pm = pilotOf(s, p);
      if (!pm) return fail('Il faut un chef de produit à la tête du tableau, ou un responsable produit dans l’organigramme, pour le pilotage automatique.');
      const was = b.auto;
      const heading = cmd.heading ?? b.heading;
      const changed = heading !== b.heading;
      b.heading = heading;
      b.auto = true;
      if (!was) {
        // the product manager takes over the list as it is
        for (const c of b.cards) c.by = 'pm';
        ctx.log(`${p.name} : pilotage automatique confié à ${pm.name} (cap : ${HEADING_NAME[heading]})`, 'product');
      } else if (changed) ctx.log(`${p.name} : nouveau cap pour ${pm.name}, ${HEADING_NAME[heading]}`, 'product');
      if (changed && b.marks) delete b.marks.seed;
      if (!was || changed) pilot(p);
      return ok(p.id);
    }
  }
}

export const HEADING_NAME = { growth: 'croissance des utilisateurs', revenue: 'revenus', quality: 'qualité', debt: 'dette technique' } as const;

function firstName(p: { name: string }): string {
  return p.name.split(' ')[0];
}

/** the product manager leading the board, if they are still in the company */
export function managerOf(s: GameState, p: Product): Person | undefined {
  const id = p.board?.managerId;
  if (!id) return undefined;
  const person = s.people.find((x) => x.id === id);
  return person && person.role === 'product' ? person : undefined;
}

/** who pilots a board: its own product manager, else the head of product (organisation, team/heads.ts) for the
 *  products they have room for (the most used first) */
export function pilotOf(s: GameState, p: Product): Person | undefined {
  return managerOf(s, p) ?? productHeadFor(s, p);
}

/** products the head of product can pilot besides their own work: their capacity as a product manager, one more for
 *  a real product manager */
export function headCapacity(head: Person): number {
  return MANAGER_PRODUCTS[head.seniority] + (head.role === 'product' ? 1 : 0);
}

/** the head of product, when they pilot this product (no product manager of its own, within their capacity) */
export function productHeadFor(s: GameState, p: Product): Person | undefined {
  const id = s.org?.heads.product;
  const head = id ? s.people.find((x) => x.id === id) : undefined;
  if (!head || p.stage === 'closed' || managerOf(s, p)) return undefined;
  const mine = s.products.filter((x) => x.stage !== 'closed' && !managerOf(s, x)).sort((a, b) => b.users - a.users || a.createdDay - b.createdDay);
  return mine.slice(0, headCapacity(head)).includes(p) ? head : undefined;
}

/** true when the product manager works on the boards today (in the office, on the « pm » task); a head of product
 *  pilots on top of their own work (in the office, not resting) */
export function managerOnDuty(s: GameState, person: Person): boolean {
  if (person.hiredDay > s.clock.day) return false;
  if (person.task?.kind === 'pm') return true;
  return s.org?.heads.product === person.id && person.task?.kind !== 'rest';
}

// ——— finished cards ———

/** applies what a finished card brings and takes it off the board */
export function finishCard(s: GameState, ctx: Ctx, p: Product, c: BoardCard): void {
  const b = ensureBoard(p);
  if (!b.cards.some((x) => x.id === c.id)) return;
  b.cards = b.cards.filter((x) => x.id !== c.id);
  b.done.unshift({ kind: c.kind, featureId: c.featureId, level: c.level, amount: c.amount, day: s.clock.day, ...(c.rework ? { rework: true } : {}) });
  if (b.done.length > MAX_DONE) b.done.length = MAX_DONE;
  const target = { tab: 'produits' as const, id: `${p.id}:board` };
  switch (c.kind) {
    case 'improve': {
      if (c.rework) {
        reworkDone(s, ctx, p, c.featureId!);
        break;
      }
      const f = p.features.find((x) => x.id === c.featureId);
      if (f) f.level = Math.max(featureLevel(f), c.level ?? 2);
      const def = featureDef(ctx.data, p, c.featureId!);
      const name = def?.name ?? c.featureId;
      const named = def ? levelName(def, c.level ?? 2, yearOf(s.clock.day)) : name;
      ctx.notify(`${p.name} : « ${name} » passe au niveau ${c.level} : ${named}.`, 'product', { tab: 'produits', id: `${p.id}:feature:${c.featureId}` }, { key: `shipped:${p.id}`, every: 14, many: (n) => `${n} nouveautés en ligne sur ${p.name}, dont « ${name} » au niveau ${c.level}.` });
      ctx.log(`${p.name} : « ${name} » améliorée (niveau ${c.level})`, 'product');
      break;
    }
    case 'perf':
      p.perf = Math.max(p.perf ?? 0, c.level ?? 1);
      ctx.notify(`${p.name} est plus rapide : chaque serveur tient ${Math.round(PERF_CAPACITY * 100 * (p.perf ?? 0))} % d’utilisateurs de plus.`, 'product', target, { fact: 'perf' });
      ctx.log(`${p.name} : performances améliorées (niveau ${p.perf})`, 'product');
      break;
    case 'bugs':
      ctx.log(`${p.name} : correction de bugs terminée`, 'product');
      break;
    case 'debt':
      ctx.log(`${p.name} : refonte terminée`, 'product');
      ctx.notify(`La refonte de ${p.name} est terminée : dette ${Math.round(p.debt)} sur 100.`, 'product', target, { fact: 'debt' });
      break;
    case 'design':
      p.redesign = Math.max(p.redesign ?? 0, c.level ?? 1);
      ctx.notify(`${p.name} a un nouveau visage : refonte visuelle niveau ${p.redesign}, ${Math.round(REDESIGN_CONVERSION * 100 * p.redesign)} % de nouveaux utilisateurs en plus.`, 'product', target);
      ctx.log(`${p.name} : refonte visuelle terminée (niveau ${p.redesign})`, 'product');
      break;
  }
}

// ——— ideas from the users ———

/** chance a live product gets an idea on a day: grows slowly with its users (about one a week at a few thousand) */
export function ideaChance(users: number): number {
  return clamp(0.07 + 0.035 * Math.log10(1 + users / 100), 0.07, 0.3);
}

function pickWeighted<T>(ctx: Ctx, items: { item: T; w: number }[]): T | null {
  const total = items.reduce((a, x) => a + Math.max(0, x.w), 0);
  if (total <= 0) return null;
  let r = ctx.rng.next() * total;
  for (const x of items) {
    r -= Math.max(0, x.w);
    if (r <= 0) return x.item;
  }
  return items[items.length - 1].item;
}

/** an idea of the day for a live product, or null */
export function drawIdea(s: GameState, ctx: Ctx, p: Product, type: ProductTypeDef): BoardIdea | null {
  const year = yearOf(s.clock.day);
  const day = s.clock.day;
  const rivals = s.competitors.filter((c) => c.alive && c.typeId === p.typeId);
  const missing = type.features.filter((d) => !p.features.some((f) => f.id === d.id) && featureOpen(d, year));
  const kind = pickWeighted<'users' | 'competitor' | 'reports' | 'perf' | 'debt'>(ctx, [
    { item: 'users', w: 0.55 },
    { item: 'competitor', w: rivals.length && missing.length ? 0.15 : 0 },
    { item: 'reports', w: p.bugs >= 6 ? 0.25 : 0 },
    { item: 'perf', w: p.load >= 0.7 && (p.perf ?? 0) < MAX_PERF ? 0.2 : 0 },
    { item: 'debt', w: p.debt >= 30 ? 0.1 : 0 },
  ]);
  switch (kind) {
    case 'users': {
      const seg = pickWeighted(ctx, type.segments.map((x) => ({ item: x, w: x.share })));
      if (!seg) return null;
      const options: { item: { kind: CardKind; def: FeatureDef; level?: number }; w: number }[] = [];
      for (const d of missing) if ((d.value[seg.id] ?? 0) >= 4) options.push({ item: { kind: 'feature', def: d }, w: d.value[seg.id] ?? 0 });
      for (const f of p.features) {
        const d = featureDef(ctx.data, p, f.id);
        if (!d || f.status !== 'live' || featureLevel(f) >= MAX_LEVEL || (d.value[seg.id] ?? 0) < 5) continue;
        options.push({ item: { kind: 'improve', def: d, level: featureLevel(f) + 1 }, w: (d.value[seg.id] ?? 0) * 0.5 });
      }
      const pick = pickWeighted(ctx, options);
      if (!pick) return null;
      const v = pick.def.value[seg.id] ?? 0;
      const demand = Math.max(2, Math.round(p.users * seg.share * (v / 10) * ctx.rng.range(0.003, 0.01)));
      return { id: ctx.id('i'), kind: pick.kind, featureId: pick.def.id, level: pick.level, source: 'users', segment: seg.id, demand, day };
    }
    case 'competitor': {
      const rival = ctx.rng.pick(rivals);
      const def = pickWeighted(ctx, missing.map((d) => ({ item: d, w: Object.values(d.value).reduce((a, v) => a + v, 0) })));
      if (!def) return null;
      // a race (pace.ts): the competitor ships its version on a day; whoever ships first wins users from the other
      return { id: ctx.id('i'), kind: 'feature', featureId: def.id, source: 'competitor', competitor: rival.name, demand: 0, day, race: { rival: rival.name, day: day + ctx.rng.int(RACE_DAYS[0], RACE_DAYS[1]) } };
    }
    case 'reports':
      return { id: ctx.id('i'), kind: 'bugs', source: 'reports', demand: Math.max(2, Math.round(p.bugs * ctx.rng.range(1, 3) * (1 + p.users / 5000))), day };
    case 'perf':
      return { id: ctx.id('i'), kind: 'perf', level: (p.perf ?? 0) + 1, source: 'team', demand: 0, day };
    case 'debt':
      return { id: ctx.id('i'), kind: 'debt', source: 'team', demand: 0, day };
  }
  return null;
}

/** the board's day: stale ideas leave, a live product may get an idea, a grouped notice at most once a week,
 *  the product manager's journal entry once a week (Friday) */
export function boardDay(s: GameState, ctx: Ctx, p: Product, pilot: (p: Product) => void): void {
  if (p.stage === 'closed') return;
  const b = ensureBoard(p);
  const marks = (b.marks ??= {});
  b.ideas = b.ideas.filter((i) => !ideaStale(p, i));

  if (b.managerId && !managerOf(s, p)) {
    b.managerId = null;
    if (b.auto && !pilotOf(s, p)) ctx.notify(`${p.name} n’a plus de chef de produit : le tableau repasse en manuel.`, 'product', { tab: 'produits', id: `${p.id}:board` }, { level: 'act' });
  }
  if (b.auto && !pilotOf(s, p)) b.auto = false;

  const type = typeOf(ctx.data, p);
  if (p.stage === 'live' && type && ctx.rng.chance(ideaChance(p.users))) {
    const idea = drawIdea(s, ctx, p, type);
    if (idea && addIdea(p, idea)) marks.newIdeas = (marks.newIdeas ?? 0) + 1;
  }

  if (b.auto) {
    const pm = pilotOf(s, p);
    if (pm && managerOnDuty(s, pm) && weekday(s.clock.day) >= 1 && weekday(s.clock.day) <= 5) pilot(p);
    marks.newIdeas = 0;
  } else if ((marks.newIdeas ?? 0) > 0 && (marks.ideaNotice === undefined || s.clock.day - marks.ideaNotice >= IDEA_NOTICE_DAYS)) {
    const n = marks.newIdeas ?? 0;
    marks.ideaNotice = s.clock.day;
    marks.newIdeas = 0;
    ctx.notify(n > 1 ? `${n} nouvelles idées pour ${p.name} sur son tableau` : `Une nouvelle idée pour ${p.name} sur son tableau`, 'product', { tab: 'produits', id: `${p.id}:board` }, { fact: 'ideas' });
  }

  if (b.pending?.length && weekday(s.clock.day) === 5) {
    const pm = pilotOf(s, p);
    const list = b.pending;
    const shown = list.slice(0, 3).join(', ');
    const more = list.length > 3 ? ` et ${list.length - 3} autre${list.length - 3 > 1 ? 's' : ''} décision${list.length - 3 > 1 ? 's' : ''}` : '';
    ctx.log(`${pm ? firstName(pm) : 'Le chef de produit'}, tableau de ${p.name} : ${shown}${more}`, 'product');
    b.pending = [];
  }
}

/** someone on the board found nothing to do: a notice to act on at most once a month (none on autopilot, the manager
 *  fills it); the « À faire » list shows the empty board as long as it lasts (systems/messages) */
export function boardIdle(s: GameState, ctx: Ctx, productId: Id): void {
  const p = s.products.find((x) => x.id === productId);
  if (!p || p.stage === 'closed') return;
  const b = ensureBoard(p);
  if (b.auto) return;
  const marks = (b.marks ??= {});
  if (marks.idle !== undefined && s.clock.day - marks.idle < 30) return;
  marks.idle = s.clock.day;
  ctx.notify(`Plus rien à faire sur le tableau de ${p.name} : ajoute des cartes dans « À faire ».`, 'product', { tab: 'produits', id: `${p.id}:board` }, { level: 'act', key: `board:${p.id}` });
}
