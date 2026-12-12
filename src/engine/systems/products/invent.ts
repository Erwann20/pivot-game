// Invented features: the player's « Inventer une fonctionnalité », the ideas the team makes up, the product manager
// who invents when nothing is left to build, and the outcome (raté, correct, succès) revealed when the users see it.
// An invention is a feature like the others once created: a FeatureState, a card, work, a value on the market.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type { Ambition, GameData, GameState, Heading, Id, InventedFeature, InventionAngle, Person, Product, Skill } from '../../core/types';
import { FOUNDER_ID, formatNumber, yearOf } from '../../core/util';
import { CATEGORY_WORDS, DEFAULT_WORDS, NAME_TEMPLATES, TYPE_WORDS, type NameWords } from '../../data/invention-names';
import { addCard, addIdea, boardCards, ensureBoard, managerOf, MAX_CARDS } from './board';
import { typeOf } from './rules';
import {
  AMBITION_POWER,
  AMBITIONS,
  ANGLES,
  craftOf,
  innovationDef,
  inventionOf,
  inventionWork,
  nextReturn,
  outcomeOdds,
  outcomeOf,
  UNIT,
  type Odds,
} from './invent-rules';

export const ANGLE_NAME: Record<InventionAngle, string> = {
  attract: 'Attirer de nouveaux utilisateurs',
  retain: 'Garder les utilisateurs',
  monetize: 'Faire payer davantage',
  segment: 'Toucher un nouveau public',
  reliability: 'Fiabilité et performance',
};
export const AMBITION_NAME: Record<Ambition, string> = { small: 'Petite', medium: 'Moyenne', large: 'Grande' };
/** invented ideas waiting in « Idées » at most, per product */
const MAX_INVENTED_IDEAS = 2;
/** days between two inventions of a product manager on autopilot */
const PM_INVENT_DAYS = 20;
/** a team doesn't bother inventing for an angle that would bring less than this share of a first invention */
const MIN_RETURN = 0.25;
const MAX_NAME = 60;

// ——— names ———

function wordsOf(data: GameData, p: Pick<Product, 'typeId'>): NameWords {
  const type = data.productTypes.find((t) => t.id === p.typeId);
  return TYPE_WORDS[p.typeId] ?? (type?.category ? CATEGORY_WORDS[type.category] : undefined) ?? DEFAULT_WORDS;
}

/** names that make sense for this angle and year, filled with the product's words */
export function nameChoices(data: GameData, p: Pick<Product, 'typeId'>, angle: InventionAngle, year: number): string[] {
  const w = wordsOf(data, p);
  return NAME_TEMPLATES[angle].filter((t) => (t.from ?? 0) <= year && (t.to ?? Infinity) > year).map((t) => t.t.replace('{items}', w.items).replace('{members}', w.members));
}

/** a name for an invention: the n-th choice (from a number drawn by the caller), skipping names already taken */
export function suggestName(data: GameData, p: Product, angle: InventionAngle, year: number, n: number): string {
  const taken = new Set([...(p.inventions ?? []).map((x) => x.name.toLowerCase()), ...(typeOf(data, p)?.features.map((f) => f.name.toLowerCase()) ?? [])]);
  const list = nameChoices(data, p, angle, year);
  const free = list.filter((x) => !taken.has(x.toLowerCase()));
  const pool = free.length ? free : list;
  const name = pool[((Math.floor(n) % pool.length) + pool.length) % pool.length];
  if (free.length) return name;
  // everything taken: number it (« Offre premium 2 »)
  let k = 2;
  while (taken.has(`${name} ${k}`.toLowerCase())) k++;
  return `${name} ${k}`;
}

// ——— odds ———

/** who leads the board: the product manager, else the founder */
export function leadOf(s: GameState, p: Product): Person | undefined {
  return managerOf(s, p) ?? s.people.find((x) => x.id === FOUNDER_ID) ?? s.people.find((x) => x.founder);
}

/** odds of an invention with the craft known so far (or the skills of the board's team when nobody worked on it yet) */
export function inventionOdds(s: GameState, data: GameData, p: Product, inv: Pick<InventedFeature, 'ambition' | 'angle' | 'segments' | 'craft' | 'demand'>, fast = false): Odds {
  const lead = leadOf(s, p);
  const craft = inv.craft && inv.craft.pts > 0 ? craftOf(inv as InventedFeature) : teamCraft(s, p, inv.angle === 'reliability' ? ['dev'] : ['dev', 'design']);
  return outcomeOdds({ craft, management: lead?.skills.management ?? 3, reputation: s.founder.reputation, ambition: inv.ambition, fast, demand: inventionDemand(data, p, inv) });
}

