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
