// Revenue models, offices, roles, traits, recruiting channels and investors.
import type { CampaignChannelDef, InvestorDef, JobChannelDef, OfficeDef, RevenueModelDef, RoleDef, TraitDef } from '../core/types';

export const REVENUE_MODELS: RevenueModelDef[] = [
  { id: 'ads', name: 'Publicité', blurb: 'Des bannières sur les pages : gratuit pour les visiteurs, rapporte selon l’audience.', priceLabel: 'Bannières par page', priceUnit: 'bannières', defaultPrice: 2, minPrice: 0, maxPrice: 5, arpu: 0.12 },
  { id: 'options', name: 'Options payantes', blurb: 'Le service de base est gratuit, certaines options sont payantes (annonce en tête de liste...).', priceLabel: 'Prix d’une option', priceUnit: '€', defaultPrice: 5, minPrice: 1, maxPrice: 30, arpu: 0.15 },
  { id: 'commission', name: 'Commission', blurb: 'Tu prends un pourcentage sur chaque vente ou chaque visite envoyée à un marchand.', priceLabel: 'Commission', priceUnit: '%', defaultPrice: 8, minPrice: 1, maxPrice: 30, arpu: 0.22 },
  { id: 'subscription', name: 'Abonnement', blurb: 'Les utilisateurs paient chaque mois. Moins de monde, mais des revenus réguliers.', priceLabel: 'Prix de l’abonnement', priceUnit: '€ par mois', defaultPrice: 5, minPrice: 1, maxPrice: 200, arpu: 0.3 },
  { id: 'sale', name: 'Vente en ligne', blurb: 'Tu achètes et revends des produits : tu gardes la marge, tu portes le stock et la livraison.', priceLabel: 'Marge sur le prix d’achat', priceUnit: '%', defaultPrice: 25, minPrice: 5, maxPrice: 80, arpu: 0.3 },
  { id: 'license', name: 'Achat unique', blurb: 'Les utilisateurs paient une fois pour obtenir le produit, puis l’utilisent sans limite.', priceLabel: 'Prix d’achat', priceUnit: '€', defaultPrice: 3, minPrice: 0.5, maxPrice: 50, arpu: 0.1 },
  { id: 'premium-sms', name: 'SMS surtaxés', blurb: 'Chaque achat se paie par un SMS ou un appel surtaxé, sans carte bancaire. L’opérateur garde près de la moitié.', priceLabel: 'Prix d’un SMS', priceUnit: '€', defaultPrice: 1.5, minPrice: 0.5, maxPrice: 4.5, arpu: 0.2 },
  { id: 'in-app', name: 'Achats dans l’application', blurb: 'L’application est gratuite ; une petite partie des utilisateurs achète des options, des vies ou des bonus. La boutique d’applications prend sa part.', priceLabel: 'Prix moyen d’un achat', priceUnit: '€', defaultPrice: 2, minPrice: 0.5, maxPrice: 20, arpu: 0.2 },
];

export const OFFICES: OfficeDef[] = [
  { id: 'garage', name: 'Garage', desks: 4, rent: 450, moveCost: 0, comfort: -0.02, blurb: 'Le garage du début : pas cher, pas chauffé, plein d’idées.' },
  { id: 'incubator', name: 'Pépinière d’entreprises', desks: 6, rent: 700, moveCost: 800, comfort: 0.01, blurb: 'Un bureau dans une pépinière : loyer aidé, salle de réunion partagée, voisins qui ont les mêmes soucis que toi.' },
  { id: 'small-office', name: 'Petit bureau', desks: 8, rent: 1400, moveCost: 3000, comfort: 0.02, blurb: 'Un vrai bureau en ville, avec une machine à café.' },
  { id: 'floor', name: 'Plateau', desks: 25, rent: 4500, moveCost: 12000, comfort: 0.04, blurb: 'Un plateau entier, de quoi accueillir une vraie équipe.' },
  { id: 'building', name: 'Immeuble de bureaux', desks: 60, rent: 11000, moveCost: 35000, comfort: 0.05, blurb: 'Plusieurs étages rien que pour toi, avec accueil et cafétéria.' },
  // ambition system: offices of the later stages (Groupe, Géant de la tech), see systems/ambition OFFICE_STAGE
  { id: 'campus', name: 'Campus', desks: 200, rent: 45000, moveCost: 150000, comfort: 0.06, blurb: 'Plusieurs bâtiments, des jardins, une cantine : le siège d’un groupe.' },
  { id: 'tower', name: 'Tour de bureaux', desks: 600, rent: 160000, moveCost: 600000, comfort: 0.06, blurb: 'Une tour entière à ton nom, visible de toute la ville.' },
];

