// The pressure of the end of the game: a big company does not run on its own. Markets mature then decline once
// saturated; technology shifts (participative web, mobile, cloud, AI) make the products that do not follow lose users
// (that is the game's name: pivot); the giants attack the leaders' markets (exits.ts); the regulators open antitrust
// investigations past a market share (crises/size.ts reads antitrustRisk).
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, EndgameState } from '../../core/ambitionTypes';
import type { GameData, GameState, Product } from '../../core/types';
import { clamp, formatNumber, yearOf } from '../../core/util';
import { potentialAt } from '../market/model';
import { isBrick } from '../platforms/rules';
import { betReady, type ShiftId } from './perks';
import { marketPositions } from './stages';

export function endgameOf(a: AmbitionState): EndgameState {
  const e = (a.endgame ??= { mature: {}, told: {}, antitrustUntil: null, lost: { mature: 0, shift: 0 } });
  e.mature ??= {};
  e.told ??= {};
  e.lost ??= { mature: 0, shift: 0 };
  return e;
}

// ——— technology shifts ———

export interface ShiftDef {
  id: ShiftId;
  name: string;
  /** year the shift starts to cost users */
  year: number;
  /** years for its full effect */
  ramp: number;
  /** share of the users lost each month at full effect by a product that did not follow */
  churn: number;
  /** what a product needs to follow it */
  needs: string;
  /** the product types it concerns (null = all but the platform bricks) */
  categories: string[] | null;
  /** a live feature of this kind makes the product follow the shift */
  feature: RegExp;
  news: { title: string; body: string };
}

export const SHIFTS: ShiftDef[] = [
  {
    id: 'web2',
    name: 'Le web participatif',
    year: 2005.5,
    ramp: 1.5,
    churn: 0.012,
    needs: 'une fonction où tes utilisateurs participent (partage, communauté, avis, commentaires)',
    categories: null,
    feature: /share|community|social|rss|review|rating|comment|forum|wiki|blog|profile|referral/,
    news: { title: 'Le web devient participatif', body: 'Les internautes ne veulent plus seulement lire : ils notent, commentent, partagent. Les sites figés vieillissent d’un coup.' },
  },
  {
    id: 'mobile',
    name: 'Le mobile',
    year: 2008.6,
    ramp: 2,
    churn: 0.02,
    needs: 'une application mobile ou un site adapté aux téléphones',
    categories: null,
    feature: /mobile|-app$|^app|responsive|phone|tablet/,
    news: { title: 'Tout passe sur le téléphone', body: 'Les téléphones à écran tactile se vendent par millions : les internautes délaissent les services qui ne s’y trouvent pas.' },
  },
  {
    id: 'cloud',
    name: 'Le cloud',
    year: 2010.5,
    ramp: 2,
    churn: 0.015,
    needs: 'un hébergement dans le cloud ou une API ouverte aux autres outils',
    categories: ['business', 'web-services'],
    feature: /api|integration|sync|cloud/,
    news: { title: 'Les entreprises passent au cloud', body: 'Les entreprises ne veulent plus installer de logiciels : elles louent des services en ligne qui se parlent entre eux.' },
  },
  {
    id: 'ai',
    name: 'L’intelligence artificielle',
    year: 2023.3,
    ramp: 1.5,
    churn: 0.025,
    needs: 'une fonction d’intelligence artificielle',
    categories: null,
    feature: /(^|-)ai($|-)|^x-ml$|assistant|agent|smart/,
    news: { title: 'L’IA rebat toutes les cartes', body: 'Les assistants intelligents répondent à tout : les services qui n’en ont pas paraissent soudain d’un autre âge.' },
  },
];

/** does the shift concern this product */
export function shiftConcerns(data: GameData, shift: ShiftDef, p: Product): boolean {
  if (isBrick(p) || p.stage !== 'live') return false;
  if (!shift.categories) return true;
  const cat = data.productTypes.find((t) => t.id === p.typeId)?.category;
  return !!cat && shift.categories.includes(cat);
}

/** the product follows the shift: a matching feature online, the company's bet won (or the cloud for the cloud shift) */
export function followsShift(s: GameState, shift: ShiftDef, p: Product): boolean {
  if (betReady(s, shift.id)) return true;
  if (shift.id === 'cloud' && p.host === 'cloud') return true;
  return p.features.some((f) => f.status === 'live' && shift.feature.test(f.id));
}

/** how strong a shift is on a day, 0..1 */
export function shiftStrength(shift: ShiftDef, day: number): number {
  return clamp((yearOf(day) - shift.year) / shift.ramp, 0, 1);
}

export interface ShiftView {
  shift: ShiftDef;
  /** 0 before it starts */
  strength: number;
  /** years before it starts (0 once started) */
  inYears: number;
  /** products it concerns, and whether each follows */
  products: { product: Product; follows: boolean }[];
}

/** the shifts within two years or running, with the player's products */
export function shiftsView(s: GameState, data: GameData): ShiftView[] {
  const y = yearOf(s.clock.day);
  return SHIFTS.filter((x) => y >= x.year - 2 && y < x.year + x.ramp + 3).map((shift) => ({
    shift,
    strength: shiftStrength(shift, s.clock.day),
    inYears: Math.max(0, shift.year - y),
    products: s.products.filter((p) => shiftConcerns(data, shift, p)).map((product) => ({ product, follows: followsShift(s, shift, product) })),
  }));
}

// ——— mature markets ———

