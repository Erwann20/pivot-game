// Breakthrough innovations (the « game changers »): each one arrives in the world on its reference year through a
// competitor, unless the player researches it first. A research project is a long feature card; when it is done, it
// succeeds or fails (the further ahead of its time, the longer and riskier). A success applies the innovation's effect
// to the product, makes the news, lifts the founder's reputation, may open a product type ahead of time, and the
// competitors copy it some months later (a patent delays them). After its time, an innovation is a feature anyone can
// add, weaker.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type { Ambition, EnablerDef, FeatureState, GameData, GameState, Id, InnovationDef, InnovationLab, InventedFeature, Product, ProductTypeDef, SkillMap } from '../../core/types';
import { SKILLS } from '../../core/types';
import { clamp, formatMoney, yearOf } from '../../core/util';
import { countryScale, productType } from '../market/model';
import { addCard, boardCards, ensureBoard, MAX_CARDS } from './board';
import { craftOf, COPIED_STRENGTH, innovationDef } from './invent-rules';
import { leadOf, teamCraft } from './invent';
import { copyDelayMonths, researchChanceBonus, researchWorkMul } from '../ambition/perks';

// ——— tuning ———

/** research work at the innovation's own time, by size */
export const RESEARCH_WORK: Record<Ambition, Partial<SkillMap>> = {
  small: { dev: 220, design: 90 },
  medium: { dev: 380, design: 150 },
  large: { dev: 560, design: 220 },
};
/** extra research work per year ahead of its time */
export const WORK_PER_YEAR = 0.35;
/** extra research work per year a needed technology is still missing */
export const WORK_PER_GAP = 0.5;
/** no research further ahead than this (years) */
export const MAX_ADVANCE = 6;
/** a technology missing for longer than this (years) makes the research impossible */
export const MAX_GAP = 3;
/** success chance: base, lost per year ahead, per missing year of technology, per try already failed */
export const CHANCE = { base: 0.9, perYear: 0.11, perGap: 0.08, perTry: 0.08, min: 0.08, max: 0.92 } as const;
/** work of a late adoption (a feature everyone has) compared with the research at its time */
export const CATCH_UP_WORK = 0.4;
/** share of the effect of a late adoption; of the player's own invention brought to another product */
export const CATCH_UP_STRENGTH = 0.4;
export const OWN_STRENGTH = COPIED_STRENGTH;
/** months before the competitors copy: base + per year ahead; a patent adds PATENT_MONTHS */
export const COPY_MONTHS = { base: 4, perYear: 2.5 } as const;
export const PATENT_MONTHS = 12;
/** a patent can be filed this many days after the invention */
export const PATENT_DAYS = 180;
/** patent cost in France in 2000, € (+5 % a year) */
export const PATENT_COST = 9000;
/** an arrival announced more than this late (years) goes in silently (start of a game, older saves) */
const SILENT_AFTER = 0.25;
/** users the competitor who brings an innovation to market wins at once (the others a quarter of it), and when the
 *  competitors copy the player's: a flavour, the market model was balanced without them */
const ARRIVAL_BOOST = 1.06;
const COPY_BOOST = 1.05;

const DAYS_PER_MONTH = 30.4;

// ——— state ———

export function ensureLab(s: GameState): InnovationLab {
  const lab = (s.lab ??= { states: {}, tries: {}, unlocked: {} });
  lab.states ??= {};
  lab.tries ??= {};
  lab.unlocked ??= {};
  return lab;
}

export type InnovationStatus = 'future' | 'world' | 'player' | 'copied';

/** where an innovation stands today (an arrival not processed yet counts as arrived) */
export function innovationStatus(s: GameState, def: InnovationDef): InnovationStatus {
  const st = s.lab?.states[def.id];
  if (st?.by === 'player') return st.copied ? 'copied' : 'player';
  if (st || def.year <= yearOf(s.clock.day)) return 'world';
  return 'future';
}

export function compatibleTypes(data: GameData, def: InnovationDef): ProductTypeDef[] {
  return data.productTypes.filter((t) => def.types?.includes(t.id) || (t.category && def.categories?.includes(t.category)));
}

