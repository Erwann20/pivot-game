// Platform products (« briques »): ad-tech, payment, hosting and cloud, CDN, audience measurement and analytics,
// identity, recommendation, messaging for developers, AI models. They are product types like the others (same creation,
// board, features and team), in the « platform » category, with two extras read by the ecosystem system
// (systems/platforms): what they bring to the player's products they are plugged into (BrickDef.effect), and what they
// bill their business clients (BrickDef.rate). Names are generic, no real brand.
// Work: a brick is not a first product. Its core features weigh 900 to 1 100 dev points in the web era (2.5 to 5 times
// a consumer product of 2000), more for the later waves.
// A brick's « users » are its self-serve clients (sites, merchants, developers): the potential is a small share of the
// internet users (reach), the rivals hold a few thousand clients each.
import type { CompetitorSeed, FeatureDef, FeatureGroup, Id, ProductCategoryDef, ProductTypeDef, RevenueModelDef, SegmentDef, SkillMap } from '../core/types';

export const PLATFORM_CATEGORY: ProductCategoryDef = { id: 'platform', name: 'Plateformes et infrastructures' };

/** what a brick does for the products it serves */
export type BrickFamily = 'ads' | 'payment' | 'hosting' | 'analytics' | 'identity' | 'reco' | 'messaging' | 'ai';

export const FAMILY_NAME: Record<BrickFamily, string> = {
  ads: 'Ad-tech',
  payment: 'Paiement',
  hosting: 'Hébergement et diffusion',
  analytics: 'Mesure et analyse',
  identity: 'Identité',
  reco: 'Recommandation',
  messaging: 'Messagerie',
  ai: 'Intelligence artificielle',
};

/** effects of a brick at full strength on each product plugged into it (signed shares: 0.2 = +20 %, -0.3 = -30 %);
 *  adCommission is the share an outside intermediary still keeps when the ads go through this brick */
export interface BrickEffect {
  adPrice?: number;
  adFill?: number;
  adCommission?: number;
  paymentFees?: number;
  serverCost?: number;
  analytics?: number;
  conversion?: number;
  churn?: number;
}

export interface BrickDef {
  /** ProductTypeDef id */
  typeId: Id;
  family: BrickFamily;
  /** the chain: at least one of these bricks must be live before this one can be started */
  needs?: Id[];
  /** EnablerDef ids (technologies of the world) it needs */
  enablers?: Id[];
  /** one-off cost of the infrastructure at creation, € */
  setup: number;
  effect: BrickEffect;
  /** 0..1: share of the effect that depends on scale (audience and data of the products and clients it serves) */
  scale: number;
  /** what a business client pays for 1 000 of its users each month, € in 2000 (follows the revenue trend; volume
   *  discounts above 100 000 users, see systems/platforms/rules.ts) */
  rate: number;
  /** revenue models of the competitors that may become clients (absent: any) */
  clientModels?: Id[];
}

/** self-serve clients pay what they use; big clients sign contracts with the salespeople */
export const USAGE_MODEL: RevenueModelDef = {
  id: 'usage',
  name: 'Tarif à l’usage',
  blurb: 'Les clients paient ce qu’ils consomment : affichages, paiements, appels, gigaoctets. Les gros clients signent des contrats avec tes commerciaux.',
  priceLabel: 'Tarif',
  priceUnit: '% du prix du marché',
  defaultPrice: 100,
  minPrice: 50,
  maxPrice: 300,
  arpu: 3,
};

// ——— segments ———

const SEG: Record<'ads' | 'payment' | 'infra' | 'data', SegmentDef[]> = {
  ads: [
    { id: 'publishers', name: 'Éditeurs de sites', share: 0.55, wants: { price: 0.6, quality: 0.6, features: 0.6 } },
    { id: 'advertisers', name: 'Annonceurs et agences', share: 0.45, wants: { price: 0.5, quality: 0.5, features: 0.8 } },
  ],
  payment: [
    { id: 'merchants', name: 'Marchands en ligne', share: 0.7, wants: { price: 0.8, quality: 0.7, features: 0.5 } },
    { id: 'platforms', name: 'Places de marché et services', share: 0.3, wants: { price: 0.5, quality: 0.8, features: 0.8 } },
  ],
  infra: [
    { id: 'startups', name: 'Jeunes pousses', share: 0.55, wants: { price: 0.8, quality: 0.6, features: 0.7 } },
    { id: 'companies', name: 'Entreprises', share: 0.45, wants: { price: 0.4, quality: 0.9, features: 0.6 } },
  ],
  data: [
    { id: 'sites', name: 'Sites et applications', share: 0.6, wants: { price: 0.7, quality: 0.6, features: 0.7 } },
    { id: 'companies', name: 'Grandes entreprises', share: 0.4, wants: { price: 0.4, quality: 0.8, features: 0.7 } },
  ],
};

/** [id, name, work, value for the two segments, blurb, options] */
type FeatureRow = [Id, string, Partial<SkillMap>, [number, number], string, { core?: boolean; requires?: Id[]; fromYear?: number; group?: FeatureGroup }?];

interface BrickSpec extends Omit<BrickDef, 'typeId'> {
  id: Id;
  name: string;
  blurb: string;
  fromYear: number;
  segments: SegmentDef[];
  features: FeatureRow[];
  competitors: CompetitorSeed[];
  reach?: [number, number][];
}

const REACH: [number, number][] = [[2000, 0.003], [2006, 0.0045], [2012, 0.0055], [2020, 0.006]];

function feature(segments: SegmentDef[], [id, name, work, v, blurb, o = {}]: FeatureRow): FeatureDef {
  return {
    id,
    name,
    work,
    value: { [segments[0].id]: v[0], [segments[1].id]: v[1] },
    blurb,
    group: o.group ?? (o.core ? 'essential' : 'tech'),
    ...(o.core ? { core: true } : {}),
    ...(o.requires ? { requires: o.requires } : {}),
    ...(o.fromYear ? { fromYear: o.fromYear } : {}),
  };
}

const core = { core: true };

