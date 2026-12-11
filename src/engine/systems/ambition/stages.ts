// Growth stages of the company: garage, startup, scale-up, group, tech giant. Each has visible conditions, unlocks
// something concrete, and raises the expectations (investors' pressure, exposure to crises, overheads).
import type { AmbitionState, StageId } from '../../core/ambitionTypes';
import type { GameData, GameState, Id } from '../../core/types';
import { formatMoney, formatNumber } from '../../core/util';
import { monthlyRevenue } from '../finance/selectors';
import { isBrick } from '../platforms/rules';

export const STAGES: StageId[] = ['garage', 'startup', 'scaleup', 'group', 'giant'];

export interface StageDef {
  id: StageId;
  name: string;
  blurb: string;
  /** what it opens, in a few words each */
  unlocks: string[];
  /** what it changes in the expectations */
  expectations: string[];
  /** exposure to crises (1 = normal), see AmbitionState.exposure */
  exposure: number;
  /** overheads (lawyers, accountants, compliance, management), € per month in France in 2000 */
  structure: number;
  /** foreign countries the company can run at most */
  maxCountries: number;
  /** biggest acquisition allowed, share of the company's own valuation */
  acquisitionCap: number;
}

export const STAGE_DEFS: Record<StageId, StageDef> = {
  garage: {
    id: 'garage',
    name: 'Garage',
    blurb: 'Une idée, un ordinateur et beaucoup de café.',
    unlocks: ['Prêt bancaire et business angels'],
    expectations: ['Personne ne t’attend encore : tu as le droit à l’erreur'],
    exposure: 0.6,
    structure: 0,
    maxCountries: 0,
    acquisitionCap: 0,
  },
  startup: {
    id: 'startup',
    name: 'Startup',
    blurb: 'Un produit qui trouve son public et une petite équipe.',
    unlocks: ['Fonds d’investissement (série A)', 'Premières offres de rachat', 'Pépinière et petits bureaux'],
    expectations: ['Les fonds qui entrent imposent des objectifs de croissance', 'Les crises te touchent davantage'],
    exposure: 0.8,
    structure: 0,
    maxCountries: 0,
    acquisitionCap: 0,
  },
  scaleup: {
    id: 'scaleup',
    name: 'Scale-up',
    blurb: 'La croissance s’accélère : il faut structurer.',
    unlocks: ['Séries B et suivantes', 'Rachat de concurrents', 'Un pays étranger', 'Immeuble de bureaux', 'Cap stratégique (spécialiste ou diversifié)'],
    expectations: ['Frais de structure : juristes, comptables, ressources humaines', 'Exposition normale aux crises'],
    exposure: 1,
    structure: 4000,
    maxCountries: 1,
    acquisitionCap: 0.5,
  },
  group: {
    id: 'group',
    name: 'Groupe',
    blurb: 'Plusieurs activités, plusieurs pays, un vrai siège.',
    unlocks: ['Introduction en Bourse', 'Rachats plus gros', 'Jusqu’à trois pays étrangers', 'Campus'],
    expectations: ['Frais de siège bien plus lourds', 'Les géants te regardent comme une proie ou une menace', 'Crises plus coûteuses'],
    exposure: 1.2,
    structure: 30000,
    maxCountries: 3,
    acquisitionCap: 1,
  },
  giant: {
    id: 'giant',
    name: 'Géant de la tech',
    blurb: 'Tu joues dans la cour des plus grands.',
    unlocks: ['Rachats sans limite de taille', 'Pays sans limite', 'Tour de bureaux'],
    expectations: ['Un siège de géant à payer', 'Régulateurs et concurrents te surveillent', 'Chaque crise te coûte cher'],
    exposure: 1.45,
    structure: 180000,
    maxCountries: 99,
    acquisitionCap: 99,
  },
};

/** team each stage asks for (people, founder included) */
export const STAGE_TEAM: Record<StageId, number> = { garage: 1, startup: 3, scaleup: 15, group: 40, giant: 150 };

/** offices that need a stage (others are open from the garage) */
export const OFFICE_STAGE: Record<Id, StageId> = { building: 'scaleup', campus: 'group', tower: 'giant' };

export function stageIndex(id: StageId): number {
  return STAGES.indexOf(id);
}

export function atLeast(a: AmbitionState | undefined, id: StageId): boolean {
  return stageIndex(a?.stage ?? 'garage') >= stageIndex(id);
}

export function nextStage(id: StageId): StageId | null {
  return STAGES[stageIndex(id) + 1] ?? null;
}

// ——— the company's figures ———

export interface CompanyMetrics {
  /** users of the live products and of the subsidiaries */
  users: number;
  /** revenue of the last closed month (subsidiaries included), € */
  revenue: number;
  /** people in the company, founder included (hired and arrived) */
  team: number;
  /** live products (bricks included) */
  products: number;
  /** activities: distinct markets of the live products and the subsidiaries */
  activities: number;
  /** countries: home plus the foreign ones opened */
  countries: number;
  reputation: number;
  /** markets where the group (products and subsidiaries) has more users than any rival */
  leaderIn: number;
  /** the main market (most users): its id and the group's share of it */
  main: { typeId: Id; share: number } | null;
}

