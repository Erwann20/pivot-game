# Pivot — spec produit

Version 0.2 — 10 décembre 2026 — statut : à valider
Titre de travail : **Pivot** (le mot du jargon startup pour « changer de cap », qui colle aux paris technologiques du jeu)

## 1. Vision

Un jeu de gestion solo dans lequel le joueur incarne un entrepreneur tech qui part de rien, au début des années 2000. Il construit des produits, recrute, lève des fonds et affronte des concurrents, tout en traversant vingt-cinq ans de révolutions technologiques : web, réseaux sociaux, smartphone, cloud, no-code, puis agents IA. À chaque vague, il doit décider s'il parie dessus ou s'il reste sur ce qu'il maîtrise.

À côté de l'entreprise, il fait fructifier et dépense sa fortune personnelle. Son but : devenir le plus riche possible.

Le jeu est original : il reprend les mécaniques du genre « tycoon de startup », avec son propre univers, son propre nom et sa propre identité visuelle.

## 2. Cadre du projet

| Sujet | Décision |
|---|---|
| Plateforme | Application web, utilisable sur téléphone, tablette et desktop |
| Mode de jeu | Solo, contre des concurrents simulés |
| Rythme | Temps réel au jour le jour, avec pause et vitesses |
| Époque | Départ au début des années 2000, puis progression jusqu'à nos jours et au-delà |
| Représentation | Le bureau et les employés sont visibles à l'écran en vraie 3D (three.js, comme MMA Life et Dayward), vus de trois quarts et de haut, complétés par des panneaux de gestion. Style retenu le 10/12/2026 : « Figurine douce » (figurines mates et rondes de 3,4 têtes, aucun contour, lumière chaude, ombres douces, palette pastel, pièce posée dans le vide). Référence : prototype `style.html` et captures dans `docs/da/` |
| Ton | Réaliste : ordres de grandeur crédibles, mécanismes proches du monde réel |
| Monde | Monde réel (vrais pays, vraies technologies, grands événements historiques) ; entreprises et personnes fictives |
| Langue | Français d'abord, structure prête pour d'autres langues |
| Ambition | Projet personnel : pas de monétisation, comptes et hébergement simples |

## 3. Piliers

1. **Équipe** : recruter, organiser le travail, puis déployer des agents IA quand ils arrivent.
2. **Produit** : concevoir des produits fonctionnalité par fonctionnalité et les faire vivre.
3. **Technologie** : choisir sur quoi on construit, et quand prendre le risque de changer.
4. **Finances** : gérer la trésorerie, lever des fonds, arbitrer entre dilution et croissance.
5. **Marché** : se battre contre des concurrents pour des clients, encaisser les imprévus.

Un fil relie le tout : **la fortune personnelle**, qui sert de score et se gère à côté de l'entreprise.

## 4. Boucle de jeu

- **Jour par jour** : affecter le fondateur et l'équipe à des tâches, suivre l'avancement, réagir aux événements.
- **Semaine par semaine** : livrer une fonctionnalité, corriger des bugs, recruter, ajuster prix et marketing.
- **Mois par mois** : lire les comptes, payer les salaires, surveiller le runway.
- **Année par année** : lancer un produit, lever un tour, parier ou non sur une nouvelle technologie, investir son argent personnel.

## 5. Déroulé d'une partie

| Phase | Situation | Enjeux |
|---|---|---|
| 1. Seul | Le fondateur travaille lui-même, sans argent ni équipe | Sortir un premier produit, trouver les premiers clients |
| 2. Première équipe | Premiers revenus, premiers recrutements | Déléguer, tenir la trésorerie, première levée |
| 3. Croissance | Plusieurs produits, équipes structurées, tours de financement | Dilution, qualité, concurrence, migrations technologiques |
| 4. Fortune | Dividendes, revente de parts, investissements personnels | Immobilier, crypto, participations, train de vie |
| 5. Empire | Revente ou entrée en bourse, nouvelles sociétés, holding | Rester dans la course à chaque nouvelle vague |

## 6. Systèmes de jeu

### 6.1 Temps

- Le jeu se joue **au jour le jour** : la journée est l'unité visible, avec des heures de travail qui s'écoulent et des tâches qui avancent sous les yeux du joueur.
- Pause à tout moment, et plusieurs vitesses.
- Les événements importants mettent le jeu en pause automatiquement (réglable).
- Hypothèse d'échelle : 1 jour ≈ 12 secondes à vitesse normale, soit 1 mois ≈ 6 minutes et 1 an ≈ 1 h 10. À vitesse maximale, une année dure environ 20 minutes. À ajuster en jouant.

