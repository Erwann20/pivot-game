// Names of invented features, by angle, filled with the words of the product's world (« annonces », « joueurs »...).
// Templates avoid French agreements that depend on the noun. Era-bound ideas carry the years they make sense.
import type { Id, InventionAngle } from '../core/types';

export interface NameWords {
  /** what the product deals in, plural: « annonces », « articles » */
  items: string;
  /** the people who use it, plural: « membres », « clients » */
  members: string;
}

export const CATEGORY_WORDS: Record<Id, NameWords> = {
  commerce: { items: 'produits', members: 'clients' },
  marketplaces: { items: 'annonces', members: 'membres' },
  media: { items: 'articles', members: 'lecteurs' },
  community: { items: 'discussions', members: 'membres' },
  search: { items: 'résultats', members: 'internautes' },
  'web-services': { items: 'documents', members: 'utilisateurs' },
  business: { items: 'dossiers', members: 'clients' },
  finance: { items: 'opérations', members: 'clients' },
  travel: { items: 'offres', members: 'voyageurs' },
  jobs: { items: 'offres', members: 'candidats' },
  health: { items: 'conseils', members: 'patients' },
  games: { items: 'parties', members: 'joueurs' },
  mobile: { items: 'contenus', members: 'abonnés' },
  ai: { items: 'réponses', members: 'utilisateurs' },
};

/** types whose words differ from their category's */
export const TYPE_WORDS: Record<Id, NameWords> = {
  video: { items: 'vidéos', members: 'créateurs' },
  music: { items: 'morceaux', members: 'auditeurs' },
  podcast: { items: 'épisodes', members: 'auditeurs' },
  photo: { items: 'photos', members: 'membres' },
  dating: { items: 'profils', members: 'célibataires' },
  blog: { items: 'billets', members: 'auteurs' },
  webmail: { items: 'messages', members: 'utilisateurs' },
  'job-board': { items: 'offres d’emploi', members: 'candidats' },
  'real-estate': { items: 'biens', members: 'acheteurs' },
  'restaurant-booking': { items: 'restaurants', members: 'gourmets' },
  'food-delivery': { items: 'plats', members: 'clients' },
  'ride-hailing': { items: 'courses', members: 'passagers' },
  'city-guide': { items: 'sorties', members: 'lecteurs' },
  maps: { items: 'itinéraires', members: 'internautes' },
  ticketing: { items: 'billets', members: 'spectateurs' },
  elearning: { items: 'cours', members: 'élèves' },
  tutoring: { items: 'exercices', members: 'élèves' },
  'online-broker': { items: 'ordres', members: 'investisseurs' },
  crypto: { items: 'ordres', members: 'investisseurs' },
  encyclopedia: { items: 'articles', members: 'contributeurs' },
};

export const DEFAULT_WORDS: NameWords = { items: 'contenus', members: 'utilisateurs' };

export interface NameTemplate {
  t: string;
  from?: number;
  to?: number;
}

/** {items} and {members} are replaced by the product's words */
export const NAME_TEMPLATES: Record<InventionAngle, NameTemplate[]> = {
  attract: [
    { t: 'Parrainage entre {members}' },
    { t: 'Inscription en un clic' },
    { t: 'Page de découverte des {items}' },
    { t: 'Partage des {items} par e-mail' },
    { t: 'Classement des {items} les plus populaires' },
    { t: 'Visite guidée pour les nouveaux {members}' },
    { t: 'Module à intégrer sur d’autres sites' },
    { t: 'Sélection de la semaine' },
    { t: 'Concours et cadeaux pour les {members}' },
    { t: 'Aperçu sans inscription' },
    { t: 'Partage sur les réseaux sociaux', from: 2006.5 },
    { t: 'Connexion avec un compte de réseau social', from: 2009 },
    { t: 'Recherche vocale', from: 2012 },
    { t: 'Suggestions de {items} par IA', from: 2023 },
    { t: 'Vidéos de démonstration', from: 2005.5 },
  ],
  retain: [
    { t: 'Lettre d’information personnalisée' },
    { t: 'Favoris et listes de {items}' },
    { t: 'Historique de consultation' },
    { t: 'Programme de fidélité' },
    { t: 'Badges et niveaux pour les {members}' },
    { t: 'Alertes personnalisées' },
    { t: 'Profils enrichis pour les {members}' },
    { t: 'Tableau de bord personnel' },
    { t: 'Rappels par e-mail' },
    { t: 'Espace d’entraide entre {members}' },
    { t: 'Notifications sur le téléphone', from: 2009 },
    { t: 'Synchronisation entre appareils', from: 2010 },
    { t: 'Récapitulatif de l’année', from: 2016 },
    { t: 'Mode sombre', from: 2019 },
  ],
  monetize: [
    { t: 'Offre premium' },
    { t: 'Mise en avant payante des {items}' },
    { t: 'Abonnement annuel à prix réduit' },
    { t: 'Espace publicitaire ciblé' },
    { t: 'Options payantes pour les {members}' },
    { t: 'Pack découverte à petit prix' },
    { t: 'Paiement en plusieurs fois' },
    { t: 'Offre pour les entreprises' },
    { t: 'Statistiques détaillées payantes' },
    { t: 'Partenariats avec des marques' },
    { t: 'Achats intégrés', from: 2009 },
    { t: 'Pourboires aux {members}', from: 2014 },
  ],
  segment: [
    { t: 'Version en plusieurs langues' },
    { t: 'Espace pour les professionnels' },
    { t: 'Offre pour les étudiants' },
    { t: 'Version simplifiée pour les débutants' },
    { t: 'Accessibilité pour les malvoyants' },
    { t: 'Espace pour les familles' },
    { t: 'Offre pour les seniors' },
    { t: 'Version pour les écoles' },
    { t: 'Ouverture aux pays voisins' },
    { t: 'Version pour les associations' },
    { t: 'Version pour téléphone', from: 2008 },
    { t: 'Application pour tablette', from: 2010.4 },
  ],
  reliability: [
    { t: 'Cache des pages les plus vues' },
    { t: 'Sauvegardes automatiques' },
    { t: 'Recherche plus rapide' },
    { t: 'Surveillance des serveurs jour et nuit' },
    { t: 'Pages plus légères' },
    { t: 'Protection contre le spam' },
    { t: 'Chiffrement des données' },
    { t: 'Base de données répliquée' },
    { t: 'Mode dégradé en cas de panne' },
    { t: 'Tests automatiques' },
    { t: 'Réseau de diffusion de contenu', from: 2004 },
    { t: 'Mise à l’échelle automatique', from: 2009 },
  ],
};
