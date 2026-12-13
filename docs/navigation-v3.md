# Navigation v3 : moins de clics, agir là où on regarde

Constat du propriétaire : « Pour moi les menus sont trop compliqués. On fait trop de clics pour pas grand-chose. Fais simplifier ça, et que les menus soient plus simples et plus ergonomiques à utiliser. »

Le contrat des routes est dans `docs/v1.md` section 6. La v2 (`docs/navigation-v2.md`) avait posé les cinq sections ; la v3 enlève les étages et les écrans de passage.

## 1. Principes appliqués

1. **Deux niveaux au plus** : section, puis contenu. Chaque section a deux pages au plus (`src/ui/shell/sections.ts`) ; plus aucun écran « carrefour ».
2. **Agir sur place** : tâche sur la ligne de la personne, pub par paliers, campagne, cap, machine, fonctionnalité, logo et réponse à une crise directement là où on les voit.
3. **Panneaux légers** : menus et feuilles (`Popover`, `openSheet` dans `src/ui/kit/menu.tsx`), en bas de l’écran sur téléphone, en bulle sur ordinateur, fermés après le choix.
4. **Pas de confirmation pour ce qui se défait** : l’action s’applique et un toast propose « Annuler » pendant 6 s (`src/ui/kit/toast.tsx`). La confirmation reste pour licencier, accepter une offre de financement, vendre ou remplacer le logo d’un designer.
5. **Le bureau 3D comme raccourci** : une personne touchée ouvre sa carte avec trois tâches probables en un geste (`likelyTasks`), « Autre tâche », « Fiche » ; un bureau libre « + » ouvre les annonces rapides ; la salle des serveurs ouvre son site.
6. **Bons réglages par défaut** : création de produit en un écran déjà rempli, annonce rapide au salaire habituel, prêt au montant habituel, canal de campagne conseillé, montant de placement habituel.
7. **Moins de texte** : aides d’écran raccourcies, chiffres clés en tête (fiche produit : chiffres, pourquoi les revenus bougent, réglages).
8. **Palette de commandes** sur ordinateur : Ctrl+K ou Cmd+K, ou « Chercher » sur le rail (`src/ui/shell/CommandPalette.tsx`) : écrans, personnes, produits, actions courantes (recruter par métier, nouveau produit, lever des fonds, placer, créer une équipe, répondre aux crises, pause).

## 2. Écrans retirés ou fusionnés

| Avant | Après | Pourquoi |
|---|---|---|
| Accueil › onglet Classement | carte du classement dans Ambitions, « Voir tout le classement » | page peu visitée, déjà résumée dans Ambitions |
| Produits › onglet Portefeuille | lien « Comparer les produits » sous la liste | vue d’analyse, pas un point de passage |
| Produits › onglet Services maison | groupe « Services maison » de la liste et lien « Services maison » | les services sont des produits : une seule liste |
| Produits (téléphone) : liste puis fiche | la fiche du produit courant directement, une rangée de puces pour changer de produit (« Tous » ouvre la liste) | un clic de moins pour toute action sur un produit |
| Création de produit en 3 étapes, puis fenêtre « équipe dédiée » | un écran : type conseillé, nom proposé, technique la mieux maîtrisée, fonctionnalités indispensables, modèle le plus rentable ; « Créer » ; réglages fins sur le même écran | 9 clics devenus 3 |
| Pub : stepper de 250 € puis « Passer à » | paliers Aucune, 1 k€, 3 k€, 10 k€, 30 k€ dans « Réglages » | 6 ou 7 clics devenus 2 |
| Écran Campagnes pour lancer | bouton « Lancer : canal conseillé » et menu « Autre canal » ; l’écran reste pour le sur-mesure et les bilans | |
| Ajout de fonctionnalités par le menu ⋯ puis un écran | trois idées prêtes avec « Ajouter » dans la fiche ; « Toutes les fonctionnalités » pour le reste | |
| Éditeur de logo pour changer de logo | quatre variantes en un geste (carte Logo et logo du titre) ; l’éditeur reste pour dessiner ou confier à un designer | |
| Équipe › page Recrutement | candidats et annonces en tête de Personnes (seulement s’il y en a) ; « Recruter » ouvre les annonces rapides par métier ; « Annonce sur mesure… » garde le formulaire | |
| Équipe : mode « Choisir » sur téléphone, fenêtre « Créer l’équipe » | cases toujours visibles ; « Créer une équipe » la crée tout de suite (nom et responsable proposés, « Annuler ») ; « + Équipe » par groupe de métier | |
| Argent › onglet Se financer | carte « Se financer » sur Société : offres acceptées ou refusées sur la ligne, prêt demandé en un geste, business angels, « Autres options » (l’ancien écran) | |
| Ta fortune › Placements pour placer | carte « Placer ton argent perso » : un bouton par placement ouvert ; l’écran Placements garde cours, montants sur mesure et retraits | |
| Monde › onglet Crises | bandeau de crise avec les réponses en un geste ; feuille légère depuis une notification ; le journal des crises s’ouvre depuis la bande des Actualités | |
| Accueil : revenus dans chaque fiche | « Tes produits et leurs revenus » juste sous « À faire maintenant », avec les causes de chaque produit | |

Les anciennes routes mènent toujours quelque part (`resolveRoute`, test `src/game/routes.test.ts`) : `equipe·recrutement`, `candidates`, `jobs` vont sur Personnes ; `finances·funding`, `produits·portfolio`, `produits·ecosystem`, `ambitions·ranking`, `actus·crises` restent des écrans rattachés à une des deux pages de leur section.

### Inventaire des étapes

