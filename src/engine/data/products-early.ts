// Product types open at the start of the game (2000): the web of the bubble years.
// Work points: 1 point = 1 hour of a skill-5 person. The `core` features of a type add up to about 300-400 dev and
// 90-130 design points: a founder alone (dev 6, design 3) on PHP 4 and MySQL, who produces about 1.45 dev points
// an hour when rested and gets tired working full days, launches in 2 to 3 months (docs/v1.md section 3; checked by
// src/engine/integration.test.ts for every type of 2000). A slower stack (Java, Oracle) takes a month more.
// Competitors are fictional; their technology must exist on the year they appear.
import type { ProductTypeDef } from '../core/types';

export const classifieds: ProductTypeDef = {
  id: 'classifieds',
  category: 'marketplaces',
  name: 'Site de petites annonces',
  blurb: 'Des particuliers et des pros publient et consultent des annonces : voitures, immobilier, objets d’occasion.',
  fromYear: 1998,
  reach: [[2000, 0.15], [2005, 0.3], [2012, 0.4], [2020, 0.42]],
  segments: [
    { id: 'individuals', name: 'Particuliers', share: 0.8, wants: { price: 0.8, quality: 0.5, features: 0.4 } },
    { id: 'pros', name: 'Professionnels', share: 0.2, wants: { price: 0.3, quality: 0.7, features: 0.8 } },
  ],
  features: [
    { id: 'listings', name: 'Publication d’annonces', work: { dev: 210, design: 50 }, value: { individuals: 8, pros: 6 }, core: true, blurb: 'Déposer une annonce avec texte et prix.' },
    { id: 'search', name: 'Recherche par catégorie', work: { dev: 155, design: 40 }, value: { individuals: 7, pros: 5 }, core: true, blurb: 'Trouver une annonce par catégorie et par ville.' },
    { id: 'accounts', name: 'Comptes membres', work: { dev: 90, design: 20 }, value: { individuals: 4, pros: 7 }, blurb: 'Gérer ses annonces depuis un espace personnel.' },
    { id: 'photos', name: 'Photos dans les annonces', work: { dev: 70, design: 30 }, value: { individuals: 7, pros: 6 }, requires: ['listings'], blurb: 'Ajouter jusqu’à trois photos par annonce.' },
    { id: 'messaging', name: 'Messagerie entre membres', work: { dev: 130, design: 30 }, value: { individuals: 6, pros: 5 }, requires: ['accounts'], blurb: 'Contacter un vendeur sans donner son adresse.' },
    { id: 'pro-pages', name: 'Vitrines pour les pros', work: { dev: 110, design: 60 }, value: { individuals: 1, pros: 9 }, requires: ['accounts'], blurb: 'Une page par professionnel avec toutes ses annonces.' },
    { id: 'alerts', name: 'Alertes par e-mail', work: { dev: 80, design: 10 }, value: { individuals: 6, pros: 3 }, requires: ['search', 'accounts'], blurb: 'Recevoir les nouvelles annonces qui correspondent à sa recherche.' },
    { id: 'featured', name: 'Annonces en tête de liste', work: { dev: 60, design: 20, sales: 10 }, value: { individuals: 2, pros: 6 }, requires: ['listings'], blurb: 'Une option payante pour remonter son annonce : la base du modèle à options.' },
    { id: 'moderation', name: 'Modération des annonces', work: { dev: 70, design: 10, management: 20 }, value: { individuals: 5, pros: 5 }, requires: ['listings'], blurb: 'Filtrer les arnaques et les doublons avant publication.' },
    { id: 'map', name: 'Annonces sur une carte', work: { dev: 120, design: 40 }, value: { individuals: 5, pros: 6 }, requires: ['search'], fromYear: 2005.5, blurb: 'Voir les annonces autour de chez soi sur une carte interactive.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Bazardo', color: '#E8872E', users: 60000, quality: 62, priceLevel: 0.5, marketing: 8000, cash: 900000, techId: 'php4' },
    { name: 'Annoncia', color: '#3F6FE0', users: 25000, quality: 55, priceLevel: 0.45, marketing: 3000, cash: 250000, techId: 'perl' },
    { name: 'Le Grenier', color: '#2FA67F', users: 8000, quality: 48, priceLevel: 0.3, marketing: 500, cash: 40000, techId: 'php4', fromYear: 2000.4 },
    { name: 'Troc & Puces', color: '#C2477A', users: 3000, quality: 58, priceLevel: 0.35, marketing: 1500, cash: 120000, techId: 'php5', fromYear: 2005.5 },
  ],
};

