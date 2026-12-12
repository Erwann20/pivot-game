// Big company spending: what a company that makes money can do with it, beyond the products. A research lab, big
// brand campaigns (television, a sports club, the Super Bowl), an emblematic headquarters, lobbying, the technology
// bets of each era (participative web, mobile, cloud, artificial intelligence), a patent bank. Each one is a real
// decision: a high cost, an uncertain result drawn when it is delivered, and a lasting effect. None pays off for
// everyone: the lab only helps a company that researches, a campaign one whose growth matters, a bet one whose market
// shifts, lobbying one the regulators watch.
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, ProjectRun, StageId } from '../../core/ambitionTypes';
import type { GameData, GameState, Product } from '../../core/types';
import { clamp, formatDay, formatMoney, yearOf } from '../../core/util';
import { monthlyRevenue } from '../finance/selectors';
import { monthlyServerCost } from '../products';
import { addAwareness } from '../products/ops';
import { isBrick } from '../platforms/rules';
import { eraIndex } from './expansion';
import { activeRuns, type ShiftId } from './perks';
import { atLeast, STAGE_DEFS } from './stages';

export type ProjectKind = 'lab' | 'brand' | 'hq' | 'lobby' | 'bet' | 'patents';

/** chances of the result, drawn when the project is delivered: fail (strength 0), low, as announced (1), high */
export interface ProjectOdds {
  fail: number;
  low: number;
  high: number;
  /** strength of each result */
  strengths: { low: number; normal: number; high: number };
}

export interface ProjectDef {
  id: string;
  kind: ProjectKind;
  name: string;
  blurb: string;
  /** stage from which it opens */
  stage: StageId;
  /** years it is open [from, to) */
  from?: number;
  to?: number;
  /** technology bets: the shift they prepare for */
  shift?: ShiftId;
  /** money paid at the start, € */
  cost(s: GameState, data: GameData): number;
  /** € each month while it runs (lab, lobbying, sponsoring, headquarters' upkeep) */
  monthly(s: GameState, data: GameData): number;
  /** days before the result is known (or the effect starts) */
  days: number;
  /** days the effect lasts once delivered (null: for good, or while the monthly cost is paid) */
  lasts: number | null;
  /** days before the same project may start again, from its start (Infinity: once) */
  cooldown: number;
  odds(s: GameState, data: GameData): ProjectOdds;
  /** what it brings, with its numbers */
  effects(s: GameState, data: GameData): string[];
  /** what may go wrong */
  risks(s: GameState, data: GameData): string[];
}

/** prices of the projects follow the era and the country's wages */
function priceIndex(s: GameState, data: GameData): number {
  const country = data.countries.find((c) => c.id === s.country);
  return eraIndex(s.clock.day) * (country?.salaryIndex ?? 1);
}

const round = (v: number) => (v >= 1_000_000 ? Math.round(v / 50_000) * 50_000 : Math.round(v / 5000) * 5000);
const fixed = (base: number) => (s: GameState, data: GameData) => round(base * priceIndex(s, data));
const none = () => 0;
const pctText = (v: number) => `${Math.round(v * 100)} %`;
const chanceText = (v: number) => (v >= 0.995 ? 'certain' : `${Math.round(v * 100)} %`);

/** a technology bet: the earlier, the riskier and the more it pays */
function betOdds(def: { from?: number }) {
  return (s: GameState): ProjectOdds => {
    const y = yearOf(s.clock.day) - (def.from ?? 0);
    const success = clamp(0.5 + 0.1 * y, 0.5, 0.85);
    const strength = clamp(1.4 - 0.15 * y, 0.6, 1.4);
    return { fail: 1 - success, low: 0, high: 0, strengths: { low: strength, normal: strength, high: strength } };
  };
}

/** failed bets leave part of the work: the next try costs less */
function betCost(id: string, base: number, revenueMonths: number) {
  return (s: GameState, data: GameData) => {
    const failed = (s.ambition?.projects ?? []).filter((r) => r.defId === id && r.status === 'failed').length;
    return round(Math.max(base * priceIndex(s, data), monthlyRevenue(s) * revenueMonths) * Math.pow(0.6, failed));
  };
}