- **Créer un produit.** Avant : type, puis langage, base de données et hébergement (aucun présélectionné), puis nom, fonctionnalités et modèle, puis fenêtre d’équipe dédiée : 3 écrans, 9 clics et un nom à taper. Après : un écran où tout est déjà choisi (le nom aussi) : 1 clic sur « Créer ». Les choix restent modifiables sur le même écran (« Technique, modèle, fonctionnalités »).
- **Publier une annonce.** Avant : Équipe › Recruter › formulaire (métier, niveau, technologie, salaire, canal) › « Publier » : 3 clics. Après : un seul choix, le métier, depuis un bureau libre « + » ou « Recruter » ; niveau confirmé, salaire habituel, premier canal ; « Annuler » retire l’annonce. Le formulaire complet reste derrière « Annonce sur mesure… ».

## 3. Clics avant et après

Mesure : script Playwright de la session (hors dépôt) qui clique vraiment dans l’interface, sans `store.open`, sur une partie avancée (3 produits en ligne, 19 personnes, 3 équipes, une crise grave en attente), en partant du bureau sans rien d’ouvert. Chaque clic ou toucher compte, y compris celui sur la section ; la saisie au clavier ne compte pas ; aides d’écran coupées (joueur habitué). Le résultat de chaque action est vérifié (toast « Annonce publiée », « Mathieu passe sur… », etc.).

| Action | Avant 390 px | Avant 1280 px | Après 390 px | Après 1280 px | Chemin après |
|---|---|---|---|---|---|
| Recruter un développeur | 3 | 3 | **2** | **2** | bureau libre « + » › Développeur |
| Changer la tâche d’une personne | 3 | 3 | 3 | 3 (**2** par le bureau 3D) | Équipe › tâche de la ligne › choix |
| Changer la tâche de 5 personnes (une équipe) | 3 | 3 | 3 | 3 | Équipe › « Tâche pour tous » › choix |
| Changer la tâche de 5 personnes choisies | 9 | 8 | 8 | 8 | Équipe › 5 cases › « Donner une tâche » › choix |
| Affecter quelqu’un à un produit | 3 | 3 | 3 | 3 | Équipe › tâche › « Tableau de… » |
| Créer un produit | 9 | 9 | **3** | **3** | Produits › Nouveau › Créer |
| Ajouter une fonctionnalité | 4 | 4 | **2** | **2** | Produits › Ajouter (idée prête) |
| Améliorer une fonctionnalité | 3 | 2 | **2** | 2 | Produits › Améliorer |
| Lancer une campagne | 4 | 3 | **2** | **2** | Produits › « Lancer : canal conseillé » |
| Régler la pub | 7 | 6 | **2** | **2** | Produits › palier |
| Répondre à une crise | 2 | 2 | **1** | **1** | réponse dans le bandeau |
| Voir pourquoi les revenus bougent | 2 | 1 | **1** | 1 | Accueil |
| Ajouter une machine | 4 | 4 | **2** | **2** | Produits › « Ajouter une machine » |
| Lever des fonds (prêt) | 4 | 4 | **2** | **2** | Argent › « Demander un prêt de 30 000 € » |
| Acheter un placement perso | 3 | 3 | **2** | **2** | Fortune › « Placer 10 000 € » |
| Changer le logo d’un produit | 5 | 4 | **2** | **2** | Produits › logo proposé |
| Promouvoir quelqu’un responsable | 3 | 3 | 3 | 3 | Équipe › ⋯ › Nommer responsable |
| Créer une équipe de 3 personnes | 7 | 6 | **5** | **5** | Équipe › 3 cases › « Créer une équipe » |
| **Moyenne** | **4,3** | **3,9** | **2,7** | **2,6** | |
| **Moyenne sans les cases à cocher** | 3,9 | 3,5 | **2,2** | **2,2** | |
| **Maximum sans les cases à cocher** | 7 | 6 | **3** | **3** | |

Les cases à cocher sont le choix des personnes lui-même (5 ou 3 touchers) : on ne peut pas les éviter quand on choisit des personnes une à une. Sans elles, « Changer la tâche de 5 personnes choisies » passe de 4 à 3 et « Créer une équipe » de 4 à 2.

Palette de commandes (1280 px, touches comptées comme des clics, saisie non comptée) : recruter un développeur 2 (Ctrl+K, Entrée) ; créer un produit 3 ; lever des fonds 3.

Écrans traversés : 1 au plus pour toutes les actions sauf la création de produit (liste, création, fiche du nouveau produit). Avant, ajouter une machine, lever des fonds ou changer de logo en traversaient 3.

L’objectif d’une moyenne de 2 n’est pas tout à fait atteint (2,2 hors cases à cocher). Restent à 3 : changer la tâche d’une personne depuis la liste, la tâche d’une équipe, affecter à un produit, créer un produit, promouvoir. Pour la tâche d’une personne, le bureau 3D fait 2 sur ordinateur ; les trois autres demandent un choix dans une liste longue (toutes les tâches, tous les produits), qu’un menu montre mieux qu’une rangée de boutons.

## 4. Limites connues

- **Bureau 3D sur téléphone** : les personnes y sont petites (une dizaine de pixels d’écart) et absentes tôt le matin ; le raccourci existe mais la mesure sur téléphone passe par la liste Équipe.
- **Palette** : sur ordinateur seulement (pas de clavier sur téléphone).
- **Business angels** : la valorisation demandée reste un choix réfléchi ; la carte « Se financer » ouvre le formulaire.
- **Placements et campagnes en un geste** : montant et canal sont ceux proposés ; le sur-mesure reste à un écran.
- **Infrastructure** : la machine se commande depuis la fiche du produit ; la page Infrastructure n’a pas encore de bouton rapide par site.
- La mesure se fait sur une seule partie avancée ; sur une partie qui démarre, plusieurs raccourcis (pub, campagne, machine) n’apparaissent qu’une fois le produit en ligne.
