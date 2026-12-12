// Rules of the platform bricks read by the effects, the business clients, the commands and the interface:
// the level of a brick (its features and quality), its scale (audience and data of what it serves), what it brings
// to each product plugged into it, and the share outside providers take when the player has no brick of his own.
import type { GameData, GameState, Id, Product } from '../../core/types';
import { clamp, formatMoney, yearOf } from '../../core/util';
import { BRICKS, FAMILY_NAME, type BrickDef, type BrickEffect, type BrickFamily } from '../../data/platforms';
import { arpuTrend } from '../market/model';
import { featureScore } from '../products/rules';
import { enablerGap } from '../products/innovations';

const BY_TYPE = new Map(BRICKS.map((b) => [b.typeId, b]));

/** audience from which a brick starts to gain from scale, and the factor up to its full scale (5 000 -> 10 million) */
export const SCALE_FROM = 5000;
export const SCALE_SPAN = 2000;
/** share of a business client's users whose data feeds the brick (ad-tech, recommendation...) */
export const CLIENT_DATA_SHARE = 0.3;
/** people the company needs before starting a brick */
export const BRICK_TEAM = 3;
/** quality under which a brick starts to hurt the products that depend on it */
export const BRICK_QUALITY_FLOOR = 35;
/** outside providers' price rise at most (a dominant provider in a mature market) */
export const MAX_SQUEEZE = 0.2;

export function brickDef(typeId: Id): BrickDef | undefined {
  return BY_TYPE.get(typeId);
}

export function isBrick(p: Pick<Product, 'typeId'>): boolean {
  return BY_TYPE.has(p.typeId);
}

export function familyOf(p: Pick<Product, 'typeId'>): BrickFamily | undefined {
  return BY_TYPE.get(p.typeId)?.family;
}

/** bricks of a family (type ids) */
export function familyTypes(family: BrickFamily): Id[] {
  return BRICKS.filter((b) => b.family === family).map((b) => b.typeId);
}

/** the player's bricks (any stage but closed) */
export function playerBricks(s: GameState): Product[] {
  return s.products.filter((p) => p.stage !== 'closed' && isBrick(p));
}

/** bricks plugged into a product (any stage but closed); only the live ones have an effect */
export function bricksOf(s: GameState, p: Product): Product[] {
  return s.products.filter((b) => b.id !== p.id && b.stage !== 'closed' && !!b.platform?.links.includes(p.id));
}

/** products a brick serves (not closed) */
export function servedBy(s: GameState, b: Product): Product[] {
  const links = b.platform?.links ?? [];
  return s.products.filter((p) => links.includes(p.id) && p.stage !== 'closed');
}

/** level of a brick, -0.6..1.1: its features (0..1) times its health (quality, outages). A fresh brick with its core
 *  features is around 0.4; all its features and a quality of 80, about 1. Under a quality of 35, or down, it hurts. */
export function brickPower(s: GameState, data: GameData, b: Product): number {
  if (b.stage !== 'live') return 0;
  const features = clamp(featureScore(data, b, s.clock.day), 0, 1.08);
  const q = (b.quality - BRICK_QUALITY_FLOOR) / 45;
  const health = q >= 0 ? features * Math.min(q, 1.1) : Math.max(-0.6, q);
  const down = b.downtime ?? 0;
  return clamp(health * (1 - down) - 0.5 * down, -0.6, 1.1);
}

/** users of the live products a brick serves, plus part of its business clients' users */
export function brickAudience(s: GameState, b: Product): number {
  let a = 0;
  for (const p of servedBy(s, b)) if (p.stage === 'live') a += p.users;
  for (const d of b.deals ?? []) if (d.status === 'won' && d.volume) a += d.volume * CLIENT_DATA_SHARE;
  return a;
}

/** 0..1: 0 under 5 000 people reached, 1 at 10 million (logarithmic) */
export function scaleOf(audience: number): number {
  return clamp(Math.log10(Math.max(1, audience) / SCALE_FROM) / Math.log10(SCALE_SPAN), 0, 1);
}

/** strength of a brick's effects on each product it serves: its level, times its scale for the part that depends on it */
export function brickStrength(s: GameState, data: GameData, b: Product): number {
  const def = brickDef(b.typeId);
  const power = brickPower(s, data, b);
  if (!def || power <= 0) return power;
  return power * (1 - def.scale + def.scale * scaleOf(brickAudience(s, b)));
}

/** share an outside intermediary keeps on the ads going through a brick: lower with its level */
export function brickCommission(def: BrickDef, strength: number): number | null {
  if (def.effect.adCommission === undefined) return null;
  return clamp(def.effect.adCommission + 0.15 * (1 - clamp(strength, 0, 1)), 0.03, 0.45);
}

/** effects of one brick at a strength, as multipliers (adPrice 1.2 = +20 %) */
export function scaledEffect(effect: BrickEffect, k: number): Required<Omit<BrickEffect, 'adCommission'>> {
  return {
    adPrice: 1 + (effect.adPrice ?? 0) * k,
    adFill: 1 + (effect.adFill ?? 0) * k,
    paymentFees: 1 + (effect.paymentFees ?? 0) * k,
    serverCost: 1 + (effect.serverCost ?? 0) * k,
    analytics: (effect.analytics ?? 0) * Math.max(0, k),
    conversion: 1 + (effect.conversion ?? 0) * k,
    churn: 1 + (effect.churn ?? 0) * k,
  };
}