/** average skill the people on the board would bring to dev and design work (the founder alone when nobody) */
export function teamCraft(s: GameState, p: Product, skills: Skill[] = ['dev', 'design']): number {
  const team = s.people.filter((x) => x.task?.kind === 'board' && x.task.productId === p.id && x.hiredDay <= s.clock.day);
  const people = team.length ? team : s.people.filter((x) => x.founder);
  if (!people.length) return 5;
  // each one works in the skill they are best at among the wanted ones
  const best = people.map((x) => Math.max(...skills.map((k) => x.skills[k])));
  return best.reduce((a, v) => a + v, 0) / best.length;
}

/** users ask for it: a card demanded by users, or segments hungry for features */
function inventionDemand(data: GameData, p: Product, inv: Pick<InventedFeature, 'angle' | 'segments' | 'demand'>): boolean {
  if ((inv.demand ?? 0) > 0) return true;
  if (inv.angle !== 'attract' && inv.angle !== 'segment') return false;
  const segs = (typeOf(data, p)?.segments ?? []).filter((x) => !inv.segments.length || inv.segments.includes(x.id));
  return segs.length > 0 && segs.reduce((a, x) => a + x.wants.features, 0) / segs.length >= 0.6;
}

// ——— creating ———

export function createInvention(
  s: GameState,
  ctx: Ctx,
  p: Product,
  o: { name: string; angle: InventionAngle; ambition: Ambition; segments: Id[]; author: string },
): InventedFeature {
  const inv: InventedFeature = {
    id: ctx.id('x'),
    name: o.name,
    angle: o.angle,
    ambition: o.ambition,
    segments: o.segments,
    work: inventionWork(o.angle, o.ambition, Math.max(1, o.segments.length), yearOf(s.clock.day)),
    roll: ctx.rng.next(),
    author: o.author,
    day: s.clock.day,
  };
  (p.inventions ??= []).push(inv);
  return inv;
}

/** removes invention records nothing points to any more (a card withdrawn, an idea dismissed) */
export function cleanupInventions(p: Product): void {
  if (!p.inventions?.length) return;
  const ideas = new Set((p.board?.ideas ?? []).map((i) => i.featureId));
  p.inventions = p.inventions.filter((inv) => p.features.some((f) => f.id === inv.id) || ideas.has(inv.id));
}

type InventCommand = Extract<ProductCommand, { type: 'product/invent' }>;

