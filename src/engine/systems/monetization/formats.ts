// Static content of the monetization: ad formats of each era, options sold to the sellers of a marketplace, the ad
// market's long trends (blockers, mobile share). Generic names, no real company.
import type { Curve, Id } from '../../core/types';

export interface AdFormatDef {
  id: Id;
  name: string;
  blurb: string;
  fromYear: number;
  /** the format is dead from this year (pop-ups blocked by the browsers) */
  toYear?: number;
  /** slots per page compared with the banners (1) */
  weight: number;
  /** price of one slot compared with a banner of 2000, by year */
  cpm: Curve;
  /** annoyance of one slot compared with a banner (1) */
  annoy: number;
  /** share of the ad blockers' users it is hidden from (1 = all, 0 = none) */
  blocked: number;
  /** needs a mobile application to show */
  mobile?: boolean;
  /** price multiplier on the products of these categories (sponsored links on search engines...) */
  boost?: { categories: Id[]; k: number };
}

export const AD_FORMATS: AdFormatDef[] = [
  {
    id: 'banner', name: 'Bannières', fromYear: 1995, weight: 1, annoy: 1, blocked: 0.8,
    cpm: [[2000, 1], [2010, 1], [2016, 0.9], [2026, 0.8]],
    blurb: 'Des rectangles en haut et sur le côté des pages : le format de base.',
  },
  {
    id: 'popup', name: 'Pop-ups', fromYear: 1998, toYear: 2010, weight: 0.5, annoy: 3.2, blocked: 1,
    cpm: [[2000, 2.2], [2003, 2], [2004.5, 1.1], [2006, 0.6], [2010, 0.3]],
    blurb: 'Une fenêtre qui s’ouvre par-dessus la page : ça rapporte, mais les visiteurs détestent. Les navigateurs les bloquent à partir de 2004.',
  },
  {
    id: 'sponsored', name: 'Liens sponsorisés', fromYear: 2002, weight: 0.25, annoy: 0.35, blocked: 0.5,
    cpm: [[2002, 1], [2006, 1.2], [2026, 1.2]],
    boost: { categories: ['search'], k: 1.8 },
    blurb: 'Des annonces en texte, au milieu des résultats ou des contenus : discrètes et bien payées.',
  },
  {
    id: 'interstitial', name: 'Interstitiels', fromYear: 2003, weight: 0.3, annoy: 2.6, blocked: 0.8,
    cpm: [[2003, 2.4], [2026, 2]],
    blurb: 'Une page de publicité plein écran entre deux pages : très visible, très agaçant.',
  },
  {
    id: 'video', name: 'Vidéo', fromYear: 2007, weight: 0.3, annoy: 1.8, blocked: 0.9,
    cpm: [[2007, 3], [2015, 3.5], [2026, 3.2]],
    blurb: 'Quelques secondes de vidéo avant un contenu : le format le plus cher.',
  },
  {
    id: 'mobile', name: 'Publicité mobile', fromYear: 2010, weight: 1, annoy: 1.1, blocked: 0.1, mobile: true,
    cpm: [[2010, 0.8], [2014, 1.2], [2026, 1.4]],
    blurb: 'Des annonces dans ton application mobile, là où les bloqueurs ne passent pas. Rapporte selon la part de tes utilisateurs sur téléphone.',
  },
  {
    id: 'native', name: 'Publicité native', fromYear: 2012, weight: 0.5, annoy: 0.5, blocked: 0.4,
    cpm: [[2012, 1.8], [2026, 2]],
    blurb: 'Des annonces qui ressemblent à tes contenus, signalées comme sponsorisées : on les lit sans s’agacer.',
  },
];

/** share of the internet users who run an ad blocker, by year */
export const AD_BLOCKERS: Curve = [[2000, 0], [2007, 0], [2008, 0.01], [2011, 0.06], [2013, 0.13], [2016, 0.24], [2020, 0.27], [2026, 0.3]];
/** share of a product's audience on mobile, once it has an application, by year */
export const MOBILE_SHARE: Curve = [[2010, 0.15], [2013, 0.4], [2016, 0.55], [2020, 0.65], [2026, 0.7]];
/** the GDPR applies from 25 May 2018 in Europe */
export const GDPR_YEAR = 2018 + 144 / 365;

/** an option sold to the sellers of a marketplace (commission model) */
export interface SellerOptionDef {
  id: Id;
  name: string;
  blurb: string;
  fromYear: number;
  /** revenue added, share of the commission revenue */
  arpu: number;
  /** satisfaction points (negative: the buyers don't like it) */
  mood: number;
  /** price position added (sellers find the place dearer, fewer of them come) */
  priceLevel: number;
  /** the revers, in a few words */
  cost: string;
}

export const SELLER_OPTIONS: SellerOptionDef[] = [
  {
    id: 'boost', name: 'Mise en avant payante', fromYear: 2000, arpu: 0.1, mood: -1.5, priceLevel: 0,
    blurb: 'Le vendeur paie pour remonter en tête des résultats.', cost: 'les acheteurs voient d’abord ceux qui paient',
  },
  {
    id: 'pro-shop', name: 'Boutiques pour les pros', fromYear: 2002, arpu: 0.08, mood: 0, priceLevel: 0.03,
    blurb: 'Un abonnement mensuel pour les vendeurs professionnels : vitrine, outils, statistiques.', cost: 'les petits vendeurs se sentent moins chez eux',
  },
  {
    id: 'protection', name: 'Garantie acheteur', fromYear: 2004, arpu: 0.04, mood: 1.5, priceLevel: 0.01,
    blurb: 'Remboursé si l’objet n’arrive pas : une petite somme en plus à chaque vente.', cost: 'les remboursements mangent une part du gain',
  },
  {
    id: 'express', name: 'Versement express', fromYear: 2008, arpu: 0.05, mood: 0, priceLevel: 0.02,
    blurb: 'Le vendeur est payé tout de suite contre un petit pourcentage.', cost: 'des frais de plus pour les vendeurs',
  },
  {
    id: 'seller-ads', name: 'Publicité pour les vendeurs', fromYear: 2010, arpu: 0.09, mood: -2, priceLevel: 0,
    blurb: 'Les vendeurs achètent des annonces sur ta place de marché.', cost: 'les pages se chargent de publicité',
  },
];

/** what the free tier of a subscription allows: conversion multiplier, price position added, satisfaction points */
export const FREE_TIERS = {
  generous: { name: 'Généreuse', conv: 0.75, priceLevel: -0.06, mood: 1, blurb: 'Presque tout est gratuit : on vient volontiers, on paie rarement.' },
  standard: { name: 'Équilibrée', conv: 1, priceLevel: 0, mood: 0, blurb: 'L’essentiel est gratuit, le confort est payant.' },
  strict: { name: 'Limitée', conv: 1.35, priceLevel: 0.08, mood: -2, blurb: 'Le gratuit se bloque vite : plus de payants, moins de nouveaux venus.' },
} as const;

/** free trial: conversion multiplier by length (days); each day of trial costs a little revenue */
export const TRIAL_CONV: Record<number, number> = { 0: 1, 7: 1.08, 14: 1.14, 30: 1.22 };
export const TRIAL_COST_PER_DAY = 0.006;
export const TRIAL_DAYS = [0, 7, 14, 30];
export const ANNUAL_DISCOUNTS = [0, 0.1, 0.2, 0.3];