export const ROLES: RoleDef[] = [
  { id: 'founder', name: 'Fondateur', mainSkill: 'management', salary: { junior: 0, confirmed: 0, senior: 0 } },
  { id: 'developer', name: 'Développeur', mainSkill: 'dev', salary: { junior: 1900, confirmed: 2500, senior: 3300 } },
  { id: 'designer', name: 'Designer', mainSkill: 'design', salary: { junior: 1700, confirmed: 2200, senior: 2900 } },
  { id: 'sales', name: 'Commercial', mainSkill: 'sales', salary: { junior: 1800, confirmed: 2400, senior: 3200 } },
  { id: 'marketing', name: 'Marketing', mainSkill: 'sales', salary: { junior: 1800, confirmed: 2300, senior: 3100 } },
  { id: 'support', name: 'Support', mainSkill: 'sales', salary: { junior: 1500, confirmed: 1800, senior: 2200 } },
  { id: 'manager', name: 'Manager', mainSkill: 'management', salary: { junior: 2600, confirmed: 3400, senior: 4500 } },
  // product board: leads the board of 1 (junior), 2 (confirmed) or 3 (senior) products; judgement from management and design
  { id: 'product', name: 'Chef de produit', mainSkill: 'management', salary: { junior: 2400, confirmed: 3200, senior: 4200 } },
  // infrastructure: installs, repairs and maintains the machines, solves server incidents (systems/infra)
  { id: 'sysadmin', name: 'Administrateur système', mainSkill: 'dev', salary: { junior: 2000, confirmed: 2700, senior: 3500 } },
];

export const TRAITS: TraitDef[] = [
  { id: 'fast', name: 'Rapide', blurb: 'Abat beaucoup de travail, pas toujours proprement.', effects: { output: 1.15, bugs: 1.3 } },
  { id: 'careful', name: 'Soigneux', blurb: 'Avance moins vite mais laisse peu de bugs.', effects: { output: 0.9, bugs: 0.6 } },
  { id: 'tireless', name: 'Infatigable', blurb: 'Se fatigue moins vite que les autres.', effects: { energyDrain: 0.7 } },
  { id: 'curious', name: 'Curieux', blurb: 'Apprend vite les nouvelles technologies.', effects: { learning: 1.5 } },
  { id: 'demanding', name: 'Exigeant', blurb: 'Veut être bien payé et le fait savoir.', effects: { salaryAsk: 1.15, morale: -5 } },
  { id: 'loyal', name: 'Fidèle', blurb: 'Attaché à la maison, il ne court pas après chaque offre.', effects: { morale: 5, salaryAsk: 0.95 } },
  { id: 'cheerful', name: 'Bon vivant', blurb: 'Toujours le mot pour rire : garde le moral quand ça tangue.', effects: { morale: 8, output: 0.97 } },
  { id: 'anxious', name: 'Anxieux', blurb: 'Travaille bien mais se ronge les sangs, et s’épuise vite sous pression.', effects: { morale: -4, energyDrain: 1.2, bugs: 0.85 } },
  { id: 'self-taught', name: 'Autodidacte', blurb: 'Pas de diplôme, mais apprend tout seul et ne demande pas la lune.', effects: { learning: 1.3, salaryAsk: 0.9 } },
  { id: 'ambitious', name: 'Ambitieux', blurb: 'Veut aller vite et monter vite : productif, mais gourmand.', effects: { output: 1.1, salaryAsk: 1.1, morale: -2 } },
  { id: 'night-owl', name: 'Oiseau de nuit', blurb: 'Brillant en fin de journée, un peu moins le matin. Se fatigue plus.', effects: { output: 1.05, energyDrain: 1.15 } },
  { id: 'dilettante', name: 'Dilettante', blurb: 'Sympathique et reposé, mais sans grande hâte.', effects: { output: 0.85, energyDrain: 0.8, morale: 3 } },
];

