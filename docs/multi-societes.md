# Pivot — plusieurs sociétés, reventes et pitchs

Demande du 12 décembre 2026 : « Une fois qu’on a une boîte qui tourne, j’aimerais pouvoir recruter mon CEO. Cette feature va permettre d’avoir plusieurs boîtes. Je veux avoir la possibilité de faire des reventes aussi. Et au début, de pouvoir aller pitcher mon nouveau projet pour avoir des investisseurs. »

Le joueur devient un entrepreneur en série : il crée, confie, revend et recommence. Sa fortune et sa réputation le suivent d’une société à l’autre.

## 1. Le fondateur au-dessus de ses sociétés

- Le joueur possède des parts dans une ou plusieurs sociétés. Il en dirige une à la fois : c’est elle qu’on voit dans le bureau et dans les écrans.
- Un écran « Mes sociétés » liste chaque société avec sa valeur, sa part au capital, son dirigeant, son mandat et sa tendance. On passe de l’une à l’autre en un geste.
- Toutes les sociétés vivent dans le même monde : même calendrier, mêmes marchés, mêmes concurrents, mêmes crises. Deux sociétés du joueur peuvent même se faire concurrence ou travailler ensemble (ventes croisées, services maison partagés).
- Chaque société a son équipe à elle. À la création d’une société, le joueur choisit qui le suit depuis une société existante (s’il en a le droit, selon le mandat de son CEO), puis recrute. Dans chaque société, chaque produit a son équipe dédiée : c’est le modèle des équipes nommées (Person.teamId, org.teams).
- Moteur : l’état passe d’une société unique à une liste de sociétés, avec une société active. Chaque société a ses produits, son équipe, sa trésorerie, ses comptes et son capital. Les anciennes sauvegardes deviennent une liste à une seule société.

## 2. Recruter son CEO

- Il faut une société qui tourne (par exemple l’étape startup atteinte), et un CEO coûte cher : un salaire et une part du capital.
- Le joueur choisit parmi des candidats aux profils différents :
  - **bâtisseur** : il fait grandir la société, mais elle brûle de l’argent ;
  - **gestionnaire** : il rend la société rentable, mais prudemment ;
  - **redresseur** : il coupe les coûts ;
  - **vendeur** : il prépare la société à une revente.
  Son talent est révélé peu à peu.
- Le joueur fixe un mandat (croissance, rentabilité, préparer la vente) et des objectifs. Le CEO décide seul en s’appuyant sur les responsables par domaine et sur le pilotage automatique, deux systèmes qui existent déjà.
- Le CEO envoie un rapport trimestriel, pas des alertes. Le joueur peut le recadrer, le remplacer ou reprendre la main ; un renvoi a un coût de départ et un effet sur le moral.
- Ce qui peut mal tourner :
  - le CEO réussit mieux ou moins bien que prévu ;
  - il se fait débaucher ;
  - il entre en conflit avec le conseil d’administration.
- Libéré de la gestion quotidienne, le fondateur peut se lancer dans un nouveau projet.

## 3. Revendre

- **Une société entière ou une partie** : le joueur peut vendre toute la société, une part de son capital, ou un seul produit à un acheteur.
- **Des acheteurs variés** :
  - concurrents ;
  - grands groupes fictifs ;
  - fonds de rachat ;
  - et, en Bourse, le marché lui-même.
- **Un processus de vente** :
  - le joueur mandate une banque d’affaires ;
  - les offres arrivent ;
  - il fixe un prix de réserve ;
  - il peut négocier ;
  - certaines offres prévoient un complément de prix versé si les objectifs sont atteints ;
  - d’autres l’obligent à rester un an ou deux.
- **Ce qui fait le prix** : la croissance, la marge, la position sur le marché, l’époque (bulle ou krach) et le profil du CEO.
- **Après la vente** : la partie continue. L’argent rejoint la fortune du fondateur, et la réputation d’une belle sortie facilite les pitchs suivants. Une clause de non-concurrence peut interdire le même marché pendant un temps.
- Ce système remplace l’actuelle « fin de carrière » par rachat. La fin de partie reste possible si le joueur le choisit.

### Ce qui est fait (décembre 2026, sans la refonte en plusieurs sociétés)

Code : `src/engine/systems/products/resale.ts` (vente d’un produit), `src/engine/systems/ambition/exits.ts` et `career.ts` (vente de la société, entrepreneur en série, non-concurrence), `restartCompany` dans `src/engine/systems/finance/close.ts`. Écrans : `src/ui/panels/products/SaleScreen.tsx`, `BuyoutScreen` dans `src/ui/panels/ambition/FinanceScreens.tsx`, « Et maintenant ? » dans `src/ui/shell/EndScreens.tsx`.