/** acquisition boost of a project (share of the users won each day), by def id and strength */
const BOOST: Record<string, number> = { 'brand-tv': 0.4, 'brand-sport': 0.15, 'brand-superbowl': 0.8, 'bet-web2': 0.2, 'bet-mobile': 0.3, 'bet-ai': 0.25 };
/** notoriety points a brand project gives every live product when it starts showing */
const AWARENESS: Record<string, number> = { 'brand-tv': 10, 'brand-sport': 6, 'brand-superbowl': 22, hq: 5 };

export const PROJECTS: ProjectDef[] = [
  {
    id: 'lab',
    kind: 'lab',
    name: 'Laboratoire de recherche',
    blurb: 'Des chercheurs à plein temps, loin de l’urgence des produits, qui préparent les ruptures de demain.',
    stage: 'scaleup',
    cost: fixed(400_000),
    monthly: (s, data) => round(Math.max(80_000 * priceIndex(s, data), monthlyRevenue(s) * 0.03)),
    days: 120,
    lasts: null,
    cooldown: 365,
    odds: () => ({ fail: 0, low: 0.3, high: 0.2, strengths: { low: 0.5, normal: 1, high: 1.4 } }),
    effects: () => ['Recherches d’innovations environ 40 % plus courtes', 'Chances de réussite des recherches +8 points', 'Parfois une percée : qualité et notoriété de tes produits'],
    risks: (s, data) => [`Des chercheurs moins bons qu’espéré (3 chances sur 10) : effets réduits de moitié`, `${formatMoney(PROJECTS[0].monthly(s, data))} par mois, que tu lances des recherches ou non`],
  },
  {
    id: 'brand-tv',
    kind: 'brand',
    name: 'Campagne télévisée',
    blurb: 'Un spot aux heures de grande écoute, pendant trois mois. Tout le pays découvre tes produits, ou les oublie aussitôt.',
    stage: 'startup',
    cost: fixed(900_000),
    monthly: none,
    days: 45,
    lasts: 90,
    cooldown: 300,
    odds: () => ({ fail: 0, low: 0.25, high: 0.15, strengths: { low: 0.25, normal: 1, high: 2 } }),
    effects: () => [`Nouveaux utilisateurs +${pctText(BOOST['brand-tv'])} pendant trois mois sur tous tes produits`, `Notoriété +${AWARENESS['brand-tv']} points`, 'Réputation +1'],
    risks: () => ['Un spot que personne ne retient (1 chance sur 4) : un quart de l’effet', 'Un spot qui marque les esprits (15 %) : deux fois l’effet', 'Ne rapporte que si tes produits peuvent encore grandir'],
  },
  {
    id: 'brand-sport',
    kind: 'brand',
    name: 'Sponsoring d’un grand club',
    blurb: 'Ton nom sur les maillots d’un club de football pendant deux saisons.',
    stage: 'group',
    cost: fixed(2_500_000),
    monthly: fixed(250_000),
    days: 60,
    lasts: 720,
    cooldown: 900,
    odds: () => ({ fail: 0, low: 0.2, high: 0.2, strengths: { low: 0.5, normal: 1, high: 1.6 } }),
    effects: () => [`Nouveaux utilisateurs +${pctText(BOOST['brand-sport'])} pendant deux ans`, 'Notoriété +6 points au départ, puis +1 par mois', 'Réputation +2'],
    risks: () => ['Le club peut décevoir ou faire scandale (environ 1 chance sur 5 sur deux ans) : réputation −3, effet divisé par deux', 'Le contrat se paie chaque mois pendant deux ans'],
  },
  {
    id: 'brand-superbowl',
    kind: 'brand',
    name: 'Spot pendant le Super Bowl',
    blurb: 'Trente secondes devant cent millions de spectateurs. Le spot dont tout le monde parle le lendemain, ou un gouffre.',
    stage: 'group',
    cost: fixed(6_000_000),
    monthly: none,
    days: 30,
    lasts: 60,
    cooldown: 365,
    odds: () => ({ fail: 0, low: 0.3, high: 0.2, strengths: { low: 0.2, normal: 1, high: 2.2 } }),
    effects: () => [`Nouveaux utilisateurs +${pctText(BOOST['brand-superbowl'])} pendant deux mois`, `Notoriété +${AWARENESS['brand-superbowl']} points`, 'Réputation +3'],
    risks: () => ['Trois chances sur dix que le spot tombe à plat : un cinquième de l’effet', 'Deux sur dix qu’il devienne culte : plus du double'],
  },
  {
    id: 'hq',
    kind: 'hq',
    name: 'Siège emblématique',
    blurb: 'Un bâtiment signé par un grand architecte, qui dit au monde qui tu es.',
    stage: 'group',
    cost: fixed(20_000_000),
    monthly: fixed(120_000),
    days: 540,
    lasts: null,
    cooldown: Infinity,
    odds: () => ({ fail: 0, low: 0.35, high: 0, strengths: { low: 1, normal: 1, high: 1 } }),
    effects: () => ['Réputation +8 à l’inauguration', 'Moral +10 pour toute l’équipe', `Notoriété +${AWARENESS.hq} points pour tes produits`],
    risks: () => ['Un chantier sur trois dérape : 40 % de plus à payer et quatre mois de retard', 'Entretien chaque mois, pour toujours'],
  },
  {
    id: 'lobby',
    kind: 'lobby',
    name: 'Lobbying',
    blurb: 'Des conseillers à Paris et à Bruxelles pour défendre tes intérêts auprès des régulateurs, pendant deux ans.',
    stage: 'group',
    cost: none,
    monthly: fixed(200_000),
    days: 30,
    lasts: 720,
    cooldown: 400,
    odds: () => ({ fail: 0, low: 0, high: 0, strengths: { low: 1, normal: 1, high: 1 } }),
    effects: () => ['Enquêtes antitrust, plaintes sur les données et actions collectives deux fois moins fréquentes', 'Amendes −30 %'],
    risks: () => ['Chaque mois, 2 % de risque que la presse révèle tes pratiques : réputation −8 et fin du programme', 'Ne sert à rien tant que les régulateurs ne te regardent pas'],
  },
  {
    id: 'patents',
    kind: 'patents',
    name: 'Banque de brevets',
    blurb: 'Racheter le portefeuille de brevets d’une société en faillite : une arme contre ceux qui t’attaquent en justice.',
    stage: 'scaleup',
    from: 2002,
    cost: fixed(1_500_000),
    monthly: none,
    days: 60,
    lasts: null,
    cooldown: Infinity,
    odds: () => ({ fail: 0, low: 0.3, high: 0.2, strengths: { low: 0.4, normal: 1, high: 1.6 } }),
    effects: () => ['Procès en brevet environ deux fois moins fréquents', 'Tes concurrents copient tes innovations six mois plus tard', 'Des licences rapportent environ 6 % du prix par an'],
    risks: () => ['La valeur du portefeuille se découvre après l’achat : 3 chances sur 10 qu’il vaille moitié moins'],
  },
  {
    id: 'bet-web2',
    kind: 'bet',
    shift: 'web2',
    name: 'Virage du web participatif',
    blurb: 'Tes utilisateurs écrivent, notent, partagent : refaire tous tes produits autour d’eux.',
    stage: 'scaleup',
    from: 2004.5,
    to: 2008,
    cost: betCost('bet-web2', 700_000, 1.5),
    monthly: none,
    days: 180,
    lasts: 540,
    cooldown: 120,
    odds: betOdds({ from: 2004.5 }),
    effects: () => ['Tous tes produits suivent la vague du web participatif (sinon, ils perdent des utilisateurs à partir de mi-2005)', `Nouveaux utilisateurs +${pctText(BOOST['bet-web2'])} pendant un an et demi`],
    risks: () => ['Tôt, le pari est risqué mais rapporte plus ; tard, il est sûr mais rapporte moins', 'Un échec garde 40 % du travail : le prochain essai coûte moins'],
  },
  {
    id: 'bet-mobile',
    kind: 'bet',
    shift: 'mobile',
    name: 'Tout miser sur le mobile',
    blurb: 'Des applications pour les nouveaux téléphones à écran tactile, avant que tout le monde y soit.',
    stage: 'scaleup',
    from: 2007,
    to: 2012,
    cost: betCost('bet-mobile', 2_500_000, 2),
    monthly: none,
    days: 240,
    lasts: 720,
    cooldown: 120,
    odds: betOdds({ from: 2007 }),
    effects: () => ['Tous tes produits passent sur mobile (sinon, ils perdent des utilisateurs à partir de mi-2008)', `Nouveaux utilisateurs +${pctText(BOOST['bet-mobile'])} pendant deux ans`, 'Revenu par utilisateur +5 % pour toujours'],
    risks: () => ['Tôt, le pari est risqué mais rapporte plus ; tard, il est sûr mais rapporte moins', 'Un échec garde 40 % du travail : le prochain essai coûte moins'],
  },
  {
    id: 'bet-cloud',
    kind: 'bet',
    shift: 'cloud',
    name: 'Bâtir ton propre cloud',
    blurb: 'Une plateforme interne qui fait tourner tous tes produits à la demande.',
    stage: 'scaleup',
    from: 2006,
    to: 2013,
    cost: betCost('bet-cloud', 4_000_000, 2),
    monthly: none,
    days: 300,
    lasts: null,
    cooldown: 120,
    odds: betOdds({ from: 2006 }),
    effects: () => ['Tes services aux entreprises restent dans la course quand tout passe au cloud (à partir de mi-2010)', 'Facture des serveurs −30 % pour toujours'],
    risks: () => ['Tôt, le pari est risqué mais rapporte plus ; tard, il est sûr mais rapporte moins', 'Un échec garde 40 % du travail : le prochain essai coûte moins'],
  },
  {
    id: 'bet-ai',
    kind: 'bet',
    shift: 'ai',
    name: 'Pari sur l’intelligence artificielle',
    blurb: 'Des modèles maison dans chacun de tes produits, avant que l’IA ne rebatte toutes les cartes.',
    stage: 'scaleup',
    from: 2020,
    to: 2027,
    cost: betCost('bet-ai', 15_000_000, 3),
    monthly: none,
    days: 270,
    lasts: 720,
    cooldown: 120,
    odds: betOdds({ from: 2020 }),
    effects: () => ['Tous tes produits passent à l’IA (sinon, ils perdent des utilisateurs à partir de 2023)', `Nouveaux utilisateurs +${pctText(BOOST['bet-ai'])} pendant deux ans`, 'Revenu par utilisateur +10 % pour toujours'],
    risks: () => ['Tôt, le pari est risqué mais rapporte plus ; tard, il est sûr mais rapporte moins', 'Un échec garde 40 % du travail : le prochain essai coûte moins'],
  },
];

