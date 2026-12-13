# Pivot — gameplay v2 : de la profondeur

Statut : direction validée par le propriétaire le 11 décembre 2026 (« Startup Company, mais en beaucoup mieux » ; aujourd’hui on clique, on ne joue pas). Complète `spec-produit.md`.

## Constat

- On crée un produit, on construit toutes ses fonctionnalités, on monte un peu le budget pub, et c’est tout.
- Les métiers ne servent presque à rien (chantier « métiers » en cours : files de charge, campagnes, pipeline commercial, support, manager).
- Rien de concret à manipuler : pas de serveurs, pas de fonctionnalités qui vivent, une monétisation réduite à un curseur, pas d’écosystème entre produits.

## Principes

1. **Des objets qu’on manipule** : des machines qu’on place et qu’on améliore, des fonctionnalités qui ont un niveau, un usage et un coût, des campagnes, des contrats, des briques techniques.
2. **Des choix avec un prix** : chaque levier a un revers. Plus de pub rapporte plus mais fait fuir. Posséder ses serveurs coûte moins cher que les louer, mais il faut les entretenir.
3. **Des retours visibles et chiffrés** : on voit pourquoi ça monte ou baisse.
4. **Une progression longue** : chaque époque ouvre de nouveaux objets (cloud, mobile, programmatique, IA) qui changent la façon de jouer.
5. **Original** : genre « tycoon de startup », mais avec nos propres mécaniques, noms et apparence.

## 1. Infrastructure tangible

- **Paliers** : hébergement mutualisé → serveur loué → baie chez un hébergeur → **salle serveur dans tes locaux** → datacenter. Le cloud arrive vers 2006 : on peut louer à la demande ou garder ses machines, avec des coûts différents.
- **Écran « Infrastructure »** : une salle vue de dessus, sur une grille, où l’on place des baies, puis des machines dans les baies (serveur web, base de données, stockage, cache, bande passante), plus la climatisation et un onduleur. La salle apparaît aussi dans la scène 3D du bureau.
- **Chaque machine** : un modèle de son époque, une puissance, une consommation électrique, une chaleur, un âge et un risque de panne qui monte avec l’âge et la chaleur. On l’**améliore** (mémoire, disques, processeur) ou on la remplace.
- **Produits sur les machines** : chaque produit est hébergé sur des machines, et on voit sa charge en direct. En surcharge, le produit ralentit, des utilisateurs partent, puis les pannes arrivent. La redondance (deux machines pour un rôle) réduit les pannes.
- **Entretien** : il faut un développeur ou un administrateur système pour l’entretien, les pannes et les migrations.

## 2. Fonctionnalités vivantes

- **Une fiche par fonctionnalité en ligne**, qui montre :
  - son **niveau** (1 à 5, chaque niveau avec un nom, par exemple recherche → recherche avancée → recherche instantanée → recherche par IA) ;
  - son **usage** (part des utilisateurs qui s’en servent) et la **satisfaction** ;
  - sa **charge serveur**, ses **bugs** et sa **dette**.
- **Choix possibles** : on améliore ce qui est très utilisé, on refait ce qui déçoit, on **retire** ce qui ne sert à rien (moins de charge, moins de dette). Les données d’usage guident les choix ; un outil d’analyse (fonctionnalité ou brique) les rend plus précises.
- **Niveaux** : les améliorations ont un vrai effet, et chaque niveau peut aussi être inventé.

## 3. Monétisation et publicité

- **Publicité** :
  - **Formats selon l’époque** : bannières, pop-ups (rapportent mais exaspèrent), liens sponsorisés, natif, vidéo, mobile.
  - **Pression publicitaire** : un curseur entre revenu et départs.
  - **Vente des espaces**, au choix :
    - un **réseau tiers**, simple, qui garde une grosse commission ;
    - une **régie interne**, avec des commerciaux, des contrats d’annonceurs et un meilleur CPM ;
    - ta **propre ad-tech** (voir 4).
  - **Ciblage** : il dépend des données que tu as.
  - **Évolution du marché** : le CPM suit l’époque, les bloqueurs de pub arrivent dans les années 2010 et le RGPD en 2018.
- **Abonnement** : prix, essai gratuit, paliers (gratuit, standard, pro) et remises annuelles.
- **Commission** : taux, frais vendeurs, services payants.

