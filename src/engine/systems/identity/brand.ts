// Logos and brand identity of the products and of the company: a logo made of simple choices (shape, mark, colours,
// lettering), generated from the name at first; the player can draw his own, or a designer of the team can redesign it
// (more or less well depending on their talent). A good identity raises notoriety and conversion; a failed one costs.
//
// Rules:
// - absent brand (new product, older save): generated from the name, score START_SCORE (neutral: conversion ×1);
// - home-made (brand/set): free and instant, score from the founder's design skill (30 + 3.5 per point, 30 to 65);
// - designer (brand/redesign): days of a designer's work and a production budget; the outcome is drawn from their
//   design skill and morale while they worked. It brings (or costs) notoriety once, and sets the conversion.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult } from '../../core/commands';
import type { Brand, BrandCommand, BrandProject, LogoFont, LogoMark, LogoShape, LogoSpec } from '../../core/identityTypes';
import type { GameState, Id, Person, Product } from '../../core/types';
import { clamp, formatMoney, yearOf, type Rng } from '../../core/util';
import { addAwareness } from '../products/ops';

export const LOGO_SHAPES: LogoShape[] = ['circle', 'squircle', 'square', 'hexagon', 'diamond', 'shield', 'blob', 'none'];
export const LOGO_MARKS: LogoMark[] = ['initial', 'spark', 'wave', 'bolt', 'leaf', 'orbit', 'grid', 'arrow', 'drop', 'peak', 'ring', 'dots'];
export const LOGO_FONTS: LogoFont[] = ['sans', 'serif', 'mono', 'rounded', 'heavy'];

/** brand colours offered in the editor (strong ones first: the generated logos use those) */
export const BRAND_COLORS = ['#6247d9', '#3f6fe0', '#2b7fa8', '#1f8a6a', '#58b873', '#e8475f', '#ff8a3d', '#c2477a', '#8e7be8', '#2c2236', '#f2b134', '#ff9db0', '#8ed8c4', '#fff3e6'];
/** colours of the mark and the letters */
export const MARK_COLORS = ['#ffffff', '#2c2236', '#fff3e6', '#ffcf4a', '#6247d9', '#e8475f', '#1f8a6a', '#3f6fe0'];
/** strong colours a generated logo can take */
const STRONG = BRAND_COLORS.slice(0, 10);
/** light brand colours: the mark goes dark on them */
const LIGHT = new Set(['#f2b134', '#ff9db0', '#8ed8c4', '#fff3e6']);

/** score of the identity a product or the company starts with: neutral */
export const START_SCORE = 45;
/** below: a failed identity; from: a great one */
export const FAILED_BELOW = 40;
export const GREAT_FROM = 70;
/** design work points of a redesign (1 point = 1 hour of a design-5 designer) */
export const REDESIGN_WORK = { product: 60, company: 90 };
/** production budget of a redesign in 2000 (files, printing, sign), €; +4 % a year */
export const REDESIGN_BUDGET = { product: 1500, company: 3000 };