/** users of the group (products and subsidiaries) and of the biggest rival in each market where it is present */
export function marketPositions(s: GameState): { typeId: Id; mine: number; rival: number; total: number }[] {
  const owned = new Set((s.ambition?.subsidiaries ?? []).map((x) => x.competitorId));
  const types = new Set<Id>();
  for (const p of s.products) if (p.stage === 'live' && !isBrick(p)) types.add(p.typeId);
  for (const c of s.competitors) if (owned.has(c.id) && c.alive) types.add(c.typeId);
  const out: { typeId: Id; mine: number; rival: number; total: number }[] = [];
  for (const typeId of types) {
    let mine = 0;
    let rival = 0;
    let total = 0;
    for (const p of s.products) if (p.stage === 'live' && p.typeId === typeId) {
      mine += p.users;
      total += p.users;
    }
    for (const c of s.competitors) {
      if (!c.alive || c.typeId !== typeId) continue;
      total += c.users;
      if (owned.has(c.id)) mine += c.users;
      else rival = Math.max(rival, c.users);
    }
    out.push({ typeId, mine, rival, total });
  }
  return out;
}

export function companyMetrics(s: GameState): CompanyMetrics {
  const owned = new Set((s.ambition?.subsidiaries ?? []).map((x) => x.competitorId));
  const live = s.products.filter((p) => p.stage === 'live');
  const subs = s.competitors.filter((c) => owned.has(c.id) && c.alive);
  const positions = marketPositions(s);
  const main = [...positions].sort((a, b) => b.mine - a.mine)[0];
  return {
    users: live.reduce((a, p) => a + p.users, 0) + subs.reduce((a, c) => a + c.users, 0),
    revenue: monthlyRevenue(s),
    team: s.people.filter((p) => p.hiredDay <= s.clock.day).length,
    products: live.length,
    activities: positions.length,
    countries: 1 + (s.ambition?.markets.length ?? 0),
    reputation: s.founder.reputation,
    leaderIn: positions.filter((x) => x.mine > 0 && x.mine > x.rival).length,
    main: main && main.mine > 0 ? { typeId: main.typeId, share: main.total > 0 ? main.mine / main.total : 0 } : null,
  };
}

// ——— conditions ———

export interface Requirement {
  id: string;
  label: string;
  /** where the company stands, shown to the player */
  now: string;
  ok: boolean;
  /** 0..1 */
  progress: number;
}

function req(id: string, label: string, value: number, target: number, show: (v: number) => string): Requirement {
  return { id, label, now: show(value), ok: value >= target, progress: target > 0 ? Math.max(0, Math.min(1, value / target)) : 1 };
}

const money = (v: number) => formatMoney(v);
const count = (v: number) => formatNumber(Math.round(v));

/** what a stage asks; the specialist's course (focus) replaces the number of activities by the leadership of its market */
export function stageRequirements(s: GameState, _data: GameData, stage: StageId, m: CompanyMetrics = companyMetrics(s)): Requirement[] {
  const focus = s.ambition?.strategy === 'focus';
  switch (stage) {
    case 'garage':
      return [];
    case 'startup':
      return [
        req('products', 'Un produit en ligne', m.products, 1, (v) => (v ? 'c’est fait' : 'pas encore')),
        req('users', '5 000 utilisateurs', m.users, 5000, count),
        req('revenue', '3 000 € de revenus par mois', m.revenue, 3000, money),
        req('team', `Une équipe de ${STAGE_TEAM.startup}`, m.team, STAGE_TEAM.startup, count),
      ];
    case 'scaleup':
      return [
        req('users', '150 000 utilisateurs', m.users, 150000, count),
        req('revenue', '60 000 € de revenus par mois', m.revenue, 60000, money),
        req('team', `Une équipe de ${STAGE_TEAM.scaleup}`, m.team, STAGE_TEAM.scaleup, count),
        req('reputation', 'Réputation de 45', m.reputation, 45, (v) => `${Math.round(v)} sur 100`),
      ];
    case 'group': {
      const list = [
        req('revenue', '600 000 € de revenus par mois', m.revenue, 600000, money),
        req('team', `Une équipe de ${STAGE_TEAM.group}`, m.team, STAGE_TEAM.group, count),
        req('countries', 'Présent dans 2 pays', m.countries, 2, count),
        req('reputation', 'Réputation de 60', m.reputation, 60, (v) => `${Math.round(v)} sur 100`),
      ];
      if (focus) {
        const share = m.main?.share ?? 0;
        list.splice(2, 0, { ...req('leader', 'Spécialiste : 40 % de ton marché', share, 0.4, (v) => `${Math.round(v * 100)} %`), ok: share >= 0.4 && m.leaderIn >= 1 });
      } else list.splice(2, 0, req('activities', 'Deux activités (produits ou filiales)', m.activities, 2, count));
      return list;
    }
    case 'giant': {
      const list = [
        req('revenue', '5 M€ de revenus par mois', m.revenue, 5_000_000, money),
        req('team', `Une équipe de ${STAGE_TEAM.giant}`, m.team, STAGE_TEAM.giant, count),
        req('countries', 'Présent dans 4 pays', m.countries, 4, count),
        req('reputation', 'Réputation de 75', m.reputation, 75, (v) => `${Math.round(v)} sur 100`),
      ];
      if (focus) list.splice(2, 0, req('users', 'Spécialiste : 5 millions d’utilisateurs', m.users, 5_000_000, count), req('leader', 'Numéro un de ton marché', m.leaderIn, 1, count));
      else list.splice(2, 0, req('activities', 'Trois activités', m.activities, 3, count), req('leader', 'Numéro un sur 2 marchés', m.leaderIn, 2, count));
      return list;
    }
  }
}

export function stageReady(s: GameState, data: GameData, stage: StageId, m?: CompanyMetrics): boolean {
  return stageRequirements(s, data, stage, m).every((r) => r.ok);
}

/** overall progress toward a stage, 0..1 (average of its conditions) */
export function stageProgress(s: GameState, data: GameData, stage: StageId, m?: CompanyMetrics): number {
  const list = stageRequirements(s, data, stage, m);
  return list.length ? list.reduce((a, r) => a + r.progress, 0) / list.length : 1;
}
