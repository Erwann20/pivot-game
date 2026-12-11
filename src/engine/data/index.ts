// Static content of the game, assembled from the files of this folder. Ids listed in docs/v1.md section 4 are stable.
import type { GameData } from '../core/types';
import { COUNTRIES, DEFAULT_NAMES } from './countries';
import { MORE_COUNTRIES, MORE_INVESTORS } from './countries-more';
import { CAMPAIGN_CHANNELS, INVESTORS, JOB_CHANNELS, OFFICES, REVENUE_MODELS, ROLES, TRAITS } from './economy';
import { PRODUCT_CATEGORIES } from './categories';
import { withCommonFeatures } from './features-common';
import { EARLY_TYPES } from './products-early';
import { EARLY_MORE_TYPES } from './products-early-more';
import { LATER_TYPES } from './products-later';
import { LATER_MORE_TYPES } from './products-later-more';
import { TECHS } from './techs';
import { ENABLERS, INNOVATIONS } from './innovations';
import { BRICK_TYPES, USAGE_MODEL } from './platforms';

export const DATA: GameData = {
  techs: TECHS,
  // each type gets the common features that fit it (features-common.ts) after its own
  // platform bricks (platforms.ts) come last, with their own features only
  productTypes: [...[...EARLY_TYPES, ...EARLY_MORE_TYPES, ...LATER_TYPES, ...LATER_MORE_TYPES].map((t) => withCommonFeatures(t)), ...BRICK_TYPES],
  revenueModels: [...REVENUE_MODELS, USAGE_MODEL],
  countries: [...COUNTRIES, ...MORE_COUNTRIES],
  offices: OFFICES,
  roles: ROLES,
  traits: TRAITS,
  jobChannels: JOB_CHANNELS,
  investors: [...INVESTORS, ...MORE_INVESTORS],
  names: DEFAULT_NAMES,
  productCategories: PRODUCT_CATEGORIES,
  innovations: INNOVATIONS,
  enablers: ENABLERS,
  campaignChannels: CAMPAIGN_CHANNELS,
};

export { COMMON_FEATURES, type CommonFeatureDef } from './features-common';
export { HISTORY, WORLD_FACTORS, type HistoryNewsDef, type WorldFactorId } from './history';