export function isCompatible(data: GameData, def: InnovationDef, typeId: Id): boolean {
  const t = productType(data, typeId);
  return !!t && (!!def.types?.includes(t.id) || (!!t.category && !!def.categories?.includes(t.category)));
}

/** years until a technology exists in this game (0 when it does) */
export function enablerGap(s: GameState, e: EnablerDef): number {
  const shift = e.techId ? s.techs[e.techId]?.shift ?? 0 : 0;
  return Math.max(0, e.year + shift - yearOf(s.clock.day));
}

export function missingEnablers(s: GameState, data: GameData, def: InnovationDef): { enabler: EnablerDef; gap: number }[] {
  return (def.needs ?? [])
    .map((id) => data.enablers?.find((e) => e.id === id))
    .filter((e): e is EnablerDef => !!e)
    .map((enabler) => ({ enabler, gap: enablerGap(s, enabler) }))
    .filter((x) => x.gap > 0);
}

/** years ahead of its time (0 when its time has come) */
export function advanceOf(s: GameState, def: InnovationDef): number {
  return Math.max(0, def.year - yearOf(s.clock.day));
}

function scaleWork(w: Partial<SkillMap>, k: number): Partial<SkillMap> {
  const out: Partial<SkillMap> = {};
  for (const sk of SKILLS) if (w[sk]) out[sk] = Math.max(5, Math.round(((w[sk] ?? 0) * k) / 5) * 5);
  return out;
}

/** work of a research project started today: the further ahead and the more technology missing, the more; failed
 *  tries leave a head start */
export function researchWork(s: GameState, data: GameData, def: InnovationDef): Partial<SkillMap> {
  const gap = missingEnablers(s, data, def).reduce((a, x) => a + x.gap, 0);
  const kept = s.lab?.tries[def.id]?.kept ?? 0;
  // ambition system: a research lab shortens the research (projects.ts)
  return scaleWork(RESEARCH_WORK[def.size], (1 + WORK_PER_YEAR * advanceOf(s, def)) * (1 + WORK_PER_GAP * gap) * (1 - kept) * researchWorkMul(s));
}

export function catchUpWork(def: InnovationDef): Partial<SkillMap> {
  return scaleWork(RESEARCH_WORK[def.size], CATCH_UP_WORK);
}

/** success chance of a research project: time ahead, missing technology, the skill of those who did it, the lead,
 *  the tries already failed */
export function researchChance(s: GameState, data: GameData, def: InnovationDef, craft: number, management: number): number {
  const gap = missingEnablers(s, data, def).reduce((a, x) => a + x.gap, 0);
  const tries = Math.min(2, s.lab?.tries[def.id]?.tries ?? 0);
  return clamp(
    CHANCE.base - CHANCE.perYear * advanceOf(s, def) - CHANCE.perGap * gap + 0.04 * (craft - 5) + 0.02 * (management - 4) + CHANCE.perTry * tries + researchChanceBonus(s),
    CHANCE.min,
    CHANCE.max,
  );
}

/** months before the competitors copy an invention made today */
export function copyMonths(s: GameState, def: InnovationDef, patent = false): number {
  // ambition system: a patent bank delays the copies too (projects.ts)
  return COPY_MONTHS.base + COPY_MONTHS.perYear * advanceOf(s, def) + (patent ? PATENT_MONTHS : 0) + copyDelayMonths(s);
}

export function patentCost(s: GameState, data: GameData): number {
  const year = yearOf(s.clock.day);
  return Math.round((PATENT_COST * (1 + 0.05 * Math.max(0, year - 2000)) * countryScale(s, data).money) / 100) * 100;
}

// ——— what the player sees for a product ———

export type InnovationMode = 'research' | 'catchup' | 'mine' | 'running' | 'blocked';