export const JOB_CHANNELS: JobChannelDef[] = [
  { id: 'word', name: 'Bouche-à-oreille', blurb: 'Gratuit, mais lent et peu de candidats.', cost: 0, days: 14, candidates: [1, 2], quality: 0 },
  { id: 'press', name: 'Annonce dans la presse', blurb: 'Une annonce dans un journal spécialisé.', cost: 600, days: 7, candidates: [2, 4], quality: 0 },
  { id: 'agency', name: 'Cabinet de recrutement', blurb: 'Cher, mais les profils sont triés.', cost: 3000, days: 10, candidates: [2, 3], quality: 0.5 },
  { id: 'job-board', name: 'Site d’emploi en ligne', blurb: 'Beaucoup de candidats rapidement, à trier toi-même.', cost: 300, days: 5, candidates: [3, 6], quality: -0.2 },
  { id: 'school', name: 'Relations avec les écoles', blurb: 'Des jeunes diplômés motivés et peu chers, mais il faut les former.', cost: 200, days: 21, candidates: [2, 4], quality: -0.1 },
];

/** Fictional lenders and investors. `country` limits where they operate (none: everywhere). */
export const INVESTORS: InvestorDef[] = [
  // France
  { id: 'confluent', name: 'Banque du Confluent', kind: 'bank', ticket: [5000, 80000], blurb: 'La banque régionale, prudente, qui demande ta caution personnelle.', country: 'fr' },
  { id: 'credit-provinces', name: 'Crédit des Provinces', kind: 'bank', ticket: [10000, 150000], blurb: 'Un réseau mutualiste présent dans chaque ville : lent, mais fidèle à ses clients.', country: 'fr' },
  { id: 'rhone-angels', name: 'Rhône Angels', kind: 'angel', ticket: [30000, 400000], blurb: 'Un club d’entrepreneurs qui investissent leur propre argent dans les jeunes pousses.', country: 'fr' },
  { id: 'seine-angels', name: 'Seine Business Angels', kind: 'angel', ticket: [50000, 500000], blurb: 'D’anciens dirigeants parisiens, exigeants et bien introduits.', country: 'fr' },
  { id: 'calanques-angels', name: 'Calanques Investissement', kind: 'angel', ticket: [20000, 200000], blurb: 'Un petit groupe d’investisseurs du Sud qui aime les projets concrets.', country: 'fr' },
  { id: 'lutece', name: 'Lutèce Ventures', kind: 'fund', ticket: [1000000, 8000000], blurb: 'Un fonds parisien de capital-risque, échaudé par la bulle.', country: 'fr' },
  // Belgium
  { id: 'escaut', name: 'Banque de l’Escaut', kind: 'bank', ticket: [5000, 100000], blurb: 'Une banque belge solide qui finance surtout les PME de la région.', country: 'be' },
  { id: 'meuse-angels', name: 'Meuse Angels', kind: 'angel', ticket: [25000, 300000], blurb: 'Des entrepreneurs wallons et bruxellois qui misent sur les jeunes sociétés.', country: 'be' },
  { id: 'brabant', name: 'Brabant Ventures', kind: 'fund', ticket: [800000, 6000000], blurb: 'Un fonds belge, petit mais actif.', country: 'be' },
  // Switzerland
  { id: 'caisse-leman', name: 'Caisse du Léman', kind: 'bank', ticket: [10000, 150000], blurb: 'Une banque régionale suisse, discrète et très prudente.', country: 'ch' },
  { id: 'cervin-angels', name: 'Cervin Angels', kind: 'angel', ticket: [50000, 600000], blurb: 'Des investisseurs fortunés qui aiment la technologie bien faite.', country: 'ch' },
  { id: 'limmat', name: 'Limmat Capital', kind: 'fund', ticket: [1500000, 12000000], blurb: 'Un fonds zurichois aux poches profondes.', country: 'ch' },
  // Canada
  { id: 'boreale', name: 'Banque Boréale', kind: 'bank', ticket: [5000, 120000], blurb: 'Une banque canadienne qui connaît bien les petites entreprises.', country: 'ca' },
  { id: 'anges-plateau', name: 'Les Anges du Plateau', kind: 'angel', ticket: [25000, 350000], blurb: 'Un réseau d’anges montréalais, proche des universités.', country: 'ca' },
  { id: 'grands-lacs', name: 'Grands Lacs Capital', kind: 'fund', ticket: [1000000, 10000000], blurb: 'Un fonds de Toronto qui investit dans tout le Canada.', country: 'ca' },
  // United States
  { id: 'prairie-bank', name: 'First Prairie Bank', kind: 'bank', ticket: [10000, 200000], blurb: 'Une banque commerciale américaine, rapide mais exigeante.', country: 'us' },
  { id: 'pacific-seed', name: 'Pacific Seed Angels', kind: 'angel', ticket: [50000, 1000000], blurb: 'Des anges de la côte Ouest qui ont déjà vu passer des centaines de start-up.', country: 'us' },
  { id: 'northfield', name: 'Northfield Ventures', kind: 'fund', ticket: [2000000, 20000000], blurb: 'Un grand fonds de capital-risque américain.', country: 'us' },
  // Everywhere
  { id: 'sillon', name: 'Sillon Capital', kind: 'fund', ticket: [1000000, 10000000], blurb: 'Un fonds de capital-risque européen, pour plus tard.' },
  { id: 'atlas-angels', name: 'Réseau Atlas', kind: 'angel', ticket: [20000, 250000], blurb: 'Un réseau d’anges qui investit à distance, dans plusieurs pays.' },
];

