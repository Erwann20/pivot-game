// Living features: each live feature has a level (1 to 5, each with a name), a usage (share of the users who use it), a
// satisfaction, its own bugs and debt (its share of the product's) and a server load. The player improves what is used,
// rebuilds what disappoints, retires what nobody uses. The usage figures are blurred without a measuring tool.
//
// Bugs and debt stay counted on the product (every other system reads p.bugs and p.debt); a feature's own share comes
// from how much code it holds, how it was built (fast mode leaves more) and how old the code is. Rebuilding a feature
// takes its share of the debt away; retiring it takes its share of the bugs and debt.
import type { Ctx } from '../../core/ctx';
import type { FeatureDef, FeatureGroup, FeatureState, GameData, GameState, Id, InventionOutcome, Product } from '../../core/types';
import { clamp, formatNumber, monthIndex, yearOf } from '../../core/util';
import { LEVEL_VALUE } from '../market/model';
import { inventionOf } from './invent-rules';
import { featureDef, isPolished, typeOf } from './rules';
import { blurred, featureMood, usagePrecision } from './featureSignals';
import { ensureOps } from './ops';

// ——— tuning ———

/** highest level of a feature */
export const MAX_LEVEL = 5;
/** work of an improvement, as a share of the feature's own work, by level reached */
export const IMPROVE_WORK: Record<number, number> = { 2: 0.5, 3: 0.8, 4: 1.15, 5: 1.6 };
/** work of a rebuild, as a share of the feature's own work */
export const REWORK_WORK = 0.6;
/** satisfaction points of a feature by level (index = level) */
export const LEVEL_SAT = [0, 0, 6, 10, 13, 15];
/** satisfaction points of a rebuilt feature, fading over REBUILT_DAYS */
export const REBUILT_SAT = 10;
export const REBUILT_DAYS = 720;
/** share of a feature's debt a rebuild takes away, and of its bugs */
export const REWORK_DEBT = 0.9;
export const REWORK_BUGS = 0.8;
/** days for a feature added to a live product to reach its full usage */
export const ADOPTION_DAYS = 45;
/** users lost when a feature is retired: share of the users × usage² (the users who relied on it) */
export const RETIRE_LOSS = 0.08;
/** satisfaction points lost when a feature is retired, × its usage */
export const RETIRE_SAT = 10;
/** daily smoothing of the usage and the satisfaction */
const USE_DRIFT = 0.08;
const SAT_DRIFT = 0.1;

// ——— names ———

/** adjectives of the levels 2 to 5 by family of feature (« Recherche par catégorie, version avancée »); the last one
 *  is the one before 2016, then the one of the AI era */
const LEVEL_WORDS: Record<FeatureGroup, [string, string, string, [string, string]]> = {
  essential: ['soignée', 'avancée', 'personnalisée', ['experte', 'assistée par IA']],
  growth: ['enrichie', 'sociale', 'personnalisée', ['prédictive', 'pilotée par IA']],
  revenue: ['optimisée', 'avancée', 'sur mesure', ['experte', 'pilotée par IA']],
  tech: ['optimisée', 'instantanée', 'automatisée', ['experte', 'par IA']],
};
/** year from which the top level takes its AI name */
export const AI_YEAR = 2016;