export const ecommerce: ProductTypeDef = {
  id: 'ecommerce',
  category: 'commerce',
  name: 'Boutique en ligne',
  blurb: 'Vendre des produits sur le web : catalogue, panier, paiement et livraison. Les marges sont minces et la confiance reste à gagner.',
  fromYear: 1998,
  reach: [[2000, 0.08], [2003, 0.15], [2006, 0.25], [2012, 0.4], [2020, 0.55]],
  segments: [
    { id: 'bargain', name: 'Chasseurs de bonnes affaires', share: 0.5, wants: { price: 0.9, quality: 0.4, features: 0.3 } },
    { id: 'regulars', name: 'Acheteurs réguliers', share: 0.35, wants: { price: 0.5, quality: 0.7, features: 0.5 } },
    { id: 'gifts', name: 'Acheteurs de cadeaux', share: 0.15, wants: { price: 0.3, quality: 0.8, features: 0.6 } },
  ],
  features: [
    { id: 'catalog', name: 'Catalogue produits', work: { dev: 145, design: 65 }, value: { bargain: 7, regulars: 7, gifts: 7 }, core: true, blurb: 'Des fiches produits avec photo, description et prix, classées par rayon.' },
    { id: 'cart', name: 'Panier et commande', work: { dev: 145, design: 25 }, value: { bargain: 7, regulars: 8, gifts: 7 }, core: true, requires: ['catalog'], blurb: 'Remplir un panier, choisir la livraison, valider la commande.' },
    { id: 'payment', name: 'Paiement sécurisé par carte', work: { dev: 115, sales: 25 }, value: { bargain: 6, regulars: 8, gifts: 8 }, core: true, requires: ['cart'], blurb: 'Le paiement passe par la banque : sans lui, les clients hésitent à commander.' },
    { id: 'accounts', name: 'Comptes clients', work: { dev: 70, design: 20 }, value: { bargain: 3, regulars: 7, gifts: 3 }, blurb: 'Retrouver ses adresses et ses anciennes commandes.' },
    { id: 'tracking', name: 'Suivi de commande', work: { dev: 70, design: 10 }, value: { bargain: 4, regulars: 6, gifts: 7 }, requires: ['cart'], blurb: 'Savoir où en est son colis sans appeler le service client.' },
    { id: 'search', name: 'Recherche dans le catalogue', work: { dev: 80, design: 15 }, value: { bargain: 6, regulars: 6, gifts: 4 }, requires: ['catalog'], blurb: 'Trouver un produit par son nom ou sa marque.' },
    { id: 'promotions', name: 'Codes promo et soldes', work: { dev: 60, design: 20, sales: 20 }, value: { bargain: 9, regulars: 4, gifts: 3 }, requires: ['cart'], blurb: 'Des réductions ciblées pour faire revenir les clients.' },
    { id: 'reviews', name: 'Avis des clients', work: { dev: 70, design: 20 }, value: { bargain: 5, regulars: 6, gifts: 8 }, requires: ['accounts'], fromYear: 2001, blurb: 'Les clients notent les produits : rassurant pour ceux qui hésitent.' },
    { id: 'recommendations', name: 'Recommandations personnalisées', work: { dev: 160, design: 20 }, value: { bargain: 4, regulars: 8, gifts: 7 }, requires: ['accounts', 'catalog'], fromYear: 2002, blurb: '« Ceux qui ont acheté ceci ont aussi aimé… »' },
    { id: 'gift-wrap', name: 'Emballage cadeau et message', work: { dev: 30, design: 30 }, value: { bargain: 0, regulars: 2, gifts: 9 }, requires: ['cart'], blurb: 'Un paquet joli et un petit mot, livrés directement.' },
  ],
  revenueModels: ['sale', 'ads'],
  competitors: [
    { name: 'Caddix', color: '#D4532B', users: 45000, quality: 58, priceLevel: 0.45, marketing: 12000, cash: 1500000, techId: 'java' },
    { name: 'Vitrinéa', color: '#7B5BD6', users: 15000, quality: 63, priceLevel: 0.6, marketing: 4000, cash: 350000, techId: 'asp' },
    { name: 'Rayon 9', color: '#2E9C9C', users: 6000, quality: 50, priceLevel: 0.4, marketing: 1000, cash: 60000, techId: 'php4', fromYear: 2001 },
  ],
};

