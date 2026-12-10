// The real world around the game: dated news (real events, no real company named as a player of the game)
// and the economic climate curves they announce. Read by systems/world; kept outside GameData on purpose
// (GameData is the content shared with every system, these are only the world's).
import type { Curve, Id, NewsItem } from '../core/types';

export interface HistoryNewsDef {
  id: Id;
  /** [year, month 1-12, day of month] */
  date: [number, number, number];
  /** hour of publication (default 8); events that happen in the afternoon are published then */
  hour?: number;
  title: string;
  body: string;
  /** what it changes in the game, in one sentence */
  effect: string;
  tag: NewsItem['tag'];
  /** CountryDef ids where the news is relevant (default: every country) */
  countries?: Id[];
}

/** Climate factors (1 = normal) read through worldFactor() in systems/world.
 *  investors: appetite of angels and funds (offers, acceptance, valuations)
 *  credit: appetite of banks for loans
 *  ads: advertising revenue per user, on top of the long-term rise of the revenue models
 *  talent: tension of the tech job market (above 1: fewer candidates, higher salary asks) */
export type WorldFactorId = 'investors' | 'credit' | 'ads' | 'talent';

export const WORLD_FACTORS: Record<WorldFactorId, Curve> = {
  investors: [
    [2000, 1.4], [2000.19, 1.5], [2000.29, 0.7], [2000.7, 0.55], [2001.69, 0.4], [2002.77, 0.3], [2003.5, 0.45], [2004.63, 0.65],
    [2006, 0.9], [2007.6, 1], [2008.7, 0.5], [2009.5, 0.55], [2011, 0.9], [2014, 1.2], [2018, 1.4], [2021, 1.6], [2022.45, 0.8],
    [2023.5, 0.7], [2024.5, 0.95], [2026, 1],
  ],
  credit: [[2000, 1], [2001.7, 0.9], [2003, 1], [2007.6, 0.85], [2008.7, 0.6], [2010, 0.8], [2012, 1], [2020.2, 0.9], [2021, 1.1], [2022.5, 0.85], [2026, 0.95]],
  ads: [
    [2000, 1.15], [2000.3, 1.1], [2001, 0.8], [2001.69, 0.65], [2002.5, 0.6], [2003.5, 0.75], [2004.5, 0.95], [2006, 1.1], [2008.5, 1.15],
    [2009.2, 0.9], [2010.5, 1], [2020.2, 0.8], [2020.8, 1.1], [2022.5, 1], [2026, 1],
  ],
  talent: [[2000, 1.2], [2000.5, 1.2], [2001.5, 0.95], [2002.5, 0.85], [2004, 0.95], [2007, 1.05], [2009, 0.9], [2012, 1.1], [2016, 1.25], [2021.5, 1.4], [2023, 1], [2026, 0.95]],
};

const EURO_ZONE = ['fr', 'be'];

