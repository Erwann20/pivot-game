// More product types that open later (2003 onwards): content and communities of the Web 2.0, the smartphone and the
// sharing economy, SaaS, fintech, health, then the AI wave. Teams are bigger by then: the `core` of these types may
// cost more than the first ones. Same balance rule as products-early-more.ts (reach × revenue per user).
import type { ProductTypeDef } from '../core/types';

// ——— media ———

export const music: ProductTypeDef = {
  id: 'music',
  category: 'media',
  name: 'Musique en ligne',
  blurb: 'Acheter des morceaux à l’unité, puis écouter en illimité. Les maisons de disques se méfient et le piratage fait rage.',
  fromYear: 2003.4,
  reach: [[2003.4, 0.03], [2006, 0.1], [2010, 0.25], [2015, 0.4], [2020, 0.5]],
  segments: [
    { id: 'casual', name: 'Auditeurs occasionnels', share: 0.65, wants: { price: 0.9, quality: 0.6, features: 0.4 } },
    { id: 'fans', name: 'Mélomanes', share: 0.35, wants: { price: 0.5, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'catalog', name: 'Catalogue de titres', work: { dev: 150, design: 50, sales: 60 }, value: { casual: 8, fans: 8 }, core: true, blurb: 'Des centaines de milliers de morceaux, négociés label par label.' },
    { id: 'player', name: 'Lecteur et achats', work: { dev: 170, design: 40 }, value: { casual: 8, fans: 7 }, core: true, requires: ['catalog'], blurb: 'Écouter un extrait, acheter le titre, le garder.' },
    { id: 'playlists', name: 'Listes de lecture', work: { dev: 80, design: 20 }, value: { casual: 6, fans: 8 }, requires: ['player'], blurb: 'Ses morceaux préférés pour courir ou pour dîner.' },
    { id: 'recommendations', name: 'Recommandations', work: { dev: 150, design: 20 }, value: { casual: 7, fans: 7 }, requires: ['player'], blurb: 'Si tu aimes ce groupe, écoute celui-là.' },
    { id: 'labels', name: 'Accords avec les maisons de disques', work: { sales: 80, management: 30 }, value: { casual: 5, fans: 9 }, requires: ['catalog'], blurb: 'Les grands artistes, enfin disponibles.' },
    { id: 'streaming', name: 'Écoute en illimité', work: { dev: 180, design: 30, sales: 40 }, value: { casual: 9, fans: 9 }, requires: ['player'], fromYear: 2007, blurb: 'Tout le catalogue pour un abonnement mensuel.' },
    { id: 'social', name: 'Partage avec ses amis', work: { dev: 70, design: 20 }, value: { casual: 7, fans: 5 }, requires: ['playlists'], fromYear: 2008, blurb: 'Voir ce qu’écoutent ses amis.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 180, design: 60 }, value: { casual: 9, fans: 7 }, requires: ['player'], fromYear: 2009, blurb: 'Sa musique partout, sans câble ni baladeur.' },
    { id: 'offline', name: 'Écoute hors connexion', work: { dev: 100 }, value: { casual: 4, fans: 8 }, requires: ['mobile'], fromYear: 2010, blurb: 'Dans l’avion et dans le métro aussi.' },
  ],
  revenueModels: ['license', 'subscription', 'ads'],
  competitors: [
    { name: 'Mélodia', color: '#D94A8C', users: 30000, quality: 58, priceLevel: 0.5, marketing: 6000, cash: 2000000, techId: 'java', fromYear: 2003.5 },
    { name: 'Disquaire.net', color: '#4B6CB7', users: 10000, quality: 55, priceLevel: 0.5, marketing: 2000, cash: 400000, techId: 'php4', fromYear: 2004 },
    { name: 'Onde', color: '#1DB97A', users: 8000, quality: 64, priceLevel: 0.45, marketing: 10000, cash: 8000000, techId: 'python', fromYear: 2007.5 },
  ],
};

export const podcast: ProductTypeDef = {
  id: 'podcast',
  category: 'media',
  name: 'Podcasts',
  blurb: 'Des émissions audio à écouter quand on veut, sur son baladeur puis sur son téléphone. Les auditeurs sont fidèles, les annonceurs arrivent lentement.',
  fromYear: 2005.5,
  reach: [[2005.5, 0.02], [2008, 0.05], [2014, 0.08], [2018, 0.14], [2022, 0.2], [2026, 0.22]],
  segments: [
    { id: 'listeners', name: 'Auditeurs', share: 0.85, wants: { price: 0.8, quality: 0.7, features: 0.5 } },
    { id: 'creators', name: 'Créateurs d’émissions', share: 0.15, wants: { price: 0.6, quality: 0.6, features: 0.9 } },
  ],
  features: [
    { id: 'directory', name: 'Annuaire d’émissions', work: { dev: 120, design: 50 }, value: { listeners: 8, creators: 6 }, core: true, blurb: 'Toutes les émissions, classées par thème.' },
    { id: 'player', name: 'Écoute et abonnements', work: { dev: 150, design: 40 }, value: { listeners: 9, creators: 7 }, core: true, requires: ['directory'], blurb: 'S’abonner à une émission, recevoir chaque épisode.' },
    { id: 'hosting', name: 'Hébergement pour créateurs', work: { dev: 130, design: 20 }, value: { listeners: 3, creators: 10 }, requires: ['directory'], blurb: 'Publier son émission sans serveur à soi.' },
    { id: 'stats', name: 'Statistiques d’écoute', work: { dev: 80, design: 20 }, value: { listeners: 1, creators: 8 }, requires: ['hosting'], blurb: 'Combien d’écoutes, jusqu’à quelle minute.' },
    { id: 'recommendations', name: 'Suggestions d’émissions', work: { dev: 130, design: 20 }, value: { listeners: 7, creators: 5 }, requires: ['player'], blurb: 'Une émission en appelle une autre.' },
    { id: 'originals', name: 'Émissions maison', work: { design: 20, sales: 60, management: 40 }, value: { listeners: 7, creators: 3 }, requires: ['player'], blurb: 'Des séries audio qu’on ne trouve que chez toi.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { listeners: 9, creators: 5 }, requires: ['player'], fromYear: 2009, blurb: 'Écouter dans les transports, sans rien synchroniser.' },
    { id: 'ad-insertion', name: 'Publicités insérées', work: { dev: 90, sales: 40 }, value: { listeners: 1, creators: 8 }, requires: ['hosting'], fromYear: 2015, blurb: 'Les créateurs sont payés, les annonceurs ciblent.' },
    { id: 'transcripts', name: 'Transcriptions automatiques', work: { dev: 100 }, value: { listeners: 5, creators: 6 }, requires: ['player'], fromYear: 2020, blurb: 'Lire ou chercher dans un épisode.' },
  ],
  revenueModels: ['ads', 'subscription'],
  competitors: [
    { name: 'Ondes Libres', color: '#7C4DBA', users: 5000, quality: 56, priceLevel: 0.45, marketing: 800, cash: 150000, techId: 'php5', fromYear: 2005.7 },
    { name: 'Micro Ouvert', color: '#E2703A', users: 3000, quality: 58, priceLevel: 0.5, marketing: 600, cash: 100000, techId: 'rails', fromYear: 2006.5 },
    { name: 'Casque', color: '#1F9E89', users: 10000, quality: 63, priceLevel: 0.5, marketing: 8000, cash: 5000000, techId: 'js-modern', fromYear: 2016 },
  ],
};

// ——— communities ———

export const proNetwork: ProductTypeDef = {
  id: 'pro-network',
  category: 'community',
  name: 'Réseau professionnel',
  blurb: 'Un profil professionnel, ses contacts, ses anciens collègues. Les recruteurs paient pour accéder aux talents.',
  fromYear: 2004.3,
  reach: [[2004.3, 0.02], [2007, 0.06], [2012, 0.15], [2020, 0.22]],
  segments: [
    { id: 'workers', name: 'Salariés', share: 0.6, wants: { price: 0.8, quality: 0.6, features: 0.5 } },
    { id: 'seekers', name: 'En recherche d’emploi', share: 0.25, wants: { price: 0.8, quality: 0.6, features: 0.7 } },
    { id: 'recruiters', name: 'Recruteurs', share: 0.15, wants: { price: 0.3, quality: 0.7, features: 0.9 } },
  ],
  features: [
    { id: 'profiles', name: 'Profil professionnel', work: { dev: 130, design: 50 }, value: { workers: 8, seekers: 9, recruiters: 6 }, core: true, blurb: 'Son parcours, ses compétences, sa photo sérieuse.' },
    { id: 'contacts', name: 'Contacts et recommandations', work: { dev: 140, design: 20 }, value: { workers: 8, seekers: 7, recruiters: 7 }, core: true, requires: ['profiles'], blurb: 'Retrouver ses anciens collègues, se recommander.' },
    { id: 'search', name: 'Recherche de profils', work: { dev: 100, design: 20 }, value: { workers: 3, seekers: 4, recruiters: 9 }, requires: ['profiles'], blurb: 'Un chef de projet qui parle allemand, à Strasbourg.' },
    { id: 'jobs', name: 'Offres d’emploi', work: { dev: 90, design: 20, sales: 30 }, value: { workers: 4, seekers: 9, recruiters: 7 }, requires: ['profiles'], blurb: 'Postuler avec son profil, sans CV.' },
    { id: 'groups', name: 'Groupes professionnels', work: { dev: 90, design: 20 }, value: { workers: 6, seekers: 5, recruiters: 4 }, requires: ['profiles'], blurb: 'Les anciens d’une école, les métiers du marketing.' },
    { id: 'messaging', name: 'Messagerie', work: { dev: 80, design: 10 }, value: { workers: 6, seekers: 6, recruiters: 8 }, requires: ['contacts'], blurb: 'Écrire à un contact, ou au contact d’un contact.' },
    { id: 'recruiter-licence', name: 'Licence recruteur', work: { dev: 80, sales: 40 }, value: { workers: 0, seekers: 2, recruiters: 10 }, requires: ['search'], blurb: 'Les recruteurs paient cher pour contacter tout le monde.' },
    { id: 'feed', name: 'Fil d’actualité professionnel', work: { dev: 160, design: 30 }, value: { workers: 7, seekers: 5, recruiters: 6 }, requires: ['contacts'], fromYear: 2008, blurb: 'Les nouvelles de son réseau et de son secteur.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { workers: 7, seekers: 7, recruiters: 5 }, requires: ['contacts'], fromYear: 2010, blurb: 'Accepter une invitation entre deux réunions.' },
  ],
  revenueModels: ['subscription', 'options', 'ads'],
  competitors: [
    { name: 'Carnet Pro', color: '#2F6DB5', users: 15000, quality: 57, priceLevel: 0.5, marketing: 3000, cash: 800000, techId: 'php4', fromYear: 2004.5 },
    { name: 'Réseau Cadres', color: '#B03A48', users: 8000, quality: 60, priceLevel: 0.55, marketing: 4000, cash: 2000000, techId: 'java', fromYear: 2005 },
    { name: 'Lien Pro', color: '#0E7C86', users: 5000, quality: 62, priceLevel: 0.5, marketing: 5000, cash: 5000000, techId: 'rails', fromYear: 2007 },
  ],
};

// ——— online tools and services ———

export const siteBuilder: ProductTypeDef = {
  id: 'site-builder',
  category: 'web-services',
  name: 'Créateur de sites',
  blurb: 'Créer son site sans savoir coder, en glissant des blocs. Les artisans, les associations et les futurs mariés adorent.',
  fromYear: 2006.5,
  reach: [[2006.5, 0.01], [2010, 0.03], [2015, 0.05], [2020, 0.06]],
  segments: [
    { id: 'individuals', name: 'Particuliers et associations', share: 0.55, wants: { price: 0.9, quality: 0.6, features: 0.5 } },
    { id: 'smb', name: 'Artisans et commerçants', share: 0.45, wants: { price: 0.6, quality: 0.7, features: 0.7 } },
  ],
  features: [
    { id: 'editor', name: 'Éditeur par glisser-déposer', work: { dev: 220, design: 70 }, value: { individuals: 9, smb: 8 }, core: true, blurb: 'Poser un titre, une photo, un texte : c’est en ligne.' },
    { id: 'templates', name: 'Modèles de sites', work: { dev: 40, design: 90 }, value: { individuals: 8, smb: 8 }, core: true, blurb: 'Un beau site dès la première minute.' },
    { id: 'hosting', name: 'Hébergement inclus', work: { dev: 70 }, value: { individuals: 6, smb: 6 }, core: true, requires: ['editor'], blurb: 'Rien à installer, rien à configurer.' },
    { id: 'domains', name: 'Nom de domaine', work: { dev: 40, sales: 20 }, value: { individuals: 4, smb: 8 }, requires: ['hosting'], blurb: 'boulangerie-martin.fr, en un clic.' },
    { id: 'stats', name: 'Statistiques', work: { dev: 60, design: 20 }, value: { individuals: 5, smb: 6 }, requires: ['hosting'], blurb: 'Combien de visiteurs cette semaine ?' },
    { id: 'seo', name: 'Référencement', work: { dev: 70, sales: 20 }, value: { individuals: 3, smb: 8 }, requires: ['hosting'], blurb: 'Apparaître quand on cherche « plombier Rennes ».' },
    { id: 'shop', name: 'Petite boutique en ligne', work: { dev: 150, design: 30 }, value: { individuals: 2, smb: 9 }, requires: ['editor'], blurb: 'Vendre quelques produits sans prestataire.' },
    { id: 'mobile-sites', name: 'Sites adaptés au mobile', work: { dev: 110, design: 50 }, value: { individuals: 6, smb: 8 }, requires: ['editor'], fromYear: 2011, blurb: 'Un site lisible sur tous les téléphones.' },
    { id: 'booking', name: 'Prise de rendez-vous', work: { dev: 90, design: 20 }, value: { individuals: 2, smb: 8 }, requires: ['editor'], fromYear: 2012, blurb: 'Les clients du coiffeur réservent en ligne.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Clic & Site', color: '#E86B3C', users: 3000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 500000, techId: 'php5', fromYear: 2007 },
    { name: 'Mon Site Facile', color: '#3A9AD9', users: 2000, quality: 56, priceLevel: 0.45, marketing: 1500, cash: 300000, techId: 'rails', fromYear: 2008 },
    { name: 'Bâtisseur', color: '#2D3A8C', users: 5000, quality: 64, priceLevel: 0.5, marketing: 8000, cash: 6000000, techId: 'js-modern', fromYear: 2014 },
  ],
};

export const cloudStorage: ProductTypeDef = {
  id: 'cloud-storage',
  category: 'web-services',
  name: 'Stockage en ligne',
  blurb: 'Ses fichiers synchronisés sur tous ses appareils et sauvegardés en lieu sûr. Gratuit jusqu’à quelques gigaoctets, payant au-delà.',
  fromYear: 2007.5,
  reach: [[2007.5, 0.01], [2010, 0.06], [2014, 0.18], [2020, 0.25]],
  segments: [
    { id: 'consumers', name: 'Particuliers', share: 0.7, wants: { price: 0.9, quality: 0.7, features: 0.4 } },
    { id: 'pros', name: 'Professionnels', share: 0.3, wants: { price: 0.5, quality: 0.9, features: 0.8 } },
  ],
  features: [
    { id: 'sync', name: 'Synchronisation des fichiers', work: { dev: 260, design: 30 }, value: { consumers: 9, pros: 8 }, core: true, blurb: 'Un dossier qui est le même sur tous ses ordinateurs.' },
    { id: 'web', name: 'Accès depuis le navigateur', work: { dev: 100, design: 50 }, value: { consumers: 6, pros: 6 }, core: true, blurb: 'Retrouver un fichier depuis n’importe quel poste.' },
    { id: 'sharing', name: 'Partage de liens', work: { dev: 70, design: 20 }, value: { consumers: 8, pros: 7 }, requires: ['sync'], blurb: 'Envoyer un lien plutôt qu’une pièce jointe trop lourde.' },
    { id: 'versions', name: 'Historique des versions', work: { dev: 90 }, value: { consumers: 3, pros: 8 }, requires: ['sync'], blurb: 'Retrouver le fichier d’avant la bêtise.' },
    { id: 'teams', name: 'Espaces d’équipe', work: { dev: 120, design: 20, sales: 20 }, value: { consumers: 1, pros: 9 }, requires: ['sharing'], blurb: 'Les dossiers d’une équipe, avec des droits.' },
    { id: 'encryption', name: 'Chiffrement de bout en bout', work: { dev: 130 }, value: { consumers: 4, pros: 8 }, requires: ['sync'], blurb: 'Même toi, tu ne peux pas lire les fichiers de tes clients.' },
    { id: 'mobile', name: 'Applications mobiles', work: { dev: 170, design: 50 }, value: { consumers: 8, pros: 7 }, requires: ['sync'], fromYear: 2009, blurb: 'Ses documents dans la poche.' },
    { id: 'photos', name: 'Sauvegarde des photos du téléphone', work: { dev: 120, design: 30 }, value: { consumers: 9, pros: 4 }, requires: ['sync'], fromYear: 2010, blurb: 'Chaque photo prise est mise à l’abri.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Coffre', color: '#2F80ED', users: 10000, quality: 60, priceLevel: 0.5, marketing: 4000, cash: 3000000, techId: 'python', fromYear: 2008 },
    { name: 'Nuage Perso', color: '#56A3A6', users: 5000, quality: 57, priceLevel: 0.45, marketing: 2000, cash: 800000, techId: 'php5', fromYear: 2009 },
    { name: 'Archipel', color: '#E0703C', users: 4000, quality: 63, priceLevel: 0.5, marketing: 3000, cash: 2000000, techId: 'go', fromYear: 2013 },
  ],
};

// ——— commerce ———

export const foodDelivery: ProductTypeDef = {
  id: 'food-delivery',
  category: 'commerce',
  name: 'Livraison de repas',
  blurb: 'Commander le dîner auprès des restaurants du quartier et se faire livrer. Une commission par commande, des marges minces, des coursiers à trouver.',
  fromYear: 2010.5,
  reach: [[2010.5, 0.02], [2014, 0.05], [2018, 0.12], [2021, 0.18], [2026, 0.18]],
  segments: [
    { id: 'urbanites', name: 'Citadins pressés', share: 0.75, wants: { price: 0.7, quality: 0.7, features: 0.5 } },
    { id: 'restaurants', name: 'Restaurants', share: 0.25, wants: { price: 0.7, quality: 0.6, features: 0.7 } },
  ],
  features: [
    { id: 'menus', name: 'Cartes des restaurants', work: { dev: 140, design: 60 }, value: { urbanites: 8, restaurants: 7 }, core: true, blurb: 'Les plats et les prix de chaque restaurant partenaire.' },
    { id: 'ordering', name: 'Commande et paiement', work: { dev: 170, design: 30 }, value: { urbanites: 9, restaurants: 8 }, core: true, requires: ['menus'], blurb: 'Commander en trois clics, payer en ligne.' },
    { id: 'tracking', name: 'Suivi de la livraison', work: { dev: 110, design: 20 }, value: { urbanites: 8, restaurants: 5 }, requires: ['ordering'], blurb: 'Le livreur est à deux rues de chez toi.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { urbanites: 9, restaurants: 6 }, requires: ['ordering'], blurb: 'Commander depuis le canapé.' },
    { id: 'restaurant-tablet', name: 'Tablette pour les restaurants', work: { dev: 100, design: 20 }, value: { urbanites: 2, restaurants: 9 }, requires: ['ordering'], blurb: 'Les commandes arrivent en cuisine sans téléphone.' },
    { id: 'ratings', name: 'Notes et avis', work: { dev: 60, design: 20 }, value: { urbanites: 7, restaurants: 5 }, requires: ['ordering'], blurb: 'Le meilleur burger du quartier, selon les clients.' },
    { id: 'couriers', name: 'Flotte de coursiers', work: { dev: 120, sales: 30, management: 60 }, value: { urbanites: 9, restaurants: 9 }, requires: ['ordering'], fromYear: 2014, blurb: 'Tes propres livreurs : tous les restaurants deviennent livrables.' },
    { id: 'free-delivery', name: 'Livraison gratuite par abonnement', work: { dev: 60, sales: 20 }, value: { urbanites: 6, restaurants: 4 }, requires: ['ordering'], fromYear: 2018, blurb: 'Les habitués paient au mois et ne comptent plus.' },
    { id: 'groceries', name: 'Courses livrées en vingt minutes', work: { dev: 120, sales: 40, management: 40 }, value: { urbanites: 7, restaurants: 3 }, requires: ['couriers'], fromYear: 2020.5, blurb: 'Du lait et des pâtes, livrés plus vite qu’on ne descend.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Allô Dîner', color: '#E4572E', users: 6000, quality: 56, priceLevel: 0.5, marketing: 2000, cash: 400000, techId: 'php5', fromYear: 2010.6 },
    { name: 'Vite Servi', color: '#29A36A', users: 4000, quality: 60, priceLevel: 0.5, marketing: 4000, cash: 2000000, techId: 'rails', fromYear: 2013 },
    { name: 'Coursier Vert', color: '#00A6A6', users: 10000, quality: 63, priceLevel: 0.45, marketing: 20000, cash: 30000000, techId: 'go', fromYear: 2015.5 },
  ],
};

// ——— classifieds and marketplaces ———

export const rental: ProductTypeDef = {
  id: 'rental',
  category: 'marketplaces',
  name: 'Location entre particuliers',
  blurb: 'Louer sa voiture, sa perceuse ou sa tente à ses voisins quand on ne s’en sert pas. Une commission sur chaque location, si la confiance s’installe.',
  fromYear: 2010.5,
  reach: [[2010.5, 0.01], [2014, 0.04], [2018, 0.06], [2022, 0.07]],
  segments: [
    { id: 'renters', name: 'Locataires', share: 0.7, wants: { price: 0.8, quality: 0.7, features: 0.5 } },
    { id: 'owners', name: 'Propriétaires', share: 0.3, wants: { price: 0.6, quality: 0.7, features: 0.7 } },
  ],
  features: [
    { id: 'listings', name: 'Annonces d’objets à louer', work: { dev: 140, design: 50 }, value: { renters: 7, owners: 8 }, core: true, blurb: 'Une perceuse, un barnum, un camping-car : tout se loue.' },
    { id: 'booking', name: 'Réservation et paiement', work: { dev: 170, design: 20, sales: 20 }, value: { renters: 8, owners: 8 }, core: true, requires: ['listings'], blurb: 'Réserver des dates, payer, recevoir une caution.' },
    { id: 'insurance', name: 'Assurance incluse', work: { sales: 60, management: 30 }, value: { renters: 8, owners: 9 }, requires: ['booking'], blurb: 'Une casse ? L’assurance de la plateforme paie.' },
    { id: 'reviews', name: 'Avis croisés', work: { dev: 70, design: 20 }, value: { renters: 8, owners: 7 }, requires: ['booking'], blurb: 'Chacun note l’autre après la location.' },
    { id: 'cars', name: 'Voitures entre particuliers', work: { dev: 120, sales: 40 }, value: { renters: 8, owners: 8 }, requires: ['booking'], blurb: 'La voiture du voisin, moins chère qu’une agence.' },
    { id: 'map', name: 'Recherche autour de moi', work: { dev: 90, design: 20 }, value: { renters: 7, owners: 4 }, requires: ['listings'], blurb: 'Ce qui se loue à moins d’un kilomètre.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { renters: 8, owners: 7 }, requires: ['booking'], blurb: 'Photographier l’objet, il est en ligne.' },
    { id: 'keyless', name: 'Ouverture sans clé', work: { dev: 140, sales: 30 }, value: { renters: 7, owners: 8 }, requires: ['cars'], fromYear: 2015, blurb: 'La voiture s’ouvre avec le téléphone, sans rendez-vous.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Prête-Moi', color: '#F2994A', users: 3000, quality: 56, priceLevel: 0.45, marketing: 1000, cash: 300000, techId: 'rails', fromYear: 2010.6 },
    { name: 'Voiture Voisine', color: '#2D9CDB', users: 4000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 1500000, techId: 'php5', fromYear: 2012 },
    { name: 'Tout se Loue', color: '#6FCF97', users: 2000, quality: 57, priceLevel: 0.5, marketing: 1500, cash: 600000, techId: 'node', fromYear: 2014 },
  ],
};

// ——— travel and leisure ———

export const restaurantBooking: ProductTypeDef = {
  id: 'restaurant-booking',
  category: 'travel',
  name: 'Réservation de restaurants',
  blurb: 'Réserver une table en ligne, avec des réductions aux heures creuses. Les restaurateurs paient pour chaque couvert envoyé.',
  fromYear: 2007,
  reach: [[2007, 0.02], [2010, 0.05], [2015, 0.1], [2020, 0.12]],
  segments: [
    { id: 'diners', name: 'Gourmands', share: 0.85, wants: { price: 0.7, quality: 0.7, features: 0.5 } },
    { id: 'restaurants', name: 'Restaurateurs', share: 0.15, wants: { price: 0.6, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'listings', name: 'Fiches des restaurants', work: { dev: 140, design: 60 }, value: { diners: 8, restaurants: 7 }, core: true, blurb: 'Carte, photos, prix moyen et horaires.' },
    { id: 'booking', name: 'Réservation en ligne', work: { dev: 160, design: 20, sales: 30 }, value: { diners: 9, restaurants: 8 }, core: true, requires: ['listings'], blurb: 'Une table pour quatre, samedi 20 h, confirmée.' },
    { id: 'discounts', name: 'Réductions aux heures creuses', work: { dev: 60, sales: 30 }, value: { diners: 8, restaurants: 7 }, requires: ['booking'], blurb: '−30 % le mardi midi : la salle se remplit.' },
    { id: 'reviews', name: 'Avis vérifiés', work: { dev: 80, design: 20 }, value: { diners: 8, restaurants: 6 }, requires: ['booking'], blurb: 'Seuls ceux qui ont mangé peuvent noter.' },
    { id: 'restaurant-tool', name: 'Cahier de réservations pour restaurateurs', work: { dev: 150, design: 40 }, value: { diners: 2, restaurants: 10 }, requires: ['booking'], blurb: 'Le cahier papier remplacé par une tablette.' },
    { id: 'loyalty', name: 'Points de fidélité', work: { dev: 70, design: 20 }, value: { diners: 6, restaurants: 4 }, requires: ['booking'], blurb: 'Dix réservations, un repas offert.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { diners: 8, restaurants: 5 }, requires: ['booking'], fromYear: 2009, blurb: 'Trouver une table en sortant du cinéma.' },
    { id: 'nearby', name: 'Restaurants autour de moi', work: { dev: 90, design: 20 }, value: { diners: 7, restaurants: 4 }, requires: ['listings'], fromYear: 2009, blurb: 'Les tables libres ce soir, à cinq minutes.' },
  ],
  revenueModels: ['commission', 'subscription'],
  competitors: [
    { name: 'Table Libre', color: '#2E7D32', users: 5000, quality: 57, priceLevel: 0.5, marketing: 2000, cash: 600000, techId: 'php5', fromYear: 2007.3 },
    { name: 'Couverts', color: '#C62828', users: 3000, quality: 60, priceLevel: 0.5, marketing: 2500, cash: 1500000, techId: 'rails', fromYear: 2008.5 },
    { name: 'L’Addition', color: '#6A4C93', users: 2000, quality: 55, priceLevel: 0.45, marketing: 1000, cash: 300000, techId: 'php5', fromYear: 2011 },
  ],
};

export const rideHailing: ProductTypeDef = {
  id: 'ride-hailing',
  category: 'travel',
  name: 'Voitures avec chauffeur',
  blurb: 'Commander une voiture avec chauffeur depuis son téléphone et suivre son arrivée sur une carte. Les taxis protestent, les citadins adorent.',
  fromYear: 2011.9,
  reach: [[2011.9, 0.01], [2014, 0.04], [2018, 0.12], [2022, 0.15]],
  segments: [
    { id: 'riders', name: 'Passagers', share: 0.85, wants: { price: 0.8, quality: 0.7, features: 0.4 } },
    { id: 'drivers', name: 'Chauffeurs', share: 0.15, wants: { price: 0.8, quality: 0.5, features: 0.6 } },
  ],
  features: [
    { id: 'booking', name: 'Commande d’une course', work: { dev: 180, design: 60 }, value: { riders: 9, drivers: 7 }, core: true, blurb: 'Un bouton, une voiture arrive.' },
    { id: 'tracking', name: 'Suivi sur la carte', work: { dev: 150, design: 30 }, value: { riders: 8, drivers: 6 }, core: true, requires: ['booking'], blurb: 'Voir la voiture approcher, minute par minute.' },
    { id: 'payment', name: 'Paiement automatique', work: { dev: 100, sales: 20 }, value: { riders: 8, drivers: 6 }, requires: ['booking'], blurb: 'On descend sans sortir son portefeuille.' },
    { id: 'drivers-app', name: 'Application chauffeur', work: { dev: 150, design: 30 }, value: { riders: 3, drivers: 10 }, requires: ['booking'], blurb: 'Les chauffeurs acceptent les courses et suivent leurs gains.' },
    { id: 'ratings', name: 'Notes croisées', work: { dev: 60, design: 20 }, value: { riders: 7, drivers: 6 }, requires: ['booking'], blurb: 'Passagers et chauffeurs se notent.' },
    { id: 'business', name: 'Comptes entreprises', work: { dev: 90, sales: 40 }, value: { riders: 5, drivers: 5 }, requires: ['payment'], blurb: 'Les déplacements des salariés, une facture par mois.' },
    { id: 'surge', name: 'Prix selon la demande', work: { dev: 110 }, value: { riders: 4, drivers: 7 }, requires: ['payment'], fromYear: 2013, blurb: 'Plus cher le samedi soir, mais toujours une voiture.' },
    { id: 'pooling', name: 'Courses partagées', work: { dev: 130, design: 20 }, value: { riders: 7, drivers: 4 }, requires: ['tracking'], fromYear: 2015, blurb: 'Partager le trajet avec un inconnu, payer moitié moins.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Berline', color: '#222831', users: 3000, quality: 60, priceLevel: 0.6, marketing: 4000, cash: 3000000, techId: 'rails', fromYear: 2012 },
    { name: 'Course Express', color: '#F2C14E', users: 2000, quality: 56, priceLevel: 0.5, marketing: 2000, cash: 800000, techId: 'node', fromYear: 2013 },
    { name: 'Allons-y', color: '#5F4BB6', users: 10000, quality: 62, priceLevel: 0.45, marketing: 25000, cash: 40000000, techId: 'go', fromYear: 2014.5 },
  ],
};

// ——— business software ———

export const collab: ProductTypeDef = {
  id: 'collab',
  category: 'business',
  name: 'Outil de collaboration',
  blurb: 'Discuter, partager et suivre les projets d’équipe au même endroit, sans s’envoyer des centaines d’e-mails. Gratuit pour commencer, payant quand l’équipe grandit.',
  fromYear: 2012,
  reach: [[2012, 0.01], [2015, 0.04], [2020, 0.1], [2026, 0.12]],
  segments: [
    { id: 'startups', name: 'Jeunes pousses', share: 0.45, wants: { price: 0.8, quality: 0.6, features: 0.7 } },
    { id: 'smb', name: 'PME', share: 0.4, wants: { price: 0.6, quality: 0.7, features: 0.7 } },
    { id: 'corporate', name: 'Grands comptes', share: 0.15, wants: { price: 0.2, quality: 0.9, features: 0.9 } },
  ],
  features: [
    { id: 'channels', name: 'Discussions d’équipe', work: { dev: 200, design: 60 }, value: { startups: 9, smb: 8, corporate: 6 }, core: true, blurb: 'Un salon par projet, fini les chaînes d’e-mails.' },
    { id: 'boards', name: 'Tableaux de projets', work: { dev: 150, design: 50 }, value: { startups: 8, smb: 8, corporate: 6 }, core: true, blurb: 'Les tâches en colonnes : à faire, en cours, fait.' },
    { id: 'files', name: 'Partage de fichiers', work: { dev: 80, design: 10 }, value: { startups: 6, smb: 7, corporate: 7 }, requires: ['channels'], blurb: 'Le document est dans la discussion.' },
    { id: 'integrations', name: 'Connecteurs', work: { dev: 130, sales: 20 }, value: { startups: 8, smb: 6, corporate: 7 }, requires: ['channels'], blurb: 'Les alertes des autres outils arrivent dans les salons.' },
    { id: 'admin', name: 'Administration et sécurité', work: { dev: 110, management: 20 }, value: { startups: 1, smb: 5, corporate: 10 }, requires: ['channels'], blurb: 'Les grands comptes ne signent pas sans.' },
    { id: 'mobile', name: 'Applications mobiles', work: { dev: 170, design: 60 }, value: { startups: 7, smb: 7, corporate: 6 }, requires: ['channels'], blurb: 'Répondre à l’équipe depuis le train.' },
    { id: 'video', name: 'Visioconférence', work: { dev: 180, design: 30 }, value: { startups: 6, smb: 7, corporate: 8 }, requires: ['channels'], fromYear: 2014, blurb: 'Passer de l’écrit à la réunion en un clic.' },
    { id: 'ai-summary', name: 'Résumés automatiques', work: { dev: 120 }, value: { startups: 6, smb: 6, corporate: 7 }, requires: ['channels'], fromYear: 2023.5, blurb: 'Ce que tu as raté pendant tes vacances, en cinq lignes.' },
  ],
  revenueModels: ['subscription'],
  competitors: [
    { name: 'Tableau Blanc', color: '#0079BF', users: 3000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 2000000, techId: 'rails', fromYear: 2012.3 },
    { name: 'Équipage', color: '#4A154B', users: 4000, quality: 62, priceLevel: 0.5, marketing: 5000, cash: 5000000, techId: 'node', fromYear: 2012.5 },
    { name: 'Synchro', color: '#36B37E', users: 2000, quality: 57, priceLevel: 0.45, marketing: 2000, cash: 1000000, techId: 'js-modern', fromYear: 2015 },
  ],
};

export const cybersecurity: ProductTypeDef = {
  id: 'cybersecurity',
  category: 'business',
  name: 'Cybersécurité',
  blurb: 'Protéger les entreprises contre les piratages, les rançongiciels et les fuites de données. Des clients inquiets qui paient bien, et qui ne pardonnent aucune faille.',
  fromYear: 2015,
  reach: [[2015, 0.01], [2018, 0.025], [2022, 0.05], [2026, 0.06]],
  segments: [
    { id: 'smb', name: 'PME', share: 0.6, wants: { price: 0.6, quality: 0.8, features: 0.6 } },
    { id: 'corporate', name: 'Grands comptes', share: 0.4, wants: { price: 0.3, quality: 0.9, features: 0.9 } },
  ],
  features: [
    { id: 'scanner', name: 'Analyse des failles', work: { dev: 220, design: 30 }, value: { smb: 8, corporate: 7 }, core: true, blurb: 'Repérer les portes laissées ouvertes avant les pirates.' },
    { id: 'dashboard', name: 'Tableau de bord des risques', work: { dev: 120, design: 50 }, value: { smb: 7, corporate: 8 }, core: true, blurb: 'Ce qui est exposé, ce qui presse.' },
    { id: 'phishing', name: 'Faux hameçonnages de sensibilisation', work: { dev: 90, design: 30 }, value: { smb: 8, corporate: 6 }, requires: ['dashboard'], blurb: 'Piéger gentiment les salariés pour qu’ils apprennent.' },
    { id: 'backup', name: 'Sauvegardes protégées', work: { dev: 130 }, value: { smb: 8, corporate: 5 }, requires: ['scanner'], blurb: 'Un rançongiciel ? On restaure tout.' },
    { id: 'monitoring', name: 'Surveillance permanente', work: { dev: 160, management: 30 }, value: { smb: 5, corporate: 9 }, requires: ['scanner'], blurb: 'Une alerte à la première intrusion, jour et nuit.' },
    { id: 'response', name: 'Équipe d’intervention', work: { sales: 40, management: 60 }, value: { smb: 4, corporate: 9 }, requires: ['monitoring'], blurb: 'Des experts dépêchés en cas d’attaque.' },
    { id: 'compliance', name: 'Conformité au RGPD', work: { dev: 80, management: 40 }, value: { smb: 7, corporate: 8 }, requires: ['dashboard'], fromYear: 2017, blurb: 'Prouver que les données des clients sont protégées.' },
    { id: 'ai-detection', name: 'Détection par IA', work: { dev: 150 }, value: { smb: 6, corporate: 8 }, requires: ['monitoring'], fromYear: 2023, blurb: 'Repérer les comportements anormaux que personne ne voit.' },
  ],
  revenueModels: ['subscription', 'license'],
  competitors: [
    { name: 'Rempart', color: '#283C63', users: 2000, quality: 62, priceLevel: 0.55, marketing: 3000, cash: 4000000, techId: 'go', fromYear: 2015.2 },
    { name: 'Bouclier PME', color: '#D1495B', users: 1500, quality: 58, priceLevel: 0.45, marketing: 1500, cash: 800000, techId: 'python', fromYear: 2016 },
    { name: 'Vigie', color: '#00798C', users: 2500, quality: 64, priceLevel: 0.6, marketing: 5000, cash: 10000000, techId: 'go', fromYear: 2019 },
  ],
};

// ——— finance and payment ———

export const crowdfunding: ProductTypeDef = {
  id: 'crowdfunding',
  category: 'finance',
  name: 'Financement participatif',
  blurb: 'Les porteurs de projets présentent leur idée, les internautes les financent en échange de contreparties. Une commission sur chaque collecte réussie.',
  fromYear: 2009.8,
  reach: [[2009.8, 0.01], [2013, 0.04], [2017, 0.07], [2020, 0.08]],
  segments: [
    { id: 'backers', name: 'Contributeurs', share: 0.8, wants: { price: 0.6, quality: 0.7, features: 0.5 } },
    { id: 'creators', name: 'Porteurs de projets', share: 0.2, wants: { price: 0.7, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'projects', name: 'Pages de projets', work: { dev: 140, design: 70 }, value: { backers: 8, creators: 9 }, core: true, blurb: 'Une vidéo, un objectif, une date limite.' },
    { id: 'payments', name: 'Collecte et paiement', work: { dev: 160, sales: 30 }, value: { backers: 8, creators: 8 }, core: true, requires: ['projects'], blurb: 'Les contributeurs ne sont débités que si l’objectif est atteint.' },
    { id: 'rewards', name: 'Contreparties', work: { dev: 70, design: 20 }, value: { backers: 8, creators: 7 }, requires: ['projects'], blurb: 'Un disque dédicacé pour 20 €, un dîner avec l’équipe pour 500 €.' },
    { id: 'updates', name: 'Nouvelles des projets', work: { dev: 60, design: 10 }, value: { backers: 6, creators: 6 }, requires: ['projects'], blurb: 'Les porteurs racontent l’avancement.' },
    { id: 'coaching', name: 'Accompagnement des porteurs', work: { sales: 50, management: 40 }, value: { backers: 2, creators: 9 }, requires: ['projects'], blurb: 'Des conseils pour réussir sa campagne.' },
    { id: 'discovery', name: 'Découverte et sélection', work: { dev: 90, design: 30 }, value: { backers: 7, creators: 5 }, requires: ['projects'], blurb: 'Les coups de cœur de l’équipe en page d’accueil.' },
    { id: 'lending', name: 'Prêts aux entreprises', work: { dev: 150, sales: 30, management: 30 }, value: { backers: 6, creators: 7 }, requires: ['payments'], fromYear: 2014, blurb: 'Prêter à une PME et toucher des intérêts.' },
    { id: 'equity', name: 'Investissement en capital', work: { dev: 150, management: 40 }, value: { backers: 5, creators: 6 }, requires: ['payments'], fromYear: 2015, blurb: 'Devenir actionnaire d’une jeune pousse avec 100 €.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Coup de Pouce', color: '#18A999', users: 5000, quality: 58, priceLevel: 0.5, marketing: 1500, cash: 400000, techId: 'php5', fromYear: 2010 },
    { name: 'Tirelire Géante', color: '#F25F5C', users: 3000, quality: 60, priceLevel: 0.5, marketing: 1500, cash: 600000, techId: 'rails', fromYear: 2010.5 },
    { name: 'Mise de Fonds', color: '#247BA0', users: 2000, quality: 57, priceLevel: 0.45, marketing: 1000, cash: 500000, techId: 'php5', fromYear: 2013 },
  ],
};

export const crypto: ProductTypeDef = {
  id: 'crypto',
  category: 'finance',
  name: 'Plateforme de cryptomonnaies',
  blurb: 'Acheter et vendre des cryptomonnaies en quelques clics. Des frais sur chaque échange, des clients qui affluent quand les cours flambent… et fuient quand ils s’effondrent.',
  fromYear: 2013,
  reach: [[2013, 0.005], [2017, 0.03], [2018, 0.06], [2019, 0.035], [2021, 0.09], [2022.5, 0.05], [2024.5, 0.08], [2026, 0.08]],
  segments: [
    { id: 'curious', name: 'Curieux', share: 0.7, wants: { price: 0.8, quality: 0.7, features: 0.4 } },
    { id: 'traders', name: 'Spéculateurs', share: 0.3, wants: { price: 0.6, quality: 0.7, features: 0.9 } },
  ],
  features: [
    { id: 'exchange', name: 'Achat et vente', work: { dev: 200, design: 50, management: 20 }, value: { curious: 9, traders: 8 }, core: true, blurb: 'Acheter du bitcoin avec sa carte en deux minutes.' },
    { id: 'wallet', name: 'Portefeuille sécurisé', work: { dev: 160 }, value: { curious: 7, traders: 8 }, core: true, blurb: 'Des clés gardées au chaud, loin des pirates.' },
    { id: 'kyc', name: 'Vérification d’identité', work: { dev: 80, management: 40 }, value: { curious: 6, traders: 6 }, requires: ['exchange'], blurb: 'Les régulateurs l’exigent, les banques aussi.' },
    { id: 'charts', name: 'Graphiques de cours', work: { dev: 90, design: 30 }, value: { curious: 4, traders: 8 }, requires: ['exchange'], blurb: 'Les courbes qui donnent le vertige.' },
    { id: 'recurring', name: 'Achats programmés', work: { dev: 60 }, value: { curious: 7, traders: 3 }, requires: ['exchange'], blurb: '20 € chaque mois, sans se poser de questions.' },
    { id: 'more-coins', name: 'Plus de cryptomonnaies', work: { dev: 80 }, value: { curious: 5, traders: 9 }, requires: ['wallet'], blurb: 'Les nouvelles pièces dont tout le monde parle.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { curious: 8, traders: 7 }, requires: ['exchange'], blurb: 'Suivre ses cours à toute heure.' },
    { id: 'card', name: 'Carte de paiement', work: { dev: 120, sales: 40 }, value: { curious: 7, traders: 5 }, requires: ['wallet'], fromYear: 2018, blurb: 'Payer son café en cryptomonnaie.' },
    { id: 'staking', name: 'Rendement sur placements', work: { dev: 130, management: 30 }, value: { curious: 6, traders: 8 }, requires: ['wallet'], fromYear: 2020, blurb: 'Faire travailler ses jetons, avec des risques.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Bitcomptoir', color: '#F7931A', users: 1500, quality: 52, priceLevel: 0.5, marketing: 300, cash: 200000, techId: 'php5', fromYear: 2013.2 },
    { name: 'Coffre-Fort Numérique', color: '#3C3C8C', users: 3000, quality: 58, priceLevel: 0.5, marketing: 3000, cash: 3000000, techId: 'node', fromYear: 2014.5 },
    { name: 'Lune', color: '#7F8C8D', users: 10000, quality: 62, priceLevel: 0.5, marketing: 20000, cash: 25000000, techId: 'go', fromYear: 2017.5 },
  ],
};

export const neobank: ProductTypeDef = {
  id: 'neobank',
  category: 'finance',
  name: 'Néobanque',
  blurb: 'Un compte bancaire ouvert en dix minutes depuis son téléphone, avec une carte et une application claire. Les banques traditionnelles regardent ailleurs… pour l’instant.',
  fromYear: 2014.5,
  reach: [[2014.5, 0.01], [2017, 0.04], [2020, 0.1], [2026, 0.16]],
  segments: [
    { id: 'young', name: 'Jeunes actifs', share: 0.5, wants: { price: 0.8, quality: 0.7, features: 0.6 } },
    { id: 'travelers', name: 'Voyageurs', share: 0.25, wants: { price: 0.6, quality: 0.7, features: 0.8 } },
    { id: 'freelancers', name: 'Indépendants', share: 0.25, wants: { price: 0.6, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'account', name: 'Ouverture de compte en ligne', work: { dev: 160, design: 50, management: 40 }, value: { young: 9, travelers: 7, freelancers: 8 }, core: true, blurb: 'Une photo de sa pièce d’identité, et le compte est ouvert.' },
    { id: 'card', name: 'Carte de paiement', work: { dev: 120, sales: 40 }, value: { young: 8, travelers: 9, freelancers: 7 }, core: true, requires: ['account'], blurb: 'Une carte reçue chez soi en quelques jours.' },
    { id: 'app', name: 'Application mobile', work: { dev: 170, design: 60 }, value: { young: 9, travelers: 8, freelancers: 8 }, core: true, requires: ['account'], blurb: 'Tout se fait depuis le téléphone, même bloquer sa carte.' },
    { id: 'notifications', name: 'Alertes en temps réel', work: { dev: 60 }, value: { young: 7, travelers: 7, freelancers: 6 }, requires: ['app'], blurb: 'Une notification à chaque paiement.' },
    { id: 'abroad', name: 'Paiements sans frais à l’étranger', work: { dev: 70, sales: 30 }, value: { young: 5, travelers: 10, freelancers: 5 }, requires: ['card'], blurb: 'Payer en dollars sans commission.' },
    { id: 'savings', name: 'Épargne automatique', work: { dev: 90, design: 20 }, value: { young: 7, travelers: 3, freelancers: 5 }, requires: ['account'], blurb: 'Chaque achat arrondi à l’euro supérieur, la différence épargnée.' },
    { id: 'invoices', name: 'Factures et comptabilité', work: { dev: 130, design: 30 }, value: { young: 1, travelers: 2, freelancers: 10 }, requires: ['account'], blurb: 'Les indépendants facturent depuis leur compte.' },
    { id: 'loans', name: 'Petits crédits', work: { dev: 100, management: 40 }, value: { young: 6, travelers: 4, freelancers: 6 }, requires: ['account'], fromYear: 2018, blurb: 'Un découvert ou un prêt accordé en minutes.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Compte Libre', color: '#00B386', users: 15000, quality: 58, priceLevel: 0.45, marketing: 6000, cash: 8000000, techId: 'java', fromYear: 2014.6 },
    { name: 'Banque de Poche', color: '#FF5F5F', users: 8000, quality: 62, priceLevel: 0.5, marketing: 12000, cash: 20000000, techId: 'go', fromYear: 2016 },
    { name: 'Pro & Compte', color: '#1E3A5F', users: 3000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 4000000, techId: 'node', fromYear: 2017 },
  ],
};

// ——— jobs and training ———

export const elearning: ProductTypeDef = {
  id: 'elearning',
  category: 'jobs',
  name: 'Cours en ligne',
  blurb: 'Des cours vidéo d’experts pour apprendre un métier ou une compétence, avec exercices et certificats. Les entreprises achètent des licences pour leurs salariés.',
  fromYear: 2012.5,
  reach: [[2012.5, 0.02], [2016, 0.05], [2020, 0.1], [2026, 0.11]],
  segments: [
    { id: 'learners', name: 'Particuliers', share: 0.65, wants: { price: 0.8, quality: 0.7, features: 0.6 } },
    { id: 'companies', name: 'Entreprises', share: 0.35, wants: { price: 0.4, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'courses', name: 'Cours en vidéo', work: { dev: 160, design: 60, sales: 40 }, value: { learners: 9, companies: 8 }, core: true, blurb: 'Des experts filmés, des chapitres courts.' },
    { id: 'player', name: 'Lecteur et progression', work: { dev: 130, design: 30 }, value: { learners: 7, companies: 7 }, core: true, requires: ['courses'], blurb: 'Reprendre où on s’était arrêté.' },
    { id: 'quizzes', name: 'Exercices et quiz', work: { dev: 90, design: 20 }, value: { learners: 7, companies: 7 }, requires: ['courses'], blurb: 'Vérifier ce qu’on a retenu.' },
    { id: 'certificates', name: 'Certificats', work: { dev: 50, sales: 30 }, value: { learners: 7, companies: 8 }, requires: ['quizzes'], blurb: 'Une attestation à montrer à son employeur.' },
    { id: 'instructors', name: 'Espace formateurs', work: { dev: 120, design: 30 }, value: { learners: 6, companies: 4 }, requires: ['courses'], blurb: 'Les experts publient leurs propres cours.' },
    { id: 'company', name: 'Offre entreprises', work: { dev: 100, sales: 40 }, value: { learners: 1, companies: 10 }, requires: ['player'], blurb: 'Des licences pour tous les salariés, un suivi pour les RH.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 160, design: 60 }, value: { learners: 8, companies: 5 }, requires: ['player'], blurb: 'Un chapitre dans le train.' },
    { id: 'ai-tutor', name: 'Tuteur IA', work: { dev: 150, design: 20 }, value: { learners: 8, companies: 7 }, requires: ['quizzes'], fromYear: 2023.5, blurb: 'Une question sur le cours ? Le tuteur répond tout de suite.' },
  ],
  revenueModels: ['subscription', 'license'],
  competitors: [
    { name: 'Classe Ouverte', color: '#5C6BC0', users: 8000, quality: 58, priceLevel: 0.45, marketing: 2000, cash: 800000, techId: 'python', fromYear: 2013 },
    { name: 'Académie Numérique', color: '#EF6C00', users: 5000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 1500000, techId: 'rails', fromYear: 2014 },
    { name: 'Cap Compétences', color: '#43A047', users: 3000, quality: 57, priceLevel: 0.5, marketing: 2500, cash: 1000000, techId: 'js-modern', fromYear: 2016 },
  ],
};

// ——— health and well-being ———

export const doctorBooking: ProductTypeDef = {
  id: 'doctor-booking',
  category: 'health',
  name: 'Prise de rendez-vous médicaux',
  blurb: 'Les patients réservent chez le médecin en ligne, les soignants paient un abonnement pour un agenda qui se remplit tout seul.',
  fromYear: 2013,
  reach: [[2013, 0.01], [2016, 0.05], [2020, 0.15], [2024, 0.2]],
  segments: [
    { id: 'patients', name: 'Patients', share: 0.85, wants: { price: 0.6, quality: 0.7, features: 0.5 } },
    { id: 'doctors', name: 'Soignants', share: 0.15, wants: { price: 0.6, quality: 0.7, features: 0.8 } },
  ],
  features: [
    { id: 'search', name: 'Recherche de praticiens', work: { dev: 130, design: 50 }, value: { patients: 8, doctors: 5 }, core: true, blurb: 'Un dentiste disponible cette semaine, près de chez soi.' },
    { id: 'booking', name: 'Réservation en ligne', work: { dev: 160, design: 30 }, value: { patients: 9, doctors: 8 }, core: true, requires: ['search'], blurb: 'Choisir un créneau, c’est réservé.' },
    { id: 'agenda', name: 'Agenda pour les soignants', work: { dev: 160, design: 40 }, value: { patients: 3, doctors: 10 }, requires: ['booking'], blurb: 'Le secrétariat en moins, l’agenda toujours plein.' },
    { id: 'reminders', name: 'Rappels par SMS', work: { dev: 60 }, value: { patients: 7, doctors: 8 }, requires: ['booking'], blurb: 'Moins de rendez-vous oubliés.' },
    { id: 'documents', name: 'Documents médicaux', work: { dev: 110, management: 20 }, value: { patients: 6, doctors: 5 }, requires: ['booking'], blurb: 'Ordonnances et résultats, au même endroit.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 160, design: 50 }, value: { patients: 8, doctors: 5 }, requires: ['booking'], blurb: 'Réserver entre deux réunions.' },
    { id: 'field-sales', name: 'Équipe commerciale sur le terrain', work: { sales: 100, management: 20 }, value: { patients: 2, doctors: 8 }, blurb: 'Convaincre les cabinets un par un.' },
    { id: 'video', name: 'Consultation vidéo', work: { dev: 180, design: 30 }, value: { patients: 7, doctors: 7 }, requires: ['booking'], fromYear: 2018.5, blurb: 'Le rendez-vous se passe à l’écran.' },
  ],
  revenueModels: ['subscription'],
  competitors: [
    { name: 'Rendez-Vous Santé', color: '#3D8BD9', users: 3000, quality: 58, priceLevel: 0.5, marketing: 2000, cash: 800000, techId: 'php5', fromYear: 2013.3 },
    { name: 'Agenda Médical', color: '#0FA3B1', users: 4000, quality: 63, priceLevel: 0.5, marketing: 6000, cash: 5000000, techId: 'rails', fromYear: 2014 },
    { name: 'Clinique Clic', color: '#B5838D', users: 2000, quality: 56, priceLevel: 0.45, marketing: 1500, cash: 600000, techId: 'node', fromYear: 2016 },
  ],
};

export const telemedicine: ProductTypeDef = {
  id: 'telemedicine',
  category: 'health',
  name: 'Téléconsultation',
  blurb: 'Consulter un médecin en vidéo sans quitter son canapé. Les règles changent vite, et une épidémie peut tout accélérer.',
  fromYear: 2018.5,
  reach: [[2018.5, 0.01], [2020, 0.03], [2020.3, 0.12], [2022, 0.08], [2026, 0.1]],
  segments: [
    { id: 'patients', name: 'Patients', share: 0.7, wants: { price: 0.7, quality: 0.8, features: 0.5 } },
    { id: 'employers', name: 'Entreprises et mutuelles', share: 0.3, wants: { price: 0.5, quality: 0.8, features: 0.7 } },
  ],
  features: [
    { id: 'video', name: 'Consultation vidéo', work: { dev: 200, design: 50 }, value: { patients: 9, employers: 7 }, core: true, blurb: 'Un médecin à l’écran en moins de quinze minutes.' },
    { id: 'doctors', name: 'Réseau de médecins', work: { sales: 60, management: 40 }, value: { patients: 8, employers: 8 }, core: true, blurb: 'Recruter des médecins disponibles à toute heure.' },
    { id: 'prescriptions', name: 'Ordonnances en ligne', work: { dev: 90, management: 30 }, value: { patients: 9, employers: 6 }, requires: ['video'], blurb: 'L’ordonnance arrive par e-mail, valable en pharmacie.' },
    { id: 'booking', name: 'Rendez-vous immédiat', work: { dev: 100, design: 20 }, value: { patients: 8, employers: 6 }, requires: ['video'], blurb: 'Le premier médecin libre, tout de suite.' },
    { id: 'records', name: 'Dossier médical', work: { dev: 120, management: 20 }, value: { patients: 5, employers: 7 }, requires: ['video'], blurb: 'Les antécédents sous les yeux du médecin.' },
    { id: 'mutuals', name: 'Partenariats avec les mutuelles', work: { sales: 80, management: 20 }, value: { patients: 3, employers: 10 }, requires: ['doctors'], blurb: 'Les mutuelles l’offrent à leurs adhérents.' },
    { id: 'pharmacy', name: 'Livraison de médicaments', work: { dev: 90, sales: 40 }, value: { patients: 7, employers: 4 }, requires: ['prescriptions'], blurb: 'Les médicaments livrés dans l’heure.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 160, design: 60 }, value: { patients: 8, employers: 5 }, requires: ['video'], blurb: 'Consulter depuis son téléphone, où qu’on soit.' },
  ],
  revenueModels: ['commission', 'subscription'],
  competitors: [
    { name: 'Docteur à Distance', color: '#2A9D8F', users: 3000, quality: 60, priceLevel: 0.5, marketing: 3000, cash: 3000000, techId: 'node', fromYear: 2018.6 },
    { name: 'Consult’ici', color: '#E76F51', users: 2000, quality: 57, priceLevel: 0.45, marketing: 2000, cash: 1500000, techId: 'js-modern', fromYear: 2019 },
    { name: 'Cabinet Virtuel', color: '#264653', users: 4000, quality: 62, priceLevel: 0.5, marketing: 8000, cash: 15000000, techId: 'go', fromYear: 2020.3 },
  ],
};

// ——— games ———

export const mobileGame: ProductTypeDef = {
  id: 'mobile-game',
  category: 'games',
  name: 'Jeu mobile',
  blurb: 'Un jeu à télécharger sur les téléphones tactiles, gratuit avec des achats dans le jeu. Quelques titres font fortune, la plupart passent inaperçus.',
  fromYear: 2008.8,
  reach: [[2008.8, 0.02], [2011, 0.12], [2015, 0.3], [2020, 0.38]],
  segments: [
    { id: 'casual', name: 'Joueurs occasionnels', share: 0.8, wants: { price: 0.9, quality: 0.7, features: 0.4 } },
    { id: 'invested', name: 'Gros joueurs', share: 0.2, wants: { price: 0.3, quality: 0.7, features: 0.9 } },
  ],
  features: [
    { id: 'core-game', name: 'Le jeu de base', work: { dev: 220, design: 100 }, value: { casual: 8, invested: 7 }, core: true, blurb: 'Une idée simple, pensée pour le doigt.' },
    { id: 'levels', name: 'Niveaux supplémentaires', work: { dev: 80, design: 60 }, value: { casual: 8, invested: 8 }, requires: ['core-game'], blurb: 'Cent niveaux de plus pour ceux qui ont fini.' },
    { id: 'shop', name: 'Boutique dans le jeu', work: { dev: 80, sales: 20 }, value: { casual: 2, invested: 9 }, requires: ['core-game'], blurb: 'Des vies, des bonus, des tenues.' },
    { id: 'leaderboards', name: 'Classements', work: { dev: 50, design: 20 }, value: { casual: 4, invested: 8 }, requires: ['core-game'], blurb: 'Battre le score de ses amis.' },
    { id: 'notifications', name: 'Notifications', work: { dev: 50 }, value: { casual: 5, invested: 5 }, requires: ['core-game'], blurb: '« Tes vies sont rechargées ! »' },
    { id: 'social', name: 'Défis entre amis', work: { dev: 90, design: 20 }, value: { casual: 7, invested: 6 }, requires: ['core-game'], fromYear: 2010, blurb: 'Envoyer un défi, recevoir une vie.' },
    { id: 'tablet', name: 'Version tablette', work: { dev: 90, design: 50 }, value: { casual: 5, invested: 6 }, requires: ['core-game'], fromYear: 2010.3, blurb: 'Le même jeu, en grand.' },
    { id: 'live-events', name: 'Événements en direct', work: { dev: 80, design: 40, management: 20 }, value: { casual: 6, invested: 9 }, requires: ['core-game'], fromYear: 2012, blurb: 'Un week-end, une épreuve, des récompenses rares.' },
  ],
  revenueModels: ['in-app', 'license', 'ads'],
  competitors: [
    { name: 'Studio Mirabelle', color: '#F4A259', users: 15000, quality: 60, priceLevel: 0.5, marketing: 4000, cash: 800000, techId: 'java', fromYear: 2008.9 },
    { name: 'Petits Monstres', color: '#8CB369', users: 8000, quality: 57, priceLevel: 0.5, marketing: 2500, cash: 400000, techId: 'java', fromYear: 2009.5 },
    { name: 'Sucre d’Orge', color: '#E26D5A', users: 20000, quality: 64, priceLevel: 0.5, marketing: 15000, cash: 6000000, techId: 'js-modern', fromYear: 2013.6 },
  ],
};

// ——— mobile ———

export const wearables: ProductTypeDef = {
  id: 'wearables',
  category: 'mobile',
  name: 'Objets connectés',
  blurb: 'Bracelets, montres et balances qui mesurent tes pas, ton sommeil et ton poids, avec leur application. Il faut fabriquer du matériel : la vente rapporte, le stock immobilise.',
  fromYear: 2013,
  reach: [[2013, 0.01], [2016, 0.05], [2020, 0.08], [2026, 0.1]],
  segments: [
    { id: 'sporty', name: 'Sportifs', share: 0.5, wants: { price: 0.6, quality: 0.7, features: 0.8 } },
    { id: 'health', name: 'Soucieux de leur santé', share: 0.5, wants: { price: 0.7, quality: 0.8, features: 0.5 } },
  ],
  features: [
    { id: 'device', name: 'Premier objet : un bracelet', work: { dev: 160, design: 80, management: 30 }, value: { sporty: 8, health: 7 }, core: true, blurb: 'Conçu ici, fabriqué en usine, livré dans une jolie boîte.' },
    { id: 'app', name: 'Application compagnon', work: { dev: 150, design: 50 }, value: { sporty: 8, health: 8 }, core: true, blurb: 'Les pas, les calories, les progrès de la semaine.' },
    { id: 'sleep', name: 'Suivi du sommeil', work: { dev: 90, design: 20 }, value: { sporty: 6, health: 8 }, requires: ['app'], blurb: 'Combien d’heures de sommeil profond cette nuit ?' },
    { id: 'coaching', name: 'Programmes de coaching', work: { dev: 100, design: 30 }, value: { sporty: 7, health: 6 }, requires: ['app'], blurb: 'Un objectif, un plan, des encouragements.' },
    { id: 'scale', name: 'Balance connectée', work: { dev: 80, design: 40, management: 20 }, value: { sporty: 4, health: 8 }, requires: ['app'], blurb: 'Le poids envoyé tout seul dans l’application.' },
    { id: 'health-data', name: 'Partage avec son médecin', work: { dev: 90, management: 20 }, value: { sporty: 2, health: 9 }, requires: ['app'], blurb: 'Le médecin voit les courbes avant la consultation.' },
    { id: 'friends', name: 'Défis entre amis', work: { dev: 70, design: 20 }, value: { sporty: 8, health: 3 }, requires: ['app'], blurb: 'Qui aura marché le plus cette semaine ?' },
    { id: 'watch', name: 'Montre connectée', work: { dev: 180, design: 60, management: 20 }, value: { sporty: 8, health: 6 }, requires: ['device'], fromYear: 2015, blurb: 'Les notifications et le cardio au poignet.' },
  ],
  revenueModels: ['sale', 'subscription'],
  competitors: [
    { name: 'Pulsation', color: '#EF476F', users: 8000, quality: 60, priceLevel: 0.5, marketing: 5000, cash: 4000000, techId: 'java', fromYear: 2013.3 },
    { name: 'Bracelet Malin', color: '#06D6A0', users: 4000, quality: 56, priceLevel: 0.45, marketing: 2000, cash: 1000000, techId: 'node', fromYear: 2014 },
    { name: 'Montre & Moi', color: '#118AB2', users: 6000, quality: 63, priceLevel: 0.55, marketing: 8000, cash: 10000000, techId: 'js-modern', fromYear: 2015.5 },
  ],
};

// ——— artificial intelligence ———

export const aiImages: ProductTypeDef = {
  id: 'ai-images',
  category: 'ai',
  name: 'Création d’images par IA',
  blurb: 'Décrire une image en quelques mots et la voir apparaître. Graphistes inquiets, marketeurs ravis, et des factures de calcul vertigineuses.',
  fromYear: 2022.6,
  reach: [[2022.6, 0.02], [2024, 0.08], [2026, 0.12]],
  segments: [
    { id: 'hobbyists', name: 'Curieux et créatifs', share: 0.6, wants: { price: 0.8, quality: 0.7, features: 0.5 } },
    { id: 'marketers', name: 'Marketeurs et agences', share: 0.4, wants: { price: 0.4, quality: 0.9, features: 0.8 } },
  ],
  features: [
    { id: 'generate', name: 'Génération d’images', work: { dev: 200, design: 50 }, value: { hobbyists: 9, marketers: 8 }, core: true, blurb: '« Un chat astronaute à la manière d’une estampe japonaise. »' },
    { id: 'gallery', name: 'Galerie et historique', work: { dev: 80, design: 40 }, value: { hobbyists: 6, marketers: 6 }, core: true, blurb: 'Retrouver et reprendre ses créations.' },
    { id: 'styles', name: 'Styles prédéfinis', work: { dev: 60, design: 60 }, value: { hobbyists: 8, marketers: 6 }, requires: ['generate'], blurb: 'Aquarelle, photo, bande dessinée, en un clic.' },
    { id: 'editing', name: 'Retouche par la parole', work: { dev: 150, design: 20 }, value: { hobbyists: 7, marketers: 8 }, requires: ['generate'], blurb: '« Mets-lui un chapeau rouge. »' },
    { id: 'brand-kit', name: 'Charte graphique de la marque', work: { dev: 90, design: 30, sales: 20 }, value: { hobbyists: 1, marketers: 10 }, requires: ['generate'], blurb: 'Les couleurs et le logo du client, respectés.' },
    { id: 'rights', name: 'Images libres de droits garanties', work: { sales: 40, management: 40 }, value: { hobbyists: 3, marketers: 9 }, requires: ['generate'], blurb: 'Un modèle entraîné sur des images sous licence.' },
    { id: 'api', name: 'API', work: { dev: 100 }, value: { hobbyists: 2, marketers: 8 }, requires: ['generate'], blurb: 'Les autres logiciels génèrent leurs images chez toi.' },
    { id: 'video', name: 'Génération de vidéos', work: { dev: 220, design: 30 }, value: { hobbyists: 8, marketers: 8 }, requires: ['generate'], fromYear: 2024, blurb: 'Quelques secondes de vidéo à partir d’une phrase.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Pinceau', color: '#9B5DE5', users: 30000, quality: 64, priceLevel: 0.5, marketing: 10000, cash: 15000000, techId: 'python', fromYear: 2022.7 },
    { name: 'Rêverie', color: '#F15BB5', users: 10000, quality: 60, priceLevel: 0.45, marketing: 5000, cash: 5000000, techId: 'python', fromYear: 2023 },
    { name: 'Atelier Lumière', color: '#00BBF9', users: 5000, quality: 62, priceLevel: 0.5, marketing: 4000, cash: 4000000, techId: 'js-modern', fromYear: 2023.5 },
  ],
};

export const aiAgents: ProductTypeDef = {
  id: 'ai-agents',
  category: 'ai',
  name: 'Agents IA pour les entreprises',
  blurb: 'Des agents qui traitent seuls les tâches répétitives d’une entreprise : support, comptabilité, prospection. Le marché naît sous nos yeux.',
  fromYear: 2024.6,
  reach: [[2024.6, 0.01], [2026, 0.05], [2028, 0.1]],
  segments: [
    { id: 'smb', name: 'PME', share: 0.6, wants: { price: 0.6, quality: 0.8, features: 0.7 } },
    { id: 'corporate', name: 'Grands comptes', share: 0.4, wants: { price: 0.3, quality: 0.9, features: 0.9 } },
  ],
  features: [
    { id: 'agent', name: 'Premier agent : le support client', work: { dev: 220, design: 40 }, value: { smb: 9, corporate: 7 }, core: true, blurb: 'Il répond aux clients, et passe la main quand il ne sait pas.' },
    { id: 'connectors', name: 'Connecteurs aux outils de l’entreprise', work: { dev: 150, sales: 20 }, value: { smb: 7, corporate: 8 }, core: true, blurb: 'Messagerie, CRM, comptabilité : l’agent y a accès.' },
    { id: 'supervision', name: 'Tableau de supervision', work: { dev: 110, design: 40 }, value: { smb: 7, corporate: 8 }, requires: ['agent'], blurb: 'Ce que les agents ont fait, et ce qu’ils n’osent pas faire.' },
    { id: 'accounting', name: 'Agent comptable', work: { dev: 160, management: 20 }, value: { smb: 8, corporate: 7 }, requires: ['agent'], blurb: 'Les factures saisies et rapprochées toutes seules.' },
    { id: 'prospecting', name: 'Agent de prospection', work: { dev: 140, sales: 30 }, value: { smb: 8, corporate: 6 }, requires: ['agent'], blurb: 'Des prospects trouvés et contactés pendant la nuit.' },
    { id: 'guardrails', name: 'Garde-fous et audit', work: { dev: 120, management: 40 }, value: { smb: 5, corporate: 10 }, requires: ['supervision'], blurb: 'Rien ne part sans validation, tout est tracé.' },
    { id: 'builder', name: 'Création d’agents sans coder', work: { dev: 180, design: 50 }, value: { smb: 7, corporate: 8 }, requires: ['agent'], blurb: 'Chaque équipe décrit l’agent dont elle a besoin.' },
    { id: 'voice', name: 'Agent vocal au téléphone', work: { dev: 150, design: 20 }, value: { smb: 7, corporate: 7 }, requires: ['agent'], blurb: 'Il décroche, comprend et prend les rendez-vous.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Majordome', color: '#3A0CA3', users: 3000, quality: 64, priceLevel: 0.5, marketing: 8000, cash: 20000000, techId: 'python', fromYear: 2024.7 },
    { name: 'Abeille', color: '#F9C74F', users: 2000, quality: 60, priceLevel: 0.5, marketing: 4000, cash: 6000000, techId: 'js-modern', fromYear: 2025 },
    { name: 'Intendance', color: '#43AA8B', users: 1500, quality: 58, priceLevel: 0.45, marketing: 2000, cash: 3000000, techId: 'go', fromYear: 2025.5 },
  ],
};

export const LATER_MORE_TYPES: ProductTypeDef[] = [
  music,
  podcast,
  proNetwork,
  siteBuilder,
  cloudStorage,
  foodDelivery,
  rental,
  restaurantBooking,
  rideHailing,
  collab,
  cybersecurity,
  crowdfunding,
  crypto,
  neobank,
  elearning,
  doctorBooking,
  telemedicine,
  mobileGame,
  wearables,
  aiImages,
  aiAgents,
];