export interface InnovationView {
  def: InnovationDef;
  status: InnovationStatus;
  mode: InnovationMode;
  /** why it can't be started (blocked), or why the button is off */
  reason: string | null;
  advance: number;
  missing: { enabler: EnablerDef; gap: number }[];
  /** research or catch-up work */
  work: Partial<SkillMap>;
  /** research: success chance with the board's team today */
  chance: number;
  /** share of the effect the product gets */
  strength: number;
  /** product type it would open ahead of its time */
  opens: ProductTypeDef | null;
  /** the product's feature for it (in progress or live) */
  feature: FeatureState | null;
  invention: InventedFeature | null;
  /** player's invention: patent possible now, its cost */
  patent: { cost: number; possible: boolean; filed: boolean } | null;
}

/** an innovation seen from one product: research, catch up, already its own, or not possible yet */
export function innovationView(s: GameState, data: GameData, p: Product, def: InnovationDef): InnovationView {
  const status = innovationStatus(s, def);
  const advance = advanceOf(s, def);
  const missing = missingEnablers(s, data, def);
  const st = s.lab?.states[def.id];
  const inv = (p.inventions ?? []).find((x) => x.innovationId === def.id && p.features.some((f) => f.id === x.id)) ?? null;
  const feature = inv ? p.features.find((f) => f.id === inv.id) ?? null : null;
  const lead = leadOf(s, p);
  const chance = researchChance(s, data, def, inv?.craft?.pts ? craftOf(inv) : teamCraft(s, p), lead?.skills.management ?? 3);
  const openType = def.opens ? productType(data, def.opens) : undefined;
  const opens = openType && openType.fromYear > yearOf(s.clock.day) && s.lab?.unlocked[openType.id] === undefined ? openType : null;
  const mineHere = st?.by === 'player' && st.productId === p.id;
  const patent =
    mineHere && st
      ? { cost: patentCost(s, data), filed: !!st.patent, possible: !st.patent && !st.copied && s.clock.day - st.day <= PATENT_DAYS }
      : null;
  const base = { def, status, advance, missing, chance, opens, feature, invention: inv, patent };
  if (feature?.status === 'live') return { ...base, mode: 'mine', reason: null, work: inv?.work ?? {}, strength: inv?.research ? (st?.copied ? COPIED_STRENGTH : 1) : inv?.strength ?? CATCH_UP_STRENGTH };
  if (feature) return { ...base, mode: 'running', reason: null, work: inv?.work ?? {}, strength: inv?.research ? 1 : inv?.strength ?? CATCH_UP_STRENGTH };
  if (status !== 'future') {
    const own = st?.by === 'player';
    return { ...base, mode: 'catchup', reason: null, work: catchUpWork(def), strength: own ? OWN_STRENGTH : CATCH_UP_STRENGTH };
  }
  const work = researchWork(s, data, def);
  const far = missing.find((x) => x.gap > MAX_GAP);
  let reason: string | null = null;
  if (advance > MAX_ADVANCE) reason = 'Bien trop tôt : personne ne saurait encore le faire.';
  else if (far) reason = `Impossible sans ${far.enabler.name.toLowerCase()}, qui n’existe pas encore.`;
  else {
    const other = s.products.find((x) => x.stage !== 'closed' && (x.inventions ?? []).some((i) => i.research && i.innovationId === def.id && x.features.some((f) => f.id === i.id)));
    if (other) reason = `Une recherche est déjà en cours sur ${other.name}.`;
  }
  return { ...base, mode: reason && !reason.startsWith('Une recherche') ? 'blocked' : 'research', reason, work, strength: 1 };
}

/** the innovations a product could work on, the closest in time first */
export function innovationsFor(s: GameState, data: GameData, p: Product): InnovationView[] {
  return (data.innovations ?? [])
    .filter((def) => isCompatible(data, def, p.typeId))
    .map((def) => innovationView(s, data, p, def))
    .sort((a, z) => a.def.year - z.def.year);
}

// ——— commands ———

type ResearchCommand = Extract<ProductCommand, { type: 'product/research' | 'product/patent' }>;

