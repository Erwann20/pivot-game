// Product types that open later: Web 2.0 (2003-2006) in detail, then mobile, SaaS, marketplaces and AI more briefly.
import type { ProductTypeDef } from '../core/types';

export const blog: ProductTypeDef = {
  id: 'blog',
  category: 'community',
  name: 'Plateforme de blogs',
  blurb: 'Chacun ouvre son journal en ligne en deux minutes. Les adolescents s’en emparent, les marques suivront.',
  fromYear: 2002.9,
  reach: [[2002.9, 0.05], [2005, 0.3], [2008, 0.35], [2012, 0.2], [2018, 0.08]],
  segments: [
    { id: 'teens', name: 'Adolescents', share: 0.5, wants: { price: 0.9, quality: 0.4, features: 0.6 } },
    { id: 'writers', name: 'Passionnés', share: 0.4, wants: { price: 0.6, quality: 0.7, features: 0.6 } },
    { id: 'brands', name: 'Pros et marques', share: 0.1, wants: { price: 0.3, quality: 0.8, features: 0.8 } },
  ],
  features: [
    { id: 'editor', name: 'Éditeur d’articles', work: { dev: 130, design: 40 }, value: { teens: 7, writers: 8, brands: 7 }, core: true, blurb: 'Écrire, mettre en forme et publier un billet.' },
    { id: 'themes', name: 'Thèmes graphiques', work: { dev: 50, design: 70 }, value: { teens: 8, writers: 5, brands: 6 }, core: true, blurb: 'Choisir l’allure de son blog parmi des modèles.' },
    { id: 'comments', name: 'Commentaires', work: { dev: 90, design: 15 }, value: { teens: 8, writers: 7, brands: 5 }, core: true, requires: ['editor'], blurb: 'Les lecteurs répondent sous chaque billet.' },
    { id: 'photos', name: 'Photos et albums', work: { dev: 100, design: 30 }, value: { teens: 8, writers: 5, brands: 6 }, requires: ['editor'], blurb: 'Publier ses photos de vacances et de soirées.' },
    { id: 'rss', name: 'Flux RSS', work: { dev: 40 }, value: { teens: 1, writers: 7, brands: 6 }, requires: ['editor'], blurb: 'Les lecteurs suivent le blog sans revenir le voir.' },
    { id: 'stats', name: 'Statistiques de visites', work: { dev: 80, design: 20 }, value: { teens: 5, writers: 6, brands: 8 }, blurb: 'Combien de visiteurs aujourd’hui ? D’où viennent-ils ?' },
    { id: 'anti-spam', name: 'Anti-spam des commentaires', work: { dev: 90 }, value: { teens: 3, writers: 7, brands: 7 }, requires: ['comments'], fromYear: 2004, blurb: 'Filtrer les robots qui inondent les commentaires de publicités.' },
    { id: 'friends', name: 'Blogs amis', work: { dev: 70, design: 20 }, value: { teens: 8, writers: 4, brands: 2 }, blurb: 'Afficher la liste de ses blogs préférés et se faire découvrir.' },
    { id: 'custom-domain', name: 'Nom de domaine personnalisé', work: { dev: 60, sales: 10 }, value: { teens: 1, writers: 5, brands: 9 }, blurb: 'Son blog à sa propre adresse, pour faire sérieux.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Carnetblog', color: '#F06A8B', users: 20000, quality: 52, priceLevel: 0.3, marketing: 2000, cash: 150000, techId: 'php4', fromYear: 2002.9 },
    { name: 'Plumio', color: '#4A9BD9', users: 5000, quality: 62, priceLevel: 0.5, marketing: 1500, cash: 300000, techId: 'php4', fromYear: 2003.5 },
    { name: 'Journalo', color: '#8E6CC9', users: 3000, quality: 58, priceLevel: 0.4, marketing: 800, cash: 120000, techId: 'php5', fromYear: 2005.5 },
  ],
};