/** Marketing channels of each era (campaigns, see systems/products/campaigns.ts). cpa: cost per user won compared with the
 *  era's; awareness: notoriety points per 1 000 € spent; prep: marketing work points to prepare the campaign. */
export const CAMPAIGN_CHANNELS: CampaignChannelDef[] = [
  { id: 'directories', name: 'Référencement', blurb: 'Inscrire le site dans les annuaires et les moteurs de recherche, soigner les mots-clés : peu cher, ça dure.', fromYear: 1995, toYear: 2008, cpa: 0.75, awareness: 3, prep: 14, budget: [300, 3000], days: 60 },
  { id: 'press', name: 'Relations presse', blurb: 'Communiqués, rendez-vous avec les journalistes, démonstrations : beaucoup de travail, peu d’argent, une vraie notoriété.', fromYear: 1995, cpa: 0.6, awareness: 14, prep: 30, budget: [500, 4000], days: 30 },
  { id: 'partners', name: 'Partenariats', blurb: 'Échanges de liens et opérations communes avec des sites voisins : des visiteurs déjà intéressés.', fromYear: 1995, cpa: 0.8, awareness: 4, prep: 22, budget: [1000, 8000], days: 60 },
  { id: 'fair', name: 'Salon professionnel', blurb: 'Un stand sur un salon : cher, mais on y rencontre la presse, des partenaires et des milliers de curieux.', fromYear: 1995, cpa: 1.4, awareness: 9, prep: 30, budget: [4000, 20000], days: 14 },
  { id: 'banners', name: 'Bannières', blurb: 'Acheter de l’espace publicitaire sur les grands portails : rapide et simple, vite oublié.', fromYear: 1995, toYear: 2012, cpa: 1, awareness: 1.5, prep: 8, budget: [1000, 30000], days: 30 },
  { id: 'paid-search', name: 'Mots-clés payants', blurb: 'Des annonces à côté des résultats de recherche, payées au clic : précis, mesurable, mais les enchères montent.', fromYear: 2002, cpa: 0.7, awareness: 1, prep: 10, budget: [500, 40000], days: 30 },
  { id: 'social', name: 'Réseaux sociaux', blurb: 'Une page, des publications et de la publicité ciblée sur les réseaux sociaux.', fromYear: 2007, cpa: 0.65, awareness: 3, prep: 16, budget: [500, 40000], days: 30 },
  { id: 'mobile-ads', name: 'Publicité mobile', blurb: 'Des annonces dans les applications et les boutiques d’applications.', fromYear: 2010, cpa: 0.85, awareness: 1.5, prep: 10, budget: [1000, 60000], days: 30 },
  { id: 'influencers', name: 'Influenceurs', blurb: 'Des créateurs suivis par des milliers de gens présentent ton produit : notoriété forte, résultats inégaux.', fromYear: 2012, cpa: 0.9, awareness: 6, prep: 24, budget: [2000, 50000], days: 30 },
];
