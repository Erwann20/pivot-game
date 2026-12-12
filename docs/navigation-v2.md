# Navigation v2 : audit, nouvelle architecture, clics gagnés

Constat du propriétaire : « les menus sont très mal faits. La gestion d’équipe fait faire trop de clics, on s’y retrouve plus. La base n’est pas très claire. La notion de brique est incompréhensible. »

Le contrat des routes est dans `docs/v1.md` section 6. Ce document garde l’audit, les choix et les mesures.

## 1. Avant : inventaire

Navigation par onglets du moteur (`Tab`), un panneau de 440 px à droite du bureau 3D sur grand écran, plein écran sur téléphone.

| Onglet | Écrans |
|---|---|
| Bureau | le bureau 3D, carte d’une personne |
| Produits | liste (avec une carte « Écosystème » et une carte « Infrastructure » au milieu des produits), création, fiche produit, tableau, ajout de fonctionnalités, inventer, recherche, campagnes, contrats, monétisation, fiche de fonctionnalité, écosystème (vue, une brique, les briques d’un produit), infrastructure (vue, site, machine, hébergement d’un produit) |
| Équipe | liste (cartes hautes avec candidats et annonces mêlés), fiche, choix de la tâche, annonce, candidat, déménagement, organisation |
| Finances | vue, se financer, prêt, angels, table de capitalisation, offre, fonds, conseil, Bourse, rachat |
| Marché | vue, concurrent, groupe, rachat |
| Plus (téléphone) | menu fourre-tout : Ambitions, Moi, Actus, Crises, Sauvegardes, Paramètres, Notifications, Journal |

Défauts relevés :

- **Pas de point de départ.** Aucun écran ne disait la situation ni quoi faire ; il fallait ouvrir chaque onglet.
- **Fourre-tout.** Sur téléphone, « Plus » cachait Ambitions, Actus et Crises (trois clics pour une crise) au milieu des sauvegardes.
- **Doublons.** Une brique avait deux écrans (sa fiche produit et son écran d’écosystème), un produit avait deux écrans de briques. « Moi » existait comme onglet et comme sous-page des finances.
- **Mal placé.** Écosystème et Infrastructure apparaissaient comme de fausses cartes produit dans la liste des produits. Les candidats étaient mêlés à l’équipe.
- **Équipe.** Changer une tâche passait par la fiche de la personne puis un écran de tâches ; aucune action sur plusieurs personnes ; l’organigramme était à part.
- **Briques.** Le mot n’était expliqué nulle part et l’écran ne disait pas ce qu’une brique rapporte en euros.

## 2. Après : architecture

Cinq sections au nom évident, leurs pages en onglets en haut du panneau :

| Section | Pages |
|---|---|
| **Accueil** | Tableau de bord · Ambitions · Classement |
| **Produits** | Produits · Services maison · Infrastructure |
| **Équipe** | Personnes · Organigramme · Recrutement |
| **Argent** | Société · Se financer · Ta fortune |
| **Monde** | Marché · Actualités · Crises (pastille du nombre de crises ouvertes) |
| Partie (rail) | Sauvegardes · Paramètres · Notifications · Journal |

- **Une fiche par objet.** Produit, service maison, personne, machine : une seule fiche, ouverte de partout (la liste, le tableau de bord, une notification, le schéma des services). Les anciennes routes (`ecosystem:<id>`, `candidates`, `crise`, `plus` seul…) sont redirigées par `resolveRoute`, testé contre toutes les cibles de notification du moteur.
- **Liste et fiche côte à côte** sur grand écran (1100 px et plus) pour Produits et Équipe ; sur téléphone, la fiche remplace la liste et garde son bouton retour.
- **Actions courantes depuis les listes** : menu ⋯ par ligne (produit, personne, équipe), tâche changée directement dans la ligne, sélection multiple, glisser-déposer à la souris (personnes vers une équipe, vers un produit ; dans l’organigramme, vers un responsable).
- **Aide.** Une aide courte la première fois qu’un écran s’ouvre (réactivable dans Paramètres, « Aide et explications »), et des « ? » qui expliquent un concept (services maison, fournisseur, trésorerie et autonomie, charge, responsable, énergie…).

### Tableau de bord (Accueil)

Quatre chiffres (trésorerie et autonomie, revenus et leur tendance, utilisateurs, équipe), puis **À faire maintenant** (lancer un produit prêt, une crise à trancher, des gens sans tâche, des candidats, une machine en panne…, chaque ligne avec son bouton), **Ce qui va mal**, **Ce qui va bien**, les produits, l’avancée de l’étape. Calcul pur dans `src/ui/panels/home/signals.ts`.

### Équipe