## 4. Briques et écosystème

Des produits « plateforme » qu’on construit comme les autres, avec leur tableau, leurs serveurs et leur équipe. Chacun peut :

- **servir tes propres produits** : synergies chiffrées ;
- **se vendre** à d’autres sociétés, y compris tes concurrents : revenus B2B, clients, contrats, avec dépendances et pouvoir de marché.

Exemples :

- **Ad-tech** : serveur de pub → régie → SSP / DSP → place de marché publicitaire. Plus tu as d’audience (tes produits grand public) et de données, plus ta pub vaut cher, et plus ta DSP attire des annonceurs : cercle vertueux.
- **Paiement** : moins de frais pour tes produits marchands, des commissions sur ceux des autres.
- **Hébergement, puis cloud** : tes serveurs deviennent un produit qu’on loue aux autres.
- **Mesure d’audience** et **identité / connexion unique**.
- **Moteur de recommandation**, **CDN**, puis **modèles d’IA** (années 2020).

Les briques se débloquent par époque et par technologie, et se branchent aux produits sur un écran « Écosystème » où l’on voit les liens et les gains.

## 5. Organisation : de solo à entrepreneur

Seul, on lance un produit ; on ne fait pas grandir une société. Le temps du fondateur est la ressource rare.

- **Charge du fondateur** (`team/load.ts`) : gérer la société, encadrer ses équipiers directs, décider des priorités des produits non pilotés, répondre aux utilisateurs, veiller sur les serveurs, suivre prospects et contrats, faire tourner les campagnes. Chaque poste se chiffre en part de sa journée et se soulage par un métier (support, administrateur système, commercial, marketing, chef de produit). Ce qui reste est son temps de production. Au-delà de 50 % il s’épuise plus vite, au-delà de 65 % il travaille dans l’urgence (plus de bugs). Jauge dans l’onglet Équipe, notifications à 50, 75 et 100 %, et un message qui explique pourquoi les revenus plafonnent (seul, ou trop chargé).
- **Organigramme** (`team/org.ts`) : chacun remonte au fondateur ou à un responsable d’équipe. N’importe qui peut devenir responsable, même un développeur : il perd du temps de production (par personne suivie, moins avec du management) et ses équipiers vont plus vite, font moins de bugs, apprennent plus et gardent le moral. Chacun suit bien 2 personnes plus environ 0,6 par point de management (le fondateur une de plus) ; au-delà, toute l’équipe perd en vitesse et en moral. Écran `equipe/org` : arbre sur grand écran, liste repliable sur téléphone, chaque déplacement chiffré.
- **Responsables par domaine** (`team/heads.ts`) : technique, produit, marketing, ventes. Ils décident à la place du joueur, avec un jugement qui dépend de leur management et de leur métier : cartes de bugs, de dette et de performances, cadence des courses ; pilotage automatique des tableaux sans chef de produit ; campagnes dans une enveloppe mensuelle ; support et commerciaux répartis. 12 % de leur temps par domaine.
- **Cadence** (`products/pace.ts`, remplace « soigné / rapide ») : « normal » ou « au plus vite ». Aller vite ne paie jamais seul (dette, bugs, pannes plus fréquentes). Ça paie quand un concurrent prépare la même fonctionnalité : la course a une date, le tableau montre les deux dates de livraison, et qui sort le premier prend des utilisateurs à l’autre. Le choix dépend de la file devant la carte et de qui travaille sur le tableau.

## 6. Crises et imprévus

Le monde réagit à ce que tu construis (`src/engine/systems/crises`, écran « Crises » dans les actualités). Chaque crise propose 2 à 4 réponses dont le coût, le risque et l’effet durable sont écrits sur la carte ; aucune n’est la bonne à tous les coups (payer cher, risquer gros, perdre des utilisateurs ou du temps). Sans réponse avant l’échéance, une réponse par défaut s’applique, souvent la pire.

