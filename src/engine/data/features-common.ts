// Common features: what many kinds of products can add (accounts, languages, mobile app, API, AI assistant...).
// Each one is merged into every product type it fits (withCommonFeatures, called by data/index.ts), so the rest of
// the game finds it in ProductTypeDef.features like any feature of the type. Ids start with `x-` and never collide
// with the ids of a type. A common feature is left out of a type that already has its own version (`same`,
// `sameIn`): requirements on it then point to the type's feature.
// Value per segment: `value` for a segment of average appetite (0.5) for the `lean` criterion, scaled by that
// appetite; `pro` replaces it for the professional segments; `segments` sets a segment by id.
// Work: same scale as the types (1 point = 1 hour of a skill-5 person); features of a later era and advanced ones
// cost more.
import type { FeatureDef, FeatureGroup, Id, ProductTypeDef, SegmentDef, SkillMap } from '../core/types';

export interface CommonFeatureDef {
  /** starts with `x-` */
  id: Id;
  name: string;
  blurb: string;
  work: Partial<SkillMap>;
  group: FeatureGroup;
  /** value 0..10 for a segment with an average appetite (0.5) for `lean` */
  value: number;
  /** what makes a segment care more about it (default: features) */
  lean?: 'features' | 'quality' | 'price';
  /** value for the professional segments (PRO_SEGMENTS) */
  pro?: number;
  /** value for segments by id */
  segments?: Record<Id, number>;
  fromYear?: number;
  toYear?: number;
  /** common feature ids */
  requires?: Id[];
  /** product categories it fits (absent = all) */
  categories?: Id[];
  /** product types it fits whatever their category */
  types?: Id[];
  /** product types it never fits */
  exclude?: Id[];
  /** only fits the types that have a professional segment (PRO_SEGMENTS) */
  forPros?: boolean;
  /** feature ids that already do the same in any type that has them */
  same?: Id[];
  /** type id -> feature id of that type that already does the same */
  sameIn?: Record<Id, Id>;
  audience?: number;
}

/** segments made of professionals (they care about API, exports, roles...) */
export const PRO_SEGMENTS = new Set([
  'agencies', 'brands', 'companies', 'corporate', 'creators', 'doctors', 'employers', 'freelancers', 'marketers', 'merchants',
  'mid', 'organizers', 'owners', 'pros', 'recruiters', 'restaurants', 'sellers', 'small', 'smb', 'startups', 'webmasters',
]);

/** types whose product is itself an application on the phone (the « mobile app » common feature is their core) */
const NATIVE_APP: Record<Id, Id> = {
  'mobile-app': 'core-screens',
  'mobile-game': 'core-game',
  wearables: 'app',
  neobank: 'app',
  'ride-hailing': 'booking',
};

const PROS: Id[] = ['business', 'web-services', 'finance', 'jobs', 'health'];
const SHOPS: Id[] = ['commerce', 'marketplaces', 'travel'];

