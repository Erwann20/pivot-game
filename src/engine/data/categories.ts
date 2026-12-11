// Categories of product types, in display order (creation screen, market panel). ProductTypeDef.category points here.
import type { ProductCategoryDef } from '../core/types';

export const PRODUCT_CATEGORIES: ProductCategoryDef[] = [
  { id: 'commerce', name: 'Commerce' },
  { id: 'marketplaces', name: 'Annonces et places de marché' },
  { id: 'media', name: 'Médias et contenus' },
  { id: 'community', name: 'Communautés et réseaux sociaux' },
  { id: 'search', name: 'Recherche et comparaison' },
  { id: 'web-services', name: 'Outils et services en ligne' },
  { id: 'business', name: 'Logiciels pour les entreprises' },
  { id: 'finance', name: 'Finance et paiement' },
  { id: 'travel', name: 'Voyage et loisirs' },
  { id: 'jobs', name: 'Emploi et formation' },
  { id: 'health', name: 'Santé et bien-être' },
  { id: 'games', name: 'Jeux' },
  { id: 'mobile', name: 'Mobile' },
  { id: 'ai', name: 'Intelligence artificielle' },
  // platform bricks (data/platforms.ts): ad-tech, payment, cloud... sold to others and plugged into the player's products
  { id: 'platform', name: 'Plateformes et infrastructures' },
];