// ——— outside providers ———

/** families for which outside providers bill the player's products when he has no brick of his own */
export type ProviderFamily = 'ads' | 'payment' | 'hosting';
export const PROVIDER_FAMILIES: ProviderFamily[] = ['ads', 'payment', 'hosting'];
export const PROVIDER_ROLE: Record<ProviderFamily, string> = {
  ads: 'Réseau publicitaire',
  payment: 'Passerelle de paiement',
  hosting: 'Hébergeur',
};

export interface ThirdParty {
  family: ProviderFamily;
  /** the biggest outside provider of the family (null before any) */
  name: string | null;
  /** its share of the family's market, and the player's */
  share: number;
  playerShare: number;
  /** multiplier on what it bills (1 = normal, 1.2 = +20 %) */
  markup: number;
}

let memo: { s: GameState; day: number; map: Map<ProviderFamily, ThirdParty> } | null = null;

/** forgets the outside providers computed today (they are kept for the day: tests that move users call this) */
export function clearThirdPartyMemo(): void {
  memo = null;
}

/** what outside providers of a family bill: prices creep up as the market matures, faster when one provider
 *  dominates it; a brick of the player that holds a real share keeps them in check */
export function thirdParty(s: GameState, family: ProviderFamily): ThirdParty {
  if (!memo || memo.s !== s || memo.day !== s.clock.day) memo = { s, day: s.clock.day, map: new Map() };
  const known = memo.map.get(family);
  if (known) return known;
  const types = new Set(familyTypes(family));
  let total = 0;
  let top: { name: string; users: number } | null = null;
  for (const c of s.competitors) {
    if (!c.alive || !types.has(c.typeId)) continue;
    total += c.users;
    if (!top || c.users > top.users) top = { name: c.name, users: c.users };
  }
  let mine = 0;
  for (const p of s.products) if (p.stage === 'live' && types.has(p.typeId)) mine += p.users;
  total += mine;
  const share = top && total > 0 ? top.users / total : 0;
  const playerShare = total > 0 ? mine / total : 0;
  const maturity = clamp((yearOf(s.clock.day) - 2002) / 8, 0, 1);
  const dominance = clamp((share - 0.3) / 0.4, 0, 1) * (1 - clamp(playerShare * 2, 0, 1));
  const markup = 1 + MAX_SQUEEZE * maturity * (0.25 + 0.75 * dominance);
  const out: ThirdParty = { family, name: top?.name ?? null, share, playerShare, markup };
  memo.map.set(family, out);
  return out;
}

/** the provider families a product pays outside (no live brick of its own of that family plugged into it) */
export function outsideFamilies(s: GameState, p: Product): ProviderFamily[] {
  const own = new Set(bricksOf(s, p).filter((b) => b.stage === 'live').map((b) => familyOf(b)));
  return PROVIDER_FAMILIES.filter((f) => !own.has(f));
}

// ——— business clients ———

/** users from which big clients negotiate volume discounts */
export const VOLUME_KNEE = 100_000;

/** users billed for a client of this size: all of them up to VOLUME_KNEE, then fewer and fewer (volume discounts) */
export function billedVolume(volume: number): number {
  return volume <= VOLUME_KNEE ? volume : VOLUME_KNEE * Math.pow(volume / VOLUME_KNEE, 0.6);
}

/** what a business client with this many users pays the brick each month at its current price, € */
export function usageValue(s: GameState, b: Product, volume: number): number {
  const def = brickDef(b.typeId);
  if (!def) return 0;
  return Math.round(((billedVolume(volume) / 1000) * def.rate * arpuTrend(s.clock.day) * (b.price / 100)) / 10) * 10;
}

// ——— creation ———

/** why a brick can't be started today (null if it can, or if the type is not a brick) */
export function brickCreateBlock(s: GameState, data: GameData, typeId: Id): string | null {
  const def = brickDef(typeId);
  if (!def) return null;
  const typeName = (id: Id) => data.productTypes.find((t) => t.id === id)?.name ?? id;
  if (def.needs?.length && !s.products.some((p) => p.stage === 'live' && def.needs!.includes(p.typeId))) {
    const names = def.needs.map((id) => `« ${typeName(id)} »`).join(' ou ');
    return `Il faut d’abord un service maison ${names} en ligne.`;
  }
  for (const id of def.enablers ?? []) {
    const e = data.enablers?.find((x) => x.id === id);
    if (e && enablerGap(s, e) > 0) return `Impossible sans ${e.name.toLowerCase()}, qui n’existe pas encore.`;
  }
  if (!s.products.some((p) => p.stage === 'live' && !isBrick(p))) return 'Un service maison sert d’abord tes propres produits : lance un premier produit avant.';
  if (s.people.length < BRICK_TEAM) return `Un service maison demande une équipe : il faut au moins ${BRICK_TEAM} personnes dans la société.`;
  if (def.setup > s.company.cash) return `La mise en place coûte ${formatMoney(def.setup)} : ta trésorerie ne suffit pas.`;
  return null;
}

export { FAMILY_NAME };