export const COMMON_FEATURES: CommonFeatureDef[] = [
  // ——— essentials ———
  {
    id: 'x-accounts', name: 'Comptes utilisateurs', group: 'essential', work: { dev: 90, design: 25 }, value: 4,
    same: ['accounts', 'members', 'profiles', 'account'],
    blurb: 'Chacun retrouve ses préférences et son historique en se connectant.',
  },
  {
    id: 'x-search', name: 'Recherche interne', group: 'essential', work: { dev: 90, design: 15 }, value: 5,
    same: ['search', 'search-box', 'keywords', 'address', 'map-search'],
    blurb: 'Un champ de recherche qui trouve tout ce que ton produit contient.',
  },
  {
    id: 'x-help', name: 'Centre d’aide', group: 'essential', work: { dev: 40, design: 20, management: 15 }, value: 3, lean: 'quality',
    same: ['help', 'faq'],
    blurb: 'Des réponses claires aux questions fréquentes, et moins de mails au support.',
  },
  {
    id: 'x-live-chat', name: 'Assistance en direct', group: 'essential', work: { dev: 80, design: 15, management: 20 }, value: 4, lean: 'quality',
    fromYear: 2006, requires: ['x-help'], categories: [...SHOPS, ...PROS],
    blurb: 'Une bulle de discussion pour parler à quelqu’un de ton équipe sans attendre.',
  },
  {
    id: 'x-accessibility', name: 'Accessibilité', group: 'essential', work: { dev: 80, design: 50 }, value: 3, lean: 'quality',
    fromYear: 2003,
    blurb: 'Lisible au lecteur d’écran, contrastes soignés, tout au clavier : personne n’est laissé de côté.',
  },
  {
    id: 'x-dark-mode', name: 'Mode sombre', group: 'essential', work: { dev: 65, design: 75 }, value: 2,
    fromYear: 2019.5,
    blurb: 'Un thème sombre qui repose les yeux le soir. Les habitués l’attendaient.',
  },

  // ——— growth ———
  {
    id: 'x-newsletter', name: 'Lettre d’information', group: 'growth', work: { dev: 40, design: 20, sales: 10 }, value: 3,
    same: ['newsletter'],
    blurb: 'Un e-mail régulier qui rappelle à tes utilisateurs de revenir.',
  },
  {
    id: 'x-referral', name: 'Parrainage', group: 'growth', work: { dev: 60, design: 15, sales: 15 }, value: 3, lean: 'price', audience: 0.02,
    same: ['referral'],
    blurb: 'Chaque membre qui invite un ami gagne un petit cadeau : le bouche-à-oreille s’accélère.',
  },
  {
    id: 'x-seo', name: 'Référencement naturel', group: 'growth', work: { dev: 70, design: 10, sales: 10 }, value: 2, audience: 0.03,
    fromYear: 2001, exclude: ['search'], categories: ['commerce', 'marketplaces', 'media', 'community', 'search', 'web-services', 'travel', 'jobs', 'health', 'games'],
    same: ['seo'],
    blurb: 'Des pages bien construites que les moteurs de recherche font remonter.',
  },
  {
    id: 'x-english', name: 'Version en anglais', group: 'growth', work: { dev: 90, design: 20, management: 10 }, value: 2, audience: 0.04,
    blurb: 'Ton produit traduit en anglais : des visiteurs du monde entier peuvent s’inscrire.',
  },
  {
    id: 'x-languages', name: 'Autres langues d’Europe', group: 'growth', work: { dev: 130, design: 20, management: 25 }, value: 2, audience: 0.04,
    fromYear: 2002, requires: ['x-english'], same: ['languages'],
    blurb: 'Allemand, espagnol, italien : de nouveaux marchés s’ouvrent à toi.',
  },
  {
    id: 'x-world', name: 'Langues du monde entier', group: 'growth', work: { dev: 280, design: 50, management: 50 }, value: 2, audience: 0.05,
    fromYear: 2010, requires: ['x-languages'],
    blurb: 'Japonais, arabe, portugais du Brésil… Une vingtaine de langues et autant de marchés.',
  },
  {
    id: 'x-share', name: 'Partage sur les réseaux sociaux', group: 'growth', work: { dev: 60, design: 15 }, value: 4, audience: 0.02,
    fromYear: 2007, exclude: ['social'], same: ['sharing', 'share', 'embed'],
    blurb: 'Un bouton pour partager avec ses amis : chaque partage amène des curieux.',
  },
  {
    id: 'x-social-login', name: 'Connexion via les réseaux sociaux', group: 'growth', work: { dev: 60, design: 10 }, value: 3,
    fromYear: 2009, requires: ['x-accounts'], exclude: ['social'],
    blurb: 'S’inscrire en un clic avec un compte qu’on a déjà. Moins de formulaires, plus d’inscrits.',
  },
  {
    id: 'x-community', name: 'Espace d’entraide', group: 'growth', work: { dev: 120, design: 30, management: 20 }, value: 4,
    fromYear: 2002, requires: ['x-accounts'], exclude: ['forum', 'social', 'pro-network', 'blog'],
    same: ['forum', 'groups', 'club', 'community', 'talk'],
    blurb: 'Tes utilisateurs s’entraident et partagent leurs astuces entre eux.',
  },
  {
    id: 'x-badges', name: 'Badges et défis', group: 'growth', work: { dev: 115, design: 50 }, value: 3,
    fromYear: 2010, requires: ['x-accounts'], categories: ['community', 'media', 'games', 'jobs', 'health', 'finance', 'mobile'],
    same: ['ranks', 'achievements', 'badges'],
    blurb: 'Des récompenses pour les plus assidus : on revient pour terminer sa série.',
  },
  {
    id: 'x-mobile-app', name: 'Application mobile', group: 'growth', work: { dev: 465, design: 145 }, value: 7,
    fromYear: 2008.6, same: ['mobile'], sameIn: NATIVE_APP, exclude: ['ringtones'],
    blurb: 'Ton produit dans la poche de tes utilisateurs, sur les nouveaux téléphones à écran tactile.',
  },
  {
    id: 'x-push', name: 'Notifications push', group: 'growth', work: { dev: 90, design: 20 }, value: 4,
    fromYear: 2009.5, requires: ['x-mobile-app'], same: ['push', 'notifications'],
    blurb: 'Un petit message sur l’écran du téléphone au bon moment, et l’utilisateur revient.',
  },
  {
    id: 'x-geoloc', name: 'Autour de moi', group: 'growth', work: { dev: 175, design: 40 }, value: 5,
    fromYear: 2009.5, requires: ['x-mobile-app'], categories: ['commerce', 'marketplaces', 'travel', 'health', 'community', 'search'],
    same: ['nearby'],
    blurb: 'Le téléphone sait où tu es : ce qui est proche s’affiche en premier.',
  },

  // ——— revenue ———
  {
    id: 'x-loyalty', name: 'Programme de fidélité', group: 'revenue', work: { dev: 80, design: 20, sales: 25 }, value: 4, lean: 'price',
    categories: ['commerce', 'travel', 'finance'], types: ['auctions', 'marketplace', 'rental'], requires: ['x-accounts'], same: ['loyalty'],
    blurb: 'Des points à chaque achat, des avantages pour les plus fidèles.',
  },
  {
    id: 'x-affiliates', name: 'Programme d’affiliation', group: 'revenue', work: { dev: 70, sales: 30 }, value: 2, audience: 0.02,
    categories: ['commerce', 'travel', 'finance'],
    blurb: 'D’autres sites t’envoient des clients contre une petite commission.',
  },
  {
    id: 'x-gift-cards', name: 'Cartes cadeaux', group: 'revenue', work: { dev: 60, design: 25, sales: 15 }, value: 3,
    fromYear: 2001, categories: ['commerce', 'travel'], segments: { gifts: 9 },
    blurb: 'Offrir ton produit à quelqu’un : idéal pour les fêtes.',
  },
  {
    id: 'x-premium', name: 'Formule premium sans publicité', group: 'revenue', work: { dev: 80, design: 20, sales: 20 }, value: 3, lean: 'quality',
    fromYear: 2003, categories: ['media', 'community', 'web-services', 'games', 'search'], same: ['premium'],
    blurb: 'Une formule payante sans pubs et avec quelques bonus, pour les plus attachés.',
  },
  {
    id: 'x-billing', name: 'Facturation en ligne', group: 'revenue', work: { dev: 90, design: 15, sales: 15 }, value: 3, lean: 'price', pro: 5,
    fromYear: 2002, categories: ['business', 'web-services'], forPros: true, same: ['billing'],
    blurb: 'Abonnement, factures et relances automatiques : tes clients paient sans friction.',
  },
  {
    id: 'x-one-click', name: 'Paiement en un geste', group: 'revenue', work: { dev: 220, design: 45, sales: 30 }, value: 5, lean: 'price',
    fromYear: 2015, categories: ['commerce', 'travel'], types: ['auctions', 'marketplace', 'rental', 'mobile-game'], requires: ['x-accounts'],
    blurb: 'La carte est enregistrée, l’empreinte du doigt suffit : on achète sans y penser.',
  },

  // ——— technical ———
  {
    id: 'x-security', name: 'Sécurité renforcée', group: 'tech', work: { dev: 120, management: 10 }, value: 3, lean: 'quality', pro: 5,
    same: ['security', 'encryption'],
    blurb: 'Données chiffrées, failles colmatées, sauvegardes testées : on dort mieux.',
  },
  {
    id: 'x-2fa', name: 'Double authentification', group: 'tech', work: { dev: 105, design: 20 }, value: 3, lean: 'quality', pro: 5,
    fromYear: 2011, requires: ['x-accounts', 'x-security'], same: ['strong-auth'],
    blurb: 'Un code reçu sur le téléphone en plus du mot de passe : les comptes ne se font plus voler.',
  },
  {
    id: 'x-passkeys', name: 'Connexion sans mot de passe', group: 'tech', work: { dev: 195, design: 35 }, value: 3, lean: 'quality',
    fromYear: 2022, requires: ['x-2fa'], categories: ['commerce', 'finance', 'business', 'web-services', 'health'],
    blurb: 'Le visage ou l’empreinte suffisent pour se connecter, en toute sécurité.',
  },
  {
    id: 'x-privacy', name: 'Protection des données personnelles', group: 'tech', work: { dev: 225, management: 65 }, value: 3, lean: 'quality', pro: 5,
    fromYear: 2018,
    blurb: 'Consentement clair, données exportables et effaçables : la nouvelle loi est respectée.',
  },
  {
    id: 'x-analytics', name: 'Tableau de bord analytique', group: 'tech', work: { dev: 125, design: 30 }, value: 2, pro: 6,
    fromYear: 2004, forPros: true, same: ['stats', 'reporting', 'dashboard'],
    blurb: 'Des courbes et des chiffres clés pour piloter ce qui marche.',
  },
  {
    id: 'x-ab-testing', name: 'Tests A/B', group: 'tech', work: { dev: 110, design: 35 }, value: 3, lean: 'quality',
    fromYear: 2006, same: ['ab-testing'],
    blurb: 'Deux versions d’une page, la meilleure gagne : chaque détail s’améliore.',
  },
  {
    id: 'x-api', name: 'API publique', group: 'tech', work: { dev: 180, management: 10 }, value: 2, pro: 6,
    fromYear: 2006, same: ['api'],
    blurb: 'D’autres développeurs branchent leurs outils sur ton produit et l’enrichissent.',
  },
  {
    id: 'x-integrations', name: 'Connecteurs avec d’autres outils', group: 'tech', work: { dev: 225, design: 25 }, value: 3, pro: 6,
    fromYear: 2011, requires: ['x-api'], categories: PROS, forPros: true, same: ['integrations', 'connectors', 'plugins'],
    blurb: 'Agenda, compta, messagerie : ton produit parle avec les outils que tes clients utilisent déjà.',
  },
  {
    id: 'x-roles', name: 'Rôles et permissions', group: 'tech', work: { dev: 90, design: 15 }, value: 2, pro: 6,
    fromYear: 2002, requires: ['x-accounts'], categories: PROS, forPros: true, same: ['rights', 'admin'],
    blurb: 'Qui peut voir, modifier ou payer : chaque membre d’une équipe a sa place.',
  },
  {
    id: 'x-sso', name: 'Connexion unique d’entreprise', group: 'tech', work: { dev: 130, management: 20 }, value: 2, pro: 6,
    fromYear: 2008, requires: ['x-roles'], categories: PROS, forPros: true, same: ['sso'],
    blurb: 'Les salariés se connectent avec leur compte de bureau : les grands clients l’exigent.',
  },
  {
    id: 'x-export', name: 'Export des données', group: 'tech', work: { dev: 60, design: 10 }, value: 3, pro: 5,
    fromYear: 2001, categories: PROS, forPros: true,
    blurb: 'Tout récupérer en tableur d’un clic. Rassurant, et souvent demandé.',
  },
  {
    id: 'x-realtime', name: 'Mises à jour en temps réel', group: 'tech', work: { dev: 210, design: 25 }, value: 4,
    fromYear: 2007, categories: ['community', 'marketplaces', 'finance', 'business', 'games', 'travel', 'web-services', 'search'],
    same: ['realtime'],
    blurb: 'Plus besoin de recharger la page : tout s’actualise sous tes yeux.',
  },
  {
    id: 'x-reco', name: 'Recommandations personnalisées', group: 'tech', work: { dev: 180, design: 20 }, value: 4,
    fromYear: 2003, requires: ['x-accounts'], categories: ['commerce', 'marketplaces', 'media', 'community', 'travel', 'jobs', 'games', 'health', 'search'],
    same: ['recommendations', 'matching'],
    blurb: '« Ceux qui ont aimé ceci ont aussi aimé… » : chacun trouve plus vite ce qu’il cherche.',
  },
  {
    id: 'x-ml', name: 'Personnalisation par apprentissage', group: 'tech', work: { dev: 485, design: 30 }, value: 5,
    fromYear: 2016, requires: ['x-reco'],
    blurb: 'Un modèle entraîné sur l’usage de tes utilisateurs devine ce qu’ils veulent avant eux.',
  },
  {
    id: 'x-map', name: 'Carte interactive', group: 'tech', work: { dev: 130, design: 45 }, value: 4,
    fromYear: 2005.5, categories: ['marketplaces', 'travel', 'health', 'commerce'], same: ['map'],
    blurb: 'Tout voir sur une carte qu’on fait glisser et qu’on agrandit à la souris.',
  },
  {
    id: 'x-wap', name: 'Version WAP', group: 'tech', work: { dev: 90, design: 20 }, value: 2,
    toYear: 2008, categories: ['media', 'community', 'search', 'web-services', 'finance', 'travel'], same: ['wap', 'mobile-access'],
    blurb: 'Une version minimale pour les téléphones qui vont sur internet. Lent, mais pionnier.',
  },
  {
    id: 'x-rss', name: 'Flux RSS', group: 'tech', work: { dev: 40, design: 5 }, value: 3,
    fromYear: 2003, toYear: 2016, categories: ['media', 'community', 'search', 'jobs', 'marketplaces'], same: ['rss'],
    blurb: 'Les nouveautés arrivent toutes seules dans le lecteur de flux de tes fidèles.',
  },
  {
    id: 'x-responsive', name: 'Site adapté aux téléphones', group: 'tech', work: { dev: 155, design: 90 }, value: 4,
    fromYear: 2010.5, exclude: Object.keys(NATIVE_APP), categories: ['commerce', 'marketplaces', 'media', 'community', 'search', 'web-services', 'business', 'finance', 'travel', 'jobs', 'health', 'games', 'ai'],
    blurb: 'Les pages s’ajustent à tous les écrans, du téléphone au grand moniteur.',
  },
  {
    id: 'x-offline', name: 'Mode hors ligne', group: 'tech', work: { dev: 190, design: 25 }, value: 4,
    fromYear: 2010, requires: ['x-mobile-app'], categories: ['media', 'web-services', 'business', 'travel', 'jobs', 'games', 'health', 'search'], same: ['offline'],
    blurb: 'Ça marche même dans le métro, et tout se synchronise au retour du réseau.',
  },
  {
    id: 'x-tablet', name: 'Version tablette', group: 'tech', work: { dev: 205, design: 105 }, value: 3,
    fromYear: 2010.3, requires: ['x-mobile-app'], categories: ['media', 'games', 'community', 'commerce', 'business', 'jobs', 'search'], same: ['tablet'],
    blurb: 'Une mise en page pensée pour les grands écrans tactiles posés sur le canapé.',
  },
  {
    id: 'x-watch', name: 'Application pour montre connectée', group: 'tech', work: { dev: 225, design: 60 }, value: 2,
    fromYear: 2015.3, requires: ['x-mobile-app'], categories: ['travel', 'health', 'finance', 'media'], same: ['watch'],
    blurb: 'L’essentiel au poignet, en un coup d’œil.',
  },
  {
    id: 'x-voice', name: 'Commandes vocales', group: 'tech', work: { dev: 310, design: 30 }, value: 3,
    fromYear: 2017, requires: ['x-mobile-app'], categories: ['search', 'travel', 'media', 'commerce', 'health'], same: ['voice'],
    blurb: 'On parle, ton produit obéit : pratique les mains prises.',
  },
  {
    id: 'x-green', name: 'Hébergement sobre', group: 'tech', work: { dev: 150, management: 35 }, value: 2, lean: 'quality',
    fromYear: 2020,
    blurb: 'Des serveurs économes et des pages plus légères : bon pour la planète et pour la facture.',
  },
  {
    id: 'x-ai-assistant', name: 'Assistant IA', group: 'tech', work: { dev: 470, design: 70 }, value: 6,
    fromYear: 2023, exclude: ['ai', 'ai-images', 'ai-agents'], same: ['ai-summary', 'ai-tutor'],
    blurb: 'Une IA qui répond aux questions de tes utilisateurs et les guide pas à pas.',
  },
  {
    id: 'x-ai-search', name: 'Recherche en langage naturel', group: 'tech', work: { dev: 405, design: 35 }, value: 5,
    fromYear: 2024, requires: ['x-search'], exclude: ['ai', 'ai-images', 'ai-agents'],
    blurb: 'On décrit ce qu’on veut avec ses mots, l’IA trouve.',
  },
  {
    id: 'x-ai-content', name: 'Création assistée par IA', group: 'tech', work: { dev: 435, design: 75 }, value: 5,
    fromYear: 2023.5, exclude: ['ai', 'ai-images', 'ai-agents'], categories: ['commerce', 'marketplaces', 'media', 'community', 'web-services', 'business', 'jobs'],
    blurb: 'Textes, descriptions et visuels rédigés en un clic pour tes utilisateurs.',
  },
  {
    id: 'x-ai-agent', name: 'Agent IA qui agit pour toi', group: 'tech', work: { dev: 715, design: 75, management: 40 }, value: 6,
    fromYear: 2025, requires: ['x-ai-assistant'], categories: [...SHOPS, ...PROS],
    blurb: 'L’IA ne se contente plus de répondre : elle réserve, commande et remplit à la place de l’utilisateur.',
  },
];