- **Ce qui les déclenche** : l’état de la partie. Grosse panne selon la fiabilité de l’hébergement, la charge, la dette et les machines en panne ; fuite de données selon l’époque, la dette et les bugs (moins après un audit) ; bad buzz selon la satisfaction, l’agacement face à la publicité et les bugs ; départ d’un pilier selon le moral et l’ancienneté ; procès en brevet (à partir de 2002) ou sur les données personnelles (2006, RGPD en 2018) ; enquête de presse ; régie qui coupe ses tarifs ; client d’une brique qui renégocie.
- **Concurrents qui agissent** : guerre des prix, copie de ta fonctionnalité phare, rachat d’un concurrent par un autre, concurrent au bord de la faillite, offre de rachat hostile. Chacun passe dans les actualités.
- **Bonnes surprises** : vague de tendance, article élogieux, partenariat (revenus pendant un an), investisseur intéressé (une vraie offre dans les finances), prix de l’innovation.
- **Krachs datés** : avril 2000, septembre 2008, mai 2022 ; tenir, couper les coûts, attaquer pendant que les autres reculent ou baisser les salaires.
- **Rythme** : rien pour un fondateur seul avec un petit produit ; puis une crise tous les deux à trois mois, plus souvent pour une grosse société et en mode Difficile ; jamais plus de deux à la fois, au plus une grave. Une société à court de trésorerie (moins de deux mois de coûts) ne reçoit que des bonnes surprises : le jeu n’enfonce pas un joueur à terre.
- **Écran** : une crise grave arrête le temps et affiche sa carte (« Décider plus tard » la laisse attendre) ; une crise mineure est un simple message, puis un rappel sous la barre du temps. Le journal des crises garde la décision prise et son bilan mesuré (argent, utilisateurs, réputation).

## 7. Ambitions : un cap et des décisions qui engagent

Code : `src/engine/systems/ambition/` (état `GameState.ambition`, lu sans écrire par `readAmbition`) et `src/ui/panels/ambition/`.

- **Étapes** :
  - **Garage** → **Startup** : un produit en ligne, 5 000 utilisateurs, 3 000 € par mois, 3 personnes.
  - **Startup** → **Scale-up** : 150 000 utilisateurs, 60 000 € par mois, 15 personnes, réputation 45.
  - **Scale-up** → **Groupe** : 600 000 € par mois, 40 personnes, 2 activités ou une position dominante, 2 pays, réputation 60.
  - **Groupe** → **Géant de la tech** : 5 M€ par mois, 150 personnes, 3 activités et 2 marchés menés, 4 pays, réputation 75.

  Chaque étape débloque des choses (bureaux plus grands, fonds, rachats, pays, Bourse) et change les attentes :
  - exposition aux crises de 0,6 à 1,45 ;
  - frais de structure ;
  - offres de rachat ;
  - offensives des géants.

  Le système des crises lit `ambition.stage`, `ambition.exposure` et `ambition.pressure`.
- **Objectifs** : 2 ou 3 à la fois, tirés de l’état et de l’époque :
  - utilisateurs, revenus, rentabilité, équipe ;
  - être le premier sur une innovation ;
  - mener un marché, lancer un deuxième produit, prendre une vague ;
  - fortune, pays, dépasser un rival.

  Récompense : réputation, notoriété ou un meilleur accueil des fonds.
- **Classement** : vingt fortunes fictives de la tech, dont la courbe suit l’époque. Devenir la première est le but du jeu.
- **Fonds** (séries A à F) : deux styles s’affrontent.
  - Le fonds calme paie moins cher et demande ×2 en 24 mois.
  - Le fonds pressé valorise plus et demande ×3 en 18 mois, avec deux sièges et une préférence de 1,5.
  - Un objectif manqué donne 12 % d’actions en plus aux fonds et gèle les levées.
  - Au deuxième, si les investisseurs sont majoritaires et que la confiance tombe, le conseil vend la société.
- **Bourse** (à l’étape Groupe, 800 000 € par mois) :
  - grosse levée, 6 % de frais ;
  - cours quotidien, résultats trimestriels face aux attentes ;
  - blocage de 6 mois, puis ventes d’actions taxées qui font baisser le cours.
- **Rachats** :
  - Acheter un concurrent, comptant ou en actions. On peut le fusionner (une partie des utilisateurs, de la dette technique) ou en faire une filiale (comptes consolidés, cap croissance, équilibre ou rentabilité, revente).
  - Être racheté : une offre spontanée ou trouvée par des banquiers, après les préférences des fonds. Refuser expose à la riposte du géant.