const HEX = /^#[0-9a-f]{6}$/i;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** one or two letters from a name: « Petit paquet » -> « PP », « Kelvia » -> « K » */
export function initialsOf(name: string): string {
  const words = name.trim().split(/[\s\-_']+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const first = (w: string) => (w.match(/[\p{L}\p{N}]/u)?.[0] ?? '').toUpperCase();
  if (words.length >= 2) return first(words[0]) + first(words[1]);
  return first(words[0] ?? '') || '?';
}

function markColorFor(bg: string): string {
  return LIGHT.has(bg.toLowerCase()) ? '#2c2236' : '#ffffff';
}

/** the logo generated from a name (always the same for the same name and seed text) */
export function defaultLogo(name: string, salt = ''): LogoSpec {
  const h = hash(`${name}|${salt}`);
  const bg = STRONG[h % STRONG.length];
  const shapes: LogoShape[] = ['circle', 'squircle', 'square', 'hexagon', 'shield', 'blob', 'diamond'];
  const marks = LOGO_MARKS.filter((m) => m !== 'initial');
  return {
    shape: shapes[(h >>> 4) % shapes.length],
    mark: (h >>> 8) % 2 === 0 ? 'initial' : marks[(h >>> 9) % marks.length],
    bg,
    fg: markColorFor(bg),
    font: LOGO_FONTS[(h >>> 13) % LOGO_FONTS.length],
    text: initialsOf(name).slice(0, (h >>> 16) % 3 === 0 ? 2 : 1),
  };
}

/** a logo drawn by a designer: random but coherent choices */
export function randomLogo(rng: Rng, name: string): LogoSpec {
  const bg = rng.pick(BRAND_COLORS.slice(0, 12));
  const fgs = MARK_COLORS.filter((c) => c.toLowerCase() !== bg.toLowerCase());
  const light = LIGHT.has(bg);
  return {
    shape: rng.pick(LOGO_SHAPES.filter((x) => x !== 'none')),
    mark: rng.chance(0.3) ? 'initial' : rng.pick(LOGO_MARKS.filter((m) => m !== 'initial')),
    bg,
    fg: rng.chance(0.75) ? markColorFor(bg) : rng.pick(fgs.filter((c) => (light ? c !== '#ffffff' && c !== '#fff3e6' : c !== '#2c2236'))),
    font: rng.pick(LOGO_FONTS),
    text: initialsOf(name).slice(0, rng.chance(0.35) ? 2 : 1),
  };
}

function productOf(s: GameState, target: Id): Product | undefined {
  return s.products.find((p) => p.id === target);
}

/** name shown for a target */
export function targetName(s: GameState, target: Id): string {
  return target === 'company' ? s.company.name : productOf(s, target)?.name ?? 'Produit';
}

function startBrand(name: string, salt: string, day: number): Brand {
  return { logo: defaultLogo(name, salt), score: START_SCORE, by: 'start', day };
}

/** the brand of a product or of the company ('company'); generated from the name when absent (read only) */
export function brandOf(s: GameState, target: Id): Brand | null {
  if (target === 'company') return s.company.brand ?? startBrand(s.company.name, 'company', s.company.foundedDay);
  const p = productOf(s, target);
  if (!p) return null;
  return p.brand ?? startBrand(p.name, p.id, p.createdDay);
}

/** the brand stored in the game (created from the default when absent) */
function ensureBrand(s: GameState, target: Id): Brand | null {
  if (target === 'company') return (s.company.brand ??= startBrand(s.company.name, 'company', s.company.foundedDay));
  const p = productOf(s, target);
  if (!p) return null;
  return (p.brand ??= startBrand(p.name, p.id, p.createdDay));
}

/** brand colour of a product (its logo's background) */
export function brandColor(s: GameState, target: Id): string {
  return brandOf(s, target)?.logo.bg ?? STRONG[0];
}

/** multiplier on the new users a product wins, from the quality of its identity (1 = neutral, 0.935 to 1.08) */
export function brandConversion(p: Product): number {
  return conversionFor(p.brand?.score ?? START_SCORE);
}

export function conversionFor(score: number): number {
  return 1 + (clamp(score, 0, 100) - START_SCORE) * (0.08 / 55);
}

/** score of a logo the player draws himself, from the founder's design skill (30 to 65) */
export function homeMadeScore(s: GameState): number {
  const f = s.people.find((p) => p.founder);
  return Math.round(30 + 3.5 * clamp(f?.skills.design ?? 0, 0, 10));
}

export function outcomeOf(score: number): Brand['outcome'] {
  return score < FAILED_BELOW ? 'failed' : score >= GREAT_FROM ? 'great' : 'fair';
}

/** words for an identity's quality */
export function scoreLabel(score: number): string {
  if (score < FAILED_BELOW) return 'Identité ratée';
  if (score < 55) return 'Identité passe-partout';
  if (score < GREAT_FROM) return 'Identité soignée';
  return 'Identité marquante';
}

/** work points and budget of a redesign today */
export function redesignCost(s: GameState, target: Id): { work: number; budget: number } {
  const kind = target === 'company' ? 'company' : 'product';
  const p = target === 'company' ? undefined : productOf(s, target);
  // a big audience asks for more care (more versions, more uses)
  const size = p && p.users > 10000 ? Math.min(30, Math.log10(p.users / 10000) * 15) : 0;
  const years = Math.max(0, yearOf(s.clock.day) - 2000);
  return { work: Math.round(REDESIGN_WORK[kind] + size), budget: Math.round((REDESIGN_BUDGET[kind] * (1 + 0.04 * years)) / 50) * 50 };
}

/** expected score of a designer's redesign (before luck): 20 + 6.5 per design point, morale ± */
export function expectedScore(designSkill: number, morale: number): number {
  return clamp(20 + 6.5 * designSkill + (morale - 60) * 0.15, 5, 95);
}

/** odds in words for the player, from the designer's design skill and morale */
export function talentHint(p: Person): { text: string; tone?: 'ok' | 'warn' } {
  const e = expectedScore(p.skills.design, p.morale);
  if (e >= 68) return { text: 'Très bonnes chances d’une identité marquante', tone: 'ok' };
  if (e >= 52) return { text: 'Résultat probablement soigné' };
  if (e >= 42) return { text: 'Résultat incertain' };
  return { text: 'Risque réel d’identité ratée', tone: 'warn' };
}

function isDesigner(s: GameState, p: Person): boolean {
  return p.role === 'designer' && p.hiredDay <= s.clock.day;
}

/** the designers who can take a redesign */
export function designers(s: GameState): Person[] {
  return s.people.filter((p) => isDesigner(s, p));
}

/** the person working on this target's redesign right now, if any */
export function projectWorker(s: GameState, target: Id): Person | undefined {
  const project = brandOf(s, target)?.project;
  if (!project) return undefined;
  const p = s.people.find((x) => x.id === project.personId);
  return p && p.task?.kind === 'brand' && p.task.target === target ? p : undefined;
}

/** an hour of a designer on a redesign (task { kind: 'brand', target }) */
export function brandWork(s: GameState, ctx: Ctx, p: Person, target: Id, points: number): void {
  const brand = ensureBrand(s, target);
  const project = brand?.project;
  if (!brand || !project || project.personId !== p.id || points <= 0) return;
  project.done += points;
  project.craft += points * p.skills.design;
  project.mood = (project.mood ?? 0) + points * p.morale;
  if (project.done >= project.work) finishRedesign(s, ctx, target, brand, project, p);
}

/** the redesign of this target is over (or gone): the designer's task ends */
export function brandTaskOver(s: GameState, target: Id): boolean {
  if (target !== 'company') {
    const p = productOf(s, target);
    if (!p || p.stage === 'closed') return true;
  }
  return !brandOf(s, target)?.project;
}

function finishRedesign(s: GameState, ctx: Ctx, target: Id, brand: Brand, project: BrandProject, p: Person): void {
  const skill = project.done > 0 ? project.craft / project.done : p.skills.design;
  const morale = project.done > 0 && project.mood !== undefined ? project.mood / project.done : p.morale;
  const score = Math.round(clamp(expectedScore(skill, morale) + ctx.rng.gauss() * 12, 5, 98));
  const name = targetName(s, target);
  brand.logo = randomLogo(ctx.rng, name);
  brand.score = score;
  brand.by = 'designer';
  brand.day = s.clock.day;
  brand.designer = p.name;
  brand.outcome = outcomeOf(score);
  delete brand.project;
  p.task = null;
  // notoriety once: the new identity is noticed, for better or worse
  const points = (score - 50) / 3;
  const live = target === 'company' ? s.products.filter((x) => x.stage === 'live') : s.products.filter((x) => x.id === target && x.stage === 'live');
  for (const x of live) addAwareness(x, target === 'company' ? points * 0.6 : points);
  if (target === 'company') s.founder.reputation = clamp(s.founder.reputation + clamp((score - 50) / 10, -3, 4), 0, 100);
  const first = p.name.split(' ')[0];
  const where = target === 'company' ? { tab: 'moi' as const, id: 'brand' } : { tab: 'produits' as const, id: `${target}:brand` };
  if (brand.outcome === 'failed') {
    ctx.notify(`La nouvelle identité de ${name} par ${first} ne passe pas : notoriété en baisse. Elle peut être refaite.`, 'product', where);
    ctx.news({ title: `Le nouveau logo de ${name} fait sourire`, body: `La nouvelle identité de ${name} est moquée sur les forums : on la trouve confuse et datée.`, effect: 'Notoriété en baisse, un peu moins d’inscriptions tant qu’elle reste.', tag: 'company' });
  } else if (brand.outcome === 'great') {
    ctx.notify(`${first} a livré une identité marquante pour ${name} : notoriété et inscriptions en hausse.`, 'product', where);
    ctx.news({ title: `${name} change de visage`, body: `La nouvelle identité de ${name}, signée ${p.name}, est saluée par la presse spécialisée.`, effect: 'Notoriété en hausse, plus d’inscriptions.', tag: 'company' });
  } else {
    ctx.notify(`${first} a terminé la nouvelle identité de ${name} : un travail soigné.`, 'product', where);
  }
  ctx.notify(`${first} a terminé la refonte de ${name} et attend la suite`, 'team', { tab: 'equipe', id: `task:${p.id}` });
  ctx.log(`Nouvelle identité de ${name} par ${p.name} (${scoreLabel(score).toLowerCase()})`, 'product');
}

function validLogo(logo: LogoSpec): string | null {
  if (!logo || typeof logo !== 'object') return 'Logo invalide.';
  if (!LOGO_SHAPES.includes(logo.shape)) return 'Choisis une forme.';
  if (!LOGO_MARKS.includes(logo.mark)) return 'Choisis un symbole.';
  if (!LOGO_FONTS.includes(logo.font)) return 'Choisis une typographie.';
  if (!HEX.test(logo.bg) || !HEX.test(logo.fg)) return 'Couleur invalide.';
  if (logo.bg.toLowerCase() === logo.fg.toLowerCase()) return 'Le symbole doit avoir une autre couleur que le fond.';
  const text = (logo.text ?? '').trim();
  if (!text || [...text].length > 2 || !/^[\p{L}\p{N}&]+$/u.test(text)) return 'Mets une ou deux lettres.';
  return null;
}

function targetRefusal(s: GameState, target: Id): string | null {
  if (target === 'company') return null;
  const p = productOf(s, target);
  if (!p) return 'Ce produit n’existe pas.';
  if (p.stage === 'closed') return `${p.name} est fermé.`;
  return null;
}

export function handleBrandCommand(s: GameState, ctx: Ctx, cmd: BrandCommand): CommandResult {
  const why = targetRefusal(s, cmd.target);
  if (why) return fail(why);
  const name = targetName(s, cmd.target);
  switch (cmd.type) {
    case 'brand/set': {
      const bad = validLogo(cmd.logo);
      if (bad) return fail(bad);
      const brand = ensureBrand(s, cmd.target)!;
      if (brand.project) return fail('Une refonte par un designer est en cours : arrête-la avant de dessiner le logo toi-même.');
      brand.logo = { ...cmd.logo, text: cmd.logo.text.trim().toUpperCase() };
      brand.score = homeMadeScore(s);
      brand.by = 'player';
      brand.day = s.clock.day;
      delete brand.designer;
      delete brand.outcome;
      ctx.log(`Nouveau logo pour ${name}, fait maison`, 'product');
      return ok();
    }
    case 'brand/redesign': {
      const p = s.people.find((x) => x.id === cmd.personId);
      if (!p) return fail('Cette personne ne fait pas partie de l’équipe.');
      if (p.role !== 'designer') return fail('Une refonte d’identité est le travail d’un designer.');
      if (p.hiredDay > s.clock.day) return fail(`${p.name} n’est pas encore arrivé.`);
      const brand = ensureBrand(s, cmd.target)!;
      if (brand.project) {
        // a redesign left by its designer (moved to another task, gone): someone takes it back where it stopped
        if (projectWorker(s, cmd.target)) return fail(`Une refonte de ${name} est déjà en cours.`);
        brand.project.personId = p.id;
        brand.project.name = p.name;
        p.task = { kind: 'brand', target: cmd.target };
        ctx.log(`${p.name} reprend la refonte de ${name}`, 'product');
        return ok();
      }
      const cost = redesignCost(s, cmd.target);
      if (s.company.cash < cost.budget) return fail(`Il faut ${formatMoney(cost.budget)} de trésorerie pour la production de la nouvelle identité.`);
      ctx.book('marketing', cost.budget);
      brand.project = { personId: p.id, name: p.name, work: cost.work, done: 0, craft: 0, mood: 0, day: s.clock.day, budget: cost.budget };
      p.task = { kind: 'brand', target: cmd.target };
      ctx.log(`${p.name} commence la refonte de l’identité de ${name} (${formatMoney(cost.budget)} de production)`, 'product');
      return ok();
    }
    case 'brand/cancel': {
      const brand = ensureBrand(s, cmd.target)!;
      if (!brand.project) return fail('Aucune refonte en cours.');
      const worker = s.people.find((x) => x.id === brand.project!.personId);
      if (worker?.task?.kind === 'brand' && worker.task.target === cmd.target) worker.task = null;
      delete brand.project;
      ctx.log(`Refonte de l’identité de ${name} arrêtée`, 'product');
      return ok();
    }
  }
}
