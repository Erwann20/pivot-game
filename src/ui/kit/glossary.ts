// Short explanations of the game's concepts, opened by the « ? » next to a word (Concept in help.tsx).
export interface ConceptDef {
  title: string;
  text: string;
}

export const GLOSSARY = {
  services: {
    title: 'Services maison',
    text: 'Tes propres services (régie publicitaire, paiement, hébergement, comptes, mesure d’audience…) que tes produits utilisent au lieu de payer un fournisseur extérieur, et que tu peux vendre à d’autres sociétés, concurrents compris. Tu les construis comme un produit, puis tu les branches sur tes produits.',
  },
  provider: {
    title: 'Fournisseur extérieur',
    text: 'Sans service maison, une société extérieure fait le travail pour tes produits (réseau publicitaire, passerelle de paiement, hébergeur) et prend sa part. Ses tarifs montent avec les années, plus vite quand elle domine son marché.',
  },
  runway: {
    title: 'Runway',
    text: 'Le nombre de mois que ta trésorerie tient au rythme actuel des dépenses et des revenus. Sous 3 mois, il faut agir : couper des coûts, vendre plus ou te financer. Deux fins de mois de suite dans le rouge, c’est la faillite.',
  },
  load: {
    title: 'Ta charge',
    text: 'La part de tes journées prise par tout ce que personne d’autre ne fait à ta place : gérer la société, encadrer, répondre aux utilisateurs, veiller sur les serveurs… Au-delà de 50 % tu t’épuises, au-delà de 65 % tu travailles dans l’urgence. Recruter le bon métier ou nommer des responsables la fait baisser.',
  },
  lead: {
    title: 'Responsable d’équipe',
    text: 'N’importe qui peut encadrer des collègues, même un développeur. Il perd un peu de temps de production pour chaque personne suivie, et son équipe va plus vite, fait moins de bugs et garde le moral. Au-delà de ce qu’il suit bien, toute son équipe ralentit.',
  },
  head: {
    title: 'Responsable de domaine',
    text: 'Technique, produit, marketing ou ventes : il décide à ta place dans son domaine (bugs et dette, priorités des tableaux, campagnes, commerciaux), avec un jugement qui dépend de son management et de son métier. Il y passe 12 % de son temps par domaine.',
  },
  board: {
    title: 'Tableau d’un produit',
    text: 'La liste des cartes à faire sur un produit : nouveautés, améliorations, bugs, dette, performances. Les personnes affectées au tableau prennent la première carte « À faire » qui demande leurs compétences. Un chef de produit peut le piloter à ta place.',
  },
  energy: {
    title: 'Énergie et moral',
    text: 'L’énergie baisse en travaillant et remonte au repos : sous 30, la personne est à bout et produit beaucoup moins. Le moral dépend du salaire, de l’encadrement et de l’ambiance : sous 30, elle risque de partir.',
  },
  quality: {
    title: 'Qualité et satisfaction',
    text: 'La qualité vient des fonctionnalités, des bugs et de la dette. La satisfaction, c’est ce qu’en pensent les utilisateurs : elle baisse avec les bugs, les pannes, la publicité trop présente et une file de support qui déborde. Des utilisateurs mécontents partent et le disent.',
  },
  infra: {
    title: 'Infrastructure',
    text: 'Les machines qui font tourner tes produits : d’abord une offre d’hébergement, puis des serveurs loués, une baie chez un hébergeur, ta salle serveur et un datacenter. Au-delà d’une charge de 100 %, le produit ralentit, des utilisateurs partent et les pannes arrivent.',
  },
  stage: {
    title: 'Étapes',
    text: 'Garage, startup, scale-up, groupe, géant de la tech : chaque étape se franchit avec des utilisateurs, des revenus, une équipe et une réputation. Elle ouvre de nouvelles possibilités (fonds, rachats, pays, Bourse) et augmente les attentes et les risques.',
  },
  fortune: {
    title: 'Fortune',
    text: 'Ton argent perso plus la valeur estimée de tes parts dans la société. Le but du jeu : devenir la plus grosse fortune de la tech.',
  },
} satisfies Record<string, ConceptDef>;

export type ConceptId = keyof typeof GLOSSARY;