/** value of a common feature for a segment of a type, 0..10 */
export function commonValue(c: CommonFeatureDef, seg: SegmentDef): number {
  const set = c.segments?.[seg.id];
  if (set !== undefined) return set;
  if (c.pro !== undefined && PRO_SEGMENTS.has(seg.id)) return c.pro;
  const appetite = seg.wants[c.lean ?? 'features'];
  return Math.max(0, Math.min(10, Math.round(c.value * (0.5 + appetite))));
}

/** does a common feature fit a type by its filters (category, types, exclusions)? */
function fits(c: CommonFeatureDef, type: ProductTypeDef): boolean {
  if (c.exclude?.includes(type.id)) return false;
  if (c.forPros && !type.segments.some((g) => PRO_SEGMENTS.has(g.id))) return false;
  if (c.types?.includes(type.id)) return true;
  return !c.categories || c.categories.includes(type.category ?? '');
}

/** the type's own feature that already does what a common feature does, if any */
function ownVersion(c: CommonFeatureDef, type: ProductTypeDef): FeatureDef | undefined {
  const id = c.sameIn?.[type.id];
  if (id) return type.features.find((f) => f.id === id);
  return type.features.find((f) => !f.common && c.same?.includes(f.id));
}

/** the common features a type gets, resolved for its segments and its own features (in catalogue order) */
export function commonFeaturesFor(type: ProductTypeDef, catalogue: CommonFeatureDef[] = COMMON_FEATURES): FeatureDef[] {
  // common id -> id of the feature that provides it in this type (own version or the common feature), null if none
  const provider = new Map<Id, FeatureDef | null>();
  const out: FeatureDef[] = [];
  const resolve = (c: CommonFeatureDef): FeatureDef | null => {
    const known = provider.get(c.id);
    if (known !== undefined) return known;
    provider.set(c.id, null);
    const own = ownVersion(c, type);
    if (own) {
      provider.set(c.id, own);
      return own;
    }
    if (!fits(c, type)) return null;
    const requires: FeatureDef[] = [];
    for (const r of c.requires ?? []) {
      const req = catalogue.find((x) => x.id === r);
      const def = req ? resolve(req) : null;
      if (!def) return null;
      requires.push(def);
    }
    // never before the type exists, nor before what it needs
    const from = Math.max(c.fromYear ?? 0, ...requires.map((d) => d.fromYear ?? 0));
    if (c.toYear !== undefined && (from >= c.toYear || type.fromYear >= c.toYear - 1)) return null;
    if (type.toYear !== undefined && from >= type.toYear) return null;
    const value: Record<Id, number> = {};
    for (const seg of type.segments) value[seg.id] = commonValue(c, seg);
    const def: FeatureDef = {
      id: c.id,
      name: c.name,
      work: { ...c.work },
      value,
      blurb: c.blurb,
      group: c.group,
      common: true,
      ...(requires.length ? { requires: requires.map((d) => d.id) } : {}),
      ...(from > 0 ? { fromYear: from } : {}),
      ...(c.toYear !== undefined ? { toYear: c.toYear } : {}),
      ...(c.audience ? { audience: c.audience } : {}),
    };
    provider.set(c.id, def);
    out.push(def);
    return def;
  };
  for (const c of catalogue) resolve(c);
  return out;
}

/** the type with the common features it fits added after its own */
export function withCommonFeatures(type: ProductTypeDef, catalogue: CommonFeatureDef[] = COMMON_FEATURES): ProductTypeDef {
  return { ...type, features: [...type.features, ...commonFeaturesFor(type, catalogue)] };
}
