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

## Ordre de développement

1. Métiers (en cours).
2. En parallèle, une fois les métiers fusionnés :
   - infrastructure ;
   - fonctionnalités vivantes et monétisation ;
   - briques et écosystème.
3. Vie du jeu : crises, objectifs et étapes, décisions engageantes.