const BY_ID = new Map(PROJECTS.map((d) => [d.id, d]));

export function projectDef(id: string): ProjectDef | undefined {
  return BY_ID.get(id);
}

export function projectsOf(a: AmbitionState): ProjectRun[] {
  return (a.projects ??= []);
}

/** chance of success (any strength above 0) */
export function successChance(o: ProjectOdds): number {
  return 1 - o.fail;
}

/** the odds of a project, in words, for its card */
export function oddsText(o: ProjectOdds): string {
  if (o.fail > 0) return `Réussite : ${chanceText(1 - o.fail)}`;
  if (o.low === 0 && o.high === 0) return 'Résultat certain';
  return `Résultat comme prévu : ${chanceText(1 - o.low - o.high)}`;
}

/** why a project cannot start today, or null */
export function projectRefusal(s: GameState, data: GameData, a: AmbitionState, def: ProjectDef | undefined): string | null {
  if (!def) return 'Ce projet n’existe pas.';
  const y = yearOf(s.clock.day);
  if (!atLeast(a, def.stage)) return `${def.name} : il s’ouvre à l’étape ${STAGE_DEFS[def.stage].name}.`;
  if (def.from !== undefined && y < def.from) return `${def.name} : pas avant ${Math.floor(def.from)}.`;
  if (def.to !== undefined && y >= def.to) return `${def.name} : le moment est passé.`;
  const runs = projectsOf(a).filter((r) => r.defId === def.id);
  if (runs.some((r) => r.status === 'running')) return `${def.name} est déjà en cours.`;
  if (def.kind === 'bet' && runs.some((r) => r.status === 'done')) return 'Ce pari est déjà gagné.';
  if ((def.kind === 'lab' || def.kind === 'lobby' || def.kind === 'brand') && activeRuns(s, def.id).length) return `${def.name} : l’effet du précédent dure encore.`;
  const last = runs[0];
  if (last && def.cooldown === Infinity && last.status !== 'failed') return 'Tu l’as déjà fait.';
  if (last && s.clock.day - last.startDay < def.cooldown) return `${def.name} : pas avant le ${formatDay(last.startDay + def.cooldown)}.`;
  const cost = def.cost(s, data);
  const monthly = def.monthly(s, data);
  if (s.company.cash < cost + monthly * 3) return `Il faut ${formatMoney(cost + monthly * 3)} de trésorerie (le prix et trois mois d’avance).`;
  return null;
}