- **Cap** :
  - spécialiste : valeur ×1,2 si dominant, mais plus exposé ;
  - groupe diversifié : rachats 15 % moins chers, fusions mieux réussies, moins exposé.
- **Pays** : installation plus équipe locale ; les utilisateurs étrangers arrivent sur six mois.
- **Fin de carrière** : retraite après une vente (choisie ou imposée par le conseil ; la partie peut aussi continuer avec une nouvelle société, section 13), faillite (difficile) ou fin de l’époque jouable (1er janvier 2030), avec un bilan.

## 8. Messages : à faire, fil d’infos, bilan du mois

Code : `src/engine/systems/messages/`, `ctx.notify` (`src/engine/core/ctx.ts`), écran `src/ui/panels/messages/`.

- **Trois sortes de messages** :
  - **à agir** (`level: 'act'`) : une décision t’attend (crise, offre, candidatures, trésorerie, panne qui coupe un produit, tableau vide…) ;
  - **à savoir** : le reste du fil d’infos ;
  - **faits** (`fact`) : ce qui n’a pas besoin d’un message à soi (idée sur le tableau, campagne lancée, entretien, compétence gagnée, coup d’un concurrent…). Ils sont comptés et racontés dans le bilan du mois.
- **Regroupement** : un message porte une clé (`key`). Un deuxième message de la même clé dans la période (30 jours par défaut) met à jour le premier au lieu d’en créer un : « 3 machines en panne ce mois-ci ». Les alertes d’infrastructure et de concurrents attendent 60 jours avant de revenir.
- **Bilan du mois** : le 1er du mois, un message résume ventes, dépenses et trésorerie, utilisateurs, équipe, faits marquants et choses à faire.
- **Écran** :
  - « À faire » rassemble ce que l’état de la partie réclame (liste recalculée, jamais périmée) et les messages à agir non lus de moins de trois semaines ;
  - « Le mois dernier » reprend le bilan ;
  - le fil d’infos est rangé par Aujourd’hui, Cette semaine et Plus tôt.
- **Volume** : moins de 8 messages par mois quelle que soit la taille de la société. On le mesure avec `pnpm sim` (`src/engine/balance/messages.test.ts`, rapport `messages-report.txt`).

## 9. Les années garage (2000-2002)

Code : `src/engine/systems/crises/garage.ts` et les objectifs courts de `src/engine/systems/ambition/objectives.ts`.

- **Moments du garage** : de petits événements à choix, joués une fois par société et qui arrêtent le temps comme une crise grave :
  - un ami qui veut te rejoindre ;
  - un prêt de la banque ;
  - une offre d’emploi chez un concurrent ;
  - des retours d’utilisateurs ;
  - un premier article ;
  - un salon ;
  - un premier gros client ;
  - l’hébergeur qui lâche ;
  - un business angel, seulement pour un produit qui a du succès (2 000 utilisateurs, trois mois en ligne) et une trésorerie de moins de six mois. Il passe alors avant les autres moments : le krach a fermé les réseaux d’investisseurs, pas le sien.

  Au garage, le salon et l’article remplacent les événements du même nom tant que leur moment n’a pas été joué.
- **Rythme** : au moins 21 jours de jeu après la dernière chose qui a demandé ton attention (crise, événement, moment). Ensuite, une chance sur sept par jour ouvré, et c’est certain à 38 jours. À ×2, un mois de jeu dure environ 2 min 30, donc il se passe quelque chose toutes les 2 à 4 minutes sans avalanche.
- **Premier recrutement** : la première semaine de ta première recrue, une carte te demande comment l’accueillir (la former, lui faire confiance, fêter son arrivée). Le moment entre dans les dates clés.
- **Objectifs courts** : tant qu’on est au garage, des objectifs de 3 à 5 mois remplacent ceux de fin d’année. Ils visent le double des utilisateurs, le double des ventes, un mois dans le vert ou une première recrue.
- **Le fondateur seul plafonne toujours** : rien dans ces moments ne remplace une équipe (test « seul contre équipe »).

## 10. Argent perso, identité et bureau

Code : `src/engine/systems/wealth/` (état `GameState.wealth`) et `src/engine/systems/identity/` (`brand.ts`, `decor.ts`, état `Product.brand`, `Company.brand`, `GameState.decor`). Ces champs sont absents des anciennes sauvegardes : ils sont créés à la première action, et leur absence vaut « rien de spécial ».