export const portal: ProductTypeDef = {
  id: 'portal',
  category: 'media',
  toYear: 2013,
  name: 'Portail',
  blurb: 'La page d’accueil des internautes : actualités, météo, messagerie, annuaire. Beaucoup d’audience, mais il faut tout faire.',
  fromYear: 1996,
  reach: [[2000, 0.45], [2003, 0.4], [2006, 0.3], [2010, 0.15], [2015, 0.05]],
  segments: [
    { id: 'newbies', name: 'Nouveaux internautes', share: 0.6, wants: { price: 0.6, quality: 0.6, features: 0.5 } },
    { id: 'regulars', name: 'Internautes habitués', share: 0.4, wants: { price: 0.4, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'home', name: 'Page d’accueil et rubriques', work: { dev: 115, design: 80 }, value: { newbies: 8, regulars: 5 }, core: true, blurb: 'Une page claire qui renvoie vers tout le reste.' },
    { id: 'news', name: 'Actualités en continu', work: { dev: 115, design: 25, sales: 25 }, value: { newbies: 7, regulars: 7 }, core: true, blurb: 'Les dépêches du jour, achetées à une agence de presse.' },
    { id: 'weather', name: 'Météo et horoscope', work: { dev: 65, design: 25 }, value: { newbies: 6, regulars: 3 }, core: true, blurb: 'Les rubriques que tout le monde consulte le matin.' },
    { id: 'directory', name: 'Annuaire de sites', work: { dev: 90, design: 20, management: 20 }, value: { newbies: 7, regulars: 3 }, blurb: 'Une sélection de sites classés par thème.' },
    { id: 'webmail', name: 'Messagerie gratuite', work: { dev: 220, design: 30 }, value: { newbies: 8, regulars: 7 }, blurb: 'Une adresse e-mail gratuite : les internautes reviennent chaque jour.' },
    { id: 'chat', name: 'Salons de discussion', work: { dev: 130, design: 20 }, value: { newbies: 5, regulars: 6 }, blurb: 'Discuter en direct avec d’autres internautes.' },
    { id: 'personal-pages', name: 'Pages perso', work: { dev: 150, design: 40 }, value: { newbies: 4, regulars: 7 }, blurb: 'Chacun crée sa petite page sur le portail.' },
    { id: 'search-box', name: 'Moteur de recherche intégré', work: { dev: 100, sales: 30 }, value: { newbies: 6, regulars: 6 }, requires: ['home'], blurb: 'Un champ de recherche partenaire sur la page d’accueil.' },
    { id: 'custom-home', name: 'Page d’accueil personnalisable', work: { dev: 140, design: 50 }, value: { newbies: 3, regulars: 8 }, requires: ['home'], fromYear: 2001, blurb: 'Chacun choisit ses rubriques et leur ordre.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Horizon.net', color: '#2F64C8', users: 400000, quality: 64, priceLevel: 0.5, marketing: 40000, cash: 6000000, techId: 'java' },
    { name: 'Kiosque', color: '#E0A526', users: 150000, quality: 57, priceLevel: 0.5, marketing: 15000, cash: 1200000, techId: 'php4' },
    { name: 'Univers Web', color: '#9C3FB8', users: 60000, quality: 50, priceLevel: 0.5, marketing: 6000, cash: 300000, techId: 'asp' },
  ],
};

export const forum: ProductTypeDef = {
  id: 'forum',
  category: 'community',
  name: 'Forum et communauté',
  blurb: 'Des passionnés se retrouvent pour discuter d’un sujet. Peu de revenus par membre, mais une fidélité à toute épreuve.',
  fromYear: 1997,
  reach: [[2000, 0.2], [2004, 0.3], [2008, 0.25], [2014, 0.12], [2020, 0.08]],
  segments: [
    { id: 'lurkers', name: 'Lecteurs', share: 0.75, wants: { price: 0.8, quality: 0.6, features: 0.3 } },
    { id: 'posters', name: 'Contributeurs', share: 0.25, wants: { price: 0.5, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'boards', name: 'Forums thématiques', work: { dev: 195, design: 50 }, value: { lurkers: 8, posters: 8 }, core: true, blurb: 'Des sujets, des réponses, rangés par thème.' },
    { id: 'profiles', name: 'Profils membres', work: { dev: 115, design: 50 }, value: { lurkers: 2, posters: 7 }, core: true, blurb: 'Un pseudo, une présentation, la liste de ses messages.' },
    { id: 'moderation', name: 'Outils de modération', work: { dev: 70, management: 20 }, value: { lurkers: 5, posters: 6 }, requires: ['boards'], blurb: 'Fermer un sujet, avertir ou bannir un membre.' },
    { id: 'private-messages', name: 'Messages privés', work: { dev: 80, design: 15 }, value: { lurkers: 1, posters: 7 }, requires: ['profiles'], blurb: 'Écrire à un membre sans passer par le forum.' },
    { id: 'avatars', name: 'Avatars et signatures', work: { dev: 40, design: 40 }, value: { lurkers: 2, posters: 6 }, requires: ['profiles'], blurb: 'Une image et une petite phrase sous chaque message.' },
    { id: 'search', name: 'Recherche dans les messages', work: { dev: 100, design: 10 }, value: { lurkers: 7, posters: 4 }, requires: ['boards'], blurb: 'Retrouver une vieille discussion en un clin d’œil.' },
    { id: 'newsletter', name: 'Lettre d’information', work: { dev: 40, design: 20, sales: 30 }, value: { lurkers: 5, posters: 3 }, blurb: 'Le meilleur de la semaine envoyé par e-mail.' },
    { id: 'ranks', name: 'Rangs et badges', work: { dev: 50, design: 30 }, value: { lurkers: 1, posters: 7 }, requires: ['profiles'], fromYear: 2002, blurb: 'Les membres actifs gagnent des galons.' },
    { id: 'meetups', name: 'Rencontres entre membres', work: { dev: 40, sales: 40, management: 20 }, value: { lurkers: 2, posters: 8 }, requires: ['profiles'], blurb: 'Organiser des soirées « IRL » entre membres.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Agora', color: '#3A8F5C', users: 30000, quality: 60, priceLevel: 0.4, marketing: 1500, cash: 120000, techId: 'php4' },
    { name: 'Le Comptoir', color: '#B5651D', users: 12000, quality: 55, priceLevel: 0.3, marketing: 500, cash: 30000, techId: 'perl' },
    { name: 'Babillard', color: '#5B6BD6', users: 4000, quality: 52, priceLevel: 0.3, marketing: 300, cash: 15000, techId: 'php4', fromYear: 2001.5 },
  ],
};

export const search: ProductTypeDef = {
  id: 'search',
  category: 'search',
  name: 'Annuaire et moteur de recherche',
  blurb: 'Aider les internautes à trouver des sites. Celui qui donne les meilleurs résultats rafle presque tout.',
  fromYear: 1995,
  reach: [[2000, 0.5], [2004, 0.6], [2010, 0.7], [2020, 0.75]],
  segments: [
    { id: 'general', name: 'Grand public', share: 0.8, wants: { price: 0.7, quality: 0.8, features: 0.5 } },
    { id: 'webmasters', name: 'Webmasters et annonceurs', share: 0.2, wants: { price: 0.4, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'directory', name: 'Annuaire classé à la main', work: { dev: 130, design: 40, management: 40 }, value: { general: 7, webmasters: 6 }, core: true, blurb: 'Des éditeurs classent les sites par thème.' },
    { id: 'keywords', name: 'Recherche par mots-clés', work: { dev: 235, design: 40 }, value: { general: 8, webmasters: 4 }, core: true, blurb: 'Taper quelques mots et obtenir une liste de sites.' },
    { id: 'crawler', name: 'Robot d’indexation', work: { dev: 280 }, value: { general: 7, webmasters: 5 }, requires: ['keywords'], blurb: 'Un programme parcourt le web tout seul : des millions de pages au lieu de quelques milliers.' },
    { id: 'ranking', name: 'Classement par popularité des liens', work: { dev: 260 }, value: { general: 9, webmasters: 4 }, requires: ['crawler'], blurb: 'Les pages les plus citées remontent : les résultats deviennent enfin pertinents.' },
    { id: 'paid-listing', name: 'Inscription express payante', work: { dev: 40, sales: 40 }, value: { general: 0, webmasters: 7 }, requires: ['directory'], blurb: 'Les webmasters paient pour être classés en quelques jours.' },
    { id: 'sponsored', name: 'Liens sponsorisés', work: { dev: 150, sales: 50 }, value: { general: 2, webmasters: 9 }, requires: ['keywords'], fromYear: 2001, blurb: 'Des annonces textuelles liées aux mots recherchés.' },
    { id: 'images', name: 'Recherche d’images', work: { dev: 160, design: 20 }, value: { general: 6, webmasters: 2 }, requires: ['crawler'], fromYear: 2001.5, blurb: 'Trouver une image plutôt qu’une page.' },
    { id: 'toolbar', name: 'Barre d’outils pour navigateur', work: { dev: 120, design: 20 }, value: { general: 5, webmasters: 3 }, requires: ['keywords'], fromYear: 2001, blurb: 'La recherche toujours à portée de clic.' },
    { id: 'local', name: 'Recherche locale', work: { dev: 140, sales: 40 }, value: { general: 6, webmasters: 7 }, requires: ['keywords'], fromYear: 2004, blurb: 'Trouver un plombier ou un restaurant près de chez soi.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Trouvix', color: '#3B82C4', users: 600000, quality: 66, priceLevel: 0.5, marketing: 30000, cash: 8000000, techId: 'perl' },
    { name: 'Indexa', color: '#D9534F', users: 200000, quality: 60, priceLevel: 0.5, marketing: 15000, cash: 2500000, techId: 'java' },
    { name: 'Boussole', color: '#46A35E', users: 50000, quality: 55, priceLevel: 0.5, marketing: 4000, cash: 400000, techId: 'php4' },
  ],
};

export const comparator: ProductTypeDef = {
  id: 'comparator',
  category: 'search',
  name: 'Comparateur de prix',
  blurb: 'Comparer les prix des boutiques en ligne : les internautes économisent, les marchands paient chaque visite envoyée.',
  fromYear: 1999,
  reach: [[2000, 0.06], [2003, 0.15], [2006, 0.25], [2012, 0.3], [2020, 0.25]],
  segments: [
    { id: 'bargain', name: 'Chasseurs de prix', share: 0.75, wants: { price: 0.6, quality: 0.6, features: 0.6 } },
    { id: 'merchants', name: 'Marchands', share: 0.25, wants: { price: 0.8, quality: 0.5, features: 0.6 } },
  ],
  features: [
    { id: 'catalog', name: 'Fiches produits', work: { dev: 155, design: 65 }, value: { bargain: 7, merchants: 4 }, core: true, blurb: 'Une fiche par produit avec les prix de chaque boutique.' },
    { id: 'merchant-feeds', name: 'Flux de prix des marchands', work: { dev: 195, sales: 50 }, value: { bargain: 8, merchants: 7 }, core: true, blurb: 'Les boutiques envoient leurs prix chaque nuit.' },
    { id: 'search', name: 'Recherche de produits', work: { dev: 70, design: 15 }, value: { bargain: 7, merchants: 3 }, requires: ['catalog'], blurb: 'Retrouver un produit précis parmi des milliers.' },
    { id: 'price-alerts', name: 'Alertes de baisse de prix', work: { dev: 70, design: 10 }, value: { bargain: 7, merchants: 2 }, requires: ['merchant-feeds'], blurb: 'Être prévenu quand le prix tombe sous un seuil.' },
    { id: 'reviews', name: 'Avis de consommateurs', work: { dev: 80, design: 20 }, value: { bargain: 7, merchants: 3 }, requires: ['catalog'], blurb: 'Des tests et des notes écrits par les acheteurs.' },
    { id: 'merchant-ratings', name: 'Notes des marchands', work: { dev: 60, design: 10 }, value: { bargain: 6, merchants: 5 }, requires: ['merchant-feeds'], blurb: 'Savoir quelles boutiques livrent vraiment à temps.' },
    { id: 'merchant-space', name: 'Espace marchands', work: { dev: 110, design: 20, sales: 30 }, value: { bargain: 0, merchants: 9 }, requires: ['merchant-feeds'], blurb: 'Les boutiques gèrent leurs offres et suivent leurs clics.' },
    { id: 'price-history', name: 'Historique des prix', work: { dev: 90, design: 20 }, value: { bargain: 6, merchants: 2 }, requires: ['merchant-feeds'], fromYear: 2003, blurb: 'Une courbe pour savoir si c’est le bon moment d’acheter.' },
    { id: 'travel', name: 'Comparateur de voyages', work: { dev: 200, design: 30, sales: 50 }, value: { bargain: 8, merchants: 6 }, requires: ['merchant-feeds'], fromYear: 2002, blurb: 'Vols et séjours : le marché qui explose avec la réservation en ligne.' },
  ],
  revenueModels: ['commission', 'ads'],
  competitors: [
    { name: 'Prixmalin', color: '#E07A2E', users: 40000, quality: 60, priceLevel: 0.5, marketing: 6000, cash: 700000, techId: 'php4' },
    { name: 'Le Juste Clic', color: '#2B8BC2', users: 15000, quality: 55, priceLevel: 0.45, marketing: 2500, cash: 200000, techId: 'java' },
    { name: 'Comparo', color: '#7AAE3A', users: 5000, quality: 52, priceLevel: 0.4, marketing: 1000, cash: 80000, techId: 'php4', fromYear: 2002 },
  ],
};

export const EARLY_TYPES: ProductTypeDef[] = [classifieds, ecommerce, portal, forum, search, comparator];
