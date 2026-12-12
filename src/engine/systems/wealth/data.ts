// Content of the wealth system: homes, cars and trips of each era, investment classes and their price curves (with the
// crashes of history), sectors and names of the fictional start-ups, good causes. Prices are in euros of 2000 and follow
// the cost of living (eraPrice).
import type { Curve } from '../../core/types';
import type { AssetId, CauseId } from '../../core/wealthTypes';
import { curveAt, yearOf } from '../../core/util';

/** cost of living compared with 2000 */
export const PRICE_INDEX: Curve = [[2000, 1], [2005, 1.1], [2010, 1.2], [2015, 1.27], [2020, 1.33], [2023, 1.5], [2026, 1.58], [2030, 1.7]];

/** a price of 2000 in the money of that day, rounded nicely */
export function eraPrice(amount: number, day: number): number {
  const v = amount * curveAt(PRICE_INDEX, yearOf(day));
  const step = v >= 1e6 ? 10000 : v >= 100000 ? 1000 : v >= 10000 ? 100 : 10;
  return Math.round(v / step) * step;
}

// ——— way of life ———

export type LifestyleKind = 'home' | 'car' | 'trip';

export interface LifestyleDef {
  id: string;
  kind: LifestyleKind;
  name: string;
  blurb: string;
  fromYear: number;
  toYear?: number;
  /** price paid at once, € of 2000 (homes: bought, so counted in the fortune; trips: the trip) */
  price: number;
  /** monthly cost, € of 2000 (rent, upkeep, staff, insurance) */
  monthly: number;
  /** homes: extra energy recovered each night; trips: energy given at once */
  energy: number;
  /** morale points of the founder (trips: at once, fading over 45 days) */
  morale: number;
  /** social status: raises the reputation slowly, but is flashy */
  status: number;
  /** cars: share of the value lost each year (negative: gains value) */
  depreciation?: number;
  /** trips: days before the next one helps fully */
  cooldown?: number;
}

export const DEFAULT_HOME = 'flat';

export const LIFESTYLE: LifestyleDef[] = [
  // homes
  { id: 'flat', kind: 'home', name: 'Ton appartement', blurb: 'Deux pièces, un bureau dans le salon. Rien de plus à payer que ce que tu payes déjà.', fromYear: 2000, price: 0, monthly: 0, energy: 0, morale: 0, status: 0 },
  { id: 'bigflat', kind: 'home', name: 'Grand appartement en ville', blurb: 'En location, près de tout : tu dors mieux et tu reçois chez toi.', fromYear: 2000, price: 0, monthly: 1300, energy: 0.6, morale: 3, status: 2 },
  { id: 'house', kind: 'home', name: 'Maison avec jardin', blurb: 'Achetée, au calme. Elle suit les prix de l’immobilier.', fromYear: 2000, price: 280000, monthly: 600, energy: 1, morale: 5, status: 4 },
  { id: 'loft', kind: 'home', name: 'Loft d’architecte', blurb: 'Acheté, verrière et grands volumes : on en parle dans les dîners.', fromYear: 2000, price: 900000, monthly: 2000, energy: 1.2, morale: 6, status: 8 },
  { id: 'villa', kind: 'home', name: 'Villa face à la mer', blurb: 'Achetée, avec piscine et personnel. Très confortable, très visible.', fromYear: 2000, price: 3500000, monthly: 9000, energy: 1.5, morale: 7, status: 14 },
  { id: 'estate', kind: 'home', name: 'Domaine avec dépendances', blurb: 'Acheté, des hectares et une équipe à demeure. Le train de vie des très grandes fortunes.', fromYear: 2004, price: 15000000, monthly: 40000, energy: 1.6, morale: 8, status: 20 },
  // cars
  { id: 'city', kind: 'car', name: 'Petite citadine d’occasion', blurb: 'Elle démarre le matin, c’est tout ce qu’on lui demande.', fromYear: 2000, price: 6000, monthly: 120, energy: 0, morale: 1, status: 0, depreciation: 0.15 },
  { id: 'sedan', kind: 'car', name: 'Berline confortable', blurb: 'Des rendez-vous clients sans arriver fatigué.', fromYear: 2000, price: 30000, monthly: 350, energy: 0, morale: 2, status: 2, depreciation: 0.15 },
  { id: 'coupe', kind: 'car', name: 'Coupé sportif', blurb: 'Rouge, bruyant, remarqué devant les bureaux.', fromYear: 2000, price: 110000, monthly: 1200, energy: 0, morale: 4, status: 6, depreciation: 0.12 },
  { id: 'electric', kind: 'car', name: 'Berline électrique haut de gamme', blurb: 'Silencieuse et dans l’air du temps : on te prend pour un visionnaire.', fromYear: 2013, price: 90000, monthly: 300, energy: 0, morale: 4, status: 6, depreciation: 0.18 },
  { id: 'classic', kind: 'car', name: 'Voiture de collection', blurb: 'Elle prend un peu de valeur chaque année, si on l’entretient.', fromYear: 2000, price: 400000, monthly: 3000, energy: 0, morale: 5, status: 10, depreciation: -0.02 },
  // trips
  { id: 'weekend', kind: 'trip', name: 'Week-end au vert', blurb: 'Deux jours sans écran.', fromYear: 2000, price: 600, monthly: 0, energy: 25, morale: 4, status: 0, cooldown: 30 },
  { id: 'sun', kind: 'trip', name: 'Une semaine au soleil', blurb: 'De quoi revenir avec des idées.', fromYear: 2000, price: 3000, monthly: 0, energy: 60, morale: 8, status: 0, cooldown: 90 },
  { id: 'world', kind: 'trip', name: 'Tour du monde en trois semaines', blurb: 'Une vraie coupure, et des photos que tout le monde verra.', fromYear: 2000, price: 25000, monthly: 0, energy: 100, morale: 12, status: 2, cooldown: 365 },
  { id: 'yacht', kind: 'trip', name: 'Croisière privée en voilier', blurb: 'Équipage, criques désertes et paparazzis.', fromYear: 2004, price: 150000, monthly: 0, energy: 100, morale: 14, status: 5, cooldown: 365 },
];