export const HISTORY: HistoryNewsDef[] = [
  // ——— 2000 ———
  {
    id: 'y2k',
    date: [2000, 1, 1],
    title: 'Le bug de l’an 2000 n’a pas eu lieu',
    body: 'Les ordinateurs ont passé le cap du 1er janvier sans encombre. Les entreprises, qui ont dépensé des fortunes pour s’y préparer, rouvrent leurs budgets aux projets internet.',
    effect: 'Le web est à la mode : investisseurs et annonceurs ont la main large, pour l’instant.',
    tag: 'tech',
  },
  {
    id: 'megamerger',
    date: [2000, 1, 10],
    title: 'Fusion géante entre un fournisseur d’accès et un groupe de médias',
    body: 'Un fournisseur d’accès à internet américain s’offre l’un des plus grands groupes de médias du monde, pour plus de 160 milliards de dollars. Tout ce qui touche au web vaut de l’or en bourse.',
    effect: 'Les investisseurs sont euphoriques : lever des fonds est facile, tant que ça dure.',
    tag: 'economy',
  },
  {
    id: 'nasdaq-peak',
    date: [2000, 3, 10],
    hour: 16,
    title: 'Le Nasdaq au plus haut',
    body: 'L’indice américain des valeurs technologiques dépasse les 5 000 points : il a doublé en un an. Quelques analystes commencent à parler de bulle.',
    effect: 'Les valorisations n’ont jamais été aussi hautes.',
    tag: 'economy',
  },
  {
    id: 'nasdaq-crash',
    date: [2000, 4, 14],
    hour: 18,
    title: 'Krach du Nasdaq : la bulle internet éclate',
    body: 'En une semaine, l’indice des valeurs technologiques perd un quart de sa valeur. Les jeunes sociétés qui brûlaient leur trésorerie sans revenus ne trouvent plus d’argent.',
    effect: 'Les business angels et les fonds deviennent frileux : moins d’offres, plus de refus, des valorisations en baisse.',
    tag: 'economy',
  },
  {
    id: 'fashion-bust',
    date: [2000, 5, 18],
    title: 'Faillite d’une boutique de mode en ligne vedette',
    body: 'Une boutique de vêtements en ligne européenne, qui avait levé plus de 100 millions de dollars, ferme six mois après son lancement. Le symbole d’une époque qui dépensait sans compter.',
    effect: 'Les investisseurs regardent désormais d’abord tes revenus et ta trésorerie.',
    tag: 'market',
  },
  {
    id: 'umts',
    date: [2000, 8, 17],
    title: 'Les licences de téléphonie mobile de troisième génération s’arrachent',
    body: 'En Allemagne, les enchères des licences UMTS rapportent plus de 50 milliards d’euros à l’État. Les opérateurs s’endettent lourdement pour un internet mobile encore lointain.',
    effect: 'Pas d’effet immédiat : l’internet sur téléphone reste une promesse.',
    tag: 'tech',
  },
  {
    id: 'adsl',
    date: [2000, 10, 2],
    title: 'Le haut débit arrive dans les grandes villes',
    body: 'L’ADSL se déploie : connexion permanente, plus de modem qui grésille ni de facture à la minute. Les abonnés restent en ligne des heures au lieu de quelques minutes.',
    effect: 'Le nombre d’internautes continue de grimper ; les sites lourds (photos, musique) deviennent peu à peu possibles.',
    tag: 'tech',
  },
  {
    id: 'online-christmas',
    date: [2000, 12, 18],
    title: 'Premier vrai Noël en ligne',
    body: 'Les boutiques en ligne enregistrent des ventes record pour les fêtes, malgré des colis livrés en retard et des clients encore méfiants envers le paiement par carte.',
    effect: 'Le commerce en ligne progresse : boutiques et comparateurs touchent un peu plus d’internautes chaque année.',
    tag: 'market',
  },
  // ——— 2001 ———
  {
    id: 'wiki',
    date: [2001, 1, 15],
    title: 'Une encyclopédie que tout le monde peut modifier',
    body: 'Un site propose d’écrire une encyclopédie à plusieurs, ouverte à tous. Beaucoup ricanent ; d’autres y voient la force des contenus créés par les internautes eux-mêmes.',
    effect: 'Aucun effet direct : un signal sur la puissance des communautés.',
    tag: 'tech',
  },
  {
    id: 'layoffs',
    date: [2001, 3, 12],
    title: 'Les start-up licencient à tour de bras',
    body: 'Le Nasdaq repasse sous les 2 000 points et les plans sociaux se succèdent dans les jeunes pousses de l’internet. Des développeurs expérimentés se retrouvent sur le marché du travail.',
    effect: 'Recruter devient plus facile : plus de candidats, des prétentions salariales plus raisonnables.',
    tag: 'economy',
  },
  {
    id: 'sept-11',
    date: [2001, 9, 11],
    hour: 15,
    title: 'Attentats aux États-Unis',
    body: 'Des avions de ligne détournés frappent New York et Washington. Des milliers de morts. Les marchés américains ferment pour plusieurs jours ; le monde entier est sous le choc.',
    effect: 'Annonceurs et investisseurs gèlent leurs dépenses : la publicité rapporte moins et les levées de fonds se raréfient pendant des mois.',
    tag: 'economy',
  },
  {
    id: 'windows-xp',
    date: [2001, 10, 25],
    title: 'Windows XP arrive dans les magasins',
    body: 'Le nouveau système de Microsoft équipe les PC vendus pour les fêtes. Plus stable, plus coloré, il donne envie à beaucoup de foyers de s’équiper.',
    effect: 'Pas d’effet direct : les foyers s’équipent et le nombre d’internautes continue de monter.',
    tag: 'tech',
  },
  {
    id: 'energy-fraud',
    date: [2001, 12, 2],
    title: 'Un géant américain de l’énergie s’effondre',
    body: 'L’une des plus grosses entreprises américaines fait faillite après des années de comptes maquillés. La confiance dans les chiffres publiés vole en éclats.',
    effect: 'Les investisseurs épluchent les comptes plus que jamais avant de signer.',
    tag: 'economy',
  },
  {
    id: 'euro-kits',
    date: [2001, 12, 14],
    title: 'Premiers sachets d’euros',
    body: 'Les Français découvrent les pièces en euros dans des sachets de 15,24 € vendus 100 francs dans les banques et les bureaux de poste.',
    effect: 'Aucun effet : tes comptes sont tenus en euros depuis le début.',
    tag: 'economy',
    countries: ['fr'],
  },
  // ——— 2002 ———
  {
    id: 'euro',
    date: [2002, 1, 1],
    title: 'Le passage à l’euro',
    body: 'Les billets et les pièces en euros remplacent les monnaies nationales dans douze pays européens. Les commerçants rendent la monnaie en euros, les clients convertissent tout de tête.',
    effect: 'Rien ne change dans tes comptes, déjà tenus en euros.',
    tag: 'economy',
    countries: EURO_ZONE,
  },
  {
    id: 'search-leader',
    date: [2002, 5, 15],
    title: 'Un moteur de recherche au design dépouillé s’impose',
    body: 'Une page blanche, un champ de recherche, des résultats d’une pertinence inédite : un moteur né dans un garage californien devient le plus utilisé du monde.',
    effect: 'Être bien classé dans les moteurs devient le premier moyen d’attirer des visiteurs gratuitement.',
    tag: 'market',
  },
  {
    id: 'telecom-fraud',
    date: [2002, 7, 21],
    title: 'Faillite record d’un opérateur télécom américain',
    body: 'Un géant américain des télécommunications fait faillite après une fraude comptable de plusieurs milliards de dollars. Les valeurs télécoms et internet replongent.',
    effect: 'Le climat reste glacial : les investisseurs ne financent presque plus de jeunes sociétés.',
    tag: 'economy',
  },
  {
    id: 'nasdaq-bottom',
    date: [2002, 10, 9],
    hour: 18,
    title: 'Le Nasdaq touche le fond',
    body: 'L’indice des valeurs technologiques a perdu près de 80 % depuis son sommet de mars 2000. Des centaines de start-up ont disparu.',
    effect: 'Les levées de fonds sont au plus bas, mais les survivants ont moins de concurrents.',
    tag: 'economy',
  },
  {
    id: 'adsl-30',
    date: [2002, 11, 4],
    title: 'L’ADSL illimité passe sous les 30 € par mois',
    body: 'Les fournisseurs d’accès se livrent une guerre des prix. Le haut débit devient abordable pour les familles.',
    effect: 'Les internautes passent plus de temps en ligne : les sites gourmands en images deviennent viables.',
    tag: 'market',
    countries: ['fr'],
  },
  // ——— 2003 ———
  {
    id: 'iraq',
    date: [2003, 3, 20],
    title: 'Début de la guerre en Irak',
    body: 'Une coalition menée par les États-Unis entre en guerre contre l’Irak. Les marchés hésitent, le pétrole grimpe.',
    effect: 'Les investisseurs restent prudents quelques mois de plus.',
    tag: 'economy',
  },
  {
    id: 'music-store',
    date: [2003, 4, 28],
    title: 'La musique se vend en ligne, 99 cents le titre',
    body: 'Un fabricant d’ordinateurs ouvre aux États-Unis un magasin de musique en ligne. Les internautes, habitués au téléchargement gratuit, se mettent à payer.',
    effect: 'Payer en ligne devient normal : un signal pour les abonnements et les options payantes.',
    tag: 'market',
  },
  {
    id: 'blaster',
    date: [2003, 8, 11],
    title: 'Un ver informatique paralyse des centaines de milliers de PC',
    body: 'Le ver Blaster se répand tout seul d’ordinateur en ordinateur par une faille de Windows. Entreprises et particuliers découvrent le prix de la sécurité.',
    effect: 'Les piratages font la une : ton produit risque davantage d’être visé.',
    tag: 'tech',
  },
  {
    id: 'voip',
    date: [2003, 8, 29],
    title: 'Téléphoner gratuitement par internet',
    body: 'Un petit logiciel venu d’Europe du Nord permet d’appeler partout dans le monde, gratuitement, d’ordinateur à ordinateur.',
    effect: 'Aucun effet direct : un signal pour tous ceux qui vivent de services payants que le web peut rendre gratuits.',
    tag: 'tech',
  },
  // ——— 2004 ———
  {
    id: 'campus-network',
    date: [2004, 2, 4],
    title: 'Un réseau social pour étudiants naît sur un campus américain',
    body: 'Lancé depuis une chambre d’étudiant, un site qui réunit les élèves d’une université conquiert en quelques semaines les campus voisins.',
    effect: 'Signal : les sites où l’on retrouve ses amis attirent beaucoup de monde.',
    tag: 'market',
  },
  {
    id: 'webmail-1go',
    date: [2004, 4, 1],
    title: 'Un webmail gratuit avec 1 Go de stockage',
    body: 'Le moteur de recherche le plus utilisé lance une messagerie gratuite cent fois plus grande que celles de ses concurrents. Beaucoup croient d’abord à un poisson d’avril.',
    effect: 'Le stockage ne coûte presque plus rien : les internautes s’attendent à des services plus généreux.',
    tag: 'tech',
  },
  {
    id: 'search-ipo',
    date: [2004, 8, 19],
    hour: 16,
    title: 'Le premier moteur de recherche entre en bourse',
    body: 'Introduit à 85 dollars l’action, il vaut plus de 23 milliards de dollars dès le premier jour. La preuve qu’une société internet peut gagner beaucoup d’argent.',
    effect: 'La confiance revient doucement : les investisseurs rouvrent leur porte aux sociétés qui ont des revenus.',
    tag: 'economy',
  },
  {
    id: 'web-2-0',
    date: [2004, 10, 5],
    title: 'On parle désormais de « Web 2.0 »',
    body: 'Une conférence à San Francisco popularise l’expression : un web où les internautes créent eux-mêmes le contenu, commentent et partagent.',
    effect: 'Les investisseurs s’intéressent de nouveau aux sites communautaires : blogs, réseaux sociaux, partage.',
    tag: 'tech',
  },
  {
    id: 'firefox',
    date: [2004, 11, 9],
    title: 'Un navigateur libre défie le monopole',
    body: 'Firefox 1.0 sort et se télécharge des millions de fois en quelques semaines. Les sites conçus pour un seul navigateur s’affichent mal ailleurs.',
    effect: 'Le design et la qualité de tes pages comptent davantage.',
    tag: 'tech',
  },
  // ——— 2005 ———
  {
    id: 'ajax',
    date: [2005, 2, 18],
    title: 'Des pages web qui ne se rechargent plus',
    body: 'Un article baptise « AJAX » une technique qui rend les sites aussi réactifs que des logiciels. Les cartes qu’on fait glisser à la souris fascinent.',
    effect: 'Les utilisateurs attendent des interfaces plus fluides : le design pèse davantage.',
    tag: 'tech',
  },
  {
    id: 'social-deal',
    date: [2005, 7, 18],
    title: 'Un réseau social racheté 580 millions de dollars',
    body: 'Un magnat des médias rachète le réseau social préféré des adolescents américains et des musiciens.',
    effect: 'Les sites communautaires valent de l’or : les offres de rachat se multiplient.',
    tag: 'market',
  },
  // ——— 2006 ———
  {
    id: 'microblog',
    date: [2006, 7, 15],
    title: 'Raconter sa vie en 140 caractères',
    body: 'Un service américain propose de publier de très courts messages, lisibles par tous. Personne ne sait encore à quoi ça sert.',
    effect: 'Signal : la conversation en ligne devient instantanée.',
    tag: 'tech',
  },
  {
    id: 'video-deal',
    date: [2006, 10, 9],
    hour: 18,
    title: 'Un site de vidéos racheté 1,65 milliard de dollars',
    body: 'Le géant de la recherche s’offre un site de partage de vidéos fondé il y a moins de deux ans.',
    effect: 'Les sites à forte audience trouvent preneur à prix d’or : les investisseurs reviennent en force.',
    tag: 'market',
  },
  // ——— later, more briefly ———
  {
    id: 'touch-phone',
    date: [2007, 1, 9],
    hour: 18,
    title: 'Un téléphone tout en écran tactile',
    body: 'Un fabricant californien présente un téléphone sans clavier, avec un vrai navigateur web. Les opérateurs sont sceptiques, le public fasciné.',
    effect: 'Signal : l’internet mobile pourrait enfin décoller.',
    tag: 'tech',
  },
  {
    id: 'subprimes',
    date: [2007, 8, 9],
    title: 'Crise des subprimes : les banques se méfient',
    body: 'Une grande banque française gèle trois fonds exposés aux crédits immobiliers américains à risque. Les banques cessent de se prêter entre elles.',
    effect: 'Les banques durcissent leurs conditions de prêt.',
    tag: 'economy',
  },
  {
    id: 'app-store',
    date: [2008, 7, 10],
    title: 'Une boutique d’applications pour téléphones ouvre',
    body: 'Les possesseurs de téléphones tactiles peuvent désormais installer des applications créées par n’importe quel développeur.',
    effect: 'Signal : un nouveau marché s’ouvre bientôt, celui des applications mobiles.',
    tag: 'tech',
  },
  {
    id: 'bank-collapse',
    date: [2008, 9, 15],
    title: 'Une grande banque d’affaires américaine fait faillite',
    body: 'La chute d’une banque centenaire de Wall Street déclenche une panique mondiale. Les bourses s’effondrent.',
    effect: 'Les banques ne prêtent presque plus et les investisseurs se replient : lever des fonds devient très difficile.',
    tag: 'economy',
  },
  {
    id: 'bitcoin',
    date: [2009, 1, 3],
    title: 'Une monnaie électronique sans banque',
    body: 'Un mystérieux inconnu lance le bitcoin, une monnaie numérique qui ne dépend d’aucune banque centrale.',
    effect: 'Aucun effet pour l’instant.',
    tag: 'tech',
  },
  {
    id: 'tablet',
    date: [2010, 4, 3],
    title: 'La tablette tactile arrive',
    body: 'Après le téléphone, le même fabricant lance une tablette. Les écrans se multiplient dans les foyers.',
    effect: 'Signal : les produits devront s’adapter à toutes les tailles d’écran.',
    tag: 'tech',
  },
  {
    id: 'photo-app-deal',
    date: [2012, 4, 9],
    title: 'Une application photo rachetée un milliard de dollars',
    body: 'Le plus grand réseau social s’offre une application de partage de photos qui compte treize salariés.',
    effect: 'Les investisseurs se battent pour les applications mobiles à forte croissance.',
    tag: 'market',
  },
  {
    id: 'unicorns',
    date: [2013, 11, 2],
    title: 'L’ère des « licornes »',
    body: 'Une investisseuse américaine baptise « licornes » les jeunes sociétés valorisées plus d’un milliard de dollars. Elles se multiplient.',
    effect: 'L’argent abonde : les levées sont plus grosses et plus faciles.',
    tag: 'economy',
  },
  {
    id: 'gdpr',
    date: [2018, 5, 25],
    title: 'Le RGPD entre en vigueur',
    body: 'Le règlement européen sur la protection des données oblige chaque site à expliquer ce qu’il fait des informations de ses utilisateurs.',
    effect: 'Protéger les données des utilisateurs devient une obligation, contrôlée et sanctionnée.',
    tag: 'economy',
    countries: EURO_ZONE,
  },
  {
    id: 'lockdown',
    date: [2020, 3, 17],
    title: 'Le monde se confine',
    body: 'Face à l’épidémie de Covid-19, des milliards de personnes restent chez elles. Le travail à distance se généralise en quelques jours.',
    effect: 'La publicité chute quelques mois, puis le numérique s’envole : commerce en ligne, visioconférence, outils de travail.',
    tag: 'economy',
  },
  {
    id: 'rate-hikes',
    date: [2022, 6, 15],
    title: 'La hausse des taux refroidit la tech',
    body: 'Les banques centrales relèvent leurs taux pour freiner l’inflation. Les valorisations des sociétés technologiques fondent.',
    effect: 'Les investisseurs exigent de la rentabilité : lever des fonds redevient difficile.',
    tag: 'economy',
  },
  {
    id: 'chat-ai',
    date: [2022, 11, 30],
    title: 'Un assistant conversationnel stupéfie le monde',
    body: 'Une start-up californienne ouvre au public un agent conversationnel capable de rédiger, de coder et de répondre à tout. Un million d’utilisateurs en cinq jours.',
    effect: 'Signal : une nouvelle vague arrive, celle de l’IA générative.',
    tag: 'tech',
  },
  {
    id: 'ai-agents',
    date: [2025, 1, 15],
    title: 'L’année des agents IA',
    body: 'Les assistants IA ne se contentent plus de répondre : ils agissent, codent et enchaînent les tâches tout seuls.',
    effect: 'Signal : de petites équipes bien outillées rivalisent avec de grosses sociétés.',
    tag: 'tech',
  },
];