/** dedicated names of the flagship features, levels 2 to 5 (the last as [before AI_YEAR, after]) */
const FLAGSHIP: Record<Id, [string, string, string, [string, string]]> = {
  search: ['Recherche avancée', 'Recherche instantanée', 'Recherche personnalisée', ['Recherche intelligente', 'Recherche par IA']],
  'x-search': ['Recherche avancée', 'Recherche instantanée', 'Recherche personnalisée', ['Recherche intelligente', 'Recherche par IA']],
  accounts: ['Profils enrichis', 'Espace personnel complet', 'Comptes synchronisés partout', ['Espace personnel intelligent', 'Espace personnel assisté par IA']],
  'x-accounts': ['Profils enrichis', 'Espace personnel complet', 'Comptes synchronisés partout', ['Espace personnel intelligent', 'Espace personnel assisté par IA']],
  messaging: ['Messagerie avec pièces jointes', 'Messagerie instantanée', 'Messagerie avec traduction', ['Messagerie avec réponses suggérées', 'Messagerie avec réponses par IA']],
  alerts: ['Alertes quotidiennes', 'Alertes en temps réel', 'Alertes personnalisées', ['Alertes prédictives', 'Alertes par IA']],
  photos: ['Galerie de photos', 'Photos en haute définition', 'Photos retouchées automatiquement', ['Photos analysées automatiquement', 'Photos améliorées par IA']],
  listings: ['Publication guidée', 'Publication express', 'Publication assistée', ['Publication automatique', 'Publication rédigée par IA']],
  'x-reco': ['Recommandations par thème', 'Recommandations en temps réel', 'Recommandations sur mesure', ['Recommandations prédictives', 'Recommandations par IA']],
  'x-newsletter': ['Lettre thématique', 'Lettre personnalisée', 'Lettre envoyée au bon moment', ['Lettre prédictive', 'Lettre rédigée par IA']],
  'x-help': ['Aide illustrée', 'Aide contextuelle', 'Aide personnalisée', ['Aide experte', 'Aide par IA']],
  map: ['Carte détaillée', 'Carte en temps réel', 'Carte personnalisée', ['Carte prédictive', 'Carte par IA']],
  'x-map': ['Carte détaillée', 'Carte en temps réel', 'Carte personnalisée', ['Carte prédictive', 'Carte par IA']],
};

/** the name of a feature at a level: its own name at level 1, a dedicated name for the flagship features, else its name
 *  with the adjective of its family (« Comptes membres, version avancée ») */
export function levelName(def: Pick<FeatureDef, 'id' | 'name' | 'group'>, level: number, year: number): string {
  const lv = clamp(Math.round(level), 1, MAX_LEVEL);
  if (lv <= 1) return def.name;
  const pick = (words: [string, string, string, [string, string]]) => {
    const w = words[lv - 2];
    return typeof w === 'string' ? w : w[year >= AI_YEAR ? 1 : 0];
  };
  const own = FLAGSHIP[def.id];
  if (own) return pick(own);
  return `${def.name}, version ${pick(LEVEL_WORDS[def.group ?? 'essential'])}`;
}

/** ids of the flagship features with a dedicated name at each level */
export const FLAGSHIP_IDS = Object.keys(FLAGSHIP);

// ——— weights: code, bugs, debt ———

export function liveFeatures(p: Product): FeatureState[] {
  return p.features.filter((f) => f.status === 'live');
}

function workSum(w: FeatureState['total']): number {
  return Object.values(w).reduce((a: number, v) => a + (v ?? 0), 0);
}

/** how much code a live feature holds: its work, more with each level */
export function codeSize(f: FeatureState): number {
  return Math.max(10, workSum(f.total)) * (1 + 0.35 * ((f.level ?? 1) - 1));
}

/** years since the feature's code was written (rebuilt, added live, or the product's launch) */
export function codeAge(s: GameState, p: Product, f: FeatureState): number {
  const from = f.life?.rebuiltDay ?? f.life?.liveDay ?? p.launchDay ?? p.createdDay;
  return Math.max(0, (s.clock.day - from) / 365);
}

const fastFactor = (f: FeatureState, k: number) => (f.mode === 'fast' ? k : 1);

/** share weights of the product's debt and bugs held by each live feature */
export function featureWeights(s: GameState, p: Product): { debt: Map<Id, number>; bugs: Map<Id, number>; sumDebt: number; sumBugs: number; n: number } {
  const debt = new Map<Id, number>();
  const bugs = new Map<Id, number>();
  let sumDebt = 0;
  let sumBugs = 0;
  const live = liveFeatures(p);
  for (const f of live) {
    const code = codeSize(f);
    const d = code * fastFactor(f, 2.5) * (0.5 + codeAge(s, p, f));
    const b = code * fastFactor(f, 2.2) * (0.3 + (f.life?.use ?? 0.5));
    debt.set(f.id, d);
    bugs.set(f.id, b);
    sumDebt += d;
    sumBugs += b;
  }
  return { debt, bugs, sumDebt, sumBugs, n: live.length };
}

/** a feature's own bugs (its share of the product's) and own debt (0..100, the product's debt where its code is
 *  average, more where it is older or was rushed) */
export function featureHealth(s: GameState, p: Product, f: FeatureState, w = featureWeights(s, p)): { bugs: number; debt: number; debtShare: number; bugShare: number } {
  const bugShare = w.sumBugs > 0 ? (w.bugs.get(f.id) ?? 0) / w.sumBugs : 0;
  const debtShare = w.sumDebt > 0 ? (w.debt.get(f.id) ?? 0) / w.sumDebt : 0;
  return { bugs: p.bugs * bugShare, debt: Math.min(100, p.debt * debtShare * w.n), debtShare, bugShare };
}

