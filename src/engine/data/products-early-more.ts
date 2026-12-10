// More product types of the early web (open in 2000, or between 2001 and 2003), grouped by category.
// Same rules as products-early.ts: the `core` features of a type open in 2000 cost a founder alone (dev 6, design 3,
// sales 4, management 2) on PHP 4 and MySQL 2 to 3 months, about 350 to 450 « founder hours » where one hour gives
// 1.45 dev, 0.72 design, 0.97 sales or 0.48 management points (checked by src/engine/integration.test.ts).
// Balance: revenue per user only depends on the revenue model (economy.ts), so the reach of a type goes down when its
// models pay more per user (reach × best arpu stays within the range of the first types); big audiences come with big
// incumbents. Competitors are fictional, sized for France on the year they appear.
import type { ProductTypeDef } from '../core/types';

// ——— commerce ———

export const nicheShop: ProductTypeDef = {
  id: 'niche-shop',
  category: 'commerce',
  name: 'Boutique spécialisée',
  blurb: 'Une boutique en ligne sur un créneau précis : vins, livres anciens, matériel de plongée. Moins de monde, mais des clients passionnés et fidèles.',
  fromYear: 1998,
  reach: [[2000, 0.025], [2004, 0.035], [2010, 0.06], [2020, 0.08]],
  segments: [
    { id: 'passionate', name: 'Passionnés', share: 0.6, wants: { price: 0.4, quality: 0.8, features: 0.6 } },
    { id: 'curious', name: 'Curieux', share: 0.4, wants: { price: 0.7, quality: 0.6, features: 0.4 } },
  ],
  features: [
    { id: 'catalog', name: 'Catalogue soigné', work: { dev: 140, design: 70 }, value: { passionate: 8, curious: 7 }, core: true, blurb: 'Des fiches détaillées, de belles photos, un classement de connaisseur.' },
    { id: 'cart', name: 'Panier et commande', work: { dev: 130, design: 20 }, value: { passionate: 7, curious: 8 }, core: true, requires: ['catalog'], blurb: 'Remplir un panier, choisir la livraison, valider la commande.' },
    { id: 'payment', name: 'Paiement par carte', work: { dev: 100, sales: 20 }, value: { passionate: 7, curious: 8 }, core: true, requires: ['cart'], blurb: 'Le paiement passe par la banque : sans lui, peu de clients osent commander.' },
    { id: 'advice', name: 'Fiches conseils', work: { dev: 40, design: 30, sales: 30 }, value: { passionate: 8, curious: 5 }, requires: ['catalog'], blurb: 'Des guides écrits par des connaisseurs pour bien choisir.' },
    { id: 'accounts', name: 'Comptes clients', work: { dev: 70, design: 20 }, value: { passionate: 6, curious: 3 }, blurb: 'Retrouver ses adresses et ses anciennes commandes.' },
    { id: 'newsletter', name: 'Lettre aux clients', work: { dev: 40, design: 20, sales: 30 }, value: { passionate: 6, curious: 4 }, blurb: 'Les nouveautés et les arrivages, une fois par mois.' },
    { id: 'reviews', name: 'Avis des clients', work: { dev: 70, design: 20 }, value: { passionate: 6, curious: 7 }, requires: ['accounts'], fromYear: 2001, blurb: 'Les clients notent ce qu’ils ont acheté.' },
    { id: 'rare', name: 'Pièces rares sur commande', work: { dev: 60, sales: 50, management: 20 }, value: { passionate: 9, curious: 2 }, requires: ['cart'], blurb: 'Trouver pour un client l’objet introuvable.' },
    { id: 'loyalty', name: 'Programme de fidélité', work: { dev: 70, design: 20, sales: 20 }, value: { passionate: 7, curious: 3 }, requires: ['accounts'], blurb: 'Des points à chaque commande, une remise au bout.' },
  ],
  revenueModels: ['sale'],
  competitors: [
    { name: 'Cave & Clic', color: '#8E2C48', users: 6000, quality: 60, priceLevel: 0.55, marketing: 1000, cash: 150000, techId: 'php4' },
    { name: 'L’Atelier du Collectionneur', color: '#A8641A', users: 3000, quality: 57, priceLevel: 0.6, marketing: 500, cash: 60000, techId: 'asp' },
    { name: 'Passions Direct', color: '#2E7FA8', users: 4000, quality: 55, priceLevel: 0.5, marketing: 1500, cash: 200000, techId: 'java', fromYear: 2001 },
  ],
};

