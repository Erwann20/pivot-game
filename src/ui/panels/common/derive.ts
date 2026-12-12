// Read-only views of the game state for the panels: lookups in the content, progress, estimates.
// Nothing here changes the state; the rules themselves stay in the engine.
import type {
  Candidate,
  CountryDef,
  FeatureDef,
  FeatureState,
  GameState,
  Id,
  Person,
  Product,
  ProductTypeDef,
  RegionDef,
  Role,
  Seniority,
  SkillMap,
  Task,
} from '../../../engine/core/types';
import { SKILLS } from '../../../engine/core/types';
import { curveAt, FOUNDER_ID, monthIndex, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { marketShares, potentialUsers, type MarketShare } from '../../../engine/systems/market';
import { cardTitle, productFeatureDef, typeUnlocked } from '../../../engine/systems/products';

/** work hours in a day (docs/v1.md: 1 day = 9 hours of work) */
export const HOURS_PER_DAY = 9;

export const TILE_COLORS = ['#D9662B', '#3F6FE0', '#1F8A6A', '#C2477A', '#3F6C80', '#7A4FD0', '#A8641A', '#2B7FA8'];

export function colorFor(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return TILE_COLORS[Math.abs(h) % TILE_COLORS.length];
}

/** colour of a product's tile: by order of creation, so two products never share it */
export function productColor(s: GameState, p: Product): string {
  const i = s.products.indexOf(p);
  return TILE_COLORS[(i < 0 ? 0 : i) % TILE_COLORS.length];
}

/** colour of a person's tile: the colour of their top (as in the office), unless too light for a white letter */
export function personColor(p: { name: string; look: { top: string } }): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(p.look.top);
  if (!m) return colorFor(p.name);
  const n = parseInt(m[1], 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.62 ? colorFor(p.name) : p.look.top;
}

export function initial(name: string): string {
  return (name.trim()[0] ?? '?').toUpperCase();
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** « Toi » for the founder, the first name for others */
export function shortName(p: Person): string {
  return p.founder ? 'Toi' : firstName(p.name);
}

export function country(s: GameState): CountryDef {
  return DATA.countries.find((c) => c.id === s.country) ?? DATA.countries[0];
}

export function region(s: GameState): RegionDef | undefined {
  return country(s).regions.find((r) => r.id === s.region);
}

export function productType(typeId: Id): ProductTypeDef | undefined {
  return DATA.productTypes.find((t) => t.id === typeId);
}

export function featureDef(typeId: Id, featureId: Id): FeatureDef | undefined {
  return productType(typeId)?.features.find((f) => f.id === featureId);
}

export function featureName(typeId: Id, featureId: Id): string {
  return featureDef(typeId, featureId)?.name ?? featureId;
}

/** a feature of a product: from its type's catalogue, or invented for it */
export function productFeature(p: Product, featureId: Id): FeatureDef | undefined {
  return productFeatureDef(DATA, p, featureId);
}

export function techName(id: Id): string {
  return DATA.techs.find((t) => t.id === id)?.name ?? id;
}

export function revenueModel(id: Id) {
  return DATA.revenueModels.find((m) => m.id === id);
}

/** where a product type stands on that day: open, not there yet (the player is not told when), or gone */
export type TypeState = 'open' | 'later' | 'closed';

export function typeState(s: GameState, t: ProductTypeDef): TypeState {
  const y = yearOf(s.clock.day);
  // a market the player opened early with an invention
  if (t.fromYear > y) return typeUnlocked(s, t.id) ? 'open' : 'later';
  if (t.toYear !== undefined && y >= t.toYear) return 'closed';
  return 'open';
}

/** product types the player can start on that day */
export function availableTypes(s: GameState): ProductTypeDef[] {
  return DATA.productTypes.filter((t) => typeState(s, t) === 'open');
}

export interface TypeGroup {
  id: Id;
  name: string;
  /** types of the category, the open ones first, then by opening year */
  types: ProductTypeDef[];
  /** how many can be started today */
  open: number;
}

const OTHER_CATEGORY = { id: 'other', name: 'Autres' };

/** the catalogue by category, in display order; markets that are gone are left out */
export function typeGroups(s: GameState): TypeGroup[] {
  const cats = [...(DATA.productCategories ?? [])];
  const known = new Set(cats.map((c) => c.id));
  if (DATA.productTypes.some((t) => !t.category || !known.has(t.category))) cats.push(OTHER_CATEGORY);
  const rank = (t: ProductTypeDef) => (typeState(s, t) === 'open' ? 0 : 1);
  return cats
    .map((c) => {
      const types = DATA.productTypes
        .filter((t) => (t.category && known.has(t.category) ? t.category : OTHER_CATEGORY.id) === c.id && typeState(s, t) !== 'closed')
        .sort((a, b) => rank(a) - rank(b) || a.fromYear - b.fromYear);
      return { id: c.id, name: c.name, types, open: types.filter((t) => rank(t) === 0).length };
    })
    .filter((g) => g.types.length > 0);
}

export function sumWork(w: Partial<SkillMap>): number {
  return SKILLS.reduce((a, k) => a + (w[k] ?? 0), 0);
}

/** 0..100 */
export function featureProgress(f: FeatureState): number {
  const total = sumWork(f.total);
  return total ? (100 * Math.min(total, sumWork(f.done))) / total : 0;
}

export function remainingWork(f: FeatureState): Partial<SkillMap> {
  const r: Partial<SkillMap> = {};
  for (const k of SKILLS) {
    const left = (f.total[k] ?? 0) - (f.done[k] ?? 0);
    if (left > 0) r[k] = left;
  }
  return r;
}

export function workersOn(s: GameState, productId: Id, featureId?: Id): Person[] {
  return s.people.filter((p) => {
    const t = p.task;
    if (!t || !('productId' in t) || t.productId !== productId) return false;
    return featureId ? t.kind === 'feature' && t.featureId === featureId : true;
  });
}

/** points per hour a person gives to this work mix (skill / 5, mastery of the language, its speed); estimate only */
export function hourlyRate(p: Person, work: Partial<SkillMap>, langId?: Id): number {
  const total = sumWork(work);
  if (!total) return 0;
  let skill = 0;
  for (const k of SKILLS) skill += ((work[k] ?? 0) / total) * p.skills[k];
  let factor = 1;
  if (langId) {
    const lang = DATA.techs.find((t) => t.id === langId);
    const mastery = p.tech[langId] ?? 0;
    factor = (0.6 + 0.04 * Math.min(10, mastery)) * (lang?.devSpeed ?? 1);
  }
  return Math.max(0.05, (skill / 5) * factor * (p.energy > 30 ? 1 : 0.7));
}

/** estimated work days left on a feature with the given people (null when nobody works on it) */
export function daysLeft(f: FeatureState, people: Person[], langId?: Id): number | null {
  const left = remainingWork(f);
  const pts = sumWork(left);
  if (!pts) return 0;
  const rate = people.reduce((a, p) => a + hourlyRate(p, left, langId), 0);
  return rate > 0 ? pts / rate / HOURS_PER_DAY : null;
}

/** work days for one reference person (skill 5) */
export function referenceDays(points: number): number {
  return points / HOURS_PER_DAY;
}

/** how well a person suits a kind of work, 0..10 */
export function fitScore(p: Person, work: Partial<SkillMap>, techId?: Id): number {
  const total = sumWork(work);
  if (!total) return 0;
  let skill = 0;
  for (const k of SKILLS) skill += ((work[k] ?? 0) / total) * p.skills[k];
  if (techId === undefined) return skill;
  const mastery = p.tech[techId] ?? 0;
  return skill * 0.75 + mastery * 0.25;
}

export function fitLabel(score: number): { text: string; tone?: 'ok' | 'warn' } {
  if (score >= 6) return { text: 'Très adapté', tone: 'ok' };
  if (score >= 4) return { text: 'Adapté' };
  return { text: 'Peu adapté', tone: 'warn' };
}

/** progress 0..100 of the person's task, null when it has none */
export function taskProgress(s: GameState, t: Task | null): number | null {
  if (!t) return null;
  if (t.kind === 'feature') {
    const f = s.products.find((p) => p.id === t.productId)?.features.find((x) => x.id === t.featureId);
    return f ? featureProgress(f) : null;
  }
  return null;
}

export function taskLabel(s: GameState, t: Task | null): string {
  if (!t) return 'Sans tâche';
  const product = 'productId' in t ? s.products.find((p) => p.id === t.productId) : undefined;
  const pname = product?.name ?? 'produit';
  switch (t.kind) {
    case 'feature':
      return product ? productFeature(product, t.featureId)?.name ?? t.featureId : 'Fonctionnalité';
    case 'bugs':
      return `Bugs de ${pname}`;
    case 'debt':
      return `Dette de ${pname}`;
    case 'support':
      return `Support de ${pname}`;
    case 'sales':
      return 'Vente : prospects et contrats';
    case 'recruiting':
      return 'Recrutement';
    case 'training':
      return `Formation ${techName(t.techId)}`;
    case 'rest':
      return 'Repos';
    case 'board':
      return `Tableau de ${pname}`;
    case 'card': {
      const c = product?.board?.cards.find((x) => x.id === t.cardId);
      return product && c ? `${cardTitle(DATA, product, c)} (${pname})` : `Carte du tableau de ${pname}`;
    }
    case 'pm':
      return 'Pilotage des produits';
    case 'marketing':
      return `Campagnes de ${pname}`;
    case 'lead':
      return 'Diriger la société';
    case 'infra':
      return 'Infrastructure : entretien des machines';
    case 'brand':
      return t.target === 'company' ? 'Identité de la société' : `Identité de ${s.products.find((p) => p.id === t.target)?.name ?? 'produit'}`;
  }
}

export function sameTask(a: Task | null, b: Task | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** usual monthly employer cost of a role in this country and region */
export function usualSalary(s: GameState, role: Role, seniority: Seniority): number {
  const def = DATA.roles.find((r) => r.id === role);
  const base = def?.salary[seniority] ?? 0;
  return Math.round((base * country(s).salaryIndex * (region(s)?.costIndex ?? 1)) / 50) * 50;
}

export function officeRent(s: GameState, rent: number): number {
  return Math.round(rent * country(s).rentIndex * (region(s)?.costIndex ?? 1));
}

export function payroll(s: GameState): number {
  return s.people.reduce((a, p) => a + p.salary, 0);
}

export function founderPerson(s: GameState): Person | undefined {
  return s.people.find((p) => p.id === FOUNDER_ID) ?? s.people.find((p) => p.founder);
}

/** what the player sees of a candidate's skills */
export function shownSkills(c: Candidate): SkillMap {
  return c.interviewed ? c.skills : c.shown;
}

/** potential users of a product type: the market system, or the content curves while it returns nothing */
export function marketPotential(s: GameState, typeId: Id): number {
  const v = potentialUsers(s, DATA, typeId);
  if (v > 0) return v;
  const type = productType(typeId);
  if (!type) return 0;
  const y = yearOf(s.clock.day);
  return curveAt(country(s).internetUsers, y) * 1e6 * curveAt(type.reach, y);
}

/** market shares of a product type: the market system, or users / total while it returns nothing */
export function sharesOf(s: GameState, typeId: Id): MarketShare[] {
  const v = marketShares(s, DATA, typeId);
  if (v.length) return v;
  const rows: MarketShare[] = [
    ...s.products.filter((p) => p.typeId === typeId && p.stage === 'live').map((p) => ({ id: p.id, name: p.name, color: '#6247d9', users: p.users, share: 0, player: true })),
    ...s.competitors.filter((c) => c.typeId === typeId && c.alive).map((c) => ({ id: c.id, name: c.name, color: c.color, users: c.users, share: 0, player: false })),
  ];
  const total = rows.reduce((a, r) => a + r.users, 0);
  for (const r of rows) r.share = total ? r.users / total : 0;
  return rows.sort((a, b) => b.users - a.users);
}

/** competitors of a type: the simulated ones, or the content seeds while the market is empty */
export function competitorsOf(s: GameState, typeId: Id): { name: string; users: number }[] {
  const live = s.competitors.filter((c) => c.typeId === typeId && c.alive);
  if (s.competitors.length) return live;
  const y = yearOf(s.clock.day);
  return (productType(typeId)?.competitors ?? []).filter((c) => (c.fromYear ?? 0) <= y);
}

export function competitionLevel(users: number, potential: number): { text: string; tone?: 'ok' | 'warn' } {
  const r = potential ? users / potential : 1;
  if (r > 0.25) return { text: 'Concurrence forte', tone: 'warn' };
  if (r > 0.08) return { text: 'Concurrence moyenne' };
  return { text: 'Concurrence faible', tone: 'ok' };
}

export type LifeStage = 'building' | 'launch' | 'growth' | 'mature' | 'decline' | 'closed';

export const LIFE_LABEL: Record<LifeStage, string> = {
  building: 'En développement',
  launch: 'Lancement',
  growth: 'Croissance',
  mature: 'Maturité',
  decline: 'Déclin',
  closed: 'Fermé',
};

/** where the product stands in its life cycle (idea is the creation screen) */
export function lifeStage(s: GameState, p: Product): LifeStage {
  if (p.stage === 'closed') return 'closed';
  if (p.stage === 'building') return 'building';
  if (p.launchDay !== null && monthIndex(s.clock.day) - monthIndex(p.launchDay) < 2) return 'launch';
  const g = userGrowth(p);
  if (g === null || g > 0.04) return 'growth';
  if (g < -0.03) return 'decline';
  return 'mature';
}

/** growth of users over the last closed month (0.08 = +8 %), null without history */
export function userGrowth(p: Product): number | null {
  const h = p.history;
  if (!h.length) return null;
  const prev = h.length >= 2 ? h[h.length - 2].users : 0;
  const last = h[h.length - 1].users;
  if (!prev) return null;
  return (last - prev) / prev;
}

/** revenue of the last closed month, or the running month so far */
export function monthlyRevenue(p: Product): number {
  return p.history.length ? p.history[p.history.length - 1].revenue : p.monthRevenue;
}

export function coreReady(p: Product): boolean {
  const core = productType(p.typeId)?.features.filter((f) => f.core) ?? [];
  return core.every((c) => p.features.some((f) => f.id === c.id && f.status === 'live'));
}

export interface Alert {
  text: string;
  tone: 'warn' | 'ok';
}

export function productAlerts(s: GameState, p: Product): Alert[] {
  const a: Alert[] = [];
  if (p.stage === 'building' && coreReady(p)) a.push({ text: 'Prêt à lancer', tone: 'ok' });
  if (p.stage === 'live') {
    if (p.load > 1) a.push({ text: 'Serveurs saturés', tone: 'warn' });
    else if (p.load > 0.85) a.push({ text: 'Serveurs presque pleins', tone: 'warn' });
    if (p.bugs >= 15) a.push({ text: 'Beaucoup de bugs', tone: 'warn' });
    if (p.debt >= 60) a.push({ text: 'Dette élevée', tone: 'warn' });
    if (p.quality < 40) a.push({ text: 'Qualité faible', tone: 'warn' });
  }
  if (p.stage !== 'closed' && !workersOn(s, p.id).length && p.features.some((f) => f.status !== 'live')) a.push({ text: 'Personne dessus', tone: 'warn' });
  return a;
}