export function handleInvent(s: GameState, ctx: Ctx, p: Product, cmd: InventCommand): CommandResult {
  const data = ctx.data;
  const type = typeOf(data, p);
  if (!type) return fail('Ce type de produit n’existe plus.');
  const name = (cmd.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return fail('Donne un nom à ta fonctionnalité.');
  if (name.length > MAX_NAME) return fail(`Ce nom est trop long (${MAX_NAME} caractères au plus).`);
  const taken = [...type.features.map((f) => f.name), ...(p.inventions ?? []).filter((x) => p.features.some((f) => f.id === x.id)).map((x) => x.name)];
  if (taken.some((x) => x.toLowerCase() === name.toLowerCase())) return fail(`${p.name} a déjà une fonctionnalité « ${name} » : trouve un autre nom.`);
  if (!ANGLES.includes(cmd.angle)) return fail('Choisis un angle.');
  if (!AMBITIONS.includes(cmd.ambition)) return fail('Choisis une ambition.');
  if (cmd.mode !== undefined && cmd.mode !== 'careful' && cmd.mode !== 'fast') return fail('Choisis une cadence : normale ou au plus vite.');
  const segs = [...new Set(cmd.segments ?? [])];
  if (segs.some((id) => !type.segments.some((x) => x.id === id))) return fail('Un des publics choisis n’existe pas pour ce produit.');
  const targeted = cmd.angle === 'attract' || cmd.angle === 'segment';
  if (targeted && !segs.length) return fail('Choisis au moins un public visé.');
  if (boardCards(p).length >= MAX_CARDS) return fail(`La colonne « À faire » est pleine (${MAX_CARDS} cartes) : termine ou retire des cartes d’abord.`);
  const inv = createInvention(s, ctx, p, { name, angle: cmd.angle, ambition: cmd.ambition, segments: targeted ? segs : [], author: 'player' });
  const r = addCard(s, ctx, p, 'feature', { featureId: inv.id, mode: cmd.mode, by: 'player' });
  if (typeof r === 'string') {
    p.inventions = p.inventions!.filter((x) => x !== inv);
    return fail(r);
  }
  ctx.log(`${p.name} : tu inventes « ${name} » (${ANGLE_NAME[cmd.angle].toLowerCase()})`, 'product');
  return ok(inv.id);
}

// ——— work and outcome ———

/** the craft behind an invention: who worked on it, how much, with what skill */
export function noteCraft(p: Product, featureId: Id, person: Person, skill: Skill, progress: number): void {
  const inv = inventionOf(p, featureId);
  if (!inv || progress <= 0) return;
  const c = (inv.craft ??= { pts: 0, skill: 0 });
  c.pts += progress;
  c.skill += progress * (person.skills[skill] ?? 0);
}

const target = (p: Product) => ({ tab: 'produits' as const, id: `${p.id}:board` });

/** an invented feature is done: its outcome is fixed now (research projects are settled in innovations.ts) and shown
 *  to the users if the product is live. Returns true when it sent its own notice. */
export function inventionLive(s: GameState, ctx: Ctx, p: Product, inv: InventedFeature): boolean {
  inv.liveDay = s.clock.day;
  if (inv.innovationId) {
    inv.outcome = 'hit';
    inv.revealed = p.stage === 'live';
    if (inv.research) return true;
    if (p.stage === 'live') {
      ctx.notify(`« ${inv.name} » est en ligne sur ${p.name}.`, 'product', target(p), { key: `shipped:${p.id}`, every: 14, many: (n) => `${n} nouveautés en ligne sur ${p.name}, dont « ${inv.name} ».` });
      ctx.log(`${p.name} : « ${inv.name} » mise en ligne`, 'product');
      return true;
    }
    return false;
  }
  const card = p.board?.cards.find((c) => c.kind === 'feature' && c.featureId === inv.id);
  if (card?.demand) inv.demand = Math.max(inv.demand ?? 0, card.demand);
  const mode = p.features.find((f) => f.id === inv.id)?.mode;
  inv.outcome = outcomeOf(inv.roll, inventionOdds(s, ctx.data, p, inv, mode === 'fast'));
  if (p.stage !== 'live') return false;
  react(s, ctx, p, [inv]);
  return true;
}

/** the product goes live: the users discover the inventions built before */
export function revealInventions(s: GameState, ctx: Ctx, p: Product): void {
  const hidden = (p.inventions ?? []).filter((inv) => !inv.revealed && inv.outcome && p.features.some((f) => f.id === inv.id && f.status === 'live'));
  if (hidden.length) react(s, ctx, p, hidden);
}

export const OUTCOME_NAME = { hit: 'Succès', fair: 'Correct', flop: 'Raté' } as const;

/** the users react to inventions they discover: a success brings people in, a flop disappoints a few */
function react(s: GameState, ctx: Ctx, p: Product, list: InventedFeature[]): void {
  for (const inv of list) {
    inv.revealed = true;
    if (inv.innovationId) continue;
    const launch = p.launchDay === s.clock.day;
    let text: string;
    if (inv.outcome === 'hit') {
      const extra = launch ? 0 : Math.round(p.users * 0.03 + 20);
      p.users += extra;
      text = `Succès : les utilisateurs adorent « ${inv.name} » sur ${p.name}${extra ? ` (+${formatNumber(extra)} utilisateurs)` : ''}.`;
    } else if (inv.outcome === 'flop') {
      const lost = launch ? 0 : Math.round(p.users * 0.01);
      p.users = Math.max(0, p.users - lost);
      p.bugs += 2;
      text = `« ${inv.name} » tombe à plat sur ${p.name} : les utilisateurs ne s’en servent presque pas.`;
    } else text = `« ${inv.name} » est en ligne sur ${p.name} : un accueil correct, sans plus.`;
    ctx.notify(text, 'product', target(p), { key: `inventions:${p.id}`, many: (n) => `${n} inventions en ligne sur ${p.name} ce mois-ci, la dernière : ${text.charAt(0).toLowerCase()}${text.slice(1)}` });
    ctx.log(`${p.name} : « ${inv.name} » mise en ligne (${OUTCOME_NAME[inv.outcome ?? 'fair'].toLowerCase()})`, 'product');
  }
}

// ——— the team's ideas ———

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

/** angles the product needs now, weighted (a heading of a product manager leans them) */
function angleWeights(data: GameData, p: Product, heading?: Heading): { item: InventionAngle; w: number }[] {
  // a team aims where the returns are best, and leaves exhausted angles alone
  const ret = (a: InventionAngle) => {
    const r = nextReturn(data, p, a, []);
    return r < MIN_RETURN ? 0 : r;
  };
  return angleLean(p, heading).map((x) => ({ item: x.item, w: x.w * ret(x.item) }));
}

function angleLean(p: Product, heading?: Heading): { item: InventionAngle; w: number }[] {
  const lean: Record<Heading, Partial<Record<InventionAngle, number>>> = {
    growth: { attract: 2, segment: 1.6 },
    revenue: { monetize: 2.5, retain: 1.3 },
    quality: { reliability: 2.5, retain: 1.5 },
    debt: { reliability: 2 },
  };
  const k = (a: InventionAngle) => (heading ? lean[heading][a] ?? 0.5 : 1);
  return [
    { item: 'attract', w: 1.2 * k('attract') },
    { item: 'retain', w: (p.users > 2000 ? 1 : 0.5) * k('retain') },
    { item: 'monetize', w: (p.users > 3000 ? 1 : 0.4) * k('monetize') },
    { item: 'segment', w: 0.8 * k('segment') },
    { item: 'reliability', w: (p.load > 0.6 || p.quality < 55 ? 1.2 : 0.3) * k('reliability') },
  ];
}

function draftInvention(s: GameState, ctx: Ctx, p: Product, author: Person | undefined, heading?: Heading): InventedFeature | null {
  const type = typeOf(ctx.data, p);
  if (!type) return null;
  const angle = pickWeighted(ctx, angleWeights(ctx.data, p, heading));
  if (!angle) return null;
  const senior = author?.role === 'product' && author.seniority === 'senior';
  const ambition = pickWeighted<Ambition>(ctx, [
    { item: 'small', w: senior ? 0.2 : 0.5 },
    { item: 'medium', w: 0.4 },
    { item: 'large', w: senior ? 0.4 : 0.1 },
  ])!;
  const targeted = angle === 'attract' || angle === 'segment';
  // a team aims where the returns are best
  const segs = targeted
    ? [pickWeighted(ctx, type.segments.map((x) => ({ item: x.id, w: x.share * nextReturn(ctx.data, p, angle, [x.id]) })))!].filter(Boolean)
    : [];
  const name = suggestName(ctx.data, p, angle, yearOf(s.clock.day), ctx.rng.int(0, 1000));
  return createInvention(s, ctx, p, { name, angle, ambition, segments: segs, author: author ? (author.founder ? 'founder' : author.name) : 'team' });
}

/** now and then, the product manager, the designers on the board or the founder make up an idea for a live product
 *  (more often when the catalogue has nothing left) */
export function teamIdeas(s: GameState, ctx: Ctx, p: Product): void {
  if (p.stage !== 'live') return;
  const type = typeOf(ctx.data, p);
  if (!type) return;
  const b = ensureBoard(p);
  const waiting = b.ideas.filter((i) => i.kind === 'feature' && i.featureId && inventionOf(p, i.featureId)).length;
  if (waiting >= MAX_INVENTED_IDEAS) return;
  const day = s.clock.day;
  const pm = managerOf(s, p);
  const pmHere = pm && pm.hiredDay <= day && pm.task?.kind === 'pm' ? pm : undefined;
  const designers = s.people.filter((x) => x.role === 'designer' && x.task?.kind === 'board' && x.task.productId === p.id && x.hiredDay <= day);
  const year = yearOf(day);
  const left = type.features.some((d) => !p.features.some((f) => f.id === d.id) && (d.fromYear ?? 0) <= year);
  const chance = 0.02 + (pmHere ? 0.025 : 0) + 0.015 * Math.min(2, designers.length) + (left ? 0 : 0.03);
  if (!ctx.rng.chance(chance)) return;
  const founder = s.people.find((x) => x.founder);
  const author = pickWeighted<Person | undefined>(ctx, [
    ...(pmHere ? [{ item: pmHere, w: 2 }] : []),
    ...designers.map((x) => ({ item: x as Person | undefined, w: 1.5 })),
    { item: founder, w: 1 },
  ]);
  const inv = draftInvention(s, ctx, p, author ?? undefined, pmHere && b.auto ? b.heading : undefined);
  if (!inv) return;
  if (addIdea(p, { id: ctx.id('i'), kind: 'feature', featureId: inv.id, source: 'team', demand: 0, day })) {
    const marks = (b.marks ??= {});
    marks.newIdeas = (marks.newIdeas ?? 0) + 1;
  }
  cleanupInventions(p);
}

/** the product manager on autopilot invents a feature when nothing is left to build; null if not now */
export function pmInvent(s: GameState, ctx: Ctx, p: Product, pm: Person, heading: Heading): string | null {
  const b = ensureBoard(p);
  const marks = (b.marks ??= {});
  if (marks.invent !== undefined && s.clock.day - marks.invent < PM_INVENT_DAYS) return null;
  const inv = draftInvention(s, ctx, p, pm, heading);
  if (!inv) return null;
  marks.invent = s.clock.day;
  const r = addCard(s, ctx, p, 'feature', { featureId: inv.id, mode: 'careful', by: 'pm' });
  if (typeof r === 'string') {
    cleanupInventions(p);
    return null;
  }
  return `invente « ${inv.name} »`;
}

// ——— what an invention is worth to a product manager ———

const ANGLE_HEADING: Record<Heading, Record<InventionAngle, number>> = {
  growth: { attract: 1.2, segment: 1.2, retain: 0.8, monetize: 0.4, reliability: 0.5 },
  revenue: { attract: 0.6, segment: 0.6, retain: 1, monetize: 1.6, reliability: 0.6 },
  quality: { attract: 0.4, segment: 0.4, retain: 1, monetize: 0.3, reliability: 1.6 },
  debt: { attract: 0.5, segment: 0.5, retain: 0.5, monetize: 0.5, reliability: 0.8 },
};

/** expected benefit of an invention, in the units of the product manager's scores (a good catalogue feature ≈ 10) */
export function inventionBenefit(_s: GameState, data: GameData, p: Product, inv: InventedFeature, heading: Heading): number {
  if (inv.innovationId) {
    const def = innovationDef(data, inv.innovationId);
    const e = def?.effect ?? {};
    const size = (e.reach ?? 0) * 1.2 + (e.attract ?? 0) * 1.5 + (e.arpu ?? 0) * (heading === 'revenue' ? 1.5 : 0.8) + (e.churn ?? 0) + (e.quality ?? 0) / 20;
    return 100 * size * (inv.research ? 1 : inv.strength ?? 0.4);
  }
  const type = typeOf(data, p);
  if (!type) return 0;
  const already = p.features.some((f) => f.id === inv.id);
  // the diminishing returns it would get, counting the others already planned
  const ret = already ? Math.min(1, nextReturn(data, p, inv.angle, inv.segments) / 0.6) : nextReturn(data, p, inv.angle, inv.segments);
  const power = AMBITION_POWER[inv.ambition] * 0.62 * ret;
  const segs = type.segments.filter((x) => !inv.segments.length || inv.segments.includes(x.id));
  const appetite = segs.reduce((a, x) => a + x.share * (0.5 + x.wants.features), 0);
  let benefit = 0;
  switch (inv.angle) {
    case 'attract':
      benefit = 100 * appetite * UNIT.attract * power;
      break;
    case 'segment':
      benefit = 100 * (1.3 * UNIT.segment + appetite * UNIT.segmentAttract) * power;
      break;
    case 'retain':
      benefit = 110 * UNIT.retain * power;
      break;
    case 'monetize':
      benefit = 100 * UNIT.monetize * power * (p.stage === 'live' ? 1 : 0.3);
      break;
    case 'reliability':
      benefit = (1.5 * UNIT.quality + (p.load > 0.7 ? 60 : 15) * UNIT.capacity) * power;
      break;
  }
  return benefit * ANGLE_HEADING[heading][inv.angle];
}