/** a market is saturated past this share of its potential */
export const SATURATED = 0.85;
/** days of saturation before the decline */
export const MATURE_DAYS = 365;
/** monthly share of users a mature market loses per year of decline, and at most */
export const DECLINE = { perYear: 0.004, max: 0.015 };

/** monthly share of users a market loses today (0 while it grows) */
export function marketDecline(a: AmbitionState | undefined, typeId: string, day: number): number {
  const since = a?.endgame?.mature[typeId];
  if (since === undefined || day - since < MATURE_DAYS) return 0;
  return Math.min(DECLINE.max, DECLINE.perYear * (1 + (day - since - MATURE_DAYS) / 365));
}

export interface MarketView {
  typeId: string;
  name: string;
  /** users of the market (all players) / its potential */
  saturation: number;
  /** the group's share */
  share: number;
  /** day it was found saturated, or null */
  matureDay: number | null;
  /** monthly decline today */
  decline: number;
}

export function marketsView(s: GameState, data: GameData): MarketView[] {
  const a = s.ambition;
  return marketPositions(s).map((m) => {
    const potential = potentialAt(s, data, m.typeId);
    return {
      typeId: m.typeId,
      name: data.productTypes.find((t) => t.id === m.typeId)?.name ?? m.typeId,
      saturation: potential > 0 ? m.total / potential : 0,
      share: m.total > 0 ? m.mine / m.total : 0,
      matureDay: a?.endgame?.mature[m.typeId] ?? null,
      decline: marketDecline(a, m.typeId, s.clock.day),
    };
  });
}

// ——— antitrust ———

/** share of a market from which the regulators look at the leader */
export const ANTITRUST_SHARE = 0.45;
/** users the group needs in that market before anyone cares */
export const ANTITRUST_USERS = 500_000;

/** the market where the group is the most dominant, if the regulators could look at it: its share (0 = no risk) */
export function antitrustRisk(s: GameState): { typeId: string; share: number; users: number } | null {
  let best: { typeId: string; share: number; users: number } | null = null;
  for (const m of marketPositions(s)) {
    const share = m.total > 0 ? m.mine / m.total : 0;
    if (m.mine < ANTITRUST_USERS || share < ANTITRUST_SHARE) continue;
    if (!best || share > best.share) best = { typeId: m.typeId, share, users: m.mine };
  }
  return best;
}

// ——— daily and monthly ———

/** daily (only once the company is a startup with a product): the shifts and the mature markets take their users */
export function pressureDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const y = yearOf(s.clock.day);
  const e = endgameOf(a);
  for (const shift of SHIFTS) {
    // announced a year before, then when it starts (one news each)
    if (y >= shift.year - 1 && e.told[`${shift.id}:soon`] === undefined && y < shift.year) {
      e.told[`${shift.id}:soon`] = s.clock.day;
      ctx.news({ title: `On en parle déjà : ${shift.name.toLowerCase()}`, body: `${shift.news.body} Les observateurs le voient venir d’ici un an.`, effect: `Pour suivre la vague, il faudra ${shift.needs}, ou un pari technologique dans tes ambitions.`, tag: 'tech' });
    }
    if (y < shift.year) continue;
    const strength = shiftStrength(shift, s.clock.day);
    const behind = s.products.filter((p) => shiftConcerns(ctx.data, shift, p) && !followsShift(s, shift, p));
    if (e.told[shift.id] === undefined) {
      e.told[shift.id] = s.clock.day;
      ctx.news({ title: shift.news.title, body: shift.news.body, effect: `Les produits sans ${shift.needs} perdent des utilisateurs, de plus en plus.`, tag: 'tech' });
      if (behind.length) ctx.notify(`${shift.name} arrive : ${behind.map((p) => p.name).join(', ')} ${behind.length > 1 ? 'vont' : 'va'} perdre des utilisateurs sans ${shift.needs}.`, 'world', { tab: 'ambitions', id: 'pressure' });
    }
    if (strength <= 0 || y > shift.year + shift.ramp + 6) continue;
    for (const p of behind) {
      const n = Math.round((p.users * shift.churn * strength) / 30.4);
      if (n <= 0) continue;
      p.users = Math.max(0, p.users - n);
      e.lost.shift += n;
    }
  }
  // mature markets: every actor of the market loses users, the player's products and the competitors alike
  for (const typeId of Object.keys(e.mature)) {
    const rate = marketDecline(a, typeId, s.clock.day) / 30.4;
    if (rate <= 0) continue;
    for (const p of s.products) {
      if (p.typeId !== typeId || p.stage !== 'live') continue;
      const n = Math.round(p.users * rate);
      p.users -= n;
      e.lost.mature += n;
    }
    for (const c of s.competitors) if (c.alive && c.typeId === typeId) c.users = Math.max(0, Math.round(c.users * (1 - rate)));
  }
}

/** monthly: markets found saturated are marked (the decline comes a year later) */
export function pressureMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const e = endgameOf(a);
  for (const m of marketsView(s, ctx.data)) {
    if (m.matureDay !== null || m.saturation < SATURATED || m.share < 0.25) continue;
    e.mature[m.typeId] = s.clock.day;
    ctx.news({ title: `Le marché « ${m.name} » arrive à maturité`, body: `Presque tous ceux qui pouvaient s’y intéresser y sont déjà : ${formatNumber(Math.round(m.saturation * 100))} % du public possible.`, effect: 'La croissance va caler, puis le marché déclinera doucement d’ici un an. Il est temps de préparer la suite.', tag: 'market' });
  }
}