export const social: ProductTypeDef = {
  id: 'social',
  category: 'community',
  name: 'Réseau social',
  blurb: 'Retrouver ses amis en ligne, partager sa vie. L’audience vaut de l’or, à condition d’être celui que tout le monde rejoint.',
  fromYear: 2004.1,
  reach: [[2004.1, 0.05], [2006, 0.25], [2009, 0.55], [2014, 0.65], [2020, 0.6]],
  segments: [
    { id: 'students', name: 'Étudiants', share: 0.4, wants: { price: 0.9, quality: 0.5, features: 0.7 } },
    { id: 'young-adults', name: 'Jeunes actifs', share: 0.4, wants: { price: 0.7, quality: 0.6, features: 0.6 } },
    { id: 'families', name: 'Familles', share: 0.2, wants: { price: 0.8, quality: 0.7, features: 0.4 } },
  ],
  features: [
    { id: 'profiles', name: 'Profils', work: { dev: 110, design: 50 }, value: { students: 7, 'young-adults': 7, families: 6 }, core: true, blurb: 'Une page par personne avec photo et présentation.' },
    { id: 'friends', name: 'Liste d’amis', work: { dev: 130, design: 20 }, value: { students: 9, 'young-adults': 8, families: 7 }, core: true, requires: ['profiles'], blurb: 'Ajouter des amis et voir les amis de ses amis.' },
    { id: 'wall', name: 'Mur et statuts', work: { dev: 90, design: 30 }, value: { students: 8, 'young-adults': 7, families: 5 }, core: true, requires: ['profiles'], blurb: 'Laisser un mot sur la page d’un ami, dire ce qu’on fait.' },
    { id: 'photos', name: 'Albums photos', work: { dev: 110, design: 30 }, value: { students: 8, 'young-adults': 7, families: 9 }, requires: ['profiles'], blurb: 'Partager ses photos et identifier ses amis dessus.' },
    { id: 'messaging', name: 'Messages privés', work: { dev: 90, design: 15 }, value: { students: 7, 'young-adults': 7, families: 6 }, requires: ['friends'], blurb: 'Discuter à deux, loin des regards.' },
    { id: 'groups', name: 'Groupes', work: { dev: 100, design: 20 }, value: { students: 7, 'young-adults': 6, families: 4 }, requires: ['profiles'], blurb: 'Se rassembler autour d’une passion ou d’une école.' },
    { id: 'events', name: 'Événements', work: { dev: 80, design: 20 }, value: { students: 8, 'young-adults': 7, families: 3 }, requires: ['friends'], blurb: 'Inviter ses amis à une soirée et voir qui vient.' },
    { id: 'newsfeed', name: 'Fil d’actualité', work: { dev: 200, design: 30 }, value: { students: 9, 'young-adults': 9, families: 7 }, requires: ['friends', 'wall'], fromYear: 2006.5, blurb: 'Tout ce que font tes amis, en un seul flux.' },
    { id: 'apps', name: 'Applications tierces', work: { dev: 180, sales: 30 }, value: { students: 7, 'young-adults': 5, families: 4 }, requires: ['profiles'], fromYear: 2007.4, blurb: 'Des jeux et des quiz créés par d’autres sociétés.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Copains d’abord', color: '#E8573C', users: 50000, quality: 55, priceLevel: 0.4, marketing: 5000, cash: 600000, techId: 'php4', fromYear: 2004.1 },
    { name: 'Tribu', color: '#2D7FF9', users: 10000, quality: 64, priceLevel: 0.5, marketing: 4000, cash: 1500000, techId: 'php4', fromYear: 2004.8 },
    { name: 'Bande à part', color: '#33A37A', users: 4000, quality: 60, priceLevel: 0.4, marketing: 2000, cash: 400000, techId: 'php5', fromYear: 2006 },
  ],
};