/** starts a project: pays its price, its result comes on readyDay */
export function startProject(s: GameState, ctx: Ctx, a: AmbitionState, def: ProjectDef): ProjectRun {
  const cost = def.cost(s, ctx.data);
  if (cost > 0) ctx.book('projects', cost);
  const run: ProjectRun = {
    id: ctx.id('pj'),
    defId: def.id,
    startDay: s.clock.day,
    readyDay: s.clock.day + def.days,
    status: 'running',
    spent: cost,
    monthly: def.monthly(s, ctx.data),
    strength: 0,
    untilDay: null,
    outcome: [`Lancé le ${formatDay(s.clock.day)} pour ${formatMoney(cost)}${def.monthly(s, ctx.data) ? `, puis ${formatMoney(def.monthly(s, ctx.data))} par mois` : ''}.`],
  };
  projectsOf(a).unshift(run);
  if (a.projects!.length > 30) a.projects!.length = 30;
  ctx.log(`${s.company.name} lance « ${def.name} » (${formatMoney(cost)})`, 'money');
  return run;
}

/** stops a project that costs every month (lab, lobbying, sponsoring): the cost and the effect end */
export function stopProject(s: GameState, ctx: Ctx, run: ProjectRun): string | null {
  const def = projectDef(run.defId);
  if (!def || !run.monthly) return 'Ce projet ne s’arrête pas : il est déjà payé.';
  if (run.status !== 'running' && run.status !== 'done') return 'Ce projet est déjà terminé.';
  run.status = 'stopped';
  run.untilDay = s.clock.day;
  run.outcome.push(`Arrêté le ${formatDay(s.clock.day)}.`);
  ctx.log(`${def.name} : arrêté`, 'money');
  return null;
}