export function lifestyleDef(id: string | null | undefined): LifestyleDef | undefined {
  return id ? LIFESTYLE.find((d) => d.id === id) : undefined;
}

// ——— investments ———

export interface AssetDef {
  id: AssetId;
  name: string;
  blurb: string;
  fromYear: number;
  /** smallest amount put in at once, € of 2000 */
  min: number;
  /** share kept by fees when buying, and when selling */
  buyFee: number;
  sellFee: number;
  /** price trend by year (1 in 2000; crypto: drawn per game) */
  curve: Curve;
  /** monthly noise: how much of it stays, and its size */
  keep: number;
  vol: number;
  /** yearly income on the value: dividends (reinvested), rents (paid to the personal money); savings: see SAVINGS_RATE */
  yieldRate: number;
}

/** savings account rate by year */
export const SAVINGS_RATE: Curve = [[2000, 0.03], [2003, 0.0225], [2008, 0.04], [2009.5, 0.0125], [2011, 0.0225], [2013, 0.0175], [2015.5, 0.0075], [2020, 0.005], [2022.5, 0.01], [2023.1, 0.03], [2026, 0.024]];

export const ASSETS: AssetDef[] = [
  { id: 'savings', name: 'Livret d’épargne', blurb: 'Sans risque, disponible à tout moment, au taux de l’époque.', fromYear: 2000, min: 100, buyFee: 0, sellFee: 0, curve: [[2000, 1]], keep: 0, vol: 0, yieldRate: 0 },
  {
    id: 'stocks',
    name: 'Actions',
    blurb: 'Un panier d’actions de grandes sociétés. Rapporte sur la durée, s’effondre dans les krachs.',
    fromYear: 2000,
    min: 1000,
    buyFee: 0.005,
    sellFee: 0.005,
    curve: [[2000, 1], [2000.2, 1.12], [2000.7, 0.95], [2001.7, 0.7], [2002.75, 0.52], [2004, 0.72], [2007.8, 0.98], [2008.7, 0.62], [2009.2, 0.48], [2011, 0.75], [2015, 1], [2018, 1.15], [2020.12, 1.3], [2020.25, 0.95], [2021.95, 1.6], [2022.8, 1.28], [2024, 1.6], [2026, 1.85], [2030, 2.05]],
    keep: 0.85,
    vol: 0.03,
    yieldRate: 0.02,
  },
  {
    id: 'realestate',
    name: 'Immobilier locatif',
    blurb: 'Des appartements loués : des loyers chaque mois, une valeur qui monte lentement. 7 % de frais à l’achat.',
    fromYear: 2000,
    min: 50000,
    buyFee: 0.07,
    sellFee: 0.03,
    curve: [[2000, 1], [2004, 1.35], [2008, 1.75], [2009.5, 1.6], [2012, 1.7], [2015, 1.62], [2020, 1.85], [2022.5, 2.1], [2024, 1.95], [2026, 2], [2030, 2.1]],
    keep: 0.9,
    vol: 0.01,
    yieldRate: 0.028,
  },
  { id: 'crypto', name: 'Cryptomonnaies', blurb: 'Une monnaie numérique toute neuve. Des envolées folles, des chutes brutales, des plateformes qui ferment.', fromYear: 2009, min: 100, buyFee: 0.01, sellFee: 0.01, curve: [[2009, 1]], keep: 0.75, vol: 0.12, yieldRate: 0 },
];

