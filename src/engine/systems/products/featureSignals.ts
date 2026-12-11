// Leaf helpers shared by the living features (featureLife.ts), the monetization system and the operations (ops.ts):
// what the users feel about the features and the monetization (satisfaction points, cached day by day), how precise
// the usage data are. Imports nothing from the other product modules, so anyone can read it without a cycle.
import type { GameData, GameState, Id, Product } from '../../core/types';
import { platformEffects } from '../platforms/effects';

/** share of the features' satisfaction deviation that reaches the product's satisfaction */
export const FEATURE_MOOD_WEIGHT = 0.3;
/** the features can move the product's satisfaction by this much at most, up or down */
export const FEATURE_MOOD_MAX = 6;

/** satisfaction points the live features add to the product (improved, rebuilt features: up; worn, buggy ones: down).
 *  Each feature counts by its usage: what nobody uses doesn't matter. Pure, reads the cached FeatureState.life. */
export function featureMood(p: Product): number {
  let w = 0;
  let sum = 0;
  for (const f of p.features) {
    if (f.status !== 'live' || !f.life) continue;
    w += f.life.use;
    sum += f.life.use * (f.life.sat - f.life.base);
  }
  if (w <= 0) return 0;
  return Math.max(-FEATURE_MOOD_MAX, Math.min(FEATURE_MOOD_MAX, (FEATURE_MOOD_WEIGHT * sum) / w));
}

/** satisfaction points the monetization costs (ad pressure, pop-ups, strict free tier...), cached by the monetization system */
export function moneyMood(p: Product): number {
  return p.money?.mood ?? 0;
}

/** is one of these features live in the product? */
export function hasLive(p: Product, ids: Id[]): boolean {
  return p.features.some((f) => f.status === 'live' && ids.includes(f.id));
}

/** features that measure the audience (the type's own statistics, or the common analytics dashboard) */
export const ANALYTICS_FEATURES: Id[] = ['x-analytics', 'stats', 'reporting', 'dashboard'];
/** A/B tests: measure too, a little */
export const TESTING_FEATURES: Id[] = ['x-ab-testing', 'ab-testing'];

/** 0..1: how precise the usage figures of a product are: the player's analytics platform, a measuring feature */
export function usagePrecision(s: GameState, data: GameData, p: Product): number {
  const fx = platformEffects(s, data, p);
  const own = (hasLive(p, ANALYTICS_FEATURES) ? 0.6 : 0) + (hasLive(p, TESTING_FEATURES) ? 0.25 : 0);
  return Math.max(0, Math.min(1, fx.analytics + own));
}

/** a number from a text, 0..1 (stable: used to blur the figures without flickering) */
export function hash01(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** what the player sees of a 0..1 figure: the value itself when the data are precise, else a range around it
 *  (the true value is always inside; the range moves once a month) */
export function blurred(value: number, precision: number, key: string): { lo: number; hi: number; exact: boolean } {
  if (precision >= 0.85) return { lo: value, hi: value, exact: true };
  const spread = 0.15 * (1 - precision) + 0.02;
  const center = value + spread * 0.6 * (2 * hash01(key) - 1);
  // shown by steps of 5 %
  return { lo: Math.max(0, Math.floor((center - spread) * 20) / 20), hi: Math.min(1, Math.ceil((center + spread) * 20) / 20), exact: false };
}