function draw(ctx: Ctx, o: ProjectOdds): { strength: number; result: 'fail' | 'low' | 'normal' | 'high' } {
  const r = ctx.rng.next();
  if (r < o.fail) return { strength: 0, result: 'fail' };
  if (r < o.fail + o.low) return { strength: o.strengths.low, result: 'low' };
  if (r < o.fail + o.low + o.high) return { strength: o.strengths.high, result: 'high' };
  return { strength: o.strengths.normal, result: 'normal' };
}

function liveProducts(s: GameState): Product[] {
  return s.products.filter((p) => p.stage === 'live' && !isBrick(p));
}

const RESULT_TEXT: Record<string, Record<'low' | 'normal' | 'high', string>> = {
  lab: { low: 'Les chercheurs recrutés sont moins bons qu’espéré : le laboratoire tourne à moitié.', normal: 'Le laboratoire ouvre avec une belle équipe.', high: 'Tu as attiré des chercheurs de premier plan : le laboratoire dépasse tes espoirs.' },
  'brand-tv': { low: 'Le spot passe inaperçu.', normal: 'Le spot fait son effet.', high: 'Le spot marque les esprits : tout le monde en parle.' },
  'brand-sport': { low: 'Le club traverse une saison terne : peu de visibilité.', normal: 'Le club tient son rang : ton nom est partout.', high: 'Le club gagne le championnat : ton nom est sur toutes les photos.' },
  'brand-superbowl': { low: 'Le spot tombe à plat.', normal: 'Le spot fait parler de toi.', high: 'Le spot devient culte : on le cite partout.' },
  patents: { low: 'Le portefeuille vaut moins qu’annoncé : peu de brevets solides.', normal: 'Le portefeuille tient ses promesses.', high: 'Le portefeuille cache des brevets essentiels.' },
};