// ——— usage and satisfaction ———

const OUTCOME_APPEAL: Record<InventionOutcome, number> = { flop: 0.15, fair: 0.4, hit: 0.65 };

/** 0..1: how much the product's users want this feature (its value for each segment, weighted by their size) */
export function featureAppeal(data: GameData, p: Product, featureId: Id): number {
  const inv = inventionOf(p, featureId);
  if (inv) return inv.innovationId ? 0.6 : OUTCOME_APPEAL[inv.outcome ?? 'fair'];
  const type = typeOf(data, p);
  const def = featureDef(data, p, featureId);
  if (!type || !def) return 0.4;
  let r = 0;
  let w = 0;
  for (const seg of type.segments) {
    r += seg.share * Math.min(10, def.value[seg.id] ?? 0);
    w += seg.share;
  }
  return w > 0 ? r / w / 10 : 0.4;
}

/** usage the feature tends to: its appeal, how easy it is to find (core features are in front, a better level and a
 *  designer's polish make it visible), the product's quality, the feature's satisfaction, the days since it went live */
export function usageTarget(s: GameState, data: GameData, p: Product, f: FeatureState): number {
  const def = featureDef(data, p, f.id);
  const appeal = featureAppeal(data, p, f.id);
  const level = f.level ?? 1;
  const discover = def?.core ? 1 : clamp(0.6 + 0.08 * (level - 1) + (isPolished(f) ? 0.1 : 0) + (def?.group === 'growth' ? 0.05 : 0), 0, 1);
  const quality = clamp(0.9 + (0.25 * (p.quality - 60)) / 40, 0.6, 1.1);
  const sat = clamp(0.7 + (0.3 * (f.life?.sat ?? 70)) / 70, 0.6, 1.15);
  const adopt = f.life?.liveDay !== undefined ? clamp(0.2 + (s.clock.day - f.life.liveDay) / ADOPTION_DAYS, 0.2, 1) : 1;
  return clamp(1.15 * Math.pow(appeal, 0.8) * discover * quality * sat * adopt, 0.02, 0.97);
}

/** satisfaction a plain feature has in this product (its quality) */
export function satBase(p: Product): number {
  return clamp(0.55 * p.quality + 32, 5, 95);
}

/** satisfaction the feature tends to: the product's quality, plus its level, a recent rebuild, a designer's polish,
 *  minus its own debt and bugs above the product's average */
export function satTarget(s: GameState, p: Product, f: FeatureState, w = featureWeights(s, p)): number {
  const h = featureHealth(s, p, f, w);
  const rebuilt = f.life?.rebuiltDay !== undefined ? REBUILT_SAT * clamp(1 - (s.clock.day - f.life.rebuiltDay) / REBUILT_DAYS, 0, 1) : 0;
  const bugsRel = w.n > 0 ? h.bugShare * w.n : 1;
  const bugs = 4 * clamp(bugsRel - 1, -1, 2) * Math.min(1, p.bugs / 10);
  const dev = LEVEL_SAT[f.level ?? 1] + rebuilt + (isPolished(f) ? 3 : 0) - 0.15 * (h.debt - p.debt) - bugs;
  return clamp(satBase(p) + dev, 3, 100);
}

/** a day of the live features of a live product: usage and satisfaction drift toward their targets */
export function featuresDay(s: GameState, ctx: Ctx, p: Product): void {
  if (p.stage !== 'live') return;
  const w = featureWeights(s, p);
  for (const f of liveFeatures(p)) {
    const base = satBase(p);
    if (!f.life) {
      // an older save, or a feature built before the launch: settled at once
      f.life = { use: 0.5, sat: base, base };
      f.life.use = usageTarget(s, ctx.data, p, f);
      f.life.sat = satTarget(s, p, f, w);
      continue;
    }
    f.life.base = base;
    f.life.use += (usageTarget(s, ctx.data, p, f) - f.life.use) * USE_DRIFT;
    f.life.sat += (satTarget(s, p, f, w) - f.life.sat) * SAT_DRIFT;
  }
}