- **Argent perso** (onglet Moi, lien depuis Finances). L’argent du fondateur (`founder.cash`) suit ses propres règles, hors du grand livre de la société.
  - Train de vie (écran `moi` / `lifestyle`, ou `lifestyle:<id>` pour ouvrir sur un objet) : logement (loué ou acheté, frais d’achat et de revente), voiture qui perd de la valeur, plaisirs, vacances. Effets sur l’énergie, le moral et le statut du fondateur. Trop de luxe quand la société manque d’argent coûte de la réputation et le moral de l’équipe.
    - **Plaisirs** (`kind: 'luxury'`, commandes `wealth/buyLuxury` et `wealth/sellLuxury`) : montre, cave à vins, tableau, moto, salle de sport, voilier, hélicoptère, yacht, île privée (2003), jet, club de foot, et des objets d’époque (home cinéma plasma 2000-2009, téléphone tactile 2007-2013, drone 2014, casque de réalité virtuelle 2016, robot de maison 2025). On en possède plusieurs, un de chaque. Chacun compte dans la fortune à sa valeur (certains prennent jusqu’à 4 % par an, d’autres perdent jusqu’à 40 %), coûte un entretien mensuel et se revend avec 10 % de frais. Moral, statut et énergie des plaisirs s’additionnent avec des rendements décroissants (le meilleur compte entier, les autres pour une part) et sont plafonnés (statut 12, moral 8, énergie 0,6 par nuit). Faute d’argent, on revend la voiture, puis les plaisirs, puis le logement. Un tableau gardé 26 ans rapporte moins que des actions.
    - **Vol dans l’espace** (vacances, à partir de 2021).
    - **Vitrine** : diorama 3D « Ta vie » (logement, voiture devant, plaisirs autour, mis à jour à chaque achat avec une petite fête), catalogue par onglets en grandes cartes qui défilent, une seule scène 3D vivante pour la carte du milieu et des vignettes rendues une fois (`src/scene/showroom/`). Ce qu’on ne peut pas encore payer reste visible avec « Il te manque… » et une barre ; ce qui n’existe pas encore apparaît en silhouette. Sur Ta fortune, la carte « Ton prochain rêve » montre l’objet le plus proche.
  - Placements : livret, actions, immobilier, crypto (à partir de 2009). Les krachs sont datés (2000-2002, 2008, 2020, 2022) ; la courbe de la crypto est tirée pour chaque partie. Les placements protègent une fortune, ils ne remplacent pas une société qui marche (vérifié par `pnpm sim`, rapport `balance-report-wealth.txt`).
  - Business angel : des dossiers arrivent ; la plupart échouent, quelques-uns sont rachetés ou entrent en Bourse.
  - Remettre de l’argent dans la société : apport en compte courant (sans intérêt, perdu en cas de faillite, remboursé à la vente) ou augmentation de capital.
  - Philanthropie : dons ponctuels ou fondation, montant affiché dans le classement.
  - Tout compte dans la fortune et donc dans le classement.
- **Identité** :
  - Chaque produit et la société ont un logo (forme, signe, couleur, police) que le joueur peut changer.
  - Une refonte confiée à un designer donne une note qui dépend de son talent et de son moral. La note joue sur la conversion et la notoriété ; une refonte ratée fait perdre de la notoriété.
  - Le logo apparaît dans les listes, les fiches, le marché, les actualités et sur l’enseigne du bureau 3D.
- **Bureau** (bouton « Aménager » dans le bureau 3D, `bureau decor`) :
  - Grille de 50 cm : poser, tourner, déplacer, ranger des objets. Les objets se posent au sol ou contre un mur, jamais sur un poste ni dans un passage.
  - Couleur des murs et du sol.
  - Environ vingt objets, débloqués par époque et par taille de locaux, avec un prix et parfois un entretien mensuel (ligne « Aménagement du bureau »).
  - Effets légers sur le moral, la récupération d’énergie et l’attrait pour les candidats, plafonnés (moral +6, énergie +2 par nuit, +8 points d’acceptation), et divisés par la taille de l’équipe.
  - Le mobilier livré avec chaque local sert de référence : le garder ne change rien, le ranger fait baisser le moral. Au déménagement, ce qui a été acheté part en réserve.

