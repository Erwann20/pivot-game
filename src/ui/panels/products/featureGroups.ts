// Families of features, to sort the long lists of the creation and « Ajouter des fonctionnalités » screens.
import type { FeatureDef, FeatureGroup } from '../../../engine/core/types';
import { freshness } from '../../../engine/systems/market/model';

export const FEATURE_GROUPS: { id: FeatureGroup; name: string }[] = [
  { id: 'essential', name: 'Essentiel' },
  { id: 'growth', name: 'Croissance' },
  { id: 'revenue', name: 'Revenus' },
  { id: 'tech', name: 'Technique' },
];

export function groupOf(f: FeatureDef): FeatureGroup {
  return f.group ?? 'essential';
}

/** a feature of a wave that has just begun (it weighs more on the market for a few years) */
export function isNew(f: FeatureDef, year: number): boolean {
  return freshness(f, year) > 0;
}

/** highest value for one segment, 0..10 */
export function bestValue(f: FeatureDef): number {
  return Math.max(0, ...Object.values(f.value));
}