/** the result of a project is known: drawn, applied, told */
function deliver(s: GameState, ctx: Ctx, run: ProjectRun, def: ProjectDef): void {
  const odds = def.odds(s, ctx.data);
  const { strength, result } = draw(ctx, odds);
  const name = s.company.name;
  if (def.kind === 'hq' && result === 'low' && !run.outcome.some((x) => x.startsWith('Le chantier dérape'))) {
    // overrun: 40 % more and four months late, then it opens
    const extra = round(run.spent * 0.4);
    ctx.book('projects', extra);
    run.spent += extra;
    run.readyDay = s.clock.day + 120;
    run.outcome.push(`Le chantier dérape : ${formatMoney(extra)} de plus et quatre mois de retard.`);
    ctx.notify(`Le chantier de ton siège dérape : ${formatMoney(extra)} de plus et quatre mois de retard.`, 'money', { tab: 'ambitions', id: 'projects' });
    return;
  }
  run.strength = strength;
  if (result === 'fail') {
    run.status = 'failed';
    run.untilDay = s.clock.day;
    run.outcome.push('Le pari échoue : l’argent est perdu, mais une partie du travail servira au prochain essai.');
    for (const p of s.people) if (!p.founder) p.morale = clamp(p.morale - 5, 0, 100);
    ctx.notify(`${def.name} : le pari échoue. Le prochain essai coûtera moins.`, 'money', { tab: 'ambitions', id: 'projects' });
    ctx.log(`${def.name} : échec`, 'money');
    return;
  }
  run.status = 'done';
  run.untilDay = def.lasts === null ? null : s.clock.day + def.lasts;
  const text = RESULT_TEXT[def.id]?.[result] ?? (def.kind === 'bet' ? `Pari réussi${strength >= 1.2 ? ', et en avance sur tout le monde' : strength < 0.9 ? ', mais tard' : ''}.` : 'Projet livré.');
  run.outcome.push(text);
  const products = liveProducts(s);
  const aw = AWARENESS[def.id];
  if (aw) for (const p of products) addAwareness(p, aw * (def.kind === 'hq' ? 1 : strength));
  if (def.id === 'brand-tv') s.founder.reputation = Math.min(100, s.founder.reputation + 1);
  if (def.id === 'brand-sport') s.founder.reputation = Math.min(100, s.founder.reputation + 2);
  if (def.id === 'brand-superbowl') s.founder.reputation = Math.min(100, s.founder.reputation + Math.round(3 * strength));
  if (def.id === 'hq') {
    s.founder.reputation = Math.min(100, s.founder.reputation + 8);
    for (const p of s.people) p.morale = clamp(p.morale + 10, 0, 100);
    ctx.news({ title: `${name} inaugure son siège`, body: `Le nouveau siège de ${name} attire les photographes et les candidats.`, effect: 'Ta réputation et le moral de ton équipe montent.', tag: 'company' });
  }
  if (def.kind === 'bet') {
    s.founder.reputation = Math.min(100, s.founder.reputation + 2);
    ctx.news({ title: `${name} réussit son pari : ${def.name.toLowerCase()}`, body: `${name} a refait ses produits à temps.`, effect: 'Tes produits suivent la nouvelle vague.', tag: 'company' });
  }
  ctx.notify(`${def.name} : ${text.charAt(0).toLowerCase()}${text.slice(1)}`, 'money', { tab: 'ambitions', id: 'projects' });
}

/** users won each day thanks to the brand campaigns and the bets running (share of the users won), by product */
export function projectBoost(s: GameState): number {
  let k = 0;
  for (const r of activeRuns(s)) {
    const b = BOOST[r.defId];
    if (b) k += b * r.strength;
  }
  return k;
}

/** daily: results due, and the boost of the campaigns and bets on the users won */
export function projectsDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const runs = a.projects;
  if (!runs?.length) return;
  for (const run of runs) {
    if (run.status !== 'running' || s.clock.day < run.readyDay) continue;
    const def = projectDef(run.defId);
    if (def) deliver(s, ctx, run, def);
  }
  const boost = projectBoost(s);
  if (boost > 0) {
    for (const p of liveProducts(s)) {
      const won = Math.max(0, p.gain ?? 0) + p.users * 0.0004;
      p.users += Math.round(won * boost);
    }
  }
}