export const flashSales: ProductTypeDef = {
  id: 'flash-sales',
  category: 'commerce',
  name: 'Ventes privées',
  blurb: 'Des ventes éclair réservées aux membres : des marques écoulent leurs fins de série à prix cassés pendant quelques jours. Il faut des marques… et des membres.',
  fromYear: 2001.5,
  reach: [[2001.5, 0.02], [2004, 0.06], [2008, 0.15], [2012, 0.2], [2020, 0.15]],
  segments: [
    { id: 'bargain', name: 'Chasseurs de bonnes affaires', share: 0.7, wants: { price: 0.9, quality: 0.5, features: 0.4 } },
    { id: 'brands', name: 'Marques partenaires', share: 0.3, wants: { price: 0.5, quality: 0.7, features: 0.7 } },
  ],
  features: [
    { id: 'sales', name: 'Pages de ventes éclair', work: { dev: 150, design: 70 }, value: { bargain: 8, brands: 8 }, core: true, blurb: 'Une vente par marque, quelques jours seulement.' },
    { id: 'members', name: 'Inscription sur parrainage', work: { dev: 90, design: 20 }, value: { bargain: 7, brands: 5 }, core: true, blurb: 'On n’entre que sur invitation : l’exclusivité attire.' },
    { id: 'checkout', name: 'Commande et paiement', work: { dev: 150, design: 20, sales: 20 }, value: { bargain: 7, brands: 7 }, core: true, requires: ['sales'], blurb: 'Payer vite avant que le stock ne parte.' },
    { id: 'buyers', name: 'Équipe d’acheteurs', work: { sales: 80, management: 30 }, value: { bargain: 3, brands: 9 }, blurb: 'Convaincre les marques de te confier leurs fins de série.' },
    { id: 'countdown', name: 'Compte à rebours et stocks', work: { dev: 60, design: 20 }, value: { bargain: 8, brands: 4 }, requires: ['sales'], blurb: 'Plus que 3 heures, plus que 12 pièces : on se décide.' },
    { id: 'newsletter', name: 'Annonce des ventes par e-mail', work: { dev: 50, design: 20 }, value: { bargain: 8, brands: 5 }, requires: ['members'], blurb: 'Chaque matin, les ventes du jour dans la boîte aux lettres.' },
    { id: 'logistics', name: 'Logistique et retours', work: { dev: 90, sales: 20, management: 30 }, value: { bargain: 6, brands: 7 }, requires: ['checkout'], blurb: 'Des colis qui partent à temps et des retours sans drame.' },
    { id: 'referral', name: 'Parrainage récompensé', work: { dev: 60, sales: 20 }, value: { bargain: 7, brands: 3 }, requires: ['members'], blurb: 'Un bon d’achat pour chaque ami qui s’inscrit.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 180, design: 60 }, value: { bargain: 8, brands: 6 }, requires: ['checkout'], fromYear: 2010, blurb: 'Les ventes ouvrent à 7 h : on achète dans le métro.' },
  ],
  revenueModels: ['sale', 'commission'],
  competitors: [
    { name: 'Privilège Mode', color: '#B23A6E', users: 8000, quality: 58, priceLevel: 0.45, marketing: 3000, cash: 800000, techId: 'java', fromYear: 2001.6 },
    { name: 'Vente du Jour', color: '#E07A2E', users: 3000, quality: 55, priceLevel: 0.4, marketing: 1500, cash: 300000, techId: 'php4', fromYear: 2002.5 },
    { name: 'Le Club des Marques', color: '#1F3F7A', users: 5000, quality: 60, priceLevel: 0.5, marketing: 6000, cash: 3000000, techId: 'php5', fromYear: 2006 },
  ],
};

// ——— classifieds and marketplaces ———

export const auctions: ProductTypeDef = {
  id: 'auctions',
  category: 'marketplaces',
  name: 'Enchères en ligne',
  blurb: 'Les particuliers mettent leurs objets aux enchères, le plus offrant l’emporte. Le site prend une commission sur chaque vente conclue.',
  fromYear: 1998.5,
  reach: [[2000, 0.08], [2004, 0.18], [2008, 0.22], [2014, 0.12], [2020, 0.08]],
  segments: [
    { id: 'buyers', name: 'Acheteurs', share: 0.7, wants: { price: 0.8, quality: 0.6, features: 0.4 } },
    { id: 'sellers', name: 'Vendeurs', share: 0.3, wants: { price: 0.6, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'listings', name: 'Mise aux enchères', work: { dev: 160, design: 50 }, value: { buyers: 6, sellers: 9 }, core: true, blurb: 'Décrire son objet, fixer un prix de départ et une durée.' },
    { id: 'bidding', name: 'Enchères en temps réel', work: { dev: 190, design: 40 }, value: { buyers: 9, sellers: 7 }, core: true, requires: ['listings'], blurb: 'Enchérir, être prévenu quand on est dépassé, suivre le compte à rebours.' },
    { id: 'ratings', name: 'Notes des vendeurs', work: { dev: 70, design: 20 }, value: { buyers: 8, sellers: 6 }, requires: ['bidding'], blurb: 'Après chaque vente, acheteur et vendeur se notent.' },
    { id: 'photos', name: 'Photos des objets', work: { dev: 60, design: 30 }, value: { buyers: 7, sellers: 7 }, requires: ['listings'], blurb: 'Une photo vaut mieux qu’une longue description.' },
    { id: 'search', name: 'Recherche et catégories', work: { dev: 90, design: 20 }, value: { buyers: 7, sellers: 4 }, requires: ['listings'], blurb: 'Retrouver la perle rare parmi des milliers d’objets.' },
    { id: 'secure-pay', name: 'Paiement sécurisé', work: { dev: 120, sales: 30 }, value: { buyers: 8, sellers: 6 }, requires: ['bidding'], fromYear: 2001, blurb: 'L’argent reste bloqué jusqu’à la réception de l’objet.' },
    { id: 'buy-now', name: 'Achat immédiat', work: { dev: 60, design: 10 }, value: { buyers: 6, sellers: 6 }, requires: ['bidding'], fromYear: 2001, blurb: 'Pas envie d’attendre la fin des enchères ? Un prix fixe, tout de suite.' },
    { id: 'pro-shops', name: 'Boutiques de vendeurs pros', work: { dev: 100, design: 40, sales: 20 }, value: { buyers: 3, sellers: 8 }, requires: ['listings'], blurb: 'Les marchands ouvrent leur vitrine sur le site.' },
    { id: 'wish-alerts', name: 'Alertes sur objets recherchés', work: { dev: 70 }, value: { buyers: 6, sellers: 2 }, requires: ['search'], blurb: 'Être prévenu dès que l’objet de ses rêves est mis en vente.' },
  ],
  revenueModels: ['commission', 'options'],
  competitors: [
    { name: 'Adjugé', color: '#C8402F', users: 80000, quality: 60, priceLevel: 0.5, marketing: 10000, cash: 2000000, techId: 'java' },
    { name: 'Marteau.net', color: '#3A5FB0', users: 20000, quality: 54, priceLevel: 0.45, marketing: 3000, cash: 300000, techId: 'php4' },
    { name: 'Encheria', color: '#7BA23F', users: 5000, quality: 52, priceLevel: 0.4, marketing: 1000, cash: 80000, techId: 'asp', fromYear: 2000.5 },
  ],
};

export const realEstate: ProductTypeDef = {
  id: 'real-estate',
  category: 'marketplaces',
  name: 'Annonces immobilières',
  blurb: 'Des appartements et des maisons à vendre ou à louer. Les agences paient pour publier, les particuliers cherchent gratuitement.',
  fromYear: 1999,
  reach: [[2000, 0.08], [2004, 0.15], [2010, 0.2], [2020, 0.22]],
  segments: [
    { id: 'seekers', name: 'Particuliers qui cherchent', share: 0.85, wants: { price: 0.7, quality: 0.6, features: 0.6 } },
    { id: 'agencies', name: 'Agences immobilières', share: 0.15, wants: { price: 0.5, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'listings', name: 'Annonces de biens', work: { dev: 170, design: 50 }, value: { seekers: 8, agencies: 8 }, core: true, blurb: 'Surface, prix, nombre de pièces : l’essentiel de chaque bien.' },
    { id: 'search', name: 'Recherche par ville et budget', work: { dev: 170, design: 40 }, value: { seekers: 9, agencies: 5 }, core: true, requires: ['listings'], blurb: 'Un trois-pièces à moins de 150 000 € à Lyon ? Voilà la liste.' },
    { id: 'photos', name: 'Photos des biens', work: { dev: 60, design: 30 }, value: { seekers: 8, agencies: 7 }, requires: ['listings'], blurb: 'Sans photo, personne ne se déplace.' },
    { id: 'agency-space', name: 'Espace agences', work: { dev: 110, design: 30, sales: 30 }, value: { seekers: 1, agencies: 9 }, requires: ['listings'], blurb: 'Les agences publient leurs biens en lot et suivent les contacts.' },
    { id: 'alerts', name: 'Alertes par e-mail', work: { dev: 70, design: 10 }, value: { seekers: 7, agencies: 3 }, requires: ['search'], blurb: 'Être le premier à appeler quand la bonne affaire arrive.' },
    { id: 'loan-calc', name: 'Simulateur de prêt', work: { dev: 50, design: 20 }, value: { seekers: 6, agencies: 3 }, blurb: 'Combien emprunter, sur combien d’années, pour quelle mensualité.' },
    { id: 'price-stats', name: 'Prix du quartier', work: { dev: 90, design: 20 }, value: { seekers: 7, agencies: 5 }, requires: ['search'], fromYear: 2002, blurb: 'Le prix moyen au mètre carré, rue par rue.' },
    { id: 'virtual-visit', name: 'Visites virtuelles', work: { dev: 140, design: 40 }, value: { seekers: 6, agencies: 7 }, requires: ['photos'], fromYear: 2003, blurb: 'Faire le tour du salon sans se déplacer.' },
    { id: 'map', name: 'Biens sur une carte', work: { dev: 120, design: 40 }, value: { seekers: 7, agencies: 6 }, requires: ['search'], fromYear: 2005.5, blurb: 'Voir les biens disponibles autour de l’école ou du travail.' },
  ],
  revenueModels: ['options', 'ads'],
  competitors: [
    { name: 'Clés en Main', color: '#2F7D6D', users: 50000, quality: 58, priceLevel: 0.5, marketing: 6000, cash: 800000, techId: 'java' },
    { name: 'Seuil', color: '#C26A3F', users: 15000, quality: 55, priceLevel: 0.45, marketing: 2000, cash: 200000, techId: 'php4' },
    { name: 'Pierre Vive', color: '#6C5BB5', users: 5000, quality: 57, priceLevel: 0.5, marketing: 1500, cash: 150000, techId: 'php4', fromYear: 2001 },
  ],
};

// ——— media ———

export const webzine: ProductTypeDef = {
  id: 'webzine',
  category: 'media',
  name: 'Webzine',
  blurb: 'Un magazine en ligne sur une passion : jeux vidéo, cinéma, musique ou sport. Des articles chaque jour, une audience fidèle et la publicité pour vivre.',
  fromYear: 1997,
  reach: [[2000, 0.08], [2005, 0.14], [2010, 0.12], [2016, 0.07], [2020, 0.05]],
  segments: [
    { id: 'readers', name: 'Lecteurs occasionnels', share: 0.7, wants: { price: 0.9, quality: 0.5, features: 0.4 } },
    { id: 'fans', name: 'Fans', share: 0.3, wants: { price: 0.5, quality: 0.7, features: 0.7 } },
  ],
  features: [
    { id: 'articles', name: 'Articles et rubriques', work: { dev: 150, design: 80 }, value: { readers: 8, fans: 8 }, core: true, blurb: 'Les articles du jour, rangés par rubrique.' },
    { id: 'cms', name: 'Outil de publication', work: { dev: 180, design: 20 }, value: { readers: 5, fans: 5 }, core: true, blurb: 'Les rédacteurs publient sans passer par le développeur.' },
    { id: 'comments', name: 'Réactions des lecteurs', work: { dev: 80, design: 15 }, value: { readers: 5, fans: 8 }, requires: ['articles'], blurb: 'Chacun donne son avis sous l’article.' },
    { id: 'newsletter', name: 'Lettre hebdomadaire', work: { dev: 40, design: 20, sales: 20 }, value: { readers: 6, fans: 6 }, blurb: 'Le meilleur de la semaine par e-mail.' },
    { id: 'tests', name: 'Tests et notes', work: { dev: 60, design: 40 }, value: { readers: 7, fans: 8 }, requires: ['articles'], blurb: 'Une note sur 20 et un verdict : les lecteurs adorent.' },
    { id: 'archives', name: 'Archives et recherche', work: { dev: 90, design: 10 }, value: { readers: 4, fans: 7 }, requires: ['cms'], blurb: 'Tout ce qui a été publié depuis le premier numéro.' },
    { id: 'forum', name: 'Forum des lecteurs', work: { dev: 120, design: 20 }, value: { readers: 3, fans: 8 }, blurb: 'La communauté discute entre deux articles.' },
    { id: 'contests', name: 'Jeux-concours', work: { dev: 40, design: 20, sales: 40 }, value: { readers: 7, fans: 4 }, blurb: 'Des lots offerts par les annonceurs, des visiteurs en plus.' },
    { id: 'video', name: 'Vidéos et bandes-annonces', work: { dev: 120, design: 30 }, value: { readers: 8, fans: 7 }, requires: ['articles'], fromYear: 2005.5, blurb: 'Les images plutôt que les mots.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Pixel Mag', color: '#3C9DD0', users: 40000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 200000, techId: 'php4' },
    { name: 'Clap de Fin', color: '#2B2B45', users: 15000, quality: 60, priceLevel: 0.5, marketing: 800, cash: 60000, techId: 'perl' },
    { name: 'Tempo', color: '#E8A33D', users: 8000, quality: 55, priceLevel: 0.45, marketing: 500, cash: 50000, techId: 'php4', fromYear: 2001 },
  ],
};

export const encyclopedia: ProductTypeDef = {
  id: 'encyclopedia',
  category: 'media',
  name: 'Encyclopédie collaborative',
  blurb: 'Une encyclopédie que tout le monde peut écrire et corriger. Personne n’y croit au début ; si la communauté prend, c’est l’un des sites les plus visités.',
  fromYear: 2001.1,
  reach: [[2001.1, 0.02], [2004, 0.12], [2008, 0.4], [2014, 0.5], [2020, 0.45]],
  segments: [
    { id: 'readers', name: 'Lecteurs', share: 0.9, wants: { price: 0.9, quality: 0.7, features: 0.4 } },
    { id: 'editors', name: 'Contributeurs', share: 0.1, wants: { price: 0.5, quality: 0.6, features: 0.9 } },
  ],
  features: [
    { id: 'articles', name: 'Articles modifiables par tous', work: { dev: 180, design: 50 }, value: { readers: 8, editors: 9 }, core: true, blurb: 'Un bouton « modifier » sur chaque page.' },
    { id: 'history', name: 'Historique des modifications', work: { dev: 110 }, value: { readers: 4, editors: 8 }, core: true, requires: ['articles'], blurb: 'Revenir en arrière quand quelqu’un casse un article.' },
    { id: 'search', name: 'Recherche', work: { dev: 90, design: 20 }, value: { readers: 8, editors: 4 }, core: true, requires: ['articles'], blurb: 'Trouver l’article qui répond à sa question.' },
    { id: 'talk', name: 'Pages de discussion', work: { dev: 80, design: 20 }, value: { readers: 2, editors: 8 }, requires: ['articles'], blurb: 'Les contributeurs débattent avant de trancher.' },
    { id: 'patrol', name: 'Patrouille contre le vandalisme', work: { dev: 80, management: 40 }, value: { readers: 7, editors: 8 }, requires: ['history'], blurb: 'Des volontaires surveillent les dernières modifications.' },
    { id: 'images', name: 'Illustrations', work: { dev: 90, design: 30 }, value: { readers: 7, editors: 5 }, requires: ['articles'], blurb: 'Des cartes, des schémas et des photos libres.' },
    { id: 'languages', name: 'Versions dans d’autres langues', work: { dev: 110, management: 30 }, value: { readers: 6, editors: 6 }, requires: ['articles'], fromYear: 2002, blurb: 'Le même savoir, dans toutes les langues.' },
    { id: 'offline', name: 'Version hors ligne', work: { dev: 80 }, value: { readers: 4, editors: 3 }, requires: ['articles'], fromYear: 2004, blurb: 'Toute l’encyclopédie sur un CD, pour les écoles.' },
    { id: 'mobile', name: 'Version mobile', work: { dev: 120, design: 40 }, value: { readers: 7, editors: 3 }, requires: ['search'], fromYear: 2009, blurb: 'Vérifier une date en pleine conversation.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Encyclopédix', color: '#7A4FD0', users: 20000, quality: 65, priceLevel: 0.5, marketing: 2000, cash: 600000, techId: 'java', fromYear: 2001.1 },
    { name: 'Savoir Commun', color: '#4F9A6B', users: 3000, quality: 52, priceLevel: 0.3, marketing: 200, cash: 50000, techId: 'php4', fromYear: 2001.2 },
  ],
};

// ——— communities ———

export const dating: ProductTypeDef = {
  id: 'dating',
  category: 'community',
  name: 'Rencontres en ligne',
  blurb: 'Des célibataires créent leur profil et se contactent. L’inscription est gratuite, les échanges se paient : peu de membres, mais qui paient.',
  fromYear: 1999,
  reach: [[2000, 0.03], [2004, 0.055], [2008, 0.075], [2014, 0.085], [2020, 0.09]],
  segments: [
    { id: 'singles', name: 'Célibataires', share: 0.75, wants: { price: 0.6, quality: 0.7, features: 0.5 } },
    { id: 'serious', name: 'En quête d’une relation sérieuse', share: 0.25, wants: { price: 0.3, quality: 0.8, features: 0.7 } },
  ],
  features: [
    { id: 'profiles', name: 'Profils et photos', work: { dev: 150, design: 60 }, value: { singles: 8, serious: 7 }, core: true, blurb: 'Se présenter sous son meilleur jour.' },
    { id: 'search', name: 'Recherche de profils', work: { dev: 120, design: 30 }, value: { singles: 8, serious: 6 }, core: true, requires: ['profiles'], blurb: 'Âge, ville, centres d’intérêt : trouver qui on cherche.' },
    { id: 'messaging', name: 'Messagerie', work: { dev: 90, design: 10 }, value: { singles: 8, serious: 8 }, core: true, requires: ['profiles'], blurb: 'Écrire à quelqu’un sans donner son adresse.' },
    { id: 'verification', name: 'Vérification des profils', work: { dev: 60, management: 30 }, value: { singles: 5, serious: 8 }, requires: ['profiles'], blurb: 'Chasser les faux profils et les arnaqueurs.' },
    { id: 'matching', name: 'Suggestions de profils compatibles', work: { dev: 160, design: 20 }, value: { singles: 6, serious: 9 }, requires: ['search'], blurb: 'Le site propose chaque jour des profils qui te ressemblent.' },
    { id: 'chat', name: 'Discussion en direct', work: { dev: 120, design: 20 }, value: { singles: 8, serious: 5 }, requires: ['messaging'], blurb: 'Discuter en temps réel avec qui est connecté.' },
    { id: 'events', name: 'Soirées célibataires', work: { dev: 30, sales: 50, management: 20 }, value: { singles: 5, serious: 7 }, blurb: 'Se rencontrer pour de vrai, autour d’un verre.' },
    { id: 'personality', name: 'Test de personnalité', work: { dev: 80, design: 40 }, value: { singles: 4, serious: 9 }, requires: ['profiles'], fromYear: 2002, blurb: 'Cinquante questions pour trouver la bonne personne.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 180, design: 60 }, value: { singles: 8, serious: 6 }, requires: ['messaging'], fromYear: 2009, blurb: 'Les profils à proximité, sur son téléphone.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Cœur à Cœur', color: '#E0435E', users: 30000, quality: 57, priceLevel: 0.5, marketing: 4000, cash: 400000, techId: 'php4' },
    { name: 'Âme Sœur', color: '#9B4DCA', users: 10000, quality: 60, priceLevel: 0.55, marketing: 1500, cash: 150000, techId: 'asp' },
    { name: 'Duetto', color: '#F08A3E', users: 4000, quality: 55, priceLevel: 0.45, marketing: 2000, cash: 300000, techId: 'php4', fromYear: 2001.5 },
  ],
};

// ——— search and comparison ———

export const maps: ProductTypeDef = {
  id: 'maps',
  category: 'search',
  name: 'Plans et itinéraires',
  blurb: 'Trouver une adresse sur un plan et calculer son itinéraire en voiture. Tout le monde s’en sert avant de partir en week-end.',
  fromYear: 1999,
  reach: [[2000, 0.12], [2004, 0.25], [2008, 0.35], [2012, 0.3], [2020, 0.2]],
  segments: [
    { id: 'drivers', name: 'Automobilistes', share: 0.7, wants: { price: 0.9, quality: 0.7, features: 0.4 } },
    { id: 'pros', name: 'Commerces et entreprises', share: 0.3, wants: { price: 0.5, quality: 0.6, features: 0.7 } },
  ],
  features: [
    { id: 'map', name: 'Cartes de France', work: { dev: 180, design: 60, sales: 20 }, value: { drivers: 8, pros: 6 }, core: true, blurb: 'Des cartes achetées à un éditeur, zoomables rue par rue.' },
    { id: 'address', name: 'Recherche d’adresse', work: { dev: 160, design: 20 }, value: { drivers: 8, pros: 7 }, core: true, requires: ['map'], blurb: 'Taper une adresse, la voir sur le plan.' },
    { id: 'route', name: 'Calcul d’itinéraire', work: { dev: 200, design: 20 }, value: { drivers: 10, pros: 3 }, requires: ['address'], blurb: 'Le trajet le plus court, avec les kilomètres et les péages.' },
    { id: 'print', name: 'Feuille de route à imprimer', work: { dev: 40, design: 20 }, value: { drivers: 7, pros: 2 }, requires: ['route'], blurb: 'Les étapes sur une page, posée sur le siège passager.' },
    { id: 'businesses', name: 'Commerces sur le plan', work: { dev: 90, sales: 40 }, value: { drivers: 5, pros: 9 }, requires: ['address'], blurb: 'Les commerçants paient pour apparaître sur la carte.' },
    { id: 'europe', name: 'Cartes d’Europe', work: { dev: 60, sales: 40 }, value: { drivers: 6, pros: 4 }, requires: ['map'], blurb: 'Pour les vacances en Espagne ou en Italie.' },
    { id: 'traffic', name: 'Info trafic', work: { dev: 100, sales: 20 }, value: { drivers: 8, pros: 4 }, requires: ['route'], fromYear: 2002, blurb: 'Les bouchons du moment sur le trajet.' },
    { id: 'aerial', name: 'Vues aériennes', work: { dev: 120, design: 20, sales: 30 }, value: { drivers: 7, pros: 5 }, requires: ['map'], fromYear: 2005, blurb: 'Voir sa maison vue du ciel.' },
    { id: 'mobile', name: 'Guidage sur téléphone', work: { dev: 180, design: 40 }, value: { drivers: 9, pros: 5 }, requires: ['route'], fromYear: 2008.6, blurb: '« Dans 300 mètres, tournez à droite. »' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Cap Nord', color: '#2E6FB5', users: 120000, quality: 60, priceLevel: 0.5, marketing: 8000, cash: 2000000, techId: 'java' },
    { name: 'Rose des Vents', color: '#D4573B', users: 60000, quality: 57, priceLevel: 0.5, marketing: 3000, cash: 500000, techId: 'java' },
    { name: 'Sextant', color: '#3E9C7E', users: 15000, quality: 55, priceLevel: 0.45, marketing: 1000, cash: 120000, techId: 'php4', fromYear: 2001 },
  ],
};

// ——— online tools and services ———

export const webmail: ProductTypeDef = {
  id: 'webmail',
  category: 'web-services',
  name: 'Messagerie gratuite',
  blurb: 'Une adresse e-mail gratuite consultable de n’importe quel ordinateur. Tout le monde en veut une, mais les géants des portails sont déjà là.',
  fromYear: 1997,
  reach: [[2000, 0.5], [2004, 0.65], [2010, 0.75], [2020, 0.7]],
  segments: [
    { id: 'casual', name: 'Internautes débutants', share: 0.7, wants: { price: 0.8, quality: 0.7, features: 0.3 } },
    { id: 'heavy', name: 'Gros utilisateurs', share: 0.3, wants: { price: 0.4, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'inbox', name: 'Boîte de réception', work: { dev: 210, design: 50 }, value: { casual: 9, heavy: 8 }, core: true, blurb: 'Lire ses messages depuis n’importe quel ordinateur.' },
    { id: 'compose', name: 'Écrire et répondre', work: { dev: 140, design: 40 }, value: { casual: 8, heavy: 8 }, core: true, requires: ['inbox'], blurb: 'Rédiger, répondre, transférer.' },
    { id: 'address-book', name: 'Carnet d’adresses', work: { dev: 60, design: 15 }, value: { casual: 6, heavy: 7 }, requires: ['compose'], blurb: 'Ne plus chercher l’adresse de tante Monique.' },
    { id: 'attachments', name: 'Pièces jointes', work: { dev: 80, design: 10 }, value: { casual: 7, heavy: 8 }, requires: ['compose'], blurb: 'Envoyer des photos et des documents.' },
    { id: 'folders', name: 'Dossiers et filtres', work: { dev: 70, design: 15 }, value: { casual: 3, heavy: 8 }, requires: ['inbox'], blurb: 'Ranger automatiquement les messages.' },
    { id: 'storage', name: 'Grand espace de stockage', work: { dev: 60, sales: 20 }, value: { casual: 5, heavy: 8 }, requires: ['inbox'], blurb: 'Garder des années de messages sans rien effacer.' },
    { id: 'antispam', name: 'Filtre anti-spam', work: { dev: 120 }, value: { casual: 7, heavy: 9 }, requires: ['inbox'], fromYear: 2002, blurb: 'Les publicités pour des pilules bleues finissent à la corbeille.' },
    { id: 'mobile-access', name: 'Consultation sur téléphone', work: { dev: 110, design: 30 }, value: { casual: 4, heavy: 7 }, requires: ['inbox'], fromYear: 2003, blurb: 'Lire ses messages en déplacement.' },
    { id: 'search', name: 'Recherche dans les messages', work: { dev: 100 }, value: { casual: 4, heavy: 8 }, requires: ['inbox'], fromYear: 2004, blurb: 'Retrouver un vieux message en tapant un mot.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Postelle', color: '#E2574C', users: 900000, quality: 64, priceLevel: 0.5, marketing: 30000, cash: 6000000, techId: 'java' },
    { name: 'Boîte Bleue', color: '#2F78C4', users: 400000, quality: 58, priceLevel: 0.5, marketing: 10000, cash: 1500000, techId: 'perl' },
    { name: 'Pigeon Voyageur', color: '#8A9A3B', users: 80000, quality: 55, priceLevel: 0.45, marketing: 3000, cash: 300000, techId: 'php4' },
  ],
};

export const hosting: ProductTypeDef = {
  id: 'hosting',
  category: 'web-services',
  name: 'Hébergement de sites',
  blurb: 'Louer de la place sur tes serveurs aux particuliers et aux entreprises qui veulent leur site. Des clients qui paient chaque mois, mais exigeants sur les pannes.',
  fromYear: 1997,
  reach: [[2000, 0.05], [2005, 0.07], [2012, 0.08], [2020, 0.06]],
  segments: [
    { id: 'hobbyists', name: 'Particuliers et associations', share: 0.6, wants: { price: 0.9, quality: 0.5, features: 0.4 } },
    { id: 'smb', name: 'Petites entreprises', share: 0.4, wants: { price: 0.5, quality: 0.8, features: 0.7 } },
  ],
  features: [
    { id: 'space', name: 'Espace disque et transfert de fichiers', work: { dev: 170, design: 20 }, value: { hobbyists: 8, smb: 7 }, core: true, blurb: 'Déposer ses pages et ses images sur le serveur.' },
    { id: 'admin', name: 'Espace client', work: { dev: 140, design: 50 }, value: { hobbyists: 6, smb: 8 }, core: true, blurb: 'Gérer son offre, ses factures et ses réglages.' },
    { id: 'domains', name: 'Noms de domaine', work: { dev: 60, sales: 20 }, value: { hobbyists: 6, smb: 9 }, core: true, blurb: 'Son site à son propre nom, en .fr ou en .com.' },
    { id: 'email', name: 'Adresses e-mail sur son domaine', work: { dev: 70 }, value: { hobbyists: 5, smb: 8 }, requires: ['domains'], blurb: 'contact@son-entreprise.fr fait plus sérieux.' },
    { id: 'php-mysql', name: 'PHP et base de données', work: { dev: 90 }, value: { hobbyists: 6, smb: 7 }, requires: ['space'], blurb: 'Pour des sites qui vivent : forums, boutiques, agendas.' },
    { id: 'stats', name: 'Statistiques de visites', work: { dev: 80, design: 20 }, value: { hobbyists: 6, smb: 6 }, requires: ['space'], blurb: 'Combien de visiteurs, d’où viennent-ils ?' },
    { id: 'backups', name: 'Sauvegardes quotidiennes', work: { dev: 60, management: 10 }, value: { hobbyists: 3, smb: 8 }, requires: ['space'], blurb: 'Une erreur ? On remet le site d’hier.' },
    { id: 'phone-support', name: 'Assistance par téléphone', work: { sales: 40, management: 30 }, value: { hobbyists: 4, smb: 8 }, blurb: 'Une vraie personne au bout du fil quand le site tombe.' },
    { id: 'site-wizard', name: 'Assistant de création de site', work: { dev: 140, design: 60 }, value: { hobbyists: 8, smb: 5 }, requires: ['space'], fromYear: 2003, blurb: 'Un site prêt en quelques clics, sans écrire de HTML.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Hébergix', color: '#1F6FAE', users: 40000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 500000, techId: 'perl' },
    { name: 'Le Serveur Libre', color: '#4C9A47', users: 15000, quality: 55, priceLevel: 0.35, marketing: 500, cash: 40000, techId: 'php4' },
    { name: 'Toile Pro', color: '#C25B2F', users: 6000, quality: 62, priceLevel: 0.6, marketing: 1500, cash: 250000, techId: 'java' },
  ],
};

export const ecards: ProductTypeDef = {
  id: 'ecards',
  category: 'web-services',
  name: 'Cartes de vœux électroniques',
  blurb: 'Envoyer une carte animée par e-mail pour un anniversaire ou les fêtes. Simple à faire, très saisonnier, et vite démodé.',
  fromYear: 1998,
  toYear: 2012,
  reach: [[2000, 0.15], [2004, 0.2], [2008, 0.12], [2012, 0.04], [2016, 0.01]],
  segments: [
    { id: 'public', name: 'Grand public', share: 0.85, wants: { price: 0.9, quality: 0.5, features: 0.5 } },
    { id: 'companies', name: 'Entreprises', share: 0.15, wants: { price: 0.4, quality: 0.8, features: 0.7 } },
  ],
  features: [
    { id: 'catalog', name: 'Catalogue de cartes', work: { dev: 110, design: 110 }, value: { public: 8, companies: 6 }, core: true, blurb: 'Des centaines de cartes pour chaque occasion.' },
    { id: 'send', name: 'Envoi par e-mail', work: { dev: 140, design: 10 }, value: { public: 8, companies: 7 }, core: true, requires: ['catalog'], blurb: 'Le destinataire reçoit un lien vers sa carte.' },
    { id: 'personal', name: 'Message personnalisé', work: { dev: 60, design: 10 }, value: { public: 7, companies: 6 }, core: true, requires: ['catalog'], blurb: 'Quelques mots choisis, une signature.' },
    { id: 'animations', name: 'Cartes animées', work: { dev: 60, design: 80 }, value: { public: 8, companies: 6 }, requires: ['catalog'], blurb: 'Des flocons qui tombent, un gâteau qui s’allume.' },
    { id: 'scheduler', name: 'Envoi programmé', work: { dev: 60 }, value: { public: 7, companies: 6 }, requires: ['send'], blurb: 'Préparer ses vœux en novembre, envoyés le 1er janvier.' },
    { id: 'music', name: 'Musique et voix', work: { dev: 70, design: 20 }, value: { public: 6, companies: 3 }, requires: ['catalog'], blurb: 'Joyeux anniversaire, en chanson.' },
    { id: 'address-book', name: 'Carnet d’adresses', work: { dev: 60, design: 15 }, value: { public: 6, companies: 7 }, requires: ['send'], blurb: 'Envoyer ses vœux à tout le monde en une fois.' },
    { id: 'corporate', name: 'Cartes aux couleurs de l’entreprise', work: { dev: 80, design: 40, sales: 30 }, value: { public: 1, companies: 9 }, requires: ['catalog'], blurb: 'Le logo du client, envoyé à tous ses clients.' },
    { id: 'paper', name: 'Version papier envoyée par la poste', work: { dev: 60, sales: 40, management: 20 }, value: { public: 6, companies: 7 }, requires: ['catalog'], fromYear: 2003, blurb: 'Une vraie carte imprimée et timbrée, pour grand-mère.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Bisou Postal', color: '#E86A92', users: 60000, quality: 56, priceLevel: 0.5, marketing: 2000, cash: 150000, techId: 'php4' },
    { name: 'Carte Blanche', color: '#5B8DD6', users: 20000, quality: 60, priceLevel: 0.5, marketing: 1000, cash: 120000, techId: 'perl' },
    { name: 'Joyeux Clic', color: '#F2B134', users: 6000, quality: 52, priceLevel: 0.4, marketing: 300, cash: 30000, techId: 'php4', fromYear: 2001 },
  ],
};

export const photo: ProductTypeDef = {
  id: 'photo',
  category: 'web-services',
  name: 'Photo en ligne',
  blurb: 'Ranger ses photos numériques en ligne, les montrer à la famille et commander des tirages papier. Les appareils numériques arrivent à peine.',
  fromYear: 1999.5,
  reach: [[2000, 0.02], [2003, 0.05], [2006, 0.12], [2010, 0.18], [2016, 0.12], [2020, 0.1]],
  segments: [
    { id: 'families', name: 'Familles', share: 0.7, wants: { price: 0.7, quality: 0.7, features: 0.4 } },
    { id: 'amateurs', name: 'Photographes amateurs', share: 0.3, wants: { price: 0.5, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'upload', name: 'Envoi de photos', work: { dev: 160, design: 30 }, value: { families: 7, amateurs: 8 }, core: true, blurb: 'Déposer ses photos depuis l’ordinateur.' },
    { id: 'albums', name: 'Albums partagés', work: { dev: 120, design: 60 }, value: { families: 9, amateurs: 6 }, core: true, requires: ['upload'], blurb: 'Un lien à envoyer à la famille, et tout le monde voit les vacances.' },
    { id: 'prints', name: 'Commande de tirages', work: { dev: 90, sales: 20 }, value: { families: 8, amateurs: 6 }, core: true, requires: ['albums'], blurb: 'Des tirages papier livrés à la maison : c’est là qu’on gagne de l’argent.' },
    { id: 'editing', name: 'Retouches simples', work: { dev: 120, design: 30 }, value: { families: 5, amateurs: 7 }, requires: ['upload'], blurb: 'Recadrer, éclaircir, chasser les yeux rouges.' },
    { id: 'privacy', name: 'Albums privés', work: { dev: 50 }, value: { families: 7, amateurs: 5 }, requires: ['albums'], blurb: 'Seuls les invités voient les photos.' },
    { id: 'storage', name: 'Stockage illimité', work: { dev: 70 }, value: { families: 4, amateurs: 8 }, requires: ['upload'], blurb: 'Toutes ses photos, sans jamais en effacer.' },
    { id: 'slideshow', name: 'Diaporamas', work: { dev: 60, design: 30 }, value: { families: 6, amateurs: 5 }, requires: ['albums'], blurb: 'Les photos défilent en musique.' },
    { id: 'photo-books', name: 'Calendriers et livres photo', work: { dev: 80, design: 50, sales: 20 }, value: { families: 8, amateurs: 4 }, requires: ['prints'], fromYear: 2002, blurb: 'Le cadeau de Noël tout trouvé.' },
    { id: 'tags', name: 'Mots-clés et recherche', work: { dev: 90, design: 10 }, value: { families: 3, amateurs: 8 }, requires: ['upload'], fromYear: 2004, blurb: 'Retrouver toutes les photos de la plage.' },
  ],
  revenueModels: ['sale', 'options', 'ads'],
  competitors: [
    { name: 'Pellicule', color: '#D9662B', users: 15000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 400000, techId: 'java' },
    { name: 'Instantané', color: '#3F8FC8', users: 6000, quality: 55, priceLevel: 0.45, marketing: 800, cash: 100000, techId: 'php4' },
    { name: 'Grain d’Argent', color: '#8C7A5B', users: 3000, quality: 60, priceLevel: 0.55, marketing: 1500, cash: 300000, techId: 'php4', fromYear: 2001 },
  ],
};

// ——— business software ———

export const intranet: ProductTypeDef = {
  id: 'intranet',
  category: 'business',
  name: 'Intranet pour PME',
  blurb: 'Un outil en ligne pour partager documents, agendas et annuaire dans une petite entreprise. Vendu sous licence, avec installation et formation.',
  fromYear: 1998,
  toYear: 2011,
  reach: [[2000, 0.025], [2004, 0.035], [2008, 0.03], [2012, 0.015], [2016, 0.005]],
  segments: [
    { id: 'small', name: 'Petites entreprises', share: 0.65, wants: { price: 0.8, quality: 0.6, features: 0.5 } },
    { id: 'mid', name: 'Entreprises moyennes', share: 0.35, wants: { price: 0.4, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'documents', name: 'Partage de documents', work: { dev: 160, design: 30 }, value: { small: 8, mid: 8 }, core: true, blurb: 'Fini les fichiers envoyés en pièce jointe en dix versions.' },
    { id: 'directory', name: 'Annuaire des salariés', work: { dev: 70, design: 20 }, value: { small: 6, mid: 6 }, core: true, blurb: 'Qui fait quoi, et son numéro de poste.' },
    { id: 'calendar', name: 'Agendas partagés', work: { dev: 120, design: 40 }, value: { small: 7, mid: 8 }, core: true, blurb: 'Réserver la salle de réunion sans s’engueuler.' },
    { id: 'news', name: 'Actualités internes', work: { dev: 60, design: 20 }, value: { small: 5, mid: 6 }, blurb: 'Le mot du patron et les nouveaux arrivants.' },
    { id: 'rights', name: 'Droits d’accès', work: { dev: 80, management: 20 }, value: { small: 3, mid: 9 }, requires: ['directory'], blurb: 'La comptabilité ne voit pas ce que voit la direction.' },
    { id: 'forms', name: 'Formulaires de congés et de frais', work: { dev: 110, design: 30 }, value: { small: 7, mid: 8 }, requires: ['directory'], blurb: 'Demander ses congés en deux clics.' },
    { id: 'install', name: 'Installation et formation', work: { sales: 40, management: 40 }, value: { small: 6, mid: 7 }, blurb: 'Quelqu’un vient installer et former les équipes.' },
    { id: 'extranet', name: 'Extranet clients', work: { dev: 120, design: 30 }, value: { small: 4, mid: 8 }, requires: ['rights'], blurb: 'Les clients suivent leurs dossiers en ligne.' },
    { id: 'remote', name: 'Accès à distance sécurisé', work: { dev: 100 }, value: { small: 4, mid: 8 }, requires: ['rights'], fromYear: 2002, blurb: 'Travailler depuis chez soi ou en déplacement.' },
  ],
  revenueModels: ['subscription', 'license'],
  competitors: [
    { name: 'Bureau Commun', color: '#3B6EA8', users: 20000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 400000, techId: 'java' },
    { name: 'Intrapole', color: '#6E8B3D', users: 8000, quality: 55, priceLevel: 0.55, marketing: 1500, cash: 300000, techId: 'asp' },
    { name: 'Ruche', color: '#E0A526', users: 3000, quality: 60, priceLevel: 0.45, marketing: 800, cash: 120000, techId: 'php4', fromYear: 2001 },
  ],
};

export const emailing: ProductTypeDef = {
  id: 'emailing',
  category: 'business',
  name: 'Envoi de lettres d’information',
  blurb: 'Un outil pour que les entreprises envoient leurs lettres d’information et mesurent qui les ouvre. Payé au volume, à condition de ne pas finir dans les spams.',
  fromYear: 2001,
  reach: [[2001, 0.04], [2005, 0.06], [2012, 0.07], [2020, 0.06]],
  segments: [
    { id: 'small', name: 'Commerçants et associations', share: 0.6, wants: { price: 0.8, quality: 0.6, features: 0.5 } },
    { id: 'marketers', name: 'Services marketing', share: 0.4, wants: { price: 0.4, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'lists', name: 'Listes de contacts', work: { dev: 120, design: 30 }, value: { small: 7, marketers: 7 }, core: true, blurb: 'Importer ses clients et les ranger en listes.' },
    { id: 'editor', name: 'Éditeur de lettres', work: { dev: 120, design: 60 }, value: { small: 8, marketers: 7 }, core: true, blurb: 'Composer une jolie lettre sans toucher au HTML.' },
    { id: 'sending', name: 'Envoi en masse', work: { dev: 140 }, value: { small: 8, marketers: 8 }, core: true, requires: ['lists'], blurb: 'Des milliers de messages envoyés en quelques minutes.' },
    { id: 'stats', name: 'Taux d’ouverture et de clics', work: { dev: 90, design: 20 }, value: { small: 6, marketers: 9 }, requires: ['sending'], blurb: 'Savoir qui a lu, qui a cliqué.' },
    { id: 'templates', name: 'Modèles prêts à l’emploi', work: { dev: 20, design: 70 }, value: { small: 8, marketers: 4 }, requires: ['editor'], blurb: 'Soldes, nouveautés, vœux : il n’y a qu’à remplir.' },
    { id: 'unsubscribe', name: 'Désinscription et lutte anti-spam', work: { dev: 70, management: 20 }, value: { small: 5, marketers: 7 }, requires: ['sending'], blurb: 'Rester dans la loi et hors des dossiers de spam.' },
    { id: 'targeting', name: 'Ciblage des envois', work: { dev: 100, design: 10 }, value: { small: 3, marketers: 9 }, requires: ['lists'], blurb: 'Les promos sur les chaussures à ceux qui achètent des chaussures.' },
    { id: 'ab-testing', name: 'Tests A/B', work: { dev: 80 }, value: { small: 2, marketers: 8 }, requires: ['stats'], fromYear: 2006, blurb: 'Deux objets de message, on garde le meilleur.' },
    { id: 'api', name: 'API d’envoi', work: { dev: 90 }, value: { small: 1, marketers: 8 }, requires: ['sending'], fromYear: 2008, blurb: 'Les sites envoient leurs e-mails par ton service.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Courrier Express', color: '#C8402F', users: 6000, quality: 58, priceLevel: 0.5, marketing: 1500, cash: 300000, techId: 'java', fromYear: 2001 },
    { name: 'Diffuz', color: '#3F9C8A', users: 2500, quality: 55, priceLevel: 0.45, marketing: 800, cash: 120000, techId: 'php4', fromYear: 2001.5 },
    { name: 'Missive', color: '#6B5BC6', users: 2000, quality: 60, priceLevel: 0.5, marketing: 1000, cash: 250000, techId: 'php5', fromYear: 2005 },
  ],
};

// ——— finance and payment ———

export const onlineBroker: ProductTypeDef = {
  id: 'online-broker',
  category: 'finance',
  name: 'Bourse en ligne',
  blurb: 'Passer ses ordres de bourse depuis chez soi, moins cher qu’à la banque. La bulle attire les petits porteurs… jusqu’au krach.',
  fromYear: 1999,
  reach: [[2000, 0.08], [2001, 0.06], [2003, 0.05], [2006, 0.06], [2009, 0.05], [2020, 0.06]],
  segments: [
    { id: 'beginners', name: 'Petits porteurs', share: 0.7, wants: { price: 0.8, quality: 0.7, features: 0.4 } },
    { id: 'traders', name: 'Boursicoteurs actifs', share: 0.3, wants: { price: 0.6, quality: 0.8, features: 0.9 } },
  ],
  features: [
    { id: 'quotes', name: 'Cours de bourse', work: { dev: 140, design: 40 }, value: { beginners: 8, traders: 7 }, core: true, blurb: 'Les cours des actions, actualisés toutes les quinze minutes.' },
    { id: 'orders', name: 'Passage d’ordres', work: { dev: 160, design: 20, management: 20 }, value: { beginners: 7, traders: 9 }, core: true, requires: ['quotes'], blurb: 'Acheter et vendre en ligne, avec un agrément en règle.' },
    { id: 'portfolio', name: 'Portefeuille', work: { dev: 70, design: 20 }, value: { beginners: 7, traders: 7 }, core: true, requires: ['orders'], blurb: 'Ce que l’on possède, ce que ça vaut aujourd’hui.' },
    { id: 'news', name: 'Actualités financières', work: { dev: 50, sales: 30 }, value: { beginners: 7, traders: 6 }, blurb: 'Les dépêches qui font bouger les cours.' },
    { id: 'charts', name: 'Graphiques', work: { dev: 90, design: 30 }, value: { beginners: 5, traders: 8 }, requires: ['quotes'], blurb: 'Les courbes sur un jour, un mois, cinq ans.' },
    { id: 'alerts', name: 'Alertes de cours', work: { dev: 60 }, value: { beginners: 5, traders: 7 }, requires: ['quotes'], blurb: 'Un e-mail quand l’action passe sous un seuil.' },
    { id: 'advice', name: 'Conseils et analyses', work: { sales: 40, management: 30 }, value: { beginners: 7, traders: 4 }, requires: ['news'], blurb: 'Que penser de cette valeur ? Des analystes répondent.' },
    { id: 'forum', name: 'Forum des investisseurs', work: { dev: 100, design: 20 }, value: { beginners: 5, traders: 6 }, blurb: 'Les tuyaux, les rumeurs et les déceptions.' },
    { id: 'realtime', name: 'Cours en temps réel', work: { dev: 120, sales: 20 }, value: { beginners: 3, traders: 9 }, requires: ['quotes'], fromYear: 2001, blurb: 'Les vrais prix, à la seconde.' },
  ],
  revenueModels: ['commission', 'subscription'],
  competitors: [
    { name: 'Ordre Direct', color: '#1F4E8C', users: 25000, quality: 60, priceLevel: 0.5, marketing: 5000, cash: 3000000, techId: 'java' },
    { name: 'Bourse Facile', color: '#2FA67F', users: 10000, quality: 56, priceLevel: 0.45, marketing: 3000, cash: 600000, techId: 'asp' },
    { name: 'Taureau', color: '#B5651D', users: 4000, quality: 58, priceLevel: 0.4, marketing: 2000, cash: 400000, techId: 'java', fromYear: 2000.2 },
  ],
};

export const payment: ProductTypeDef = {
  id: 'payment',
  category: 'finance',
  name: 'Paiement en ligne',
  blurb: 'Permettre aux boutiques en ligne d’accepter les cartes bancaires sans négocier avec chaque banque. Un petit pourcentage sur chaque transaction, beaucoup de paperasse.',
  fromYear: 2001,
  reach: [[2001, 0.02], [2004, 0.06], [2010, 0.12], [2020, 0.16]],
  segments: [
    { id: 'merchants', name: 'Marchands', share: 0.3, wants: { price: 0.7, quality: 0.8, features: 0.7 } },
    { id: 'buyers', name: 'Acheteurs', share: 0.7, wants: { price: 0.5, quality: 0.8, features: 0.4 } },
  ],
  features: [
    { id: 'gateway', name: 'Passerelle de paiement par carte', work: { dev: 200, management: 30 }, value: { merchants: 9, buyers: 7 }, core: true, blurb: 'Une page de paiement sûre, reliée aux banques.' },
    { id: 'merchant-space', name: 'Espace marchands', work: { dev: 120, design: 40 }, value: { merchants: 8, buyers: 3 }, core: true, blurb: 'Suivre ses ventes, ses remboursements et ses virements.' },
    { id: 'fraud', name: 'Lutte contre la fraude', work: { dev: 140, management: 20 }, value: { merchants: 7, buyers: 8 }, requires: ['gateway'], blurb: 'Repérer les cartes volées avant qu’il ne soit trop tard.' },
    { id: 'wallet', name: 'Compte acheteur', work: { dev: 110, design: 30 }, value: { merchants: 3, buyers: 8 }, requires: ['gateway'], blurb: 'Payer partout avec une adresse e-mail et un mot de passe.' },
    { id: 'plugins', name: 'Modules pour boutiques', work: { dev: 100 }, value: { merchants: 9, buyers: 2 }, requires: ['gateway'], blurb: 'S’installe en une heure sur les boutiques les plus courantes.' },
    { id: 'strong-auth', name: 'Authentification forte', work: { dev: 90, management: 20 }, value: { merchants: 6, buyers: 7 }, requires: ['gateway'], fromYear: 2004, blurb: 'Un code reçu par SMS pour confirmer l’achat.' },
    { id: 'recurring', name: 'Paiements récurrents', work: { dev: 90 }, value: { merchants: 8, buyers: 3 }, requires: ['gateway'], fromYear: 2006, blurb: 'Les abonnements prélevés chaque mois.' },
    { id: 'payouts', name: 'Paiements internationaux', work: { dev: 120, sales: 30 }, value: { merchants: 7, buyers: 3 }, requires: ['gateway'], fromYear: 2010, blurb: 'Vendre à l’étranger, être payé en euros.' },
    { id: 'mobile', name: 'Paiement mobile', work: { dev: 150, design: 40 }, value: { merchants: 6, buyers: 8 }, requires: ['wallet'], fromYear: 2011, blurb: 'Payer d’un geste depuis son téléphone.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Caisse Ouverte', color: '#2B6CB0', users: 3000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 1500000, techId: 'java', fromYear: 2001.2 },
    { name: 'PayClic', color: '#D69E2E', users: 2000, quality: 55, priceLevel: 0.45, marketing: 1000, cash: 500000, techId: 'php4', fromYear: 2002 },
    { name: 'Monnaie', color: '#5A3FC0', users: 8000, quality: 63, priceLevel: 0.5, marketing: 10000, cash: 20000000, techId: 'rails', fromYear: 2011 },
  ],
};

// ——— travel and leisure ———

export const travelAgency: ProductTypeDef = {
  id: 'travel-agency',
  category: 'travel',
  name: 'Agence de voyage en ligne',
  blurb: 'Vendre des vols, des séjours et des hôtels sur le web, avec une commission sur chaque réservation. Les dernières minutes partent comme des petits pains.',
  fromYear: 1999,
  reach: [[2000, 0.07], [2003, 0.15], [2007, 0.25], [2012, 0.3], [2020, 0.32]],
  segments: [
    { id: 'holidays', name: 'Vacanciers', share: 0.65, wants: { price: 0.8, quality: 0.6, features: 0.5 } },
    { id: 'business', name: 'Voyageurs d’affaires', share: 0.35, wants: { price: 0.3, quality: 0.8, features: 0.7 } },
  ],
  features: [
    { id: 'catalog', name: 'Séjours et vols', work: { dev: 160, design: 60 }, value: { holidays: 8, business: 6 }, core: true, blurb: 'Des offres de voyagistes et de compagnies, avec prix et dates.' },
    { id: 'booking', name: 'Réservation en ligne', work: { dev: 160, design: 20, sales: 30 }, value: { holidays: 8, business: 8 }, core: true, requires: ['catalog'], blurb: 'Réserver et payer sans passer à l’agence.' },
    { id: 'last-minute', name: 'Dernière minute', work: { dev: 60, design: 20, sales: 30 }, value: { holidays: 9, business: 2 }, requires: ['catalog'], blurb: 'Une semaine en Crète, départ samedi, moitié prix.' },
    { id: 'hotels', name: 'Hôtels', work: { dev: 110, design: 20, sales: 20 }, value: { holidays: 6, business: 8 }, requires: ['booking'], blurb: 'Une chambre pour ce soir, dans toute la France.' },
    { id: 'price-alerts', name: 'Alertes de prix', work: { dev: 60 }, value: { holidays: 7, business: 3 }, requires: ['catalog'], blurb: 'Être prévenu quand le vol pour Montréal baisse.' },
    { id: 'business-accounts', name: 'Comptes entreprises', work: { dev: 90, design: 20, sales: 30 }, value: { holidays: 0, business: 9 }, requires: ['booking'], blurb: 'Les déplacements de toute une société, une facture par mois.' },
    { id: 'trains', name: 'Billets de train', work: { dev: 120, sales: 30 }, value: { holidays: 5, business: 8 }, requires: ['booking'], fromYear: 2001, blurb: 'Le train aussi, dans le même panier.' },
    { id: 'reviews', name: 'Avis de voyageurs', work: { dev: 70, design: 20 }, value: { holidays: 7, business: 5 }, requires: ['catalog'], fromYear: 2002, blurb: 'L’hôtel est-il vraiment « à deux pas de la plage » ?' },
    { id: 'packages', name: 'Voyages sur mesure', work: { dev: 130, design: 30 }, value: { holidays: 7, business: 5 }, requires: ['booking'], fromYear: 2004, blurb: 'Composer son voyage : vol, hôtel, voiture.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Évasion Directe', color: '#1E88B8', users: 40000, quality: 60, priceLevel: 0.5, marketing: 8000, cash: 2000000, techId: 'java' },
    { name: 'Valise Bleue', color: '#3D5CC2', users: 15000, quality: 56, priceLevel: 0.45, marketing: 3000, cash: 400000, techId: 'asp' },
    { name: 'Départ Immédiat', color: '#E46A2E', users: 6000, quality: 57, priceLevel: 0.4, marketing: 2000, cash: 250000, techId: 'php4', fromYear: 2000.5 },
  ],
};

export const ticketing: ProductTypeDef = {
  id: 'ticketing',
  category: 'travel',
  name: 'Billetterie en ligne',
  blurb: 'Vendre des places de concert, de théâtre et de match en ligne. Une commission par billet, et des soirs de mise en vente où les serveurs tremblent.',
  fromYear: 1999.5,
  reach: [[2000, 0.06], [2004, 0.12], [2010, 0.2], [2020, 0.25]],
  segments: [
    { id: 'fans', name: 'Spectateurs', share: 0.85, wants: { price: 0.7, quality: 0.7, features: 0.4 } },
    { id: 'organizers', name: 'Organisateurs', share: 0.15, wants: { price: 0.6, quality: 0.7, features: 0.8 } },
  ],
  features: [
    { id: 'events', name: 'Agenda des spectacles', work: { dev: 140, design: 60 }, value: { fans: 8, organizers: 6 }, core: true, blurb: 'Tous les concerts et spectacles, par ville et par date.' },
    { id: 'tickets', name: 'Achat de billets', work: { dev: 190, design: 20, sales: 20 }, value: { fans: 9, organizers: 8 }, core: true, requires: ['events'], blurb: 'Choisir sa catégorie, payer, recevoir ses places.' },
    { id: 'seating', name: 'Choix de la place sur plan', work: { dev: 120, design: 40 }, value: { fans: 7, organizers: 6 }, requires: ['tickets'], blurb: 'Le rang 12, au milieu, avec vue sur la scène.' },
    { id: 'organizer-space', name: 'Espace organisateurs', work: { dev: 100, design: 20, sales: 30 }, value: { fans: 0, organizers: 9 }, requires: ['events'], blurb: 'Les salles mettent en vente et suivent leurs ventes.' },
    { id: 'alerts', name: 'Alertes de mise en vente', work: { dev: 50 }, value: { fans: 7, organizers: 3 }, requires: ['events'], blurb: 'Être prévenu dès l’ouverture des ventes.' },
    { id: 'e-ticket', name: 'Billet à imprimer', work: { dev: 70, design: 10 }, value: { fans: 8, organizers: 8 }, requires: ['tickets'], fromYear: 2001, blurb: 'Plus d’envoi postal : on imprime son billet.' },
    { id: 'queue', name: 'File d’attente virtuelle', work: { dev: 90 }, value: { fans: 6, organizers: 7 }, requires: ['tickets'], fromYear: 2003, blurb: 'Les soirs de grande affluence, chacun attend son tour au lieu de faire tomber le site.' },
    { id: 'resale', name: 'Revente entre spectateurs', work: { dev: 110, design: 20, management: 20 }, value: { fans: 7, organizers: 4 }, requires: ['tickets'], fromYear: 2006, blurb: 'Un empêchement ? On revend sa place au juste prix.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Guichet Ouvert', color: '#C0392B', users: 30000, quality: 58, priceLevel: 0.5, marketing: 4000, cash: 1000000, techId: 'java' },
    { name: 'Premier Rang', color: '#2C7BB6', users: 10000, quality: 57, priceLevel: 0.5, marketing: 2000, cash: 300000, techId: 'php4' },
    { name: 'Billet Doux', color: '#D9608E', users: 4000, quality: 55, priceLevel: 0.45, marketing: 1000, cash: 150000, techId: 'php4', fromYear: 2001 },
  ],
};

export const cityGuide: ProductTypeDef = {
  id: 'city-guide',
  category: 'travel',
  name: 'Guide de sorties',
  blurb: 'Restaurants, bars, concerts et expositions de ta ville, avec les avis des habitués. Un public local et des annonceurs locaux.',
  fromYear: 1999,
  reach: [[2000, 0.1], [2004, 0.15], [2010, 0.18], [2016, 0.12], [2020, 0.1]],
  segments: [
    { id: 'locals', name: 'Habitants', share: 0.7, wants: { price: 0.8, quality: 0.6, features: 0.5 } },
    { id: 'visitors', name: 'Visiteurs de passage', share: 0.3, wants: { price: 0.7, quality: 0.7, features: 0.6 } },
  ],
  features: [
    { id: 'places', name: 'Fiches des lieux', work: { dev: 170, design: 70 }, value: { locals: 8, visitors: 8 }, core: true, blurb: 'Adresse, horaires, prix et ambiance de chaque lieu.' },
    { id: 'agenda', name: 'Agenda des sorties', work: { dev: 150, design: 30 }, value: { locals: 8, visitors: 7 }, core: true, blurb: 'Ce qui se passe ce soir, ce week-end, ce mois-ci.' },
    { id: 'reviews', name: 'Avis des internautes', work: { dev: 80, design: 20 }, value: { locals: 8, visitors: 8 }, requires: ['places'], blurb: 'Le chef a changé ? Les habitués le disent.' },
    { id: 'search', name: 'Recherche par quartier', work: { dev: 80, design: 10 }, value: { locals: 7, visitors: 6 }, requires: ['places'], blurb: 'Un italien pas cher près de la gare.' },
    { id: 'newsletter', name: 'Sorties du week-end par e-mail', work: { dev: 40, design: 20, sales: 20 }, value: { locals: 7, visitors: 3 }, requires: ['agenda'], blurb: 'Le jeudi, les bons plans du week-end.' },
    { id: 'more-cities', name: 'Nouvelles villes', work: { sales: 40, management: 40 }, value: { locals: 4, visitors: 8 }, requires: ['places'], blurb: 'Des correspondants dans d’autres villes.' },
    { id: 'venue-space', name: 'Espace établissements', work: { dev: 90, design: 20, sales: 30 }, value: { locals: 3, visitors: 3 }, requires: ['places'], blurb: 'Les patrons mettent à jour leur fiche et paient pour être mis en avant.' },
    { id: 'booking', name: 'Réservation de table', work: { dev: 120, sales: 40 }, value: { locals: 6, visitors: 7 }, requires: ['places'], fromYear: 2004, blurb: 'Réserver directement depuis la fiche.' },
    { id: 'map', name: 'Plan des lieux', work: { dev: 100, design: 30 }, value: { locals: 5, visitors: 8 }, requires: ['search'], fromYear: 2005.5, blurb: 'Tous les bars ouverts autour de soi.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Sortir Ce Soir', color: '#8E44AD', users: 40000, quality: 57, priceLevel: 0.5, marketing: 3000, cash: 300000, techId: 'php4' },
    { name: 'La Bonne Table', color: '#C0392B', users: 12000, quality: 60, priceLevel: 0.5, marketing: 1000, cash: 100000, techId: 'perl' },
    { name: 'Quartier Libre', color: '#16A085', users: 5000, quality: 55, priceLevel: 0.45, marketing: 800, cash: 80000, techId: 'php4', fromYear: 2001 },
  ],
};

// ——— jobs and training ———

export const jobBoard: ProductTypeDef = {
  id: 'job-board',
  category: 'jobs',
  name: 'Site d’emploi',
  blurb: 'Les entreprises publient leurs offres, les candidats déposent leur CV. Les recruteurs paient, les chercheurs d’emploi viennent gratuitement.',
  fromYear: 1998,
  reach: [[2000, 0.08], [2004, 0.16], [2010, 0.25], [2020, 0.28]],
  segments: [
    { id: 'candidates', name: 'Candidats', share: 0.85, wants: { price: 0.9, quality: 0.6, features: 0.5 } },
    { id: 'recruiters', name: 'Recruteurs', share: 0.15, wants: { price: 0.5, quality: 0.7, features: 0.8 } },
  ],
  features: [
    { id: 'offers', name: 'Offres d’emploi', work: { dev: 160, design: 40 }, value: { candidates: 8, recruiters: 8 }, core: true, blurb: 'Les entreprises publient leurs postes à pourvoir.' },
    { id: 'search', name: 'Recherche par métier et région', work: { dev: 140, design: 30 }, value: { candidates: 9, recruiters: 4 }, core: true, requires: ['offers'], blurb: 'Développeur à Lyon, comptable à Lille.' },
    { id: 'apply', name: 'Candidature en ligne', work: { dev: 70, design: 20 }, value: { candidates: 7, recruiters: 7 }, core: true, requires: ['offers'], blurb: 'Postuler en un clic avec sa lettre.' },
    { id: 'cv', name: 'CV en ligne', work: { dev: 110, design: 30 }, value: { candidates: 7, recruiters: 7 }, requires: ['apply'], blurb: 'Un CV à jour, prêt à envoyer.' },
    { id: 'alerts', name: 'Alertes par e-mail', work: { dev: 60 }, value: { candidates: 7, recruiters: 3 }, requires: ['search'], blurb: 'Les nouvelles offres qui correspondent, chaque matin.' },
    { id: 'cv-base', name: 'CVthèque pour recruteurs', work: { dev: 100, design: 20, sales: 30 }, value: { candidates: 1, recruiters: 10 }, requires: ['cv'], blurb: 'Les recruteurs paient pour chercher dans les CV.' },
    { id: 'advice', name: 'Conseils carrière', work: { design: 20, sales: 40 }, value: { candidates: 6, recruiters: 2 }, blurb: 'Réussir son entretien, négocier son salaire.' },
    { id: 'company-pages', name: 'Pages entreprises', work: { dev: 70, design: 40, sales: 20 }, value: { candidates: 4, recruiters: 7 }, requires: ['offers'], blurb: 'Donner envie de rejoindre l’entreprise.' },
    { id: 'salaries', name: 'Salaires par métier', work: { dev: 80, design: 20 }, value: { candidates: 7, recruiters: 5 }, requires: ['offers'], fromYear: 2004, blurb: 'Combien gagne un chef de projet à Nantes ?' },
  ],
  revenueModels: ['options', 'ads'],
  competitors: [
    { name: 'Embauche Direct', color: '#2563A8', users: 40000, quality: 58, priceLevel: 0.5, marketing: 5000, cash: 1200000, techId: 'java' },
    { name: 'Poste à Pourvoir', color: '#E07B39', users: 15000, quality: 55, priceLevel: 0.45, marketing: 2000, cash: 300000, techId: 'asp' },
    { name: 'Talentéo', color: '#4CAF7A', users: 5000, quality: 57, priceLevel: 0.5, marketing: 1500, cash: 200000, techId: 'php4', fromYear: 2001 },
  ],
};

export const tutoring: ProductTypeDef = {
  id: 'tutoring',
  category: 'jobs',
  name: 'Soutien scolaire en ligne',
  blurb: 'Des cours et des exercices corrigés pour les élèves du primaire au lycée. Les parents paient un abonnement si les notes remontent.',
  fromYear: 1999.5,
  reach: [[2000, 0.025], [2004, 0.035], [2010, 0.045], [2020, 0.05]],
  segments: [
    { id: 'pupils', name: 'Collégiens et lycéens', share: 0.6, wants: { price: 0.6, quality: 0.6, features: 0.7 } },
    { id: 'parents', name: 'Parents', share: 0.4, wants: { price: 0.6, quality: 0.8, features: 0.5 } },
  ],
  features: [
    { id: 'lessons', name: 'Fiches de cours', work: { dev: 110, design: 70 }, value: { pupils: 8, parents: 7 }, core: true, blurb: 'Le programme de chaque classe, expliqué simplement.' },
    { id: 'exercises', name: 'Exercices corrigés', work: { dev: 190, design: 40 }, value: { pupils: 9, parents: 8 }, core: true, requires: ['lessons'], blurb: 'S’entraîner et comprendre ses erreurs.' },
    { id: 'progress', name: 'Suivi des progrès', work: { dev: 90, design: 20 }, value: { pupils: 4, parents: 9 }, requires: ['exercises'], blurb: 'Ce qui est acquis, ce qui reste à revoir.' },
    { id: 'exams', name: 'Annales du bac et du brevet', work: { dev: 60, design: 20, sales: 20 }, value: { pupils: 9, parents: 7 }, requires: ['exercises'], blurb: 'Les sujets des années passées, corrigés.' },
    { id: 'teachers', name: 'Aide aux devoirs par des profs', work: { sales: 40, management: 40 }, value: { pupils: 8, parents: 9 }, requires: ['lessons'], blurb: 'Une question le soir, un professeur répond.' },
    { id: 'games', name: 'Exercices ludiques', work: { dev: 100, design: 60 }, value: { pupils: 8, parents: 4 }, requires: ['exercises'], blurb: 'Réviser ses tables comme on joue.' },
    { id: 'parents-space', name: 'Espace parents', work: { dev: 70, design: 20 }, value: { pupils: 1, parents: 9 }, requires: ['progress'], blurb: 'Les parents suivent le travail de leur enfant.' },
    { id: 'video', name: 'Cours en vidéo', work: { dev: 120, design: 40 }, value: { pupils: 8, parents: 6 }, requires: ['lessons'], fromYear: 2007, blurb: 'Un professeur explique au tableau.' },
  ],
  revenueModels: ['subscription', 'ads'],
  competitors: [
    { name: 'Bonne Note', color: '#3E7CC9', users: 15000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 300000, techId: 'php4' },
    { name: 'Cartable Malin', color: '#E9A23B', users: 6000, quality: 56, priceLevel: 0.5, marketing: 1500, cash: 200000, techId: 'asp' },
    { name: 'Mention Bien', color: '#2E9E6A', users: 3000, quality: 60, priceLevel: 0.55, marketing: 1000, cash: 150000, techId: 'php4', fromYear: 2001.5 },
  ],
};

// ——— health and well-being ———

export const healthInfo: ProductTypeDef = {
  id: 'health-info',
  category: 'health',
  name: 'Site santé et bien-être',
  blurb: 'Des articles de médecins, des forums et des conseils pour la santé, la forme et la famille. Une audience énorme que les annonceurs adorent.',
  fromYear: 1999.5,
  reach: [[2000, 0.12], [2004, 0.22], [2010, 0.3], [2020, 0.3]],
  segments: [
    { id: 'families', name: 'Familles', share: 0.6, wants: { price: 0.9, quality: 0.6, features: 0.4 } },
    { id: 'wellness', name: 'Passionnés de forme', share: 0.4, wants: { price: 0.7, quality: 0.6, features: 0.7 } },
  ],
  features: [
    { id: 'articles', name: 'Articles écrits par des médecins', work: { dev: 120, design: 60, sales: 30 }, value: { families: 8, wellness: 7 }, core: true, blurb: 'Des articles fiables, relus par des professionnels.' },
    { id: 'guide', name: 'Guide des maladies', work: { dev: 160, design: 40 }, value: { families: 8, wellness: 5 }, core: true, blurb: 'Symptômes, causes, traitements, de A à Z.' },
    { id: 'forum', name: 'Forums de discussion', work: { dev: 120, design: 20 }, value: { families: 7, wellness: 8 }, blurb: 'Futures mamans, sportifs, insomniaques : chacun son forum.' },
    { id: 'tools', name: 'Calculateurs de poids et de grossesse', work: { dev: 70, design: 30 }, value: { families: 8, wellness: 7 }, blurb: 'Les outils que tout le monde consulte.' },
    { id: 'newsletter', name: 'Lettres thématiques', work: { dev: 40, design: 20, sales: 20 }, value: { families: 6, wellness: 6 }, blurb: 'Grossesse semaine par semaine, minceur, sommeil.' },
    { id: 'experts', name: 'Questions aux experts', work: { sales: 30, management: 30 }, value: { families: 7, wellness: 5 }, requires: ['articles'], blurb: 'Un médecin répond aux questions des lecteurs.' },
    { id: 'diet', name: 'Programmes minceur', work: { dev: 90, design: 30 }, value: { families: 4, wellness: 9 }, requires: ['tools'], fromYear: 2002, blurb: 'Des menus et un suivi, semaine après semaine.' },
    { id: 'video', name: 'Vidéos de conseils', work: { dev: 100, design: 40 }, value: { families: 6, wellness: 7 }, requires: ['articles'], fromYear: 2006, blurb: 'Les bons gestes, en images.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Vitalité', color: '#27A27A', users: 30000, quality: 58, priceLevel: 0.5, marketing: 3000, cash: 500000, techId: 'php4' },
    { name: 'Le Carnet de Santé', color: '#3A6FC4', users: 12000, quality: 62, priceLevel: 0.5, marketing: 1500, cash: 300000, techId: 'java' },
    { name: 'Forme & Moi', color: '#E5739A', users: 5000, quality: 55, priceLevel: 0.45, marketing: 1000, cash: 150000, techId: 'php4', fromYear: 2000.5 },
  ],
};

// ——— games ———

export const onlineGames: ProductTypeDef = {
  id: 'online-games',
  category: 'games',
  name: 'Jeux en ligne gratuits',
  blurb: 'Des jeux de cartes, de lettres et de réflexion à jouer dans le navigateur, seul ou contre d’autres internautes. On vient pour une partie, on reste la soirée.',
  fromYear: 1999,
  reach: [[2000, 0.12], [2004, 0.2], [2008, 0.2], [2012, 0.12], [2020, 0.06]],
  segments: [
    { id: 'casual', name: 'Joueurs occasionnels', share: 0.75, wants: { price: 0.9, quality: 0.6, features: 0.4 } },
    { id: 'regulars', name: 'Habitués', share: 0.25, wants: { price: 0.6, quality: 0.7, features: 0.8 } },
  ],
  features: [
    { id: 'games', name: 'Premiers jeux : belote, mots croisés', work: { dev: 180, design: 70 }, value: { casual: 8, regulars: 7 }, core: true, blurb: 'Quelques classiques bien faits pour commencer.' },
    { id: 'lobby', name: 'Salons de jeu à plusieurs', work: { dev: 160, design: 30 }, value: { casual: 7, regulars: 9 }, core: true, requires: ['games'], blurb: 'Trouver trois partenaires pour une belote à toute heure.' },
    { id: 'rankings', name: 'Classements', work: { dev: 60, design: 20 }, value: { casual: 4, regulars: 8 }, requires: ['lobby'], blurb: 'Qui est le meilleur joueur de tarot de France ?' },
    { id: 'more-games', name: 'Nouveaux jeux', work: { dev: 120, design: 60 }, value: { casual: 8, regulars: 6 }, requires: ['games'], blurb: 'Échecs, dames, scrabble : de quoi revenir chaque soir.' },
    { id: 'chat', name: 'Discussion entre joueurs', work: { dev: 80, design: 10 }, value: { casual: 5, regulars: 7 }, requires: ['lobby'], blurb: 'On commente la partie, on se fait des amis.' },
    { id: 'tournaments', name: 'Tournois avec lots', work: { dev: 70, sales: 40, management: 20 }, value: { casual: 5, regulars: 9 }, requires: ['rankings'], blurb: 'Des lots offerts par les annonceurs.' },
    { id: 'club', name: 'Club des joueurs sans publicité', work: { dev: 60, sales: 20 }, value: { casual: 1, regulars: 8 }, requires: ['lobby'], blurb: 'Les habitués paient pour jouer tranquilles.' },
    { id: 'arcade', name: 'Jeux d’arcade animés', work: { dev: 120, design: 60 }, value: { casual: 9, regulars: 4 }, requires: ['games'], fromYear: 2001, blurb: 'Des petits jeux colorés qui se lancent en un clic.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Ludoweb', color: '#E5533D', users: 50000, quality: 57, priceLevel: 0.5, marketing: 3000, cash: 400000, techId: 'java' },
    { name: 'Le Tapis Vert', color: '#2E8B57', users: 20000, quality: 60, priceLevel: 0.5, marketing: 1000, cash: 150000, techId: 'java' },
    { name: 'Partie Gratuite', color: '#F0A030', users: 6000, quality: 54, priceLevel: 0.45, marketing: 800, cash: 80000, techId: 'php4', fromYear: 2001 },
  ],
};

export const browserGame: ProductTypeDef = {
  id: 'browser-game',
  category: 'games',
  name: 'Jeu de stratégie par navigateur',
  blurb: 'Bâtir un empire, une ferme ou une flotte spatiale en quelques clics par jour, contre des milliers d’autres joueurs. Gratuit, avec des options pour aller plus vite.',
  fromYear: 2002,
  reach: [[2002, 0.03], [2005, 0.08], [2009, 0.1], [2014, 0.05], [2020, 0.03]],
  segments: [
    { id: 'casual', name: 'Joueurs de la pause de midi', share: 0.7, wants: { price: 0.8, quality: 0.6, features: 0.6 } },
    { id: 'hardcore', name: 'Joueurs acharnés', share: 0.3, wants: { price: 0.4, quality: 0.7, features: 0.9 } },
  ],
  features: [
    { id: 'world', name: 'Univers de jeu', work: { dev: 200, design: 80 }, value: { casual: 8, hardcore: 8 }, core: true, blurb: 'Des ressources, des bâtiments, une carte à conquérir.' },
    { id: 'accounts', name: 'Comptes joueurs', work: { dev: 80, design: 20 }, value: { casual: 5, hardcore: 6 }, core: true, blurb: 'Chacun retrouve son empire où il l’a laissé.' },
    { id: 'battles', name: 'Combats entre joueurs', work: { dev: 140, design: 20 }, value: { casual: 6, hardcore: 9 }, core: true, requires: ['world'], blurb: 'Attaquer le voisin pendant qu’il dort.' },
    { id: 'alliances', name: 'Alliances', work: { dev: 90, design: 20 }, value: { casual: 5, hardcore: 9 }, requires: ['battles'], blurb: 'S’unir pour ne pas se faire écraser.' },
    { id: 'premium', name: 'Compte premium', work: { dev: 50, sales: 20 }, value: { casual: 3, hardcore: 8 }, requires: ['accounts'], blurb: 'Plus de confort pour ceux qui paient.' },
    { id: 'seasons', name: 'Événements saisonniers', work: { dev: 60, design: 40 }, value: { casual: 8, hardcore: 6 }, requires: ['world'], blurb: 'Halloween, Noël : des récompenses limitées.' },
    { id: 'anti-cheat', name: 'Lutte contre la triche', work: { dev: 90, management: 20 }, value: { casual: 5, hardcore: 8 }, requires: ['battles'], blurb: 'Chasser les comptes multiples et les robots.' },
    { id: 'new-worlds', name: 'Nouveaux mondes', work: { dev: 60, management: 20 }, value: { casual: 6, hardcore: 7 }, requires: ['world'], blurb: 'Un monde tout neuf où chacun repart de zéro.' },
    { id: 'mobile', name: 'Version pour smartphone', work: { dev: 160, design: 60 }, value: { casual: 8, hardcore: 6 }, requires: ['world'], fromYear: 2010, blurb: 'Lancer une attaque depuis le métro.' },
  ],
  revenueModels: ['options', 'subscription', 'ads'],
  competitors: [
    { name: 'Empires d’Antan', color: '#9C5B2E', users: 8000, quality: 58, priceLevel: 0.5, marketing: 1000, cash: 200000, techId: 'php4', fromYear: 2002.3 },
    { name: 'Galaxie 3000', color: '#3B4BA8', users: 5000, quality: 56, priceLevel: 0.5, marketing: 800, cash: 120000, techId: 'php4', fromYear: 2003 },
    { name: 'Royaumes', color: '#B8860B', users: 4000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 1500000, techId: 'php5', fromYear: 2006 },
  ],
};

// ——— mobile ———

export const ringtones: ProductTypeDef = {
  id: 'ringtones',
  category: 'mobile',
  name: 'Sonneries et logos pour mobiles',
  blurb: 'Des sonneries et des logos pour personnaliser son téléphone portable, payés par SMS ou appel surtaxé. Les ados en raffolent, la publicité passe à la télé.',
  fromYear: 1999.8,
  toYear: 2011,
  reach: [[2000, 0.05], [2002, 0.1], [2005, 0.14], [2008, 0.08], [2011, 0.02], [2014, 0.005]],
  segments: [
    { id: 'teens', name: 'Adolescents', share: 0.65, wants: { price: 0.8, quality: 0.5, features: 0.6 } },
    { id: 'adults', name: 'Adultes', share: 0.35, wants: { price: 0.6, quality: 0.6, features: 0.5 } },
  ],
  features: [
    { id: 'catalog', name: 'Catalogue de sonneries', work: { dev: 150, design: 60 }, value: { teens: 9, adults: 8 }, core: true, blurb: 'Les tubes du moment et les génériques de séries.' },
    { id: 'sms-billing', name: 'Paiement par SMS surtaxé', work: { dev: 140, sales: 40 }, value: { teens: 7, adults: 7 }, core: true, requires: ['catalog'], blurb: 'Un SMS au 8 12 34 et la sonnerie arrive.' },
    { id: 'compat', name: 'Compatibilité des téléphones', work: { dev: 90 }, value: { teens: 6, adults: 7 }, core: true, requires: ['catalog'], blurb: 'Chaque modèle a son format : il faut tous les connaître.' },
    { id: 'logos', name: 'Logos et fonds d’écran', work: { dev: 60, design: 60 }, value: { teens: 8, adults: 6 }, requires: ['catalog'], blurb: 'Un dauphin ou le logo de son club sur l’écran.' },
    { id: 'top', name: 'Top des ventes', work: { dev: 40, design: 20 }, value: { teens: 8, adults: 4 }, requires: ['catalog'], blurb: 'Ce que tout le monde télécharge cette semaine.' },
    { id: 'wap', name: 'Site WAP', work: { dev: 120, design: 20 }, value: { teens: 6, adults: 6 }, requires: ['catalog'], blurb: 'Acheter directement depuis le téléphone.' },
    { id: 'tv-ads', name: 'Publicité à la télévision', work: { sales: 80, management: 20 }, value: { teens: 7, adults: 4 }, blurb: 'Des spots tard le soir sur les chaînes musicales.' },
    { id: 'polyphonic', name: 'Sonneries polyphoniques', work: { dev: 90, design: 30 }, value: { teens: 9, adults: 7 }, requires: ['catalog'], fromYear: 2002, blurb: 'Plusieurs instruments à la fois : enfin de la vraie musique.' },
    { id: 'mobile-games', name: 'Jeux pour téléphone', work: { dev: 160, design: 60 }, value: { teens: 7, adults: 5 }, requires: ['sms-billing'], fromYear: 2002.5, blurb: 'Des petits jeux à télécharger sur les nouveaux téléphones couleur.' },
    { id: 'real-tones', name: 'Vrais morceaux en sonnerie', work: { dev: 100, sales: 40 }, value: { teens: 9, adults: 7 }, requires: ['polyphonic'], fromYear: 2004, blurb: 'Le vrai morceau, chanté, comme à la radio.' },
  ],
  revenueModels: ['premium-sms', 'ads'],
  competitors: [
    { name: 'Ringo', color: '#E04E8A', users: 20000, quality: 55, priceLevel: 0.5, marketing: 5000, cash: 400000, techId: 'php4' },
    { name: 'Bip Bip Mobile', color: '#F5A623', users: 8000, quality: 57, priceLevel: 0.5, marketing: 2000, cash: 150000, techId: 'java' },
    { name: 'Tonalité', color: '#4A4AD9', users: 10000, quality: 58, priceLevel: 0.5, marketing: 12000, cash: 1500000, techId: 'java', fromYear: 2002 },
  ],
};

export const EARLY_MORE_TYPES: ProductTypeDef[] = [
  nicheShop,
  flashSales,
  auctions,
  realEstate,
  webzine,
  encyclopedia,
  dating,
  maps,
  webmail,
  hosting,
  ecards,
  photo,
  intranet,
  emailing,
  onlineBroker,
  payment,
  travelAgency,
  ticketing,
  cityGuide,
  jobBoard,
  tutoring,
  healthInfo,
  onlineGames,
  browserGame,
  ringtones,
];