export const video: ProductTypeDef = {
  id: 'video',
  category: 'media',
  name: 'Partage de vidéos',
  blurb: 'Mettre des vidéos en ligne et les regarder dans le navigateur. Tout le monde regarde, mais les serveurs et la bande passante coûtent une fortune.',
  fromYear: 2005.2,
  reach: [[2005.2, 0.05], [2007, 0.4], [2012, 0.6], [2020, 0.7]],
  segments: [
    { id: 'viewers', name: 'Spectateurs', share: 0.85, wants: { price: 0.9, quality: 0.7, features: 0.4 } },
    { id: 'creators', name: 'Créateurs', share: 0.15, wants: { price: 0.5, quality: 0.6, features: 0.9 } },
  ],
  features: [
    { id: 'upload', name: 'Mise en ligne et conversion', work: { dev: 170, design: 20 }, value: { viewers: 3, creators: 9 }, core: true, blurb: 'Envoyer une vidéo, le site la convertit pour tous les navigateurs.' },
    { id: 'player', name: 'Lecteur intégré', work: { dev: 120, design: 50 }, value: { viewers: 9, creators: 6 }, core: true, blurb: 'Regarder sans rien installer, en un clic.' },
    { id: 'channels', name: 'Chaînes', work: { dev: 80, design: 30 }, value: { viewers: 5, creators: 8 }, requires: ['upload'], blurb: 'Chaque créateur a sa page et ses abonnés.' },
    { id: 'comments', name: 'Commentaires et notes', work: { dev: 70, design: 15 }, value: { viewers: 6, creators: 7 }, requires: ['player'], blurb: 'Réagir sous chaque vidéo.' },
    { id: 'embed', name: 'Intégration sur d’autres sites', work: { dev: 60, design: 10 }, value: { viewers: 6, creators: 8 }, requires: ['player'], blurb: 'Les blogs affichent tes vidéos : chaque intégration est une publicité gratuite.' },
    { id: 'recommendations', name: 'Vidéos suggérées', work: { dev: 160, design: 20 }, value: { viewers: 8, creators: 6 }, requires: ['player'], blurb: 'Une vidéo en appelle une autre.' },
    { id: 'hd', name: 'Haute définition', work: { dev: 120, design: 10 }, value: { viewers: 7, creators: 7 }, requires: ['player'], fromYear: 2008, blurb: 'Des images nettes, mais trois fois plus de bande passante.' },
    { id: 'revenue-share', name: 'Partage des revenus avec les créateurs', work: { dev: 100, sales: 40 }, value: { viewers: 2, creators: 10 }, requires: ['channels'], fromYear: 2007.3, blurb: 'Les créateurs touchent une part de la publicité : ils publient davantage.' },
    { id: 'live', name: 'Vidéo en direct', work: { dev: 220, design: 30 }, value: { viewers: 7, creators: 8 }, requires: ['player'], fromYear: 2011, blurb: 'Diffuser en direct à ses abonnés.' },
  ],
  revenueModels: ['ads', 'options'],
  competitors: [
    { name: 'Vidéorama', color: '#E03C3C', users: 20000, quality: 55, priceLevel: 0.4, marketing: 3000, cash: 800000, techId: 'php5', fromYear: 2005.5 },
    { name: 'Clipzone', color: '#3C7BE0', users: 8000, quality: 58, priceLevel: 0.45, marketing: 2000, cash: 500000, techId: 'python', fromYear: 2006 },
  ],
};