## 11. Fin de partie : l’argent de la société et la pression des grands

Code : `ambition/projects.ts`, `payouts.ts`, `pressure.ts`, `perks.ts` (lu par les autres systèmes), `crises/size.ts`, impôt dans `finance/close.ts`. Écrans `ambitions/projects`, `ambitions/pressure`, `finances/payout`.

- **Grands projets** : chacun coûte cher, son résultat se tire à la livraison, son effet dure. Aucun n’est rentable pour tout le monde.
  - **Laboratoire de recherche** (Scale-up) : recherches 40 % plus courtes et +8 points de réussite, parfois une percée ; cher chaque mois, inutile sans recherches.
  - **Campagnes de marque** : télévision (Startup), sponsoring d’un club pendant deux saisons (Groupe), Super Bowl (Groupe). Nouveaux utilisateurs et notoriété, de un quart à deux fois l’effet selon le tirage ; n’aide qu’un produit qui peut encore grandir.
  - **Siège emblématique** (Groupe) : réputation +8, moral +10 ; un chantier sur trois dérape (+40 %, quatre mois de retard).
  - **Lobbying** (Groupe), deux ans : régulateurs deux fois moins actifs, amendes −30 % ; 2 % de risque de scandale chaque mois.
  - **Paris technologiques** : web participatif (2004,5), cloud (2006), mobile (2007), IA (2020). Tôt, plus risqué et plus payant ; un échec garde 40 % du travail.
  - **Banque de brevets** (Scale-up, 2002) : procès en brevet plus rares, copies retardées de six mois, licences.
  - **Rachats** : une acquisition qui pèse plus de 15 % de ta valeur peut mal s’intégrer (utilisateurs perdus, dette, moral).
- **L’argent rendu ou placé** : dividende (30 % d’impôt pour toi, l’argent change de poche mais quitte les risques de la société), rachat d’actions (prime de 4 à 12 %, ta part monte, la pression des investisseurs baisse), placement au taux de l’époque (30 jours pour revenir, retrait d’urgence avec 5 % de pénalité si la caisse passe sous zéro). On garde toujours six mois de dépenses en caisse.
- **Impôt sur les sociétés** chaque 1er mai, sur le bénéfice de l’année passée : 15 % jusqu’à 38 120 €, puis 33,3 % (28 % en 2020, 25 % ensuite). Les pertes passées se reportent. Rien n’est dû sur 2000 et 2001 : le début de partie ne change pas.
- **Crises selon la taille** : `ambition.exposure` au-delà de 1 rapproche les crises et grossit leurs montants ; régulateurs et actions collectives pèsent l’exposition au carré, procès en brevet et incidents l’exposition. Nouvelles crises : enquête antitrust au-delà de 45 % d’un marché (engagements, cession, contestation ; rachats gelés deux ans), action collective contre un produit de plus d’un million d’utilisateurs, actionnaires qui réclament de l’argent quand `ambition.pressure` dépasse 0,35. Les petites sociétés gardent leur rythme.
- **Pression de fin de partie** :
  - **ruptures technologiques** (web participatif mi-2005, mobile 2008, cloud mi-2010 pour les services aux entreprises, IA 2023) : annoncées un an avant ; un produit sans la bonne fonction (ou sans le pari gagné) perd jusqu’à 1,2 à 2,5 % de ses utilisateurs par mois ;
  - **marchés à maturité** : saturé à 85 %, un marché décline un an plus tard (0,4 % par mois, puis davantage, 1,5 % au plus), pour tous ses acteurs ;
  - **géants** : ils attaquent aussi une scale-up qui domine un gros marché, plus souvent selon l’exposition et la part de marché.
- **Équilibrage** : la hausse du revenu par utilisateur ralentit à partir de 2003 (inchangée avant). À partir de 2003, le bot place, verse des dividendes, rachète des actions et lance des projets (`balance/corporateBot.ts`) ; rapport `balance/endgame.test.ts` (graines 3 et 4, six ans).

## 12. Déléguer et gérer plusieurs produits