- **Personnes** : une ligne par personne (intitulé, tâche et produit, énergie et moral, charge), filtres par métier et par produit (plus « Sans tâche », « À surveiller »), regroupement **par équipe** (par défaut dès qu’il y a des équipes) ou par produit. La tâche se change dans la ligne ; plusieurs personnes cochées reçoivent la même tâche ou forment une équipe.
- **Équipes nommées** : `Team { id, name, lead, productId? }` dans `org.teams`, `Person.teamId` sur chaque membre. Le responsable est un responsable d’équipe de l’organigramme et les membres lui rapportent : une seule organisation, vue en équipes ou en arbre. Créer, renommer, fusionner, dissoudre, changer le produit attitré, donner une tâche à toute l’équipe, recruter pour elle.
- **Équipe dédiée à un produit** : à la création d’un produit, le jeu propose « Équipe <nom> ». Ses développeurs et designers vont sur son tableau, son support et son marketing aussi une fois en ligne, ses membres sans tâche y reviennent chaque jour, ses recrues y commencent. Prêter quelqu’un, c’est lui donner une tâche sur un autre produit (menu ⋯ « Prêter à… ») : il reste dans son équipe, marqué « prêté ».
- **Intitulés** : proposés selon le métier et le niveau (CTO, CPO, CMO, directeur commercial, Head of Design, Lead dev, Office manager…) ou libres. CTO, CPO, CMO et directeur commercial sont les responsables de domaine (`org.heads`) vus de l’autre côté : un seul enregistrement. « Head of… », « Lead… », « Responsable… » font un responsable d’équipe. Un titre plus prestigieux donne +4 de moral par cran et +2 tant qu’il dure ; un titre de direction amène une demande d’augmentation de 10 %, −5 de moral tant qu’elle attend, −6 si elle est refusée. L’effet est affiché avant de valider.

### Services maison (anciennes « briques »)

Nouveau nom dans toute l’interface et dans les messages du moteur : **services maison**, « tes propres services (régie pub, paiement, hébergement, comptes…) que tes produits utilisent au lieu de payer un fournisseur, et que tu peux vendre à d’autres ». Chaque service montre **avant / après** : pour chaque produit branché, ses revenus du mois sans le service et avec, et l’hébergement économisé (calcul contrefactuel dans `src/ui/panels/ecosystem/value.ts`, le même moteur sans ce service). La page dit ce que les services rapportent, ce qu’ils se vendent à d’autres sociétés, et ce que les fournisseurs extérieurs prennent encore. Les identifiants du moteur (`isBrick`, `platform`, `pf-…`) ne changent pas.

## 3. Clics avant et après

Comptés depuis le bureau, rien d’ouvert (un clic = une touche ou un clic ; la saisie d’un nom n’est pas comptée).

| Tâche | Avant | Après | Gagné |
|---|---|---|---|
| Recruter : publier une annonce | 4 (Équipe › Recruter › rôle › Publier) | 3 (Équipe › Recrutement › « Publier une annonce » › rôle : annonce aux conditions habituelles) | 1 |
| Recruter : embaucher un candidat | 3 à 4 | 3 (Équipe › bandeau des candidats › Embaucher) | 0 à 1 |
| Changer la tâche de quelqu’un | 4 (Équipe › personne › Changer de tâche › tâche) | 3 (Équipe › tâche dans la ligne › tâche) | 1 |
| Changer la tâche de 5 personnes | 20 | 8 (Équipe › 5 coches › Donner une tâche › tâche) ; 3 pour une équipe (Équipe › Tâche pour tous › tâche) | 12 à 17 |
| Affecter quelqu’un à un produit | 5 (Produits › produit › tableau › Affecter › personne) | 3 (Équipe › tâche dans la ligne › « Tableau de X ») ; à la souris, un glisser sur l’équipe ou le produit | 2 |
| Promouvoir un responsable | 4 (Équipe › personne › Organigramme › Nommer) | 3 (Équipe › ⋯ › Nommer responsable ; ou Nommer CTO…) | 1 |
| Créer une équipe | impossible | 4 + coches (Équipe › Créer une équipe › responsable › Créer) ; 1 à la création d’un produit (proposée) | nouveau |
| Donner un intitulé | impossible | 4 (Équipe › ⋯ › Intitulé › intitulé proposé, puis Valider) | nouveau |
| Voir pourquoi les revenus baissent | 5 et plus, sans explication | 2 (Accueil › signal « revenus en baisse » › fiche, carte « Pourquoi les revenus bougent ») | 3 et plus |
| Répondre à une crise | 2 (bandeau) ; 4 sur téléphone (Plus › Crises › crise › réponse) | 2 (bandeau) ; 3 (Accueil › « Décider » › réponse) | 0 à 1 |
| Améliorer une fonctionnalité | 4 à 5 (Produits › produit › tableau › colonne En ligne › Améliorer) | 3 (Produits › produit › Améliorer dans la fiche) ; 2 sur grand écran (la fiche du premier produit est déjà ouverte) | 1 à 3 |
| Ajouter une machine | 5 (Produits › Infrastructure › site › modèle › Acheter) | 5 (Produits › onglet Infrastructure › site › modèle › Acheter) | 0 |

## 4. Limites connues

- Les écrans internes de la finance, du marché, de l’infrastructure et du tableau produit n’ont pas été réécrits : seuls leurs chemins changent (pages en onglets, retours inutiles retirés). L’ajout d’une machine garde ses cinq clics ; l’écran d’infrastructure est partagé avec le chantier de délégation.
- Le glisser-déposer n’existe qu’à la souris ; sur téléphone, la sélection (« Choisir ») et les menus le remplacent.
- La valeur d’un service maison est un calcul sur le mois en cours (revenus et hébergement) ; les effets sur les inscriptions et les départs restent affichés en pourcentages.
- Un intitulé de direction donné au fondateur reste décoratif : sans responsable, c’est lui qui décide.
- Plusieurs sociétés, chacune avec ses équipes, viendront plus tard ; aujourd’hui les équipes sont celles de la société.