/** monthly: costs of what runs, the risks drawn each month, the lab's breakthroughs, the licences, the cloud saving */
export function projectsMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const runs = a.projects;
  if (!runs?.length) return;
  const day = s.clock.day;
  for (const run of runs) {
    const def = projectDef(run.defId);
    if (!def) continue;
    const active = run.status === 'done' && (run.untilDay === null || run.untilDay >= day);
    const paying = run.monthly > 0 && (run.status === 'running' || active);
    if (paying) {
      ctx.book('projects', run.monthly);
      run.spent += run.monthly;
    }
    if (!active) {
      if (run.status === 'done' && run.untilDay !== null && run.untilDay < day && !run.outcome.some((x) => x.startsWith('Terminé'))) run.outcome.push(`Terminé le ${formatDay(run.untilDay)}.`);
      continue;
    }
    if (def.id === 'lab' && ctx.rng.chance(0.05 * run.strength)) {
      for (const p of liveProducts(s)) {
        p.quality = clamp(p.quality + 3, 0, 100);
        addAwareness(p, 4);
      }
      s.founder.reputation = Math.min(100, s.founder.reputation + 2);
      run.outcome.push(`Percée du laboratoire le ${formatDay(day)} : qualité et notoriété de tes produits en hausse.`);
      ctx.news({ title: `Percée au laboratoire de ${s.company.name}`, body: 'Les chercheurs publient un résultat remarqué, déjà dans tes produits.', effect: 'Qualité +3 et notoriété de tes produits, réputation +2.', tag: 'company' });
    }
    if (def.id === 'brand-sport') {
      for (const p of liveProducts(s)) addAwareness(p, 1 * run.strength);
      if (ctx.rng.chance(0.01)) {
        run.strength /= 2;
        s.founder.reputation = Math.max(0, s.founder.reputation - 3);
        run.outcome.push(`Scandale au club le ${formatDay(day)} : réputation −3, la visibilité est divisée par deux.`);
        ctx.notify('Le club que tu sponsorises fait scandale : ta réputation en souffre.', 'world', { tab: 'ambitions', id: 'projects' });
      }
    }
    if (def.id === 'lobby' && ctx.rng.chance(0.02)) {
      run.status = 'failed';
      run.untilDay = day;
      s.founder.reputation = Math.max(0, s.founder.reputation - 8);
      run.outcome.push(`Révélations de la presse le ${formatDay(day)} : réputation −8, le programme s’arrête.`);
      ctx.news({ title: `Les lobbyistes de ${s.company.name} au cœur d’une polémique`, body: 'Un quotidien publie les notes de tes conseillers auprès des régulateurs.', effect: 'Ta réputation chute et ton programme de lobbying s’arrête.', tag: 'company' });
    }
    if (def.id === 'patents') {
      const income = Math.round((run.spent * 0.06 * run.strength) / 12);
      if (income > 0) ctx.book('revenue', income);
    }
  }
  // the cloud bet: part of the server bill booked by the finance close comes back
  const saving = runs.find((r) => r.defId === 'bet-cloud' && r.status === 'done');
  if (saving) {
    const back = Math.round(monthlyServerCost(s, ctx.data) * Math.min(0.45, 0.3 * saving.strength));
    if (back > 0) ctx.book('servers', -back);
  }
}

/** the projects to show: open ones (with the reason when they cannot start), then the others of the stage to come */
export function projectsView(s: GameState, data: GameData, a: AmbitionState): { def: ProjectDef; reason: string | null; cost: number; monthly: number; odds: ProjectOdds; runs: ProjectRun[] }[] {
  const y = yearOf(s.clock.day);
  return PROJECTS.filter((d) => (d.to === undefined || y < d.to) && (d.from === undefined || y >= d.from - 1.5))
    .map((def) => ({ def, reason: projectRefusal(s, data, a, def), cost: def.cost(s, data), monthly: def.monthly(s, data), odds: def.odds(s, data), runs: (a.projects ?? []).filter((r) => r.defId === def.id) }));
}