export function handleResearch(s: GameState, ctx: Ctx, p: Product, cmd: ResearchCommand): CommandResult {
  const data = ctx.data;
  const def = innovationDef(data, cmd.innovationId);
  if (!def) return fail('Cette innovation n’existe pas.');
  if (cmd.type === 'product/patent') return filePatent(s, ctx, p, def);
  if (!isCompatible(data, def, p.typeId)) return fail(`« ${def.name} » ne convient pas à ${p.name}.`);
  const v = innovationView(s, data, p, def);
  if (v.mode === 'mine') return fail(`${p.name} a déjà « ${def.name} ».`);
  if (v.mode === 'running') return fail(`« ${def.name} » est déjà sur le tableau de ${p.name}.`);
  if (v.reason) return fail(v.reason);
  if (boardCards(p).length >= MAX_CARDS) return fail(`La colonne « À faire » est pleine (${MAX_CARDS} cartes) : termine ou retire des cartes d’abord.`);
  const research = v.mode === 'research';
  const inv: InventedFeature = {
    id: ctx.id('x'),
    name: def.name,
    angle: mainAngle(def),
    ambition: def.size,
    segments: [],
    work: v.work,
    roll: ctx.rng.next(),
    author: 'player',
    day: s.clock.day,
    innovationId: def.id,
    research: research || undefined,
    strength: research ? 1 : v.strength,
  };
  (p.inventions ??= []).push(inv);
  const r = addCard(s, ctx, p, 'feature', { featureId: inv.id, mode: 'careful', by: 'player' });
  if (typeof r === 'string') {
    p.inventions = p.inventions.filter((x) => x !== inv);
    return fail(r);
  }
  ctx.log(research ? `${p.name} : début de la recherche sur « ${def.name} »` : `${p.name} : « ${def.name} » ajoutée au tableau`, 'product');
  return ok(inv.id);
}

function mainAngle(def: InnovationDef): InventedFeature['angle'] {
  const e = def.effect;
  const best = [
    { a: 'segment' as const, v: e.reach ?? 0 },
    { a: 'attract' as const, v: e.attract ?? 0 },
    { a: 'monetize' as const, v: e.arpu ?? 0 },
    { a: 'retain' as const, v: e.churn ?? 0 },
  ].sort((x, z) => z.v - x.v)[0];
  return best.v > 0 ? best.a : 'reliability';
}

function filePatent(s: GameState, ctx: Ctx, p: Product, def: InnovationDef): CommandResult {
  const st = s.lab?.states[def.id];
  if (!st || st.by !== 'player' || st.productId !== p.id) return fail(`Tu n’as pas inventé « ${def.name} » avec ${p.name}.`);
  if (st.patent) return fail(`« ${def.name} » est déjà protégée par un brevet.`);
  if (st.copied) return fail('Trop tard : les concurrents l’ont déjà copiée.');
  if (s.clock.day - st.day > PATENT_DAYS) return fail('Trop tard pour déposer un brevet : l’invention est connue de tous depuis trop longtemps.');
  const cost = patentCost(s, ctx.data);
  if (cost > s.company.cash) return fail(`Le dépôt du brevet coûte ${formatMoney(cost)} : ta trésorerie ne suffit pas.`);
  ctx.book('other', cost);
  st.patent = true;
  st.copyDay = (st.copyDay ?? s.clock.day) + Math.round(PATENT_MONTHS * DAYS_PER_MONTH);
  ctx.log(`Brevet déposé sur « ${def.name} » (${formatMoney(cost)})`, 'milestone');
  return ok(def.id);
}