### 6.2 Époques et vagues technologiques

La partie commence en 2000 et le monde évolue avec le calendrier. Chaque période ouvre de nouveaux types de produits, de nouvelles technologies et de nouveaux placements, et apporte ses crises.

| Période | Vague | Ce que ça change dans le jeu |
|---|---|---|
| 2000 – 2004 | Web naissant, éclatement de la bulle internet | Sites web, e-commerce, portails. Serveurs physiques à acheter. Investisseurs frileux après le krach |
| 2004 – 2008 | Web 2.0, réseaux sociaux | Produits communautaires, publicité en ligne, premiers frameworks web modernes |
| 2008 – 2013 | Smartphone, cloud, crise financière | Applications mobiles, hébergement à la demande, SaaS. Crise de 2008 sur l'immobilier et le financement. Naissance des cryptomonnaies |
| 2013 – 2019 | SaaS, marketplaces, argent abondant | Grosses levées, licornes, frameworks JavaScript modernes, premiers outils no-code, bulles crypto |
| 2020 – 2024 | Télétravail, IA générative | Recrutement à distance, boom puis correction du marché tech, assistants IA |
| 2025 et après | Agents IA | Agents autonomes (voir 6.6). Au-delà du présent, le jeu continue avec des technologies fictives |

Le coût de la vie, les salaires et les valorisations évoluent avec l'époque.

### 6.3 Paris technologiques

Chaque produit repose sur une **pile technique** choisie à sa création : langage et framework, hébergement (serveurs en propre ou cloud), et manière de produire (code sur mesure, no-code, plus tard agents IA).

- Chaque technologie a un **cycle de vie** : émergente → en vogue → dominante → déclinante → obsolète. Le joueur ne connaît pas l'avenir : il voit des signaux (presse, adoption, avis de ses développeurs).
- Une technologie influence la vitesse de développement, la capacité à monter en charge, le coût, et le **vivier de talents** : les développeurs ont des compétences par technologie, plus ou moins rares et chères selon l'époque.
- **Parier tôt** sur une technologie émergente donne un avantage si elle s'impose (productivité, talents motivés, produit plus moderne). Si elle fait un flop, il faut migrer.
- **Rester** sur une technologie déclinante coûte de plus en plus cher : recrutement difficile, dette technique qui gonfle, produit qui vieillit.
- **Migrer** un produit est un chantier : du temps, des bugs, des développeurs à former ou à remplacer.
- Le **no-code** permet de lancer vite et sans développeur, mais plafonne en fonctionnalités et en montée en charge, et rend dépendant d'une plateforme (hausse de prix, fermeture).
- Les compétences du fondateur et des employés sont liées aux technologies : se former prend du temps.

Exemples de dilemmes : rester sur PHP ou basculer vers une pile JavaScript moderne ; tout miser sur le no-code quelques années avant l'arrivée des agents IA ; acheter ses serveurs ou passer au cloud ; refaire son site en application mobile en 2009.

Hypothèse : les grandes vagues suivent l'histoire réelle (web, mobile, cloud, IA), mais à l'intérieur de chaque vague, les technologies gagnantes varient en partie d'une partie à l'autre. Sinon un joueur qui connaît l'histoire ne prend aucun risque.

### 6.4 Fondateur

- Le joueur crée son personnage : nom, pays, région, et une répartition de points entre compétences (développement, design, vente / marketing, management).
- Le fondateur est une ressource de travail : son temps est limité et se répartit entre produire, vendre, recruter et encadrer.
- Plus l'entreprise grandit, plus son temps part dans le management : il faut déléguer.
- Ses compétences progressent avec la pratique.

### 6.5 Produits