export function assetDef(id: AssetId): AssetDef {
  return ASSETS.find((a) => a.id === id)!;
}

// ——— business angel ———

/** sectors of the start-ups by era */
export const SECTORS: { from: number; to: number; names: string[] }[] = [
  { from: 2000, to: 2005, names: ['portail régional', 'boutique en ligne de vins', 'comparateur de voyages', 'logiciel de paie', 'annuaire de professionnels', 'jeux en ligne'] },
  { from: 2004, to: 2010, names: ['réseau de voisins', 'partage de vidéos', 'blogs hébergés', 'petites annonces de colocation', 'musique en ligne'] },
  { from: 2008, to: 2015, names: ['application mobile de recettes', 'jeux sur réseau social', 'paiement mobile', 'achats groupés', 'logiciel en ligne pour artisans'] },
  { from: 2012, to: 2020, names: ['covoiturage', 'livraison de repas', 'néobanque', 'objets connectés', 'location de trottinettes', 'place de marché de seconde main'] },
  { from: 2019, to: 2031, names: ['télémédecine', 'visioconférence', 'assistant IA pour juristes', 'agents IA pour le support', 'énergie solaire partagée', 'cybersécurité'] },
];

export const STARTUP_PREFIX = ['Bulle', 'Kiosk', 'Pixo', 'Tandem', 'Nuage', 'Lumo', 'Ondine', 'Ruche', 'Zéphyr', 'Caravel', 'Brindille', 'Moka', 'Quartz', 'Sillage', 'Volute', 'Galet', 'Hublot', 'Lanterne', 'Mistral', 'Sésame', 'Trèfle', 'Abeille', 'Cobalt', 'Fanal'];
export const STARTUP_SUFFIX = ['', 'ly', 'io', ' Lab', 'box', ' Hub', 'nest', ' & Co', 'up', 'flow'];

export const PITCH_LINES = [
  'Nous voulons devenir la référence du marché.',
  'Nos premiers clients nous recommandent déjà.',
  'Deux anciens d’une grande école, une idée simple.',
  'Le marché est énorme et personne ne l’a encore pris.',
  'Nous avons un prototype et une liste d’attente.',
  'Nous avons quitté nos postes pour nous y consacrer.',
];

// ——— philanthropy ———

export const CAUSES: { id: CauseId; name: string; news: string }[] = [
  { id: 'education', name: 'Éducation', news: 'des bourses pour les élèves de milieux modestes' },
  { id: 'research', name: 'Recherche médicale', news: 'la recherche médicale' },
  { id: 'health', name: 'Hôpitaux', news: 'des équipements pour les hôpitaux' },
  { id: 'climate', name: 'Climat', news: 'des projets pour le climat' },
  { id: 'culture', name: 'Culture', news: 'la restauration du patrimoine et les musées' },
  { id: 'local', name: 'Jeunes pousses de ta région', news: 'les jeunes entrepreneurs de sa région' },
];

/** smallest gift, smallest foundation endowment, € of 2000 */
export const GIFT_MIN = 1000;
export const FOUNDATION_MIN = 250000;