const SPECS: BrickSpec[] = [
  // ——— ad-tech, a chain: ad server → ad network → SSP and DSP → real-time exchange → data platform ———
  {
    id: 'pf-ad-server', family: 'ads', name: 'Serveur de publicité', fromYear: 2000, setup: 6000, scale: 0.3, rate: 6, clientModels: ['ads'],
    effect: { adFill: 0.15, adPrice: 0.05, adCommission: 0.2 },
    blurb: 'Le logiciel qui choisit et affiche les bannières sur des millions de pages. Tes sites gardent la main sur leurs espaces, et d’autres sites te le louent.',
    segments: SEG.ads,
    features: [
      ['delivery', 'Diffusion des bannières', { dev: 300, design: 30 }, [9, 8], 'Chaque page affiche la bonne bannière, des millions de fois par jour.', core],
      ['campaigns', 'Gestion des campagnes', { dev: 240, design: 50 }, [6, 9], 'Dates, budgets, emplacements : les annonceurs programment leurs campagnes.', core],
      ['reporting', 'Statistiques d’affichage et de clics', { dev: 220, design: 30 }, [8, 8], 'Combien d’affichages, combien de clics, par jour et par emplacement.', core],
      ['capping', 'Répétition limitée', { dev: 180 }, [7, 7], 'Le même internaute ne voit pas dix fois la même bannière.', { core: true, requires: ['delivery'] }],
      ['targeting-geo', 'Ciblage par région', { dev: 160 }, [6, 8], 'Une pizzeria de Lyon ne paie que pour les Lyonnais.', { requires: ['delivery'] }],
      ['rich-media', 'Formats animés', { dev: 180, design: 60 }, [6, 7], 'Des bannières qui bougent, s’agrandissent et se remarquent.', { fromYear: 2001 }],
      ['self-serve', 'Espace annonceur en libre-service', { dev: 220, design: 70, sales: 30 }, [5, 8], 'Les petits annonceurs créent leur campagne seuls, carte bancaire en main.', { requires: ['campaigns'], fromYear: 2002, group: 'revenue' }],
      ['fraud', 'Filtre des faux clics', { dev: 260, management: 30 }, [8, 9], 'Les robots qui cliquent ne coûtent plus rien aux annonceurs.', { fromYear: 2003 }],
      ['video-ads', 'Publicité vidéo', { dev: 300, design: 60 }, [7, 8], 'Quelques secondes de vidéo avant le contenu, vendues bien plus cher.', { fromYear: 2007 }],
      ['mobile-sdk', 'Kit pour applications mobiles', { dev: 320, design: 40 }, [7, 7], 'Les applications affichent tes publicités en trois lignes de code.', { fromYear: 2009 }],
    ],
    competitors: [
      { name: 'Bannerix', color: '#C0392B', users: 6000, quality: 62, priceLevel: 0.5, marketing: 3000, cash: 600000, techId: 'java' },
      { name: 'Pubservo', color: '#8E44AD', users: 2500, quality: 55, priceLevel: 0.45, marketing: 800, cash: 120000, techId: 'perl' },
    ],
  },
  {
    id: 'pf-ad-network', family: 'ads', name: 'Régie publicitaire', fromYear: 2001, needs: ['pf-ad-server'], setup: 10000, scale: 0.5, rate: 18, clientModels: ['ads'],
    effect: { adPrice: 0.22, adFill: 0.12, adCommission: 0.15 },
    blurb: 'Tu vends les espaces de tes sites et de sites partenaires aux annonceurs, avec tes commerciaux. Plus ton audience est grande, plus les marques paient cher.',
    segments: SEG.ads,
    features: [
      ['inventory', 'Catalogue d’espaces', { dev: 260, design: 50, sales: 40 }, [9, 8], 'Les emplacements de tous les sites partenaires, rangés par thème et par audience.', core],
      ['sales-desk', 'Vente aux annonceurs', { dev: 180, sales: 120 }, [6, 9], 'Des offres packagées et une équipe qui les vend aux agences.', core],
      ['payouts', 'Reversement aux éditeurs', { dev: 220, management: 40 }, [9, 5], 'Chaque mois, chaque site reçoit sa part, sans erreur.', core],
      ['ad-quality', 'Contrôle des annonces', { dev: 160, management: 40 }, [7, 6], 'Pas d’arnaque ni de contenu choquant sur les sites partenaires.', core],
      ['network-reports', 'Tableaux de bord éditeurs et annonceurs', { dev: 200, design: 60 }, [8, 8], 'Chacun voit ce qu’il gagne ou ce qu’il dépense, jour par jour.', core],
      ['contextual', 'Ciblage par thème', { dev: 240 }, [7, 9], 'Les annonces de voyage sur les pages de voyage.', { fromYear: 2002 }],
      ['cpc', 'Vente au clic', { dev: 220, sales: 30 }, [6, 9], 'L’annonceur ne paie que les clics : il ose dépenser plus.', { fromYear: 2003, group: 'revenue' }],
      ['premium-packs', 'Offres premium pour grandes marques', { dev: 120, design: 40, sales: 120 }, [6, 8], 'Habillage de pages et opérations spéciales, vendus très cher.', { fromYear: 2004, group: 'revenue' }],
      ['behavioral', 'Ciblage par centres d’intérêt', { dev: 320 }, [7, 9], 'Ce que l’internaute a lu ailleurs guide la publicité qu’il voit.', { fromYear: 2006 }],
      ['native', 'Publicité native', { dev: 260, design: 80 }, [8, 7], 'Des annonces qui ressemblent au contenu qui les entoure.', { fromYear: 2012 }],
    ],
    competitors: [
      { name: 'Régie Horizon', color: '#2C7BB6', users: 4000, quality: 60, priceLevel: 0.55, marketing: 4000, cash: 800000, techId: 'java', fromYear: 2001 },
      { name: 'AdLiance', color: '#D35400', users: 1500, quality: 54, priceLevel: 0.4, marketing: 1000, cash: 150000, techId: 'php4', fromYear: 2001.5 },
    ],
  },
  {
    id: 'pf-ssp', family: 'ads', name: 'Plateforme côté éditeurs (SSP)', fromYear: 2008, needs: ['pf-ad-network'], setup: 25000, scale: 0.6, rate: 9, clientModels: ['ads'],
    effect: { adFill: 0.2, adPrice: 0.12, adCommission: 0.1 },
    blurb: 'Chaque affichage de tes sites est mis aux enchères auprès de tous les acheteurs : moins d’espaces invendus, de meilleurs prix.',
    segments: SEG.ads,
    features: [
      ['auction-sell', 'Mise aux enchères des espaces', { dev: 420, design: 40 }, [9, 7], 'Chaque affichage part au plus offrant, en une fraction de seconde.', core],
      ['floors', 'Prix planchers', { dev: 260 }, [8, 5], 'Les espaces ne se bradent jamais sous le prix fixé.', core],
      ['demand-links', 'Connexion aux acheteurs', { dev: 360, sales: 60 }, [8, 8], 'Tous les grands acheteurs de publicité branchés sur tes espaces.', core],
      ['yield', 'Optimisation du rendement', { dev: 320, design: 40 }, [9, 6], 'Le bon prix pour chaque espace, recalculé en permanence.', core],
      ['private-deals', 'Accords privés', { dev: 260, sales: 80 }, [7, 8], 'Des marques réservent les meilleurs espaces à un prix convenu.', { group: 'revenue' }],
      ['brand-safety', 'Protection des marques', { dev: 280, management: 40 }, [6, 9], 'Aucune marque ne se retrouve à côté d’un contenu qui la gêne.', { fromYear: 2010 }],
      ['mobile-inapp', 'Espaces dans les applications', { dev: 340 }, [8, 7], 'Les applications mobiles vendent leurs espaces aux enchères.', { fromYear: 2010 }],
      ['video-ssp', 'Enchères vidéo', { dev: 360, design: 40 }, [8, 8], 'Les publicités vidéo, les plus chères, aux enchères elles aussi.', { fromYear: 2012 }],
      ['header-bidding', 'Enchères parallèles', { dev: 380 }, [8, 7], 'Tous les acheteurs enchérissent en même temps : le prix monte.', { fromYear: 2014 }],
      ['consent', 'Gestion du consentement', { dev: 300, management: 60 }, [7, 7], 'Les choix de chaque internaute respectés, comme la loi l’exige.', { fromYear: 2018 }],
    ],
    competitors: [
      { name: 'Yieldo', color: '#16A085', users: 3000, quality: 63, priceLevel: 0.5, marketing: 6000, cash: 3000000, techId: 'java', fromYear: 2008 },
      { name: 'Vendeo', color: '#7F8C8D', users: 1200, quality: 58, priceLevel: 0.45, marketing: 2000, cash: 800000, techId: 'python', fromYear: 2008.5 },
    ],
  },
  {
    id: 'pf-dsp', family: 'ads', name: 'Plateforme d’achat (DSP)', fromYear: 2008, needs: ['pf-ad-network'], setup: 25000, scale: 0.85, rate: 15, clientModels: ['ads'],
    effect: { adPrice: 0.35, adCommission: 0.1 },
    blurb: 'Les annonceurs achètent leurs publicités chez toi, enchère par enchère. Plus tes produits ont d’audience et de données, plus ta DSP attire d’argent.',
    segments: SEG.ads,
    features: [
      ['bidder', 'Moteur d’enchères en temps réel', { dev: 480 }, [5, 9], 'Des milliers d’enchères par seconde, chacune au juste prix.', core],
      ['audiences', 'Segments d’audience', { dev: 340, design: 40 }, [5, 9], 'Jeunes parents, passionnés d’auto, futurs voyageurs : on achète des gens, pas des pages.', core],
      ['budget-pacing', 'Pilotage des budgets', { dev: 280, design: 40 }, [3, 8], 'Le budget s’étale sur le mois au lieu de fondre en une matinée.', core],
      ['attribution', 'Mesure des conversions', { dev: 300, design: 30 }, [4, 9], 'Quelle publicité a vraiment fait vendre.', core],
      ['retargeting', 'Reciblage', { dev: 300 }, [4, 9], 'Les visiteurs qui ont hésité revoient le produit ailleurs.', { fromYear: 2009 }],
      ['creative-opt', 'Optimisation des créations', { dev: 300, design: 80 }, [4, 8], 'La meilleure version de chaque annonce gagne toute seule.', {}],
      ['agency-desk', 'Console pour agences', { dev: 220, design: 60, sales: 60 }, [3, 8], 'Les agences gèrent tous leurs clients depuis un seul écran.', { group: 'revenue' }],
      ['lookalike', 'Audiences similaires', { dev: 380 }, [4, 8], 'Trouver des gens qui ressemblent aux meilleurs clients.', { fromYear: 2012 }],
      ['cross-device', 'Suivi entre appareils', { dev: 420 }, [4, 8], 'Le même internaute reconnu sur son téléphone et son ordinateur.', { fromYear: 2014 }],
      ['ai-bidding', 'Enchères pilotées par l’IA', { dev: 520 }, [5, 9], 'Un modèle décide de chaque enchère mieux qu’un humain.', { fromYear: 2019 }],
    ],
    competitors: [
      { name: 'Achatix', color: '#E67E22', users: 2500, quality: 62, priceLevel: 0.5, marketing: 6000, cash: 3000000, techId: 'java', fromYear: 2008 },
      { name: 'Bidwell', color: '#2980B9', users: 1500, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 1500000, techId: 'python', fromYear: 2008.6 },
    ],
  },
  {
    id: 'pf-ad-exchange', family: 'ads', name: 'Place de marché publicitaire en temps réel', fromYear: 2009.5, needs: ['pf-ssp', 'pf-dsp'], setup: 40000, scale: 0.7, rate: 9, clientModels: ['ads'],
    effect: { adPrice: 0.15, adFill: 0.18, adCommission: 0.05 },
    blurb: 'La bourse où vendeurs et acheteurs de publicité se rencontrent. Celui qui la tient prend sa part sur tout le marché.',
    segments: SEG.ads,
    features: [
      ['matching', 'Rencontre de l’offre et de la demande', { dev: 520 }, [9, 9], 'Chaque affichage trouve son acheteur en un clin d’œil.', core],
      ['clearing', 'Règlement des transactions', { dev: 360, management: 60 }, [8, 8], 'Des millions de micro-achats réglés chaque jour, au centime près.', core],
      ['latency', 'Réponse en moins de cent millisecondes', { dev: 420 }, [8, 8], 'La page s’affiche sans attendre la fin des enchères.', core],
      ['marketplace-rules', 'Règles du marché', { dev: 220, management: 60 }, [7, 7], 'Qui peut vendre, qui peut acheter, et à quelles conditions.', core],
      ['deals-market', 'Marché des accords privés', { dev: 300, sales: 60 }, [7, 8], 'Les accords entre grandes marques et grands sites passent par toi.', { group: 'revenue' }],
      ['fraud-x', 'Lutte contre la fraude', { dev: 380, management: 40 }, [8, 9], 'Les faux sites et les faux visiteurs sont chassés du marché.', {}],
      ['global', 'Ouverture internationale', { dev: 320, sales: 80 }, [7, 8], 'Des acheteurs du monde entier enchérissent sur tes espaces.', { fromYear: 2012 }],
      ['transparency', 'Transparence des frais', { dev: 240, design: 40 }, [8, 8], 'Chacun voit qui prend quoi sur chaque euro dépensé.', { fromYear: 2015 }],
      ['ctv', 'Publicité sur télévision connectée', { dev: 420, design: 40 }, [7, 8], 'Les écrans du salon vendus aux enchères comme des pages web.', { fromYear: 2017 }],
      ['carbon-ads', 'Enchères sobres en énergie', { dev: 300 }, [5, 6], 'Moins d’enchères inutiles, moins de serveurs, moins de CO2.', { fromYear: 2022 }],
    ],
    competitors: [
      { name: 'Bourse Pub', color: '#27AE60', users: 3000, quality: 64, priceLevel: 0.5, marketing: 8000, cash: 5000000, techId: 'java', fromYear: 2009.5 },
      { name: 'Xchangeo', color: '#9B59B6', users: 1500, quality: 59, priceLevel: 0.45, marketing: 3000, cash: 1500000, techId: 'java', fromYear: 2010 },
    ],
  },
  {
    id: 'pf-dmp', family: 'ads', name: 'Plateforme de données (DMP)', fromYear: 2011, needs: ['pf-dsp', 'pf-ad-exchange'], setup: 30000, scale: 0.9, rate: 7, clientModels: ['ads'],
    effect: { adPrice: 0.25, analytics: 0.3 },
    blurb: 'Toutes les données de tes produits réunies en segments d’audience : la matière première qui fait monter le prix de chaque publicité.',
    segments: SEG.ads,
    features: [
      ['collect', 'Collecte des données', { dev: 420, management: 40 }, [8, 8], 'Ce que font les visiteurs de tous tes produits, au même endroit.', core],
      ['segments', 'Fabrique de segments', { dev: 380, design: 60 }, [7, 9], 'Des audiences prêtes à acheter, construites en quelques clics.', core],
      ['activation', 'Activation vers les plateformes', { dev: 360 }, [7, 9], 'Les segments partent vers la DSP et la place de marché.', core],
      ['privacy', 'Respect de la vie privée', { dev: 280, management: 80 }, [8, 8], 'Des données anonymisées, des durées de conservation tenues.', core],
      ['insights', 'Études d’audience', { dev: 240, design: 80 }, [6, 8], 'Qui sont vraiment tes visiteurs, en graphiques clairs.', {}],
      ['second-party', 'Échange de données entre partenaires', { dev: 300, sales: 60 }, [6, 8], 'Deux sites mettent leurs audiences en commun, sans rien dévoiler.', { group: 'revenue' }],
      ['modeling', 'Modélisation des audiences', { dev: 420 }, [6, 9], 'Des segments plus grands, prédits à partir des plus petits.', { fromYear: 2013 }],
      ['cdp', 'Fiche client unifiée', { dev: 440, design: 60 }, [7, 8], 'Chaque client reconnu, qu’il vienne du site, de l’appli ou du magasin.', { fromYear: 2016 }],
      ['consent-x', 'Registre des consentements', { dev: 300, management: 60 }, [8, 8], 'La preuve que chaque donnée a été donnée librement.', { fromYear: 2018 }],
      ['clean-room', 'Salle blanche de données', { dev: 480, management: 40 }, [6, 9], 'Croiser ses données avec un partenaire sans jamais les lui montrer.', { fromYear: 2020 }],
    ],
    competitors: [
      { name: 'Datacible', color: '#34495E', users: 1500, quality: 62, priceLevel: 0.55, marketing: 4000, cash: 2000000, techId: 'java', fromYear: 2011 },
      { name: 'Segmento', color: '#E74C3C', users: 900, quality: 58, priceLevel: 0.45, marketing: 2000, cash: 900000, techId: 'python', fromYear: 2011.5 },
    ],
  },

  // ——— payment ———
  {
    id: 'pf-gateway', family: 'payment', name: 'Passerelle de paiement', fromYear: 2000, enablers: ['online-payment'], setup: 12000, scale: 0.4, rate: 12,
    clientModels: ['sale', 'commission', 'subscription', 'options', 'in-app'],
    effect: { paymentFees: -0.3 },
    blurb: 'Les paiements par carte de tes sites passent par toi : moins de frais pour tes produits marchands, une commission sur ceux des autres.',
    segments: SEG.payment,
    features: [
      ['card-pay', 'Paiement par carte', { dev: 340, management: 40 }, [9, 9], 'Le client tape son numéro de carte, le marchand est payé.', core],
      ['secure', 'Sécurité des paiements', { dev: 300, management: 60 }, [9, 8], 'Des numéros chiffrés et des contrôles que les banques acceptent.', core],
      ['merchant-space', 'Espace marchand', { dev: 200, design: 60 }, [8, 7], 'Chaque marchand suit ses ventes et ses virements.', core],
      ['refunds', 'Remboursements et litiges', { dev: 180, management: 30 }, [7, 7], 'Rembourser un client ou contester un impayé en deux clics.', core],
      ['fraud-score', 'Score de fraude', { dev: 260 }, [8, 8], 'Les paiements suspects sont bloqués avant d’être acceptés.', { fromYear: 2002 }],
      ['recurring', 'Paiements récurrents', { dev: 220 }, [7, 8], 'Les abonnements prélevés chaque mois, tout seuls.', { fromYear: 2003, group: 'revenue' }],
      ['multi-currency', 'Plusieurs devises', { dev: 240 }, [6, 7], 'Vendre en dollars, en livres et en francs suisses.', { fromYear: 2004 }],
      ['split', 'Paiements partagés pour places de marché', { dev: 300, management: 40 }, [4, 9], 'Un achat, plusieurs vendeurs payés, la commission prélevée au passage.', { fromYear: 2007 }],
      ['instant-payout', 'Versements instantanés', { dev: 300 }, [7, 8], 'Les marchands touchent leur argent le jour même.', { fromYear: 2016 }],
      ['3ds', 'Authentification forte', { dev: 280, management: 40 }, [8, 8], 'Le code reçu sur le téléphone que les nouvelles règles imposent.', { fromYear: 2019 }],
    ],
    competitors: [
      { name: 'Carto Paiement', color: '#1ABC9C', users: 5000, quality: 61, priceLevel: 0.55, marketing: 2500, cash: 700000, techId: 'java' },
      { name: 'Sécurpay', color: '#F39C12', users: 2000, quality: 56, priceLevel: 0.45, marketing: 800, cash: 150000, techId: 'php4' },
    ],
  },
  {
    id: 'pf-wallet', family: 'payment', name: 'Portefeuille en ligne', fromYear: 2004, needs: ['pf-gateway'], setup: 15000, scale: 0.4, rate: 9,
    clientModels: ['sale', 'commission', 'subscription', 'options', 'in-app'],
    effect: { paymentFees: -0.2, conversion: 0.05 },
    blurb: 'Un compte où les internautes gardent leur carte et leur solde : ils paient en un clic partout où ton portefeuille est accepté.',
    segments: SEG.payment,
    features: [
      ['wallet-account', 'Compte portefeuille', { dev: 320, design: 80 }, [8, 8], 'Une carte enregistrée une fois, un solde rechargeable.', core],
      ['one-click', 'Paiement en un clic', { dev: 260, design: 40 }, [9, 8], 'Plus de formulaire de carte : un bouton et c’est payé.', core],
      ['p2p', 'Envoi d’argent entre particuliers', { dev: 300 }, [6, 7], 'Rembourser un ami avec son adresse e-mail.', core],
      ['kyc', 'Vérification d’identité', { dev: 220, management: 60 }, [7, 8], 'Les contrôles que la loi impose aux établissements de paiement.', core],
      ['buyer-protection', 'Protection des acheteurs', { dev: 220, management: 60 }, [8, 8], 'Colis jamais reçu ? Le portefeuille rembourse.', {}],
      ['loyalty', 'Fidélité et remise en argent', { dev: 240, sales: 40 }, [7, 6], 'Un peu d’argent rendu à chaque achat chez les marchands partenaires.', { group: 'revenue' }],
      ['wallet-mobile', 'Portefeuille sur mobile', { dev: 320, design: 60 }, [8, 8], 'Payer depuis son téléphone, dans les applications et en ligne.', { fromYear: 2009 }],
      ['cards', 'Carte bancaire associée', { dev: 340, management: 60 }, [6, 7], 'Une vraie carte pour dépenser son solde en magasin.', { fromYear: 2012 }],
      ['pay-later', 'Paiement en plusieurs fois', { dev: 320, management: 60 }, [8, 7], 'Trois fois sans frais : le panier moyen grimpe.', { fromYear: 2015, group: 'revenue' }],
      ['crypto-wallet', 'Cryptomonnaies', { dev: 360 }, [4, 4], 'Acheter, garder et vendre des cryptomonnaies depuis le portefeuille.', { fromYear: 2018 }],
    ],
    competitors: [
      { name: 'Portemonnaie Express', color: '#2E86C1', users: 3000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 900000, techId: 'java', fromYear: 2004 },
      { name: 'Walleo', color: '#AF7AC5', users: 1200, quality: 55, priceLevel: 0.45, marketing: 1200, cash: 250000, techId: 'java', fromYear: 2004.5 },
    ],
  },
  {
    id: 'pf-mobile-pay', family: 'payment', name: 'Paiement mobile', fromYear: 2011, needs: ['pf-gateway', 'pf-wallet'], enablers: ['smartphone'], setup: 30000, scale: 0.4, rate: 9,
    clientModels: ['sale', 'commission', 'subscription', 'options', 'in-app'],
    effect: { paymentFees: -0.15, conversion: 0.07 },
    blurb: 'Payer avec son téléphone, en magasin comme dans les applications. Ceux qui paient sans effort achètent plus.',
    segments: SEG.payment,
    features: [
      ['contactless', 'Paiement sans contact', { dev: 420, design: 40 }, [9, 8], 'Le téléphone posé sur le terminal, c’est payé.', core],
      ['app-pay', 'Paiement dans les applications', { dev: 380, design: 60 }, [8, 9], 'Un appui du pouce dans n’importe quelle application.', core],
      ['tokens', 'Jetons de carte sécurisés', { dev: 360, management: 60 }, [8, 8], 'Le vrai numéro de carte ne quitte jamais le téléphone.', core],
      ['merchant-terminals', 'Terminaux pour commerçants', { dev: 300, sales: 80 }, [8, 6], 'Les commerçants encaissent avec une petite boîte ou leur propre téléphone.', core],
      ['merchant-loans', 'Avances de trésorerie aux commerçants', { dev: 280, management: 60, sales: 40 }, [6, 8], 'Une avance remboursée sur les ventes à venir.', { group: 'revenue' }],
      ['qr-pay', 'Paiement par code QR', { dev: 260 }, [7, 7], 'Scanner un code au marché ou au restaurant.', { fromYear: 2014 }],
      ['biometric', 'Validation par empreinte', { dev: 300, design: 40 }, [8, 8], 'Le doigt remplace le code secret.', { fromYear: 2014 }],
      ['transit', 'Transports et billetterie', { dev: 320, sales: 60 }, [6, 7], 'Le téléphone sert de ticket de métro et de place de concert.', { fromYear: 2015 }],
      ['wearable-pay', 'Paiement depuis une montre', { dev: 300 }, [6, 6], 'Même plus besoin de sortir son téléphone.', { fromYear: 2016 }],
      ['instant-transfer', 'Virements instantanés', { dev: 340 }, [7, 8], 'L’argent arrive en dix secondes, même le dimanche.', { fromYear: 2018 }],
    ],
    competitors: [
      { name: 'Tapéo', color: '#48C9B0', users: 2000, quality: 62, priceLevel: 0.5, marketing: 5000, cash: 2500000, techId: 'java', fromYear: 2011.5 },
      { name: 'Sanscontact Pay', color: '#EC7063', users: 1000, quality: 58, priceLevel: 0.45, marketing: 2500, cash: 900000, techId: 'node', fromYear: 2012 },
    ],
  },

  // ——— hosting, cloud, content delivery ———
  {
    id: 'pf-hosting', family: 'hosting', name: 'Hébergement infogéré', fromYear: 2000, setup: 15000, scale: 0.4, rate: 12,
    effect: { serverCost: -0.15 },
    blurb: 'Tes serveurs deviennent un produit : tu fais tourner tes sites moins cher, et tu loues ta puissance et ton savoir-faire aux autres.',
    segments: SEG.infra,
    features: [
      ['machines', 'Parc de machines', { dev: 280, management: 80 }, [8, 8], 'Des serveurs installés, câblés et prêts à recevoir des clients.', core],
      ['monitoring', 'Surveillance jour et nuit', { dev: 260, management: 40 }, [8, 9], 'Une alerte à la moindre panne, un technicien qui intervient.', core],
      ['backups-x', 'Sauvegardes', { dev: 200 }, [7, 9], 'Les données de chaque client copiées chaque nuit, ailleurs.', core],
      ['deploy', 'Mise en ligne des applications', { dev: 260, design: 30 }, [8, 7], 'Le client envoie son code, il tourne.', core],
      ['security-x', 'Pare-feu et protections', { dev: 260, management: 40 }, [7, 9], 'Les attaques s’arrêtent à la porte du datacenter.', {}],
      ['sla', 'Engagement de disponibilité', { dev: 120, management: 80, sales: 40 }, [6, 9], '99,9 % du temps en ligne, ou le client est remboursé.', { group: 'revenue' }],
      ['colocation', 'Baies pour les clients', { dev: 140, sales: 80, management: 40 }, [5, 8], 'Les clients installent leurs propres machines dans tes baies.', { group: 'revenue' }],
      ['load-balancing', 'Répartition de charge', { dev: 280 }, [8, 8], 'Plusieurs serveurs se partagent les visiteurs : plus de saturation.', { fromYear: 2001 }],
      ['managed-db', 'Bases de données gérées', { dev: 300 }, [8, 8], 'La base est réglée, sauvegardée et mise à jour pour le client.', { fromYear: 2003 }],
      ['green', 'Datacenter économe', { dev: 200, management: 80 }, [5, 7], 'Moins d’électricité pour refroidir, une facture qui baisse.', { fromYear: 2008 }],
    ],
    competitors: [
      { name: 'Infogérance du Nord', color: '#5D6D7E', users: 4000, quality: 60, priceLevel: 0.5, marketing: 2000, cash: 500000, techId: 'perl' },
      { name: 'Serveurs & Cie', color: '#A04000', users: 2500, quality: 56, priceLevel: 0.4, marketing: 800, cash: 120000, techId: 'php4' },
    ],
  },
  {
    id: 'pf-cloud', family: 'hosting', name: 'Cloud à la demande', fromYear: 2006, enablers: ['cloud'], setup: 60000, scale: 0.5, rate: 24,
    effect: { serverCost: -0.35 },
    blurb: 'De la puissance louée à la minute : tes produits paient leurs serveurs au prix coûtant, et des milliers de clients louent ce que tu n’utilises pas.',
    segments: SEG.infra,
    features: [
      ['vm', 'Machines virtuelles à la demande', { dev: 480, management: 60 }, [9, 8], 'Un serveur prêt en une minute, rendu quand on n’en veut plus.', core],
      ['object-storage', 'Stockage illimité', { dev: 400 }, [8, 8], 'Des fichiers sans limite, payés au gigaoctet.', core],
      ['billing-usage', 'Facturation à la minute', { dev: 300, design: 40 }, [8, 7], 'Chaque client paie exactement ce qu’il consomme.', core],
      ['console', 'Console et interface de programmation', { dev: 380, design: 80 }, [8, 8], 'Tout se pilote d’un écran ou d’une ligne de code.', core],
      ['managed-dbs', 'Bases gérées', { dev: 380 }, [8, 9], 'Des bases de données qui grandissent toutes seules.', {}],
      ['autoscale', 'Mise à l’échelle automatique', { dev: 420 }, [9, 8], 'Des serveurs ajoutés au pic de trafic, retirés la nuit.', { fromYear: 2009 }],
      ['regions', 'Plusieurs régions', { dev: 360, management: 80 }, [6, 9], 'Des datacenters sur plusieurs continents.', { fromYear: 2010 }],
      ['containers-x', 'Conteneurs', { dev: 440 }, [8, 8], 'Les applications modernes déployées en quelques secondes.', { fromYear: 2015 }],
      ['functions', 'Fonctions sans serveur', { dev: 420 }, [8, 7], 'Du code qui tourne seulement quand on l’appelle.', { fromYear: 2015 }],
      ['gpu-x', 'Calcul pour l’IA', { dev: 520, sales: 80 }, [7, 8], 'Des cartes graphiques louées à l’heure aux équipes d’IA.', { fromYear: 2021, group: 'revenue' }],
    ],
    competitors: [
      { name: 'Nuage Public', color: '#F5B041', users: 3000, quality: 64, priceLevel: 0.5, marketing: 8000, cash: 6000000, techId: 'java', fromYear: 2006.7 },
      { name: 'Altocumulus', color: '#5DADE2', users: 1500, quality: 59, priceLevel: 0.45, marketing: 3000, cash: 1500000, techId: 'python', fromYear: 2007 },
    ],
  },
  {
    id: 'pf-cdn', family: 'hosting', name: 'Réseau de diffusion de contenus (CDN)', fromYear: 2002, enablers: ['broadband'], setup: 20000, scale: 0.4, rate: 7,
    effect: { serverCost: -0.12, churn: -0.03 },
    blurb: 'Des copies de tes pages et de tes vidéos près de chaque internaute : des sites plus rapides, des serveurs moins chargés.',
    segments: SEG.infra,
    features: [
      ['edge', 'Serveurs de proximité', { dev: 380, management: 80 }, [9, 9], 'Des machines dans chaque grande ville, au plus près des internautes.', core],
      ['cache', 'Mise en cache intelligente', { dev: 320 }, [8, 8], 'Ce qui ne change pas n’est envoyé qu’une fois.', core],
      ['routing', 'Routage vers le serveur le plus proche', { dev: 300 }, [8, 8], 'Chaque visiteur servi par la machine la plus proche de chez lui.', core],
      ['cdn-reports', 'Statistiques de trafic', { dev: 180, design: 40 }, [7, 7], 'D’où viennent les visiteurs, et combien de données ils prennent.', core],
      ['video-cdn', 'Diffusion vidéo', { dev: 360 }, [8, 8], 'Les vidéos démarrent tout de suite, même aux heures de pointe.', { fromYear: 2006 }],
      ['ssl-edge', 'Chiffrement en bordure', { dev: 260 }, [7, 8], 'Le cadenas du navigateur sans ralentir le site.', { fromYear: 2010 }],
      ['ddos-x', 'Bouclier anti-attaques', { dev: 380, management: 40 }, [8, 9], 'Les attaques massives absorbées avant d’atteindre les serveurs.', { fromYear: 2012 }],
      ['image-opt', 'Optimisation des images', { dev: 240, design: 40 }, [7, 7], 'Des images plus légères, sans perte visible.', { fromYear: 2013 }],
      ['live-stream', 'Direct à grande échelle', { dev: 400 }, [7, 8], 'Un match ou un concert suivi par un million de personnes.', { fromYear: 2015 }],
      ['edge-code', 'Code exécuté en bordure', { dev: 420 }, [7, 7], 'Un peu de logique au plus près du visiteur.', { fromYear: 2018 }],
    ],
    competitors: [
      { name: 'Rapidedge', color: '#DC7633', users: 2000, quality: 63, priceLevel: 0.55, marketing: 3000, cash: 1500000, techId: 'java', fromYear: 2002.5 },
      { name: 'Diffusia', color: '#52BE80', users: 1000, quality: 57, priceLevel: 0.45, marketing: 1000, cash: 300000, techId: 'perl', fromYear: 2003 },
    ],
  },

  // ——— measurement and analytics ———
  {
    id: 'pf-audience', family: 'analytics', name: 'Mesure d’audience', fromYear: 2000, setup: 5000, scale: 0.3, rate: 4,
    effect: { analytics: 0.45 },
    blurb: 'Compter les visiteurs de tous les sites, les tiens d’abord. Tes produits savent enfin ce qui marche, et les autres paient pour le savoir aussi.',
    segments: SEG.data,
    features: [
      ['tags', 'Marqueur de mesure', { dev: 240 }, [9, 8], 'Une ligne de code sur chaque page, et tout est compté.', core],
      ['counts', 'Visites et pages vues', { dev: 220, design: 40 }, [9, 8], 'Combien de visiteurs, combien de pages, heure par heure.', core],
      ['audience-panel', 'Classement des sites', { dev: 220, management: 40, sales: 40 }, [7, 8], 'Le classement mensuel que les annonceurs attendent.', core],
      ['dashboard', 'Tableau de bord', { dev: 220, design: 60 }, [8, 8], 'Les chiffres clés sur un écran, sans tableur.', core],
      ['paths', 'Parcours des visiteurs', { dev: 240, design: 40 }, [7, 8], 'Par où ils entrent, par où ils sortent.', {}],
      ['sources', 'Provenance des visiteurs', { dev: 200 }, [8, 8], 'Moteurs, annuaires, liens : d’où vient chaque visite.', { fromYear: 2001 }],
      ['certification', 'Audience certifiée', { dev: 140, management: 60, sales: 60 }, [5, 9], 'Des chiffres que les annonceurs acceptent sans discuter.', { fromYear: 2002, group: 'revenue' }],
      ['realtime', 'Temps réel', { dev: 300 }, [8, 7], 'Les visiteurs qui sont là en ce moment, seconde par seconde.', { fromYear: 2007 }],
      ['mobile-audience', 'Mesure des applications', { dev: 300 }, [8, 8], 'Les applications mobiles comptées comme les sites.', { fromYear: 2010 }],
      ['cookieless', 'Mesure sans cookies', { dev: 360, management: 40 }, [7, 8], 'Des chiffres fiables même quand les cookies disparaissent.', { fromYear: 2020 }],
    ],
    competitors: [
      { name: 'Audimètre Web', color: '#B03A2E', users: 5000, quality: 61, priceLevel: 0.5, marketing: 2000, cash: 500000, techId: 'perl' },
      { name: 'Statoscope', color: '#1F618D', users: 3000, quality: 56, priceLevel: 0.4, marketing: 600, cash: 90000, techId: 'php4' },
    ],
  },
  {
    id: 'pf-analytics', family: 'analytics', name: 'Analytique produit', fromYear: 2009, setup: 15000, scale: 0.4, rate: 6,
    effect: { analytics: 0.7, conversion: 0.03 },
    blurb: 'Chaque clic de chaque utilisateur, en entonnoirs et en cohortes : tes équipes savent quelle fonctionnalité garder, améliorer ou retirer.',
    segments: SEG.data,
    features: [
      ['events', 'Suivi des actions', { dev: 380 }, [9, 8], 'Inscriptions, achats, partages : chaque action comptée.', core],
      ['funnels', 'Entonnoirs de conversion', { dev: 340, design: 60 }, [9, 8], 'Où les utilisateurs abandonnent, étape par étape.', core],
      ['cohorts', 'Cohortes et rétention', { dev: 340, design: 40 }, [8, 9], 'Qui revient au bout d’un mois, et qui ne revient jamais.', core],
      ['sdk', 'Kits pour sites et applications', { dev: 320 }, [8, 7], 'Branché en dix minutes sur n’importe quel produit.', core],
      ['segments-x', 'Segments d’utilisateurs', { dev: 280 }, [7, 8], 'Comparer les fidèles et les curieux.', {}],
      ['ab-tests', 'Tests A/B', { dev: 360, design: 40 }, [8, 8], 'Deux versions, la meilleure gagne, chiffres à l’appui.', { fromYear: 2010 }],
      ['session-replay', 'Revoir les sessions', { dev: 420, design: 40 }, [7, 7], 'Voir l’écran d’un utilisateur perdu, comme si on y était.', { fromYear: 2014 }],
      ['warehouse', 'Export vers l’entrepôt de données', { dev: 300 }, [5, 9], 'Toutes les données dans les outils des grandes entreprises.', { fromYear: 2015, group: 'revenue' }],
      ['predictive', 'Prédiction des départs', { dev: 420 }, [7, 9], 'Les utilisateurs sur le point de partir repérés à temps.', { fromYear: 2017 }],
      ['ai-insights', 'Questions en langage naturel', { dev: 460, design: 40 }, [8, 8], '« Pourquoi les inscriptions baissent ? » et la réponse arrive.', { fromYear: 2023 }],
    ],
    competitors: [
      { name: 'Funnelia', color: '#7D3C98', users: 2500, quality: 62, priceLevel: 0.5, marketing: 4000, cash: 2000000, techId: 'python', fromYear: 2009 },
      { name: 'Cohorto', color: '#138D75', users: 1200, quality: 58, priceLevel: 0.45, marketing: 1500, cash: 600000, techId: 'rails', fromYear: 2009.5 },
    ],
  },

  // ——— identity, recommendation, messaging ———
  {
    id: 'pf-identity', family: 'identity', name: 'Identité et connexion unique', fromYear: 2004, setup: 8000, scale: 0.5, rate: 4,
    effect: { conversion: 0.12 },
    blurb: 'Un seul compte pour tous tes produits et pour les sites partenaires : moins de formulaires, plus d’inscriptions.',
    segments: SEG.data,
    features: [
      ['sso', 'Connexion unique', { dev: 380, design: 60 }, [9, 8], 'Un identifiant, tous les services.', core],
      ['profiles-x', 'Profil partagé', { dev: 260, design: 40 }, [8, 7], 'Nom, photo et préférences remplis une seule fois.', core],
      ['id-security', 'Sécurité des comptes', { dev: 320, management: 40 }, [8, 9], 'Connexions suspectes bloquées, mots de passe protégés.', core],
      ['id-api', 'Interface pour les sites partenaires', { dev: 300 }, [8, 8], 'Un bouton « Se connecter avec » sur n’importe quel site.', core],
      ['social-login', 'Connexion avec les réseaux sociaux', { dev: 240 }, [8, 6], 'S’inscrire avec son compte de réseau social.', { fromYear: 2008 }],
      ['enterprise-sso', 'Connexion pour les entreprises', { dev: 320, sales: 60 }, [4, 9], 'Les salariés entrent avec le compte de leur société.', { fromYear: 2010, group: 'revenue' }],
      ['two-factor', 'Double authentification', { dev: 260 }, [7, 9], 'Un code sur le téléphone en plus du mot de passe.', { fromYear: 2011 }],
      ['id-verification', 'Vérification d’identité en ligne', { dev: 360, management: 60 }, [6, 8], 'Une pièce d’identité et un selfie, vérifiés en une minute.', { fromYear: 2016 }],
      ['consent-center', 'Centre de confidentialité', { dev: 240, design: 40 }, [7, 8], 'Chacun voit et règle ce qu’il partage.', { fromYear: 2018 }],
      ['passwordless', 'Connexion sans mot de passe', { dev: 340, design: 40 }, [8, 8], 'Un lien ou une empreinte, plus rien à retenir.', { fromYear: 2019 }],
    ],
    competitors: [
      { name: 'Passe Unique', color: '#E59866', users: 3000, quality: 60, priceLevel: 0.5, marketing: 2500, cash: 900000, techId: 'java', fromYear: 2004 },
      { name: 'Idento', color: '#5499C7', users: 1500, quality: 56, priceLevel: 0.45, marketing: 900, cash: 250000, techId: 'php4', fromYear: 2004.5 },
    ],
  },
  {
    id: 'pf-reco', family: 'reco', name: 'Moteur de recommandation', fromYear: 2004, setup: 10000, scale: 0.6, rate: 9,
    effect: { churn: -0.18 },
    blurb: '« Ceux qui ont aimé ceci ont aussi aimé cela. » Plus tes produits ont d’utilisateurs et de données, plus ils restent.',
    segments: SEG.data,
    features: [
      ['collab-filter', 'Filtrage collaboratif', { dev: 440 }, [9, 8], 'Les goûts des uns guident les suggestions faites aux autres.', core],
      ['catalog-ingest', 'Import des catalogues', { dev: 280 }, [8, 8], 'Produits, articles ou vidéos chargés automatiquement.', core],
      ['reco-widgets', 'Blocs de recommandations', { dev: 240, design: 80 }, [8, 7], 'Un bloc « Vous aimerez aussi » prêt à poser sur chaque page.', core],
      ['reco-reports', 'Mesure des gains', { dev: 200, design: 40 }, [7, 8], 'Combien de clics et de ventes les suggestions rapportent.', core],
      ['email-reco', 'Recommandations par e-mail', { dev: 220 }, [7, 7], 'Les suggestions du jour dans la boîte aux lettres.', {}],
      ['merch-rules', 'Règles marchandes', { dev: 220, sales: 40 }, [6, 8], 'Mettre en avant les marges et les nouveautés.', { group: 'revenue' }],
      ['realtime-reco', 'Recommandations en temps réel', { dev: 360 }, [8, 8], 'Les suggestions changent à chaque clic.', { fromYear: 2008 }],
      ['search-ranking', 'Classement des recherches', { dev: 320 }, [8, 8], 'Les résultats de recherche triés selon chacun.', { fromYear: 2010 }],
      ['feed', 'Fil personnalisé', { dev: 380, design: 60 }, [8, 7], 'Un fil sans fin, choisi pour chaque utilisateur.', { fromYear: 2012 }],
      ['deep-reco', 'Apprentissage profond', { dev: 480 }, [9, 9], 'Des réseaux de neurones devinent ce qui plaira demain.', { fromYear: 2016 }],
    ],
    competitors: [
      { name: 'Suggestio', color: '#CA6F1E', users: 2000, quality: 61, priceLevel: 0.5, marketing: 2000, cash: 700000, techId: 'java', fromYear: 2004 },
      { name: 'Affinis', color: '#6C3483', users: 1000, quality: 57, priceLevel: 0.45, marketing: 800, cash: 200000, techId: 'python', fromYear: 2004.5 },
    ],
  },
  {
    id: 'pf-messaging', family: 'messaging', name: 'Messagerie et e-mailing pour développeurs', fromYear: 2002, setup: 6000, scale: 0.2, rate: 5,
    effect: { churn: -0.06, conversion: 0.03 },
    blurb: 'E-mails, SMS puis notifications envoyés par programme, et qui arrivent vraiment : tes utilisateurs reviennent, les développeurs des autres paient au message.',
    segments: SEG.data,
    features: [
      ['smtp', 'Envoi d’e-mails par programme', { dev: 300, management: 40 }, [9, 8], 'Confirmations, factures, alertes : envoyées en une ligne de code.', core],
      ['deliverability', 'Délivrabilité', { dev: 280, management: 60 }, [9, 9], 'Les messages arrivent dans la boîte, pas dans les indésirables.', core],
      ['templates', 'Modèles de messages', { dev: 200, design: 60 }, [8, 7], 'De beaux e-mails sans écrire de HTML.', core],
      ['msg-stats', 'Suivi des ouvertures', { dev: 180, design: 30 }, [8, 8], 'Qui a ouvert, qui a cliqué.', core],
      ['inbound', 'Réception des réponses', { dev: 220 }, [6, 7], 'Les réponses des utilisateurs reviennent dans l’application.', {}],
      ['sms', 'Envoi de SMS', { dev: 240, sales: 40 }, [8, 8], 'Un code ou un rappel par SMS, partout dans le monde.', { fromYear: 2003 }],
      ['webhooks', 'Retours en temps réel', { dev: 200 }, [7, 8], 'L’application apprend tout de suite qu’un message est arrivé.', { fromYear: 2006 }],
      ['push', 'Notifications mobiles', { dev: 300 }, [8, 8], 'Un message sur l’écran verrouillé du téléphone.', { fromYear: 2010 }],
      ['chat-api', 'Messagerie instantanée par programme', { dev: 380 }, [7, 8], 'Un fil de discussion dans n’importe quelle application.', { fromYear: 2015 }],
      ['ai-replies', 'Réponses rédigées par IA', { dev: 400 }, [7, 7], 'Les réponses aux questions simples écrites toutes seules.', { fromYear: 2023 }],
    ],
    competitors: [
      { name: 'Postmaître', color: '#117A65', users: 3000, quality: 60, priceLevel: 0.5, marketing: 1500, cash: 400000, techId: 'perl', fromYear: 2002 },
      { name: 'Envoyo', color: '#B9770E', users: 1500, quality: 56, priceLevel: 0.4, marketing: 700, cash: 150000, techId: 'php4', fromYear: 2002.5 },
    ],
  },

  // ——— AI (2020s) ———
  {
    id: 'pf-ai-models', family: 'ai', name: 'Modèles d’IA', fromYear: 2020, setup: 150000, scale: 0.7, rate: 24,
    effect: { churn: -0.1, conversion: 0.06, analytics: 0.3 },
    blurb: 'Entraîner tes propres modèles sur tes propres données : tes produits deviennent plus malins, et d’autres louent tes modèles très cher.',
    segments: SEG.data,
    features: [
      ['training', 'Entraînement des modèles', { dev: 720, management: 80 }, [9, 9], 'Des semaines de calcul pour un modèle qui comprend tes utilisateurs.', core],
      ['gpu-cluster', 'Grappe de calcul', { dev: 520, management: 80 }, [8, 8], 'Des centaines de cartes graphiques qui travaillent ensemble.', core],
      ['datasets', 'Jeux de données', { dev: 420, management: 60 }, [8, 8], 'Des données triées, nettoyées et autorisées.', core],
      ['evals', 'Évaluation et sécurité', { dev: 380, management: 60 }, [8, 9], 'Chaque modèle testé avant de sortir.', core],
      ['fine-tune', 'Ajustement sur mesure', { dev: 460 }, [7, 9], 'Un modèle adapté au métier de chaque client.', { fromYear: 2021 }],
      ['multimodal', 'Images et voix', { dev: 620 }, [8, 8], 'Le modèle voit, entend et parle.', { fromYear: 2022 }],
      ['small-models', 'Petits modèles embarqués', { dev: 480 }, [8, 7], 'Un modèle qui tient dans un téléphone.', { fromYear: 2023 }],
      ['sovereign', 'Hébergement souverain', { dev: 380, sales: 80, management: 40 }, [5, 9], 'Des modèles qui ne quittent jamais le pays du client.', { fromYear: 2023, group: 'revenue' }],
      ['reasoning', 'Raisonnement en plusieurs étapes', { dev: 720 }, [9, 9], 'Le modèle réfléchit avant de répondre.', { fromYear: 2024 }],
      ['distill', 'Distillation', { dev: 420 }, [7, 7], 'Un grand modèle apprend à un petit, beaucoup moins cher à faire tourner.', { fromYear: 2024 }],
    ],
    competitors: [
      { name: 'Neuronique', color: '#1A5276', users: 1500, quality: 64, priceLevel: 0.55, marketing: 15000, cash: 20000000, techId: 'python', fromYear: 2020 },
      { name: 'Cerveau Ouvert', color: '#922B21', users: 800, quality: 60, priceLevel: 0.4, marketing: 5000, cash: 5000000, techId: 'python', fromYear: 2020.5 },
    ],
  },
  {
    id: 'pf-ai-api', family: 'ai', name: 'API d’IA', fromYear: 2022, needs: ['pf-ai-models'], enablers: ['llm'], setup: 80000, scale: 0.6, rate: 18,
    effect: { conversion: 0.08, churn: -0.08 },
    blurb: 'Tes modèles servis par une simple interface de programmation : chaque produit du marché peut les appeler, et paie à chaque requête.',
    segments: SEG.data,
    features: [
      ['completion', 'Génération de texte', { dev: 520 }, [9, 8], 'Une question en entrée, une réponse rédigée en sortie.', core],
      ['keys', 'Clés et quotas', { dev: 300, design: 40 }, [8, 8], 'Chaque client a sa clé, sa limite et sa facture.', core],
      ['playground', 'Bac à sable pour développeurs', { dev: 300, design: 80 }, [8, 7], 'Essayer le modèle avant d’écrire une ligne de code.', core],
      ['safety-filter', 'Filtres de sécurité', { dev: 340, management: 60 }, [7, 9], 'Les demandes dangereuses refusées poliment.', core],
      ['embeddings', 'Recherche sémantique', { dev: 360 }, [8, 8], 'Retrouver un texte par son sens, pas par ses mots.', {}],
      ['batch', 'Traitements par lots', { dev: 280 }, [6, 8], 'Des millions de requêtes la nuit, à moitié prix.', { group: 'revenue' }],
      ['enterprise-ai', 'Offre entreprise', { dev: 300, sales: 120 }, [4, 9], 'Contrats, garanties et données jamais réutilisées.', { group: 'revenue' }],
      ['caching', 'Cache des requêtes', { dev: 300 }, [7, 8], 'Les questions déjà posées répondues sans recalcul.', {}],
      ['agents-api', 'Agents et outils', { dev: 520 }, [8, 8], 'Le modèle appelle des outils et enchaîne les tâches.', { fromYear: 2024 }],
      ['voice-api', 'Voix en temps réel', { dev: 480 }, [7, 7], 'Une conversation à voix haute, sans délai.', { fromYear: 2024 }],
    ],
    competitors: [
      { name: 'Promptia', color: '#0E6655', users: 3000, quality: 65, priceLevel: 0.55, marketing: 15000, cash: 15000000, techId: 'python', fromYear: 2022.5 },
      { name: 'Génératix', color: '#A93226', users: 1500, quality: 60, priceLevel: 0.45, marketing: 6000, cash: 4000000, techId: 'node', fromYear: 2023 },
    ],
  },
];

export const BRICKS: BrickDef[] = SPECS.map(({ id, family, needs, enablers, setup, effect, scale, rate, clientModels }) => ({
  typeId: id,
  family,
  ...(needs ? { needs } : {}),
  ...(enablers ? { enablers } : {}),
  setup,
  effect,
  scale,
  rate,
  ...(clientModels ? { clientModels } : {}),
}));

export const BRICK_TYPES: ProductTypeDef[] = SPECS.map((b) => ({
  id: b.id,
  category: PLATFORM_CATEGORY.id,
  name: b.name,
  blurb: b.blurb,
  fromYear: b.fromYear,
  reach: b.reach ?? REACH,
  segments: b.segments,
  features: b.features.map((row) => feature(b.segments, row)),
  revenueModels: [USAGE_MODEL.id],
  competitors: b.competitors,
}));