/** a feature goes live: on a live product its usage ramps up from now */
export function featureWentLive(s: GameState, p: Product, f: FeatureState): void {
  if (p.stage !== 'live') return;
  const base = satBase(p);
  f.life = { use: 0.05, sat: base, base, liveDay: s.clock.day };
}

// ——— server load (read by the infrastructure system) ———

/** features that weigh more on the servers than their size says */
const HEAVY: Record<Id, number> = {
  'x-realtime': 2, realtime: 2, 'x-reco': 1.5, 'x-ml': 2.5, 'x-map': 1.5, map: 1.5, 'video-ads': 2, video: 2.2,
  'photo-search': 2.5, 'x-ai-assistant': 3, 'x-ai-search': 3, 'x-ai-content': 3, 'x-ai-agent': 4, 'live-shopping': 2.5,
};

/** server load units of a live feature: its usage × its code (dev work) × level, heavier for some */
export function featureLoadUnits(f: FeatureState): number {
  if (f.status !== 'live') return 0;
  const dev = Math.max(20, f.total.dev ?? workSum(f.total));
  return (f.life?.use ?? 0.5) * (dev / 100) * (1 + 0.15 * ((f.level ?? 1) - 1)) * (HEAVY[f.id] ?? 1);
}

/** share of the product's feature load each live feature makes, 0..1 */
export function featureLoadShares(p: Product): Map<Id, number> {
  const out = new Map<Id, number>();
  const live = liveFeatures(p);
  const total = live.reduce((a, f) => a + featureLoadUnits(f), 0);
  for (const f of live) out.set(f.id, total > 0 ? featureLoadUnits(f) / total : 0);
  return out;
}

/** multiplier on the server load of a product from its live features: 1 for the core features of its type at level 1,
 *  more with heavy, popular or improved features, less once some are retired (0.5 to 3). Pure: reads the cached usage.
 *  For the infrastructure system (servers needed per user); the products system itself doesn't apply it. */
export function featureLoadFactor(data: GameData, p: Product): number {
  const type = typeOf(data, p);
  const total = liveFeatures(p).reduce((a, f) => a + featureLoadUnits(f), 0);
  const ref = (type?.features ?? []).filter((d) => d.core).reduce((a, d) => a + 0.85 * (Math.max(20, d.work.dev ?? 0) / 100), 0);
  if (ref <= 0) return 1;
  return clamp(0.5 + (0.5 * total) / ref, 0.5, 3);
}

// ——— the sheet of a feature ———

export interface FeatureView {
  id: Id;
  def: FeatureDef;
  level: number;
  /** name at its level, and at the next level (null at the top) */
  name: string;
  nextName: string | null;
  /** true usage 0..1, and what the player sees of it */
  use: number;
  useShown: { lo: number; hi: number; exact: boolean };
  sat: number;
  satShown: { lo: number; hi: number; exact: boolean };
  bugs: number;
  debt: number;
  /** share of the product's feature load, 0..1 */
  load: number;
  /** value multiplier of its level for the market (1 at level 1) */
  value: number;
  core: boolean;
  /** years since its code was written */
  age: number;
}

export function featureView(s: GameState, data: GameData, p: Product, f: FeatureState, w = featureWeights(s, p)): FeatureView | null {
  const def = featureDef(data, p, f.id);
  if (!def) return null;
  const year = yearOf(s.clock.day);
  const level = f.level ?? 1;
  const precision = usagePrecision(s, data, p);
  const use = f.life?.use ?? usageTarget(s, data, p, f);
  const sat = f.life?.sat ?? satTarget(s, p, f, w);
  const h = featureHealth(s, p, f, w);
  const key = `${p.id}|${f.id}|${monthIndex(s.clock.day)}`;
  const satBlur = blurred(sat / 100, precision, `${key}|sat`);
  return {
    id: f.id,
    def,
    level,
    name: levelName(def, level, year),
    nextName: level < MAX_LEVEL ? levelName(def, level + 1, year) : null,
    use,
    useShown: blurred(use, precision, key),
    sat,
    satShown: { lo: satBlur.lo * 100, hi: satBlur.hi * 100, exact: satBlur.exact },
    bugs: h.bugs,
    debt: h.debt,
    load: featureLoadShares(p).get(f.id) ?? 0,
    value: LEVEL_VALUE[level] ?? 1,
    core: !!def.core,
    age: codeAge(s, p, f),
  };
}

// ——— rebuild and retire ———