Code : `src/engine/systems/infra/steward.ts` et `delegation.ts` (état `infra.delegation`), `src/engine/systems/products/portfolio.ts`, écrans `src/ui/panels/infra/Delegation.tsx` et `src/ui/panels/products/Portfolio.tsx`.

- **Délégation de l’infrastructure** : le responsable technique (ou, sans lui, le meilleur administrateur système) gère les machines à la place du joueur.
  - Il achète avant la saturation, place les baies là où le froid suffit, ajoute du refroidissement et des onduleurs, remplace les machines usées, agrandit la salle et change de palier (serveurs dédiés, baie louée, datacenter, cloud).
  - **Modes** : manuel (le joueur fait tout, les alertes arrivent une à une) ; validation des grosses dépenses (datacenter, cloud : une proposition à accepter ou refuser) ; autonome.
  - **Fiabilité** : économe, équilibré, à toute épreuve. Elle règle quand acheter, quand renouveler, les machines de secours et la marge de trésorerie.
  - **Enveloppe** mensuelle, estimée d’après les revenus ou fixée par le joueur ; ce qui n’est pas dépensé se reporte jusqu’à trois mois. Une enveloppe trop juste repousse les achats.
  - **Jugement** : compétences du responsable et taille de l’équipe sur les machines. Un responsable faible passe moins souvent, oublie le froid et achète des machines inutiles.
  - Les alertes des machines vont au journal ; le joueur reçoit un rapport par mois (pannes, achats, dépenses, disponibilité, utilisateurs perdus) et les seules vraies décisions.
- **Le responsable marketing** partage son enveloppe entre les produits selon leur cap et la place restant sur leur marché, et y répartit les marketeurs.
- **Plusieurs produits** :
  - un marché s’essouffle (moins de 15 % d’internautes à conquérir, ou un marché qui décline) : un message unique pousse vers un deuxième produit ;
  - chaque époque ouvre des marchés ; un marché ouvert depuis moins de trois ans est une vague qui amène des curieux toute seule ;
  - synergies : les utilisateurs d’un produit découvrent les autres (deux fois plus avec la brique identité branchée sur les deux), et partent un peu moins ;
  - cap par produit : investir, maintenir, récolter (le chef de produit suit : croissance ou revenus ; récolter coupe la publicité) ;
  - une équipe dédiée par produit (« Équipe <produit> », menée par son chef de produit) : « Répartir l’équipe » déplace les gens d’une équipe à l’autre selon le cap et les besoins ; quelqu’un affecté à un autre produit y est prêté, la répartition suivante le ramène ;
  - décisions : arrêter, fusionner dans un autre produit (une part des utilisateurs et l’équipe suivent), ou mettre en vente : des concurrents, des géants et des fonds font une offre en deux à six semaines, au prix de l’époque (`products/resale.ts`, voir `docs/multi-societes.md` section 3).
- Le bot (`pnpm sim`, `src/engine/balance/delegation.test.ts`) nomme un responsable technique, délègue, et lance un deuxième produit quand il grandit.

## 13. Revendre et recommencer

Code : `src/engine/systems/products/resale.ts`, `src/engine/systems/ambition/career.ts` et `exits.ts`. Détail dans `docs/multi-societes.md` section 3.

- **Un produit se vend** : « Mettre en vente » sur sa fiche, une à trois offres en deux à six semaines (concurrent, géant, fonds), un prix qui suit l’époque, la croissance, la part de marché, la qualité et la marge. L’argent entre dans la trésorerie, le produit part chez l’acheteur avec ses utilisateurs, son équipe reste et se libère.
- **La société se vend sans finir la partie** : après une vente (choisie ou imposée par le conseil), « Et maintenant ? » : fonder une nouvelle société (tout repart du garage, la fortune, la réputation et le train de vie suivent) ou prendre sa retraite (bilan).
- **Entrepreneur en série** : les sociétés vendues sont gardées, une belle sortie rend les business angels et les fonds plus généreux, et une clause de non-concurrence ferme les marchés de la société vendue pendant deux ans.

## Ordre de développement

1. Métiers (en cours).
2. En parallèle, une fois les métiers fusionnés :
   - infrastructure ;
   - fonctionnalités vivantes et monétisation ;
   - briques et écosystème.
3. Vie du jeu : crises, objectifs et étapes, décisions engageantes.