export const saas: ProductTypeDef = {
  id: 'saas',
  category: 'business',
  name: 'Logiciel de gestion en ligne (SaaS)',
  blurb: 'Un outil de travail utilisé dans le navigateur et payé au mois. Peu d’utilisateurs, mais des clients qui paient et restent.',
  fromYear: 2006.5,
  reach: [[2006.5, 0.01], [2010, 0.04], [2015, 0.08], [2020, 0.12], [2026, 0.14]],
  segments: [
    { id: 'freelancers', name: 'Indépendants', share: 0.5, wants: { price: 0.9, quality: 0.6, features: 0.5 } },
    { id: 'smb', name: 'PME', share: 0.4, wants: { price: 0.6, quality: 0.7, features: 0.7 } },
    { id: 'corporate', name: 'Grands comptes', share: 0.1, wants: { price: 0.2, quality: 0.9, features: 0.9 } },
  ],
  features: [
    { id: 'core-tool', name: 'Outil principal', work: { dev: 220, design: 60 }, value: { freelancers: 8, smb: 8, corporate: 6 }, core: true, blurb: 'Le cœur du métier : facturation, planning ou gestion de projet.' },
    { id: 'teams', name: 'Comptes d’équipe', work: { dev: 90, design: 20 }, value: { freelancers: 2, smb: 8, corporate: 8 }, core: true, blurb: 'Plusieurs collègues dans le même espace, avec des droits.' },
    { id: 'billing', name: 'Abonnement et facturation', work: { dev: 70, sales: 20 }, value: { freelancers: 5, smb: 5, corporate: 4 }, blurb: 'Payer par carte chaque mois, factures automatiques.' },
    { id: 'integrations', name: 'Connecteurs', work: { dev: 140, sales: 20 }, value: { freelancers: 5, smb: 7, corporate: 8 }, requires: ['core-tool'], blurb: 'Brancher l’outil sur la comptabilité, la messagerie, l’agenda.' },
    { id: 'api', name: 'API publique', work: { dev: 120 }, value: { freelancers: 2, smb: 5, corporate: 9 }, requires: ['core-tool'], blurb: 'Les clients automatisent ce qu’ils veulent.' },
    { id: 'reporting', name: 'Tableaux de bord', work: { dev: 110, design: 40 }, value: { freelancers: 4, smb: 7, corporate: 8 }, requires: ['core-tool'], blurb: 'Des graphiques pour piloter l’activité.' },
    { id: 'sso', name: 'Connexion unique d’entreprise', work: { dev: 90, sales: 20 }, value: { freelancers: 0, smb: 3, corporate: 10 }, requires: ['teams'], blurb: 'Les grands comptes l’exigent pour signer.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 180, design: 60 }, value: { freelancers: 7, smb: 6, corporate: 5 }, requires: ['core-tool'], fromYear: 2010, blurb: 'L’outil dans la poche, en déplacement.' },
  ],
  revenueModels: ['subscription'],
  competitors: [
    { name: 'Gestio', color: '#2B6CB0', users: 3000, quality: 60, priceLevel: 0.5, marketing: 5000, cash: 2000000, techId: 'java', fromYear: 2006.5 },
    { name: 'Planifix', color: '#38A169', users: 1500, quality: 64, priceLevel: 0.55, marketing: 3000, cash: 1200000, techId: 'rails', fromYear: 2007.5 },
    { name: 'Factura', color: '#D69E2E', users: 800, quality: 58, priceLevel: 0.4, marketing: 1500, cash: 400000, techId: 'php5', fromYear: 2009 },
  ],
};

export const mobileApp: ProductTypeDef = {
  id: 'mobile-app',
  category: 'mobile',
  name: 'Application mobile',
  blurb: 'Une application téléchargée sur les nouveaux téléphones tactiles. Le marché naît à peine, tout est à inventer.',
  fromYear: 2008.6,
  reach: [[2008.6, 0.02], [2010, 0.15], [2013, 0.45], [2018, 0.7], [2026, 0.8]],
  segments: [
    { id: 'casual', name: 'Grand public', share: 0.8, wants: { price: 0.9, quality: 0.7, features: 0.4 } },
    { id: 'power', name: 'Utilisateurs intensifs', share: 0.2, wants: { price: 0.4, quality: 0.8, features: 0.9 } },
  ],
  features: [
    { id: 'core-screens', name: 'Écrans principaux', work: { dev: 200, design: 80 }, value: { casual: 8, power: 7 }, core: true, blurb: 'L’essentiel de l’application, pensé pour le doigt.' },
    { id: 'accounts', name: 'Comptes et synchronisation', work: { dev: 100, design: 20 }, value: { casual: 4, power: 8 }, core: true, blurb: 'Retrouver ses données sur un autre téléphone.' },
    { id: 'push', name: 'Notifications', work: { dev: 70, design: 10 }, value: { casual: 6, power: 6 }, requires: ['accounts'], blurb: 'Faire revenir les utilisateurs au bon moment.' },
    { id: 'offline', name: 'Mode hors ligne', work: { dev: 120 }, value: { casual: 4, power: 8 }, requires: ['core-screens'], blurb: 'Fonctionner dans le métro et en avion.' },
    { id: 'in-app', name: 'Achats intégrés', work: { dev: 80, sales: 20 }, value: { casual: 3, power: 6 }, requires: ['accounts'], blurb: 'Vendre des options sans quitter l’application.' },
    { id: 'sharing', name: 'Partage vers les réseaux sociaux', work: { dev: 50, design: 20 }, value: { casual: 7, power: 4 }, requires: ['core-screens'], blurb: 'Chaque partage fait connaître l’application.' },
    { id: 'tablet', name: 'Version tablette', work: { dev: 120, design: 60 }, value: { casual: 5, power: 7 }, requires: ['core-screens'], fromYear: 2010.3, blurb: 'Profiter du grand écran des tablettes.' },
  ],
  revenueModels: ['in-app', 'license', 'ads'],
  competitors: [
    { name: 'Appli Facile', color: '#FF7A45', users: 5000, quality: 58, priceLevel: 0.4, marketing: 2000, cash: 300000, techId: 'java', fromYear: 2008.7 },
    { name: 'Poche', color: '#5A67D8', users: 2000, quality: 63, priceLevel: 0.5, marketing: 3000, cash: 900000, techId: 'rails', fromYear: 2009.5 },
  ],
};

export const marketplace: ProductTypeDef = {
  id: 'marketplace',
  category: 'marketplaces',
  name: 'Place de marché de services',
  blurb: 'Mettre en relation des clients et des prestataires (logement, artisans, cours) et prendre une commission sur chaque réservation.',
  fromYear: 2008.8,
  reach: [[2008.8, 0.02], [2012, 0.12], [2016, 0.25], [2022, 0.32]],
  segments: [
    { id: 'buyers', name: 'Clients', share: 0.8, wants: { price: 0.8, quality: 0.7, features: 0.5 } },
    { id: 'sellers', name: 'Prestataires', share: 0.2, wants: { price: 0.7, quality: 0.6, features: 0.8 } },
  ],
  features: [
    { id: 'offers', name: 'Offres des prestataires', work: { dev: 140, design: 50 }, value: { buyers: 7, sellers: 8 }, core: true, blurb: 'Chaque prestataire décrit son offre, ses prix, ses disponibilités.' },
    { id: 'booking', name: 'Réservation et paiement', work: { dev: 160, design: 30, sales: 20 }, value: { buyers: 8, sellers: 8 }, core: true, requires: ['offers'], blurb: 'Réserver et payer en ligne ; l’argent est reversé après la prestation.' },
    { id: 'reviews', name: 'Avis croisés', work: { dev: 70, design: 20 }, value: { buyers: 8, sellers: 6 }, requires: ['booking'], blurb: 'Clients et prestataires se notent : la confiance s’installe.' },
    { id: 'messaging', name: 'Messagerie', work: { dev: 90, design: 15 }, value: { buyers: 6, sellers: 7 }, requires: ['offers'], blurb: 'Poser ses questions avant de réserver.' },
    { id: 'map-search', name: 'Recherche sur carte', work: { dev: 110, design: 30 }, value: { buyers: 7, sellers: 4 }, requires: ['offers'], blurb: 'Trouver un prestataire près de chez soi.' },
    { id: 'insurance', name: 'Garantie et assurance', work: { dev: 40, sales: 60, management: 20 }, value: { buyers: 7, sellers: 7 }, requires: ['booking'], blurb: 'En cas de problème, la plateforme rembourse.' },
    { id: 'mobile', name: 'Application mobile', work: { dev: 180, design: 60 }, value: { buyers: 7, sellers: 6 }, requires: ['booking'], blurb: 'Réserver depuis son téléphone.' },
  ],
  revenueModels: ['commission'],
  competitors: [
    { name: 'Coup de main', color: '#ED8936', users: 4000, quality: 57, priceLevel: 0.5, marketing: 3000, cash: 700000, techId: 'php5', fromYear: 2009 },
    { name: 'Chez l’habitant', color: '#E53E6B', users: 2500, quality: 62, priceLevel: 0.5, marketing: 4000, cash: 1500000, techId: 'rails', fromYear: 2009.5 },
  ],
};

export const ai: ProductTypeDef = {
  id: 'ai',
  category: 'ai',
  name: 'Assistant IA',
  blurb: 'Un assistant qui comprend le langage et rend service : rédiger, chercher, résumer, agir. La vague la plus rapide de l’histoire du jeu.',
  fromYear: 2022.9,
  reach: [[2022.9, 0.02], [2024, 0.2], [2026, 0.4]],
  segments: [
    { id: 'consumers', name: 'Grand public', share: 0.7, wants: { price: 0.8, quality: 0.8, features: 0.5 } },
    { id: 'pros', name: 'Professionnels', share: 0.3, wants: { price: 0.4, quality: 0.9, features: 0.8 } },
  ],
  features: [
    { id: 'chat', name: 'Conversation', work: { dev: 160, design: 50 }, value: { consumers: 8, pros: 7 }, core: true, blurb: 'Poser une question, obtenir une réponse rédigée.' },
    { id: 'accounts', name: 'Comptes et historique', work: { dev: 80, design: 20 }, value: { consumers: 5, pros: 7 }, core: true, blurb: 'Retrouver ses conversations passées.' },
    { id: 'documents', name: 'Recherche dans tes documents', work: { dev: 150, design: 20 }, value: { consumers: 4, pros: 9 }, requires: ['chat'], blurb: 'L’assistant répond à partir de tes propres fichiers.' },
    { id: 'voice', name: 'Voix', work: { dev: 120, design: 30 }, value: { consumers: 7, pros: 4 }, requires: ['chat'], blurb: 'Parler à l’assistant au lieu d’écrire.' },
    { id: 'team-space', name: 'Espace d’équipe', work: { dev: 100, design: 20, sales: 20 }, value: { consumers: 1, pros: 8 }, requires: ['accounts'], blurb: 'Partager des assistants et des documents entre collègues.' },
    { id: 'agents', name: 'Actions automatiques', work: { dev: 220, design: 30 }, value: { consumers: 6, pros: 9 }, requires: ['chat'], fromYear: 2024.5, blurb: 'L’assistant agit à ta place : réserver, remplir, envoyer.' },
    { id: 'api', name: 'API pour les développeurs', work: { dev: 100 }, value: { consumers: 0, pros: 8 }, requires: ['chat'], blurb: 'Les autres produits branchent ton assistant chez eux.' },
  ],
  revenueModels: ['subscription', 'options'],
  competitors: [
    { name: 'Minerva', color: '#6B46C1', users: 200000, quality: 70, priceLevel: 0.5, marketing: 50000, cash: 50000000, techId: 'python', fromYear: 2022.9 },
    { name: 'Écho', color: '#319795', users: 50000, quality: 64, priceLevel: 0.4, marketing: 15000, cash: 8000000, techId: 'js-modern', fromYear: 2023.3 },
  ],
};

export const LATER_TYPES: ProductTypeDef[] = [blog, social, video, saas, mobileApp, marketplace, ai];