/** what retiring a live feature would do: users who relied on it and leave, satisfaction lost, bugs and debt that go
 *  with its code, share of the feature load freed */
export function retireOutcome(s: GameState, p: Product, f: FeatureState): { lost: number; sat: number; bugs: number; debt: number; load: number } {
  const use = f.life?.use ?? 0.5;
  const w = featureWeights(s, p);
  const h = featureHealth(s, p, f, w);
  return {
    lost: p.stage === 'live' ? Math.round(p.users * RETIRE_LOSS * use * use) : 0,
    sat: p.stage === 'live' ? RETIRE_SAT * use : 0,
    bugs: h.bugs,
    debt: p.debt * h.debtShare,
    load: featureLoadShares(p).get(f.id) ?? 0,
  };
}

/** applies the retirement of a live feature (before it leaves the product): users leave, satisfaction drops, its bugs
 *  and debt go. Returns a French summary. */
export function retireFeature(s: GameState, ctx: Ctx, p: Product, f: FeatureState): string {
  const r = retireOutcome(s, p, f);
  p.users = Math.max(0, p.users - r.lost);
  p.bugs = Math.max(0, p.bugs - r.bugs);
  p.debt = Math.max(0, p.debt - r.debt);
  if (p.stage === 'live' && r.sat > 0) {
    const o = ensureOps(p);
    o.satisfaction = clamp(o.satisfaction - r.sat, 0, 100);
  }
  const parts: string[] = [];
  if (r.lost > 0) parts.push(`${formatNumber(r.lost)} utilisateur${r.lost > 1 ? 's' : ''} déçu${r.lost > 1 ? 's' : ''} parte${r.lost > 1 ? 'nt' : ''}`);
  if (r.debt >= 0.5) parts.push(`dette −${formatNumber(Math.round(r.debt))}`);
  if (r.bugs >= 0.5) parts.push(`bugs −${formatNumber(Math.round(r.bugs))}`);
  void ctx;
  return parts.join(', ');
}

/** a rebuild is done: the feature's debt goes (most of it), most of its bugs too, the code is careful and new */
export function reworkDone(s: GameState, ctx: Ctx, p: Product, featureId: Id): void {
  const f = p.features.find((x) => x.id === featureId && x.status === 'live');
  if (!f) return;
  const w = featureWeights(s, p);
  const h = featureHealth(s, p, f, w);
  const debt = p.debt * h.debtShare * REWORK_DEBT;
  const bugs = h.bugs * REWORK_BUGS;
  p.debt = Math.max(0, p.debt - debt);
  p.bugs = Math.max(0, p.bugs - bugs);
  f.mode = 'careful';
  const base = satBase(p);
  f.life ??= { use: usageTarget(s, ctx.data, p, f), sat: base, base };
  f.life.rebuiltDay = s.clock.day;
  // the users see the difference at once
  f.life.sat = Math.min(100, f.life.sat + REBUILT_SAT / 2);
  const name = levelName(featureDef(ctx.data, p, f.id) ?? { id: f.id, name: f.id }, f.level ?? 1, yearOf(s.clock.day));
  const target = { tab: 'produits' as const, id: `${p.id}:feature:${f.id}` };
  ctx.notify(`${p.name} : « ${name} » est refaite à neuf (dette −${formatNumber(Math.round(debt))}, bugs −${formatNumber(Math.round(bugs))}).`, 'product', target, { fact: 'rebuilt' });
  ctx.log(`${p.name} : « ${name} » refaite`, 'product');
}

/** work of a rebuild */
export function reworkWork(def: FeatureDef): FeatureState['total'] {
  const out: FeatureState['total'] = {};
  for (const [k, v] of Object.entries(def.work)) if (v) out[k as keyof FeatureState['total']] = Math.max(5, Math.round(v * REWORK_WORK));
  return out;
}

/** satisfaction points the live features add to the product (see featureMood) */
export { featureMood };

/** what the product manager reads of a feature: its usage (0..1) and how it disappoints (0..1, 0 = as good as the
 *  product); defaults for features without life yet */
export function featureSignal(p: Product, featureId: Id): { use: number; letdown: number } {
  const f = p.features.find((x) => x.id === featureId);
  const life = f?.life;
  if (!life) return { use: 0.5, letdown: 0 };
  return { use: life.use, letdown: clamp((life.base - life.sat) / 20, 0, 1) };
}