- Le joueur choisit un **type de produit** parmi ceux que l'époque permet (site e-commerce et portail en 2000, réseau social vers 2004, application mobile à partir de 2008, SaaS, marketplace, produit IA...). Chaque type a son marché, son modèle de revenus et ses fonctionnalités possibles.
- Un produit se construit en **fonctionnalités**. Chacune demande une quantité de travail par compétence (dev, design, data...) et apporte de la valeur sur certains segments de clients.
- Chaque produit a une **qualité**, des **bugs** et une **dette technique**. Aller vite dégrade la qualité ; la dette ralentit les développements suivants tant qu'elle n'est pas remboursée.
- **Infrastructure** : le coût d'hébergement suit le nombre d'utilisateurs ; une infrastructure sous-dimensionnée provoque des pannes et de la perte de clients.
- **Prix et modèle de revenus** : abonnement, achat unique, commission, publicité selon le type de produit et l'époque.
- Cycle de vie : idée → développement → lancement → croissance → maturité → déclin ou refonte.
- Le joueur peut mener plusieurs produits en parallèle dans la même société.

### 6.6 Équipe humaine et agents IA

**Humains**

- Recrutement via des candidats générés, avec compétences (par technologie), séniorité, prétentions salariales et traits de caractère. Les salaires dépendent du pays et de l'époque.
- Rôles : développeur, designer, data, commercial, marketing, support, manager.
- **Moral** : influencé par la charge, le salaire, le management, les résultats et l'intérêt des technologies utilisées. Un moral bas réduit la productivité et provoque des départs.
- Progression, augmentations, promotions, démissions, licenciements (avec coût).
- Au-delà d'une certaine taille, des managers deviennent nécessaires.
- Dès le début, des **prestataires externes** (freelances, sous-traitance à l'étranger) permettent d'aller plus vite sans recruter, avec une qualité inégale.

**Agents IA** (dernière grande vague, à partir des années 2020)

| | Humains | Agents IA |
|---|---|---|
| Coût | Salaire fixe, recrutement long | Paiement à l'usage, disponibles tout de suite |
| Vitesse | Normale | Très rapide sur les tâches d'exécution |
| Qualité | Selon compétence et moral | Selon le niveau du modèle et la supervision |
| Contraintes | Moral, congés, départs | Ni moral ni départ, mais besoin d'encadrement |

- Les assistants IA arrivent d'abord comme un outil qui accélère les employés ; les agents autonomes suivent quelques années plus tard.
- Un agent **non supervisé** produit vite, mais génère des bugs et de la dette technique.
- Chaque humain expérimenté peut **superviser** un nombre limité d'agents ; ce temps est pris sur son propre travail.
- Les agents sont bons en exécution (développement, tests, support) et faibles en vente, en management et en conception.
- Plusieurs gammes de modèles à des prix différents, qui s'améliorent au fil des années.
- Leur arrivée rebat les cartes : une société de 200 développeurs peut se faire rattraper par une équipe de 10 bien outillée. C'est le dernier grand pari du jeu.

### 6.7 Marché et concurrence

- Chaque type de produit vise des **segments de clients** aux attentes différentes (prix, fonctionnalités, qualité).
- Des **concurrents simulés** sortent des produits, baissent leurs prix, lèvent des fonds, parient sur des technologies, font faillite ou se font racheter.
- **Marketing et vente** : les canaux évoluent avec l'époque (presse et bannières, référencement, réseaux sociaux, influence). L'acquisition a un coût, les clients ont un taux de départ.
- **Événements** : krachs et crises historiques, tendances, changements de réglementation, pannes, coups de presse, départ d'un employé clé, offre de rachat.

### 6.8 Finances de la société

- Trésorerie, compte de résultat mensuel, runway (nombre de mois avant la panne de cash).
- Financement : apport personnel, prêt, business angels, puis tours successifs (amorçage, série A, B...).
- Chaque levée se **négocie** (montant, valorisation) et **dilue** les parts du fondateur. Une table de capitalisation montre qui détient quoi.
- L'appétit des investisseurs suit l'époque : frileux après 2000 et 2008, généreux dans les années 2010.
- Les investisseurs ont des attentes de croissance et pèsent sur les décisions importantes à mesure que le fondateur se dilue.
- Sorties possibles : revente de parts, rachat de la société, entrée en bourse.

### 6.9 Patrimoine personnel et train de vie

- L'argent de la société n'est pas celui du fondateur. Il devient personnel par le **salaire**, les **dividendes** et la **revente de parts**.
- Placements, ouverts selon l'époque :
  - **Immobilier** : achat, loyers, plus-value lente, crédit possible, exposé aux crises.
  - **Crypto** : disponible à partir des années 2010, très volatile.
  - **Participations** : investir dans d'autres sociétés simulées, avec risque de perte totale.
- **Train de vie** : logement, véhicules, luxe. Ces achats coûtent à l'achat et à l'entretien, et apportent du **statut**, qui améliore le réseau (accès aux investisseurs, attractivité pour les talents).
- Pas de simulation de vie complète : ni santé, ni famille, ni jauge d'énergie.

### 6.10 Classement (annexe)

- La fortune personnelle (cash personnel + valeur des parts + patrimoine − dettes) est l'indicateur principal du joueur, toujours visible.
- Un écran secondaire la compare à celle d'entrepreneurs fictifs, avec un filtre région / pays / continent / monde.
- Le classement ne débloque rien et n'impose rien : c'est un repère et une source de fierté, avec quelques paliers symboliques (premier million, première place de sa région...).

### 6.11 Holding et sociétés multiples

- Le joueur démarre avec une seule société multi-produits.
- Après une revente ou une entrée en bourse, il peut fonder de nouvelles sociétés et les piloter via une holding personnelle.
- Une société déléguée à un dirigeant tourne de façon autonome, avec moins de contrôle.

### 6.12 Échec et difficulté

Le joueur choisit la difficulté au lancement de la partie.

| Mode | En cas de faillite de la société |
|---|---|
| Normal | La société est liquidée. Le joueur garde son patrimoine personnel, perd en réputation, et peut relancer une société |
| Difficile | La faillite termine la partie |

## 7. Écrans à concevoir

**Navigation** : barre d'onglets en bas sur téléphone, barre latérale et vues multi-panneaux sur tablette et desktop. Une barre de temps reste toujours visible (date, pause, vitesse, trésorerie, fortune, notifications).

**Écran principal** : le bureau en 3D occupe tout l'écran, l'interface est posée dessus. On tourne autour de la pièce et on zoome. Chaque personne porte une étiquette (prénom et tâche en cours). Toucher une personne la sélectionne et ouvre sa fiche (tâche et avancement, énergie, moral, compétences, salaire, actions) : à droite sur tablette et desktop, en bas sur téléphone avec l'essentiel seulement. Un bureau libre affiche « + Recruter », et les candidats attendent debout dans la pièce. Sur téléphone, la barre du bas garde Bureau, Produits, Équipe, Finances et Plus.

| Zone | Écrans |
|---|---|
| Démarrage | Création du fondateur, choix du pays et de la région, choix de la difficulté |
| Société | Tableau de bord du jour (indicateurs clés, alertes, tâches en cours) |
| Produits | Liste des produits, création d'un produit et choix de sa pile technique, fiche produit (fonctionnalités, qualité, bugs, utilisateurs, revenus, prix, infrastructure), migration |
| Technologies | Panorama des technologies de l'époque, signaux et tendances, compétences de l'équipe |
| Équipe | Liste des employés, fiche employé, recrutement, prestataires, puis agents IA (catalogue, affectation, supervision) |
| Marché | Segments, concurrents, parts de marché, marketing |
| Finances | Comptes, trésorerie et runway, levée de fonds, table de capitalisation |
| Moi | Patrimoine global, immobilier, crypto, participations, train de vie, classement |
| Holding | Vue d'ensemble des sociétés (phase tardive) |
| Transverse | Actualités et événements de l'époque, journal, paramètres, sauvegardes |

L'interface peut évoluer discrètement avec l'époque (actualités, vocabulaire, objets du quotidien) pour faire sentir le passage des années.

## 8. Hypothèses prises par défaut

Ces points n'ont pas été tranchés ; voici ce qui est retenu en attendant ton avis.

1. **Année de départ** : 2000, juste avant l'éclatement de la bulle internet.
2. **Échelle de temps** : 1 jour ≈ 12 secondes à vitesse normale, à ajuster en jouant.
3. **Histoire** : grandes vagues fidèles à la réalité, technologies gagnantes en partie variables d'une partie à l'autre.
4. **Noms** : vraies technologies (PHP, etc.) et vrais événements historiques ; entreprises et personnes fictives.
5. **Après le présent** : la partie continue avec des technologies fictives.
6. **Pays jouables au départ** : France, Belgique, Suisse, Canada, États-Unis.
7. **Sauvegarde** : compte simple avec synchronisation entre appareils, plusieurs parties possibles.

Le découpage du développement sera décidé ensemble plus tard.