// ——— research done ———

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** a research card is done: success or failure. Returns 'failed' when the feature was taken off the product. */
export function researchDone(s: GameState, ctx: Ctx, p: Product, inv: InventedFeature): 'live' | 'failed' {
  const data = ctx.data;
  const def = inv.innovationId ? innovationDef(data, inv.innovationId) : undefined;
  if (!def) return 'live';
  const lab = ensureLab(s);
  const target = { tab: 'produits' as const, id: `${p.id}:research` };
  const st = lab.states[def.id];
  if (st || def.year <= yearOf(s.clock.day)) {
    // the world got there first: it becomes a late adoption
    inv.research = undefined;
    inv.strength = st?.by === 'player' ? OWN_STRENGTH : CATCH_UP_STRENGTH;
    ctx.notify(`« ${def.name} » est prête sur ${p.name}, mais d’autres l’ont lancée avant toi : l’effet est moindre.`, 'product', target);
    return 'live';
  }
  const lead = leadOf(s, p);
  const chance = researchChance(s, data, def, craftOf(inv), lead?.skills.management ?? 3);
  if (!ctx.rng.chance(chance)) {
    const t = (lab.tries[def.id] ??= { tries: 0, kept: 0 });
    t.tries++;
    t.kept = Math.min(0.6, 0.25 + 0.15 * t.tries);
    p.features = p.features.filter((f) => f.id !== inv.id);
    p.inventions = (p.inventions ?? []).filter((x) => x !== inv);
    const b = ensureBoard(p);
    b.cards = b.cards.filter((c) => !(c.kind === 'feature' && c.featureId === inv.id));
    ctx.notify(`La recherche sur « ${def.name} » a échoué. Il reste une avance : un nouvel essai demandera ${Math.round((1 - t.kept) * 100)} % du travail.`, 'product', target);
    ctx.log(`${p.name} : échec de la recherche sur « ${def.name} »`, 'product');
    return 'failed';
  }
  const advance = advanceOf(s, def);
  const day = s.clock.day;
  lab.states[def.id] = { by: 'player', day, productId: p.id, copyDay: day + Math.round(copyMonths(s, def) * DAYS_PER_MONTH) };
  delete lab.tries[def.id];
  inv.strength = 1;
  const rep = Math.round(clamp(4 + 2 * advance, 4, 15));
  s.founder.reputation = clamp(s.founder.reputation + rep, 0, 100);
  const ahead = advance >= 4 ? ' des années avant tout le monde' : advance >= 1.5 ? ' bien avant les autres' : '';
  ctx.news({
    title: `${s.company.name} invente : ${lower(def.name)}`,
    body: `${def.blurb} ${s.company.name} le lance sur ${p.name}${ahead}. La presse spécialisée salue une première.`,
    effect: `Ta réputation monte (+${rep}). Les concurrents chercheront à copier.`,
    tag: 'company',
  });
  ctx.notify(`Ta recherche aboutit : « ${def.name} » est en ligne sur ${p.name}. Pense au brevet pour retarder les copies.`, 'product', target);
  ctx.log(`${s.company.name} invente « ${def.name} » (${p.name})`, 'milestone');
  const type = def.opens ? productType(data, def.opens) : undefined;
  if (type && type.fromYear > yearOf(day) && lab.unlocked[type.id] === undefined) {
    lab.unlocked[type.id] = day;
    ctx.news({
      title: `Nouveau marché, avant l’heure : ${lower(type.name)}`,
      body: `Avec « ${lower(def.name)} », ${s.company.name} ouvre un marché que personne n’occupe encore.`,
      effect: 'Tu peux créer un produit de ce type avant tout le monde.',
      tag: 'market',
    });
    ctx.notify(`Tu peux créer un produit « ${type.name} » avant tout le monde.`, 'product', { tab: 'produits', id: 'new' }, { level: 'act' });
  }
  return 'live';
}

// ——— the world: arrivals and copies ———

/** the competitors of the innovation's markets that move first: the biggest alive one of each market, the player's
 *  markets first */
function adopters(s: GameState, data: GameData, def: InnovationDef) {
  const types = compatibleTypes(data, def).map((t) => t.id);
  const alive = s.competitors.filter((c) => c.alive && types.includes(c.typeId));
  const mine = new Set(s.products.filter((p) => p.stage !== 'closed').map((p) => p.typeId));
  return alive.sort((a, z) => Number(mine.has(z.typeId)) - Number(mine.has(a.typeId)) || z.users - a.users);
}

