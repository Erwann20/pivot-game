// Static content of the game. SEED written by the engine skeleton so the systems can run and be tested;
// the content agent expands it (and may split it into several files), keeping the ids listed in docs/v1.md.
import type { GameData } from '../core/types';

export const DATA: GameData = {
  techs: [
    { id: 'php4', name: 'PHP 4', category: 'lang', curve: [[1999, 0.15], [2000.5, 0.4], [2004, 0.55], [2008, 0.2], [2011, 0.02]], uncertainty: 0.5, devSpeed: 1.15, capacity: 15, setupCost: 0, monthlyCost: 0, blurb: 'Le langage des sites dynamiques à la mode : simple et rapide à écrire, un peu brouillon.' },
    { id: 'perl', name: 'Perl / CGI', category: 'lang', curve: [[1996, 0.5], [2000, 0.35], [2004, 0.1], [2008, 0.02]], uncertainty: 0.3, devSpeed: 0.9, capacity: 10, setupCost: 0, monthlyCost: 0, blurb: 'Le vétéran des scripts web : puissant, mais de moins en moins de monde le choisit.' },
    { id: 'java', name: 'Java / JSP', category: 'lang', curve: [[1998, 0.2], [2001, 0.45], [2008, 0.45], [2015, 0.3]], uncertainty: 0.3, devSpeed: 0.8, capacity: 25, setupCost: 0, monthlyCost: 0, blurb: 'Solide et taillé pour les gros volumes, mais lent à développer et les profils coûtent cher.' },
    { id: 'mysql', name: 'MySQL', category: 'db', curve: [[1998, 0.1], [2001, 0.4], [2008, 0.6], [2015, 0.45]], uncertainty: 0.3, devSpeed: 1.05, capacity: 20, setupCost: 0, monthlyCost: 0, blurb: 'Base de données libre et gratuite, très répandue chez les sites web.' },
    { id: 'oracle', name: 'Oracle', category: 'db', curve: [[1995, 0.5], [2005, 0.45], [2015, 0.25]], uncertainty: 0.2, devSpeed: 0.9, capacity: 40, setupCost: 15000, monthlyCost: 300, blurb: 'La base des grandes entreprises : très solide, très chère.' },
    { id: 'own-servers', name: 'Serveurs en propre', category: 'hosting', curve: [[1995, 0.6], [2006, 0.5], [2012, 0.2], [2018, 0.05]], uncertainty: 0.1, devSpeed: 1, capacity: 15, setupCost: 2500, monthlyCost: 150, blurb: 'Tu achètes tes machines et tu les installes chez un hébergeur : tout est sous contrôle, tout est à ta charge.' },
    { id: 'shared-hosting', name: 'Hébergement mutualisé', category: 'hosting', curve: [[1997, 0.4], [2005, 0.5], [2012, 0.3], [2020, 0.1]], uncertainty: 0.1, devSpeed: 1.05, capacity: 3, setupCost: 0, monthlyCost: 40, blurb: 'Une petite place sur une machine partagée : presque rien à payer, mais ça sature vite.' },
  ],
  productTypes: [
    {
      id: 'classifieds',
      name: 'Site de petites annonces',
      blurb: 'Des particuliers et des pros publient et consultent des annonces.',
      fromYear: 1998,
      reach: [[2000, 0.15], [2005, 0.3], [2012, 0.4]],
      segments: [
        { id: 'individuals', name: 'Particuliers', share: 0.8, wants: { price: 0.8, quality: 0.5, features: 0.4 } },
        { id: 'pros', name: 'Professionnels', share: 0.2, wants: { price: 0.3, quality: 0.7, features: 0.8 } },
      ],
      features: [
        { id: 'listings', name: 'Publication d’annonces', work: { dev: 160, design: 40 }, value: { individuals: 8, pros: 6 }, core: true, blurb: 'Déposer une annonce avec texte et prix.' },
        { id: 'search', name: 'Recherche par catégorie', work: { dev: 120, design: 30 }, value: { individuals: 7, pros: 5 }, core: true, blurb: 'Trouver une annonce par catégorie et par ville.' },
        { id: 'accounts', name: 'Comptes membres', work: { dev: 90, design: 20 }, value: { individuals: 4, pros: 7 }, blurb: 'Gérer ses annonces depuis un espace personnel.' },
        { id: 'photos', name: 'Photos dans les annonces', work: { dev: 70, design: 30 }, value: { individuals: 7, pros: 6 }, requires: ['listings'], blurb: 'Ajouter jusqu’à trois photos par annonce.' },
        { id: 'messaging', name: 'Messagerie entre membres', work: { dev: 130, design: 30 }, value: { individuals: 6, pros: 5 }, requires: ['accounts'], blurb: 'Contacter un vendeur sans donner son adresse.' },
        { id: 'pro-pages', name: 'Vitrines pour les pros', work: { dev: 110, design: 60 }, value: { individuals: 1, pros: 9 }, requires: ['accounts'], blurb: 'Une page par professionnel avec toutes ses annonces.' },
      ],
      revenueModels: ['ads', 'options'],
      competitors: [
        { name: 'Bazardo', color: '#E8872E', users: 60000, quality: 62, priceLevel: 0.5, marketing: 8000, cash: 900000, techId: 'php4' },
        { name: 'Annoncia', color: '#3F6FE0', users: 25000, quality: 55, priceLevel: 0.45, marketing: 3000, cash: 250000, techId: 'perl' },
        { name: 'Le Grenier', color: '#2FA67F', users: 8000, quality: 48, priceLevel: 0.3, marketing: 500, cash: 40000, techId: 'php4', fromYear: 2000.4 },
      ],
    },
  ],
  revenueModels: [
    { id: 'ads', name: 'Publicité', blurb: 'Des bannières sur les pages : gratuit pour les visiteurs, rapporte selon l’audience.', priceLabel: 'Bannières par page', priceUnit: 'bannières', defaultPrice: 2, minPrice: 0, maxPrice: 5, arpu: 0.12 },
    { id: 'options', name: 'Options payantes', blurb: 'Le service de base est gratuit, certaines options sont payantes (annonce en tête de liste...).', priceLabel: 'Prix d’une option', priceUnit: '€', defaultPrice: 5, minPrice: 1, maxPrice: 30, arpu: 0.15 },
  ],
  countries: [
    {
      id: 'fr',
      name: 'France',
      code: 'FR',
      savings: 40000,
      salaryIndex: 1,
      rentIndex: 1,
      internetUsers: [[2000, 8.5], [2001, 11], [2002, 15], [2003, 19], [2004, 23], [2006, 29], [2010, 40], [2015, 48], [2025, 55]],
      regions: [
        { id: 'idf', name: 'Île-de-France', costIndex: 1.25, investors: 0.9 },
        { id: 'ara', name: 'Rhône-Alpes', costIndex: 1, investors: 0.5 },
        { id: 'paca', name: 'Provence-Alpes-Côte d’Azur', costIndex: 1, investors: 0.35 },
      ],
    },
  ],
  offices: [
    { id: 'garage', name: 'Garage', desks: 4, rent: 450, moveCost: 0, comfort: -0.02, blurb: 'Le garage du début : pas cher, pas chauffé, plein d’idées.' },
    { id: 'small-office', name: 'Petit bureau', desks: 8, rent: 1400, moveCost: 3000, comfort: 0.02, blurb: 'Un vrai bureau en ville, avec une machine à café.' },
    { id: 'floor', name: 'Plateau', desks: 25, rent: 4500, moveCost: 12000, comfort: 0.04, blurb: 'Un plateau entier, de quoi accueillir une vraie équipe.' },
  ],
  roles: [
    { id: 'founder', name: 'Fondateur', mainSkill: 'management', salary: { junior: 0, confirmed: 0, senior: 0 } },
    { id: 'developer', name: 'Développeur', mainSkill: 'dev', salary: { junior: 1900, confirmed: 2500, senior: 3300 } },
    { id: 'designer', name: 'Designer', mainSkill: 'design', salary: { junior: 1700, confirmed: 2200, senior: 2900 } },
    { id: 'sales', name: 'Commercial', mainSkill: 'sales', salary: { junior: 1800, confirmed: 2400, senior: 3200 } },
    { id: 'marketing', name: 'Marketing', mainSkill: 'sales', salary: { junior: 1800, confirmed: 2300, senior: 3100 } },
    { id: 'support', name: 'Support', mainSkill: 'sales', salary: { junior: 1500, confirmed: 1800, senior: 2200 } },
    { id: 'manager', name: 'Manager', mainSkill: 'management', salary: { junior: 2600, confirmed: 3400, senior: 4500 } },
  ],
  traits: [
    { id: 'fast', name: 'Rapide', blurb: 'Abat beaucoup de travail, pas toujours proprement.', effects: { output: 1.15, bugs: 1.3 } },
    { id: 'careful', name: 'Soigneux', blurb: 'Avance moins vite mais laisse peu de bugs.', effects: { output: 0.9, bugs: 0.6 } },
    { id: 'tireless', name: 'Infatigable', blurb: 'Se fatigue moins vite que les autres.', effects: { energyDrain: 0.7 } },
    { id: 'curious', name: 'Curieux', blurb: 'Apprend vite les nouvelles technologies.', effects: { learning: 1.5 } },
    { id: 'demanding', name: 'Exigeant', blurb: 'Veut être bien payé et le fait savoir.', effects: { salaryAsk: 1.15, morale: -5 } },
  ],
  jobChannels: [
    { id: 'word', name: 'Bouche-à-oreille', blurb: 'Gratuit, mais lent et peu de candidats.', cost: 0, days: 14, candidates: [1, 2], quality: 0 },
    { id: 'press', name: 'Annonce dans la presse', blurb: 'Une annonce dans un journal spécialisé.', cost: 600, days: 7, candidates: [2, 4], quality: 0 },
    { id: 'agency', name: 'Cabinet de recrutement', blurb: 'Cher, mais les profils sont triés.', cost: 3000, days: 10, candidates: [2, 3], quality: 0.5 },
  ],
  investors: [
    { id: 'confluent', name: 'Banque du Confluent', kind: 'bank', ticket: [5000, 80000], blurb: 'La banque régionale, prudente, qui demande ta caution personnelle.' },
    { id: 'rhone-angels', name: 'Rhône Angels', kind: 'angel', ticket: [30000, 400000], blurb: 'Un club d’entrepreneurs qui investissent leur propre argent dans les jeunes pousses.' },
    { id: 'sillon', name: 'Sillon Capital', kind: 'fund', ticket: [1000000, 10000000], blurb: 'Un fonds de capital-risque, pour plus tard.' },
  ],
  names: {
    first: ['Léa', 'Karim', 'Inès', 'Hugo', 'Camille', 'Thomas', 'Sarah', 'Julien', 'Nadia', 'Maxime', 'Chloé', 'Mehdi', 'Emma', 'Lucas', 'Yasmine', 'Antoine', 'Manon', 'Romain', 'Sofia', 'Nicolas'],
    last: ['Marchand', 'Benali', 'Morel', 'Petit', 'Durand', 'Lefèvre', 'Garcia', 'Bernard', 'Moreau', 'Haddad', 'Fontaine', 'Roux', 'Nguyen', 'Girard', 'Mercier', 'Blanc', 'Chevalier', 'Diallo', 'Lambert', 'Rousseau'],
  },
};