- **Vendre un produit** : depuis la fiche d’un produit en ligne, « Mettre en vente ». Une à trois offres arrivent en deux à six semaines, chacune valable trois semaines :
  - les acheteurs : un concurrent du même marché, un géant (`giants`, seulement pour un produit d’au moins 20 000 utilisateurs ou 10 000 € par mois), un fonds (`FUNDS`) ;
  - le prix : revenus de l’année et audience (0,6 € par utilisateur), au multiple de l’époque (`revenueMultiple` et le climat des investisseurs, comme la Bourse : la bulle de 2000 paie environ 19 fois les revenus, 2002 moins de 2 fois, 2008 un quart de moins que 2007), puis croissance, part de marché, qualité et marge. Un concurrent paie de 0,95 à 1,2 fois cette valeur, un géant de 1,05 à 1,35, un fonds de 0,8 à 1 ;
  - l’écran d’une offre montre le prix, la trésorerie et la fortune après la vente, et ce qui part : revenus par mois, utilisateurs, personnes libérées ;
  - accepter : le prix entre dans la trésorerie (ligne « Ventes de produits », hors compte de résultat) ; le produit devient un concurrent tenu par l’acheteur (`Competitor.owner`), avec ses utilisateurs ; son équipe dédiée est dissoute comme « Dissoudre » de l’organigramme (ses gens et ses sous-équipes remontent d’un cran, leurs tâches sur le produit se vident) ; ses machines redeviennent partagées. Une belle vente donne de 1 à 5 points de réputation. Notification et actu « X rachète ton produit Y » ;
  - impossible pour un produit en construction, une brique, ou pendant une crise grave ouverte sur le produit (une phrase dit pourquoi).
- **Vendre la société sans fin de partie** : une vente choisie paie la part du fondateur en argent perso, puis l’écran « Et maintenant ? » propose :
  - **Fonder une nouvelle société** (nom et apport) : retour au garage, sans produits ni équipe, sans conseil, Bourse, fonds, filiales, pays, projets, crises, serveurs ni messages à traiter de l’ancienne société. Fortune, réputation, train de vie, placements, participations et parcours suivent ;
  - **Prendre ta retraite** : le bilan de carrière, qui liste les sociétés vendues.
  Une vente imposée par le conseil passe par le même écran. La faillite ne change pas.
- **Entrepreneur en série** : chaque société vendue (nom, acheteur, prix, année) est gardée dans `GameState.career`. Une belle sortie donne de la réputation (1 à 10 points selon le prix) et un bonus de 4 à 16 % par vente (30 % au plus) sur l’intérêt et les valorisations des business angels et des fonds. L’historique est sur la page Ambitions et dans le bilan.
- **Non-concurrence** : deux ans sans produit sur les marchés de la société vendue ; la création de produit l’explique.
- L’écran d’offre de rachat dit ce que tu touches, que tu continues à jouer, et la prime : « 1 fois ta valeur estimée, sans prime » ou « 1,4 fois ta valeur, 40 % de prime ».
- Le bot refuse toujours les offres ; après une vente imposée par son conseil, il prend sa retraite.
- **Reste à faire** : vendre une part du capital hors Bourse, prix de réserve, négociation, complément de prix, obligation de rester, profil du CEO dans le prix, et la refonte en plusieurs sociétés.

## 4. Pitcher un nouveau projet

- **Préparer le pitch** : au lancement d’un projet, ou plus tard pour lever des fonds, le joueur prépare un pitch. Ce sont des choix, pas un mini-jeu :
  - le marché visé et l’histoire racontée ;
  - le montant demandé et la valorisation ;
  - ce qu’il montre : prototype, premiers utilisateurs, équipe, ses réussites passées ;
  - les investisseurs ciblés.
- **Les investisseurs** : proches, business angels, fonds d’amorçage, puis fonds de capital-risque. Chacun a son style, ses secteurs et ses exigences.
- **Les rendez-vous** : quelques semaines de rendez-vous, avec des réponses du type « oui », « non », « revenez avec plus de traction » ou une offre ferme.
- **Ce qui fait réussir un pitch** :
  - la traction ;
  - la réputation du fondateur (un entrepreneur en série est favorisé) ;
  - l’équipe ;
  - la vague du marché ;
  - l’époque : facile pendant la bulle de 2000, très dur en 2001 et en 2008.
- **Les offres** : le joueur peut contre-proposer, faire jouer les offres entre elles, ou tout refuser.
- **À relier** : les levées existantes (business angels dans Finances, fonds dans Ambitions) passent par ce même moment du pitch au lieu d’un simple bouton.

## Ordre de développement

Ce chantier change la base de l’état (une société devient une liste de sociétés). Il passe donc après la fusion des cinq chantiers en cours : messages et début de partie, menus, argent perso et personnalisation, délégation, fin de partie. Il s’appuie ensuite sur :
- la délégation (le CEO utilise les responsables et le pilotage automatique) ;
- les ambitions (fonds, Bourse, rachats) ;
- l’argent perso (fortune, réputation).

Découpage prévu :
1. Plusieurs sociétés et CEO : la refonte de l’état, d’abord seule.
2. Reventes et pitchs, en parallèle, une fois la refonte fusionnée.