function boost(s: GameState, data: GameData, def: InnovationDef, lead: number): string | null {
  const list = adopters(s, data, def);
  const first = list[0];
  for (const c of list) {
    const k = c === first ? lead : 1 + (lead - 1) / 4;
    c.users = Math.round(c.users * k);
    if (c === first) {
      c.quality = clamp(c.quality + 1, 25, 85);
      c.lastMove = `lance ${lower(def.name)}`;
      c.lastMoveDay = s.clock.day;
    }
  }
  return first?.name ?? null;
}

/** every day: innovations whose time has come arrive through the competitors; the player's are copied when due */
export function innovationsDay(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  if (!data.innovations?.length) return;
  const lab = ensureLab(s);
  const year = yearOf(s.clock.day);
  for (const def of data.innovations) {
    const st = lab.states[def.id];
    if (!st) {
      if (def.year > year) continue;
      lab.states[def.id] = { by: 'world', day: s.clock.day };
      if (year - def.year > SILENT_AFTER) continue;
      const who = boost(s, data, def, ARRIVAL_BOOST);
      ctx.news({
        title: who ? `Nouveauté chez ${who} : ${lower(def.name)}` : `Nouveauté sur le web : ${lower(def.name)}`,
        body: `${def.blurb} ${who ? `${who} en fait son argument et les utilisateurs affluent.` : 'Une jeune société étrangère le lance, et tout le secteur regarde.'}`,
        effect: 'Les concurrents qui l’adoptent gagnent des utilisateurs. Tu peux l’ajouter à tes produits compatibles, en moins puissant.',
        tag: 'tech',
      });
      const mine = s.products.find((p) => p.stage !== 'closed' && isCompatible(data, def, p.typeId));
      if (mine) ctx.notify(`${who ?? 'Un concurrent'} lance « ${def.name} » : tu peux l’ajouter à ${mine.name}.`, 'world', { tab: 'produits', id: `${mine.id}:research` }, { key: 'innovations', every: 60, many: (n) => `${n} innovations lancées par d’autres ces derniers mois, dont « ${def.name} » : tu peux les ajouter à ${mine.name}.` });
      continue;
    }
    if (st.by === 'player' && !st.copied && st.copyDay !== undefined && s.clock.day >= st.copyDay) {
      st.copied = true;
      const who = boost(s, data, def, COPY_BOOST);
      const p = s.products.find((x) => x.id === st.productId);
      ctx.news({
        title: who ? `${who} copie ${s.company.name} : ${lower(def.name)}` : `${lower(def.name)} : les concurrents s’y mettent`,
        body: `L’idée de ${s.company.name} fait école : ${who ?? 'ses concurrents'} propose${who ? '' : 'nt'} à leur tour « ${lower(def.name)} ».`,
        effect: 'Ton avance s’amenuise : l’effet de ton invention baisse.',
        tag: 'competitor',
      });
      if (p) ctx.notify(`Les concurrents ont copié « ${def.name} » : ton avance sur ${p.name} s’amenuise.`, 'world', { tab: 'produits', id: `${p.id}:research` });
    }
  }
}

/** a product type the player may start today even before its time */
export function typeUnlocked(s: GameState, typeId: Id): boolean {
  return s.lab?.unlocked[typeId] !== undefined;
}

/** French summary of an effect, for the interface: « Portée du marché +80 % », « Coût des serveurs ×2,2 » */
export function effectLines(def: InnovationDef, strength = 1): string[] {
  const e = def.effect;
  const pc = (v: number) => `+${Math.round(v * strength * 100)} %`;
  const out: string[] = [];
  if (e.reach) out.push(`Public touché ${pc(e.reach)}`);
  if (e.attract) out.push(`Attrait du produit ${pc(e.attract)}`);
  if (e.arpu) out.push(`Revenu par utilisateur ${pc(e.arpu)}`);
  if (e.churn) out.push(`Départs d’utilisateurs −${Math.round(e.churn * strength * 100)} %`);
  if (e.quality) out.push(`Qualité +${Math.round(e.quality * strength)}`);
  if (e.servers) out.push(`Serveurs ×${(1 + (e.servers - 1) * Math.min(1, strength)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} par utilisateur`);
  return out;
}
