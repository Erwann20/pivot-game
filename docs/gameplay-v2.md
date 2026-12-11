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

## 5. Ambitions : un cap et des décisions qui engagent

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
- **Fin de carrière** : vente, éviction par le conseil, faillite (difficile) ou fin de l’époque jouable (1er janvier 2030), avec un bilan.

## Ordre de développement

1. Métiers (en cours).
2. En parallèle, une fois les métiers fusionnés :
   - infrastructure ;
   - fonctionnalités vivantes et monétisation ;
   - briques et écosystème.
3. Vie du jeu : crises, objectifs et étapes, décisions engageantes.
