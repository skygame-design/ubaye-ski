# Ubaye Ski

Tableau de bord neige et météo pour choisir **où et quand skier dans l'Ubaye et l'Espace
Lumière** : Pra Loup, Le Sauze / Super-Sauze et Val d'Allos – La Foux. Chaque journée reçoit un **score de 0 à 100** par
station et par altitude, expliqué critère par critère.

- **Appli en ligne** : https://skygame-design.github.io/ubaye-ski/
- **APK Android (dernière version)** :
  https://github.com/skygame-design/ubaye-ski/releases/download/apk-latest/ubaye-ski.apk
- **Données** : [Open-Meteo](https://open-meteo.com/) (gratuit, sans clé d'API, usage non
  commercial).

## Sommaire

1. [Utiliser l'appli](#utiliser-lappli)
2. [Installer sur la tablette](#installer-sur-la-tablette)
3. [Développer : lancer, tester](#développer--lancer-tester)
4. [Organisation du code](#organisation-du-code)
5. [Données et cache](#données-et-cache)
6. [Score de journée de ski](#score-de-journée-de-ski-0-à-100)
7. [Déploiement GitHub Pages](#déploiement-github-pages)
8. [Compilation de l'APK](#compilation-de-lapk-android)
9. [Faire évoluer l'appli](#faire-évoluer-lappli)

## Utiliser l'appli

| Écran           | Adresse        | Contenu                                                                                                                                                                      |
| --------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Aujourd'hui** | `#aujourdhui`  | Meilleure option du jour (station au meilleur score moyen, avec sa meilleure altitude) ; score et météo par station, haut et bas du domaine côte à côte ; détails repliables |
| **Semaine**     | `#semaine`     | Scores sur 7 jours (B = bas, H = haut du domaine) ; meilleur jour de chaque station marqué ★ ; sur téléphone, jours en lignes (défilement vertical)                          |
| **Comparateur** | `#comparateur` | Graphiques : score, neige fraîche, neige au sol, températures, rafales ; bas ou haut du domaine                                                                              |
| **Réglages**    | `#reglages`    | Stations affichées, alertes poudreuse, profil du score (poids et pénalités en réglages avancés), unités, remise à zéro, À propos                                             |

- **Couleurs des scores** (Semaine, badges) : orange = mauvais/médiocre, gris = moyen, bleu =
  bon/excellent. Échelle choisie pour rester lisible avec un daltonisme (écart de couleur ≥ 14
  entre niveaux voisins en vision protan, deutan et tritan simulée) ; le score est toujours
  écrit en chiffres.
- **Actualiser** (bouton rond, ou **tirer l'écran vers le bas** quand on est en haut de page)
  recharge les prévisions. Sinon, elles sont réutilisées pendant 30 minutes.
- Sans réseau, l'appli affiche les dernières prévisions enregistrées (« données enregistrées »).
- Les réglages sont enregistrés sur l'appareil et s'appliquent à tous les écrans.
- **À propos** (bas des Réglages) : version (« Version 1.0.N » dans l'APK, « Version web » sur le
  site), date de compilation, commit et © 2026 Skygame.

### Design

- Barre d'onglets **en bas de l'écran** (icônes + libellés, à portée de pouce), barre du haut
  compacte et translucide avec un bouton rond « Actualiser » (l'icône tourne pendant le
  chargement).
- Police **Inter** intégrée (`src/assets/fonts/`, licence SIL OFL, alphabet latin seulement :
  fonctionne hors-ligne). Icônes dessinées en SVG dans `src/ui/icons.ts`.
- Cartes aux coins arrondis avec ombre douce, boutons en pilule, sélecteurs à pastilles,
  interrupteurs dans les Réglages ; carte « Meilleure option » en dégradé de bleus.
- Couleurs et formes réglées par des variables en tête de `src/style.css` (`--radius`,
  `--shadow`, `--accent`…), en mode clair et sombre. L'échelle des scores adaptée au
  daltonisme est inchangée.

### Comparateur : un graphique à la fois

- **Période** : Jour (heure par heure, au choix parmi les 7 prochains jours), Semaine (7
  prochains jours), Mois (30 derniers jours), Année (12 derniers mois, par semaine).
- **Mesure** : Score, Neige fraîche, Neige au sol, Température (moyenne du jour ; min → max dans
  l'infobulle), Vent (rafales) ; en vue Jour : Température, Neige, Vent, Nuages.
- **Un seul grand graphique**, les 3 stations côte à côte (couleur + motif de trait : plein,
  tirets, pointillés ; les pointillés sont dessinés au-dessus pour rester visibles).
- **Lecture** sous le graphique (`src/ui/compareInsights.ts`, testé) : meilleur jour, cumul de
  neige et plus grosse chute, plus froid / plus doux, jours de rafales ≥ 60 km/h…
- **Tableau des valeurs** en vues Semaine et Jour (une heure sur trois).
- Infobulle de la neige fraîche : détail des modèles AROME / ECMWF / ICON et leur accord.

### Historique des données

- **Chaque nuit** (4 h 17 UTC), `.github/workflows/history.yml` lance
  `scripts/update-history.mjs` : les derniers jours (archive des prévisions Open-Meteo,
  `historical-forecast-api`) sont ajoutés à `public/history/AAAA.json` (un fichier par année,
  une ligne par jour et par station/altitude), enregistrés dans le dépôt, puis le site est
  republié.
- **L'appli** (site et APK) lit ces fichiers sur le site
  (`https://skygame-design.github.io/ubaye-ski/history/`) à la première vue Mois ou Année, et en
  garde une copie pour le mode hors-ligne.
- **Remplir une période** (par exemple l'année passée) : onglet **Actions** → **Historique des
  données** → **Run workflow**, avec une date de début et de fin (AAAA-MM-JJ).
- Le script réutilise le code de l'appli (`src/lib/api.ts`, `src/lib/history.ts`) : Node 22
  lit directement les fichiers TypeScript.

### Consolidation multi-modèles de la neige fraîche

- **Neige fraîche affichée = moyenne des 3 modèles** quand au moins 2 répondent (sinon celle du
  modèle principal), dans l'appli comme dans l'historique.

- En plus de la prévision principale, l'appli demande à Open-Meteo (même service, **sans clé**)
  la neige fraîche prévue par **3 modèles** : **AROME** (Météo-France, le plus précis sur les
  Alpes, environ 4 jours), **ECMWF** (européen) et **ICON** (allemand).
- **Accord** : les modèles sont « d'accord » si leur écart ne dépasse pas 3 cm, ou 40 % de la
  moyenne si c'est plus ; sinon la prévision est « incertaine » (`src/lib/consensus.ts`, testé).
- **Affichage** : ligne « 🧮 AROME 22 · ECMWF 30 · ICON 18 cm · ✔ modèles d'accord / ⚠
  prévision incertaine » dans les cartes quand de la neige est prévue ; graphique « fourchette
  des modèles » (min → max) dans le Comparateur, vue Semaine.
- **Alertes poudreuse** : chaque endroit indique l'accord des modèles ; option **« Seulement si
  les modèles sont d'accord »** dans les Réglages.
- Si l'appel des modèles échoue, l'appli fonctionne comme avant (prévision principale seule).

### Bulletin d'avalanche et neige mesurée (Météo-France)

- Bouton **⚠️ Bulletin avalanche** dans les cartes de Pra Loup et du Sauze (massif de l'Ubaye)
  → écran `#avalanche/ubaye` : indice de risque (chiffre + libellé), titre du jour, hauteurs de
  neige **mesurées**, épaisseur hors-piste nord/sud à 1500, 2000 et 2500 m, enneigement continu,
  et bulletin complet (pages zoomables ; PDF d'origine sur le site web).
- Une ligne « ⚠️ Avalanche » résume le risque dans chaque carte.
- **Neige au sol recalée** (✓ MF) : le modèle Open-Meteo sous-estime fortement la neige en
  montagne. Quand un bulletin a moins de 3 jours, la neige au sol est recalée sur l'épaisseur
  Météo-France (altitude du point, versant dominant d'après les expositions IGN) ; l'évolution
  prévue par le modèle (chutes, fonte) est conservée. Le score utilise cette valeur.
- **Source** : données publiques Météo-France, **sans clé** (PDF du BERA). Le portail API
  Météo-France demande une clé : interdit dans une appli publique (elle serait lisible par tous).
- **Récupération** : `scripts/update-bra.mjs`, lancé par `deploy.yml` à chaque publication et
  chaque jour vers 17 h 40 (Météo-France publie vers 16 h pour le lendemain). Résultat dans
  `public/bra/ubaye/` (non enregistré dans le dépôt). Lecture du PDF : `src/lib/bra.ts` (testée
  sur de vrais bulletins). Tester avec un bulletin passé : `BRA_DATE=20250320 node
scripts/update-bra.mjs`.
- **Saison** : environ mi-décembre à fin avril ; en dehors, l'appli affiche « pas de bulletin »
  et garde le modèle seul.
- Sources étudiées et écartées : Snowsat (pas d'API publique), RapidAPI « Ski Resorts and
  Conditions » et Stormglass (clé obligatoire ; Stormglass = modèles météo, même limite
  qu'Open-Meteo).

### Stations, webcams et Espace Lumière

| Station                | Altitudes   | Massif (bulletin d'avalanche) | Plan | Webcams                                                 |
| ---------------------- | ----------- | ----------------------------- | ---- | ------------------------------------------------------- |
| Pra Loup               | 1600 / 2500 | Ubaye                         | ✓    | [praloup.com](https://www.praloup.com/webcams/)         |
| Le Sauze / Super-Sauze | 1400 / 2400 | Ubaye                         | ✓    | [sauze.com](https://www.sauze.com/webcams/)             |
| Val d'Allos – La Foux  | 1800 / 2500 | Haut-Var / Haut-Verdon        | ✓    | [valdallos.com](https://www.valdallos.com/webcams.html) |

- **Val d'Allos – La Foux** est reliée à Pra Loup par les pistes (Espace Lumière). Plan officiel
  (octobre 2025, valdallos.com) ; 5 secteurs dont l'exposition est calculée avec l'IGN :
  Observatoire – La Chaup, Plateau – Aiguille, Marin Pascal – Tardée, Vescal – Signal, Pouret –
  Ubaguets (tous orientés nord-est).
- **Webcams** : bouton « 📷 Webcams » dans chaque carte → écran `#webcams/<station>` **dans
  l'appli** : images Viewsurf (Le Sauze, bouton « Actualiser les images ») et lecteurs Skaping
  (Pra Loup) ou webcam-hd (La Foux). Les sites des stations eux-mêmes refusent d'être intégrés :
  un lien « Voir sur le site de la station » reste disponible. Liste dans `stations.json`
  (`webcams.cameras`, chacune avec `image` **ou** `embed`).
- **Logos** : chaque station a son logo (`logo` dans `stations.json`, fichiers carrés 128 px dans
  `public/logos/`, sur fond blanc), affiché sur Aujourd'hui et Semaine ; le Comparateur garde
  les pastilles de couleur des courbes.
- **Bouton « ← Retour »** en haut du plan des pistes, du bulletin d'avalanche et des webcams.
- Couleurs des stations : bleu, jaune, rouge (validées pour les daltoniens), chacune avec son
  motif de trait et sa forme de point dans les graphiques. Le champ facultatif `colorIndex` de
  `stations.json` fixe la couleur d'une station (0 bleu, 1 jaune, 2 turquoise, 3 rouge).
- Barcelonnette (vallée, sans domaine skiable) a été retirée.

### Plans des pistes

- Bouton **🗺️ Plan des pistes** dans les cartes de Pra Loup et du Sauze (écran Aujourd'hui) →
  écran `#plan/pra-loup` ou `#plan/le-sauze`.
- Image zoomable (100 à 300 %, faire glisser pour se déplacer), **consultable hors-ligne**, et
  liste des secteurs avec leur exposition. Sur le site web, lien vers le PDF d'origine.
- Fichiers : `public/plans/*.pdf` (plans officiels) et `public/plans/*.webp` (images tirées des
  PDF, 2400 px de large, car le navigateur intégré de l'APK n'affiche pas les PDF).

### Vent : quel versant, quel secteur

Chaque station de l'écran Aujourd'hui indique la **direction du vent** (dominante du jour,
Open-Meteo) et les rafales, puis :

- les **versants abrités** : exposition opposée à la direction d'où vient le vent (vent de
  nord-ouest → exposition sud-est). C'est aussi souvent là que le vent dépose la neige ;
- « **préférez le bas du domaine** » quand les rafales en haut dépassent 40 km/h et celles du
  bas d'au moins 15 km/h ;
- « vent faible » (rafales < 25 km/h) : tous les versants conviennent ;
- les **secteurs conseillés** : ceux dont l'exposition est à moins de 67,5° du versant abrité ;
  si aucun ne l'est, le **secteur le moins exposé**.

**Exposition des secteurs (données IGN)** : les secteurs (noms tirés des plans des pistes) et
leur exposition sont dans `src/data/stations.json` (champ `sectors`, `aspect` en degrés : 0 =
pentes face au nord, 90 = est, 180 = sud, 270 = ouest). Ils sont calculés une fois pour toutes
par `scripts/compute-sector-aspects.mjs` :

1. **API Carto IGN** (module `wfs-geoportail`, couche BD TOPO `transport_par_cable`) : tracé des
   remontées mécaniques de chaque secteur ;
2. **API Altimétrie IGN** (Géoplateforme, RGE ALTI) : altitude autour de 5 points de chaque
   remontée, d'où la direction de descente de la pente ;
3. moyenne par secteur, enregistrée dans `stations.json`.

Résultats vérifiés par une seconde méthode (direction sommet → départ de chaque remontée). Pour
recalculer : `node scripts/compute-sector-aspects.mjs` (l'appli, elle, n'appelle pas l'IGN).

| Pra Loup                   | Exposition     | Le Sauze                | Exposition     |
| -------------------------- | -------------- | ----------------------- | -------------- |
| Molanès                    | est (105°)     | Sauze 1400              | nord (359°)    |
| La Clappe – Dalle en Pente | nord-est (35°) | Le Brec – Côte 2200     | nord (346°)    |
| Costebelle                 | nord-est (39°) | Grands Vallons          | nord-est (50°) |
| Péguiéou                   | est (87°)      | La Rente – Col de Fours | nord (8°)      |
| Le Lac – Bergeries         | nord-est (30°) | L'Alp                   | ouest (290°)   |
| Gimette                    | est (93°)      |                         |                |
| Agneliers – Quartiers      | est (106°)     |                         |                |

Code : `src/lib/wind.ts` (testé).

### Bandeau « Maintenant »

Sous la carte « Meilleure option » : un petit tableau, une ligne par station, avec le temps qu'il
fait (icône), la température de l'heure en cours en haut puis en bas du domaine, et les rafales
(`src/lib/now.ts`, testé ; données heure par heure d'Open-Meteo).

### Température ressentie

Le vent refroidit : par −5 °C et 40 km/h de vent, on ressent environ −14 °C. Le ressenti est
calculé avec la formule de refroidissement éolien d'Environnement Canada, utilisée aussi par
Météo-France (`src/lib/feelsLike.ts`, testé), à partir de la température et du vent moyen de
chaque heure (Open-Meteo). Il apparaît :

- dans les colonnes Haut et Bas : « 🥶 ressenti » le plus froid entre 9 h et 17 h ;
- dans le bandeau « Maintenant » et la frise heure par heure (« ress. »), seulement quand il est
  au moins 3 °C plus froid que la température.

### Dans chaque carte de station (Aujourd'hui)

La carte montre d'abord l'essentiel, puis le détail se déplie d'un toucher (pensé pour le
téléphone) :

1. nom, logo et score de la station, avec des pastilles « remontées ouvertes » et « risque
   d'avalanche » ;
2. **Haut** et **Bas** du domaine côte à côte : score, temps, températures, ressenti, neige
   fraîche, neige au sol, rafales ;
3. quatre lignes repliables : **🌤️ Météo heure par heure** (neige attendue d'ici 24 h visible, frise
   des prochaines heures dépliée), **🧭 Vent** (direction et rafales visibles, versants et
   secteurs abrités dépliés), **❄️ Neige** (limite pluie-neige visible, avec « ⚠ pluie
   possible » ou « ⚠ prévision incertaine » si besoin ; isotherme, avis des modèles, cumul de la
   saison et recalage Météo-France dépliés), **☀️ Soleil** (lever → coucher, puis chaque
   secteur) ;
4. une rangée de raccourcis : Plan, Avalanche, Webcams, Ouvertures.

Ce qu'on y trouve :

- **Météo heure par heure** : frise des 24 prochaines heures (temps, température en haut en gras et en
  bas du domaine, neige, rafales), qui défile horizontalement (`src/lib/now.ts`).
- **Isotherme 0 °C et limite pluie-neige** ≈ isotherme − 300 m, avec « pluie possible en bas du
  domaine / sur tout le domaine » si des précipitations sont prévues (`src/lib/snowLine.ts`).
- **Soleil sur les pistes** : lever et coucher du soleil, puis heures où chaque secteur est au
  soleil selon l'orientation de ses pentes (calcul astronomique sans appel réseau, pente type de
  25°, sans l'ombre des sommets voisins ; `src/lib/sun.ts`).
- **Cumul de la saison** : neige fraîche tombée depuis le 1er novembre (jusqu'à hier), et la
  saison précédente à la même date, calculés avec l'historique (`src/lib/season.ts`) ; rien
  n'est affiché si plus de 10 % des jours manquent.
- **🚡 Ouvertures et infos** (`#infos/<station>`) : pistes et remontées ouvertes, avec leurs
  horaires, lues dans le bulletin public **Lumiplan** de la station
  (`bulletinv3.lumiplan.pro/bulletin.php?station=praloup | sauze | val-d-allos`, sans clé ;
  `src/lib/lifts.ts`). Dans l'APK, le bulletin est lu par une requête native (CapacitorHttp),
  résumé dans la carte (« 8/14 remontées · 25/40 pistes ouvertes ») et gardé 10 min (copie
  hors-ligne). Sur le site web, le navigateur interdit cette lecture (CORS) : le bulletin
  officiel est affiché tel quel. Puis infos pratiques : office de tourisme, forfaits, état des
  routes, urgences 112 (`info` dans `stations.json`).
- **Partager** (carte Meilleure option) : résumé du jour et du lendemain envoyé par message
  (feuille de partage Android dans l'APK, module `@capacitor/share` ; presse-papiers sinon).
- **Station favorite et ordre** (Réglages) : ★ met une station en tête partout, ↑ ↓ changent
  l'ordre (`stationOrder` dans les réglages).

### Neige fraîche : pourquoi La Foux reçoit plus que Pra Loup ?

Le modèle donne régulièrement plus de neige fraîche à La Foux (versant Verdon, plus exposé aux
perturbations venant du sud et de l'est) qu'à Pra Loup (Ubaye) : +47 % sur 30 jours fin 2026.
Les épaisseurs **mesurées** par Météo-France (bulletins 2025) montrent un écart plus modeste et
variable (de -21 % à +23 %). Le modèle calcule les précipitations sur une grille ; l'altitude
corrige la température, pas la quantité. Les cumuls sont donc à lire comme des tendances ; la
neige au sol, elle, est recalée sur les mesures Météo-France pendant la saison des bulletins.

### Alertes poudreuse

- À activer dans **Réglages** → **Alertes poudreuse**, avec le **seuil** (5 à 60 cm de neige
  fraîche sur la journée, 20 cm par défaut).
- Quand une chute au moins égale au seuil est annoncée dans les 7 jours (stations affichées, bas
  ou haut du domaine), un **bandeau** apparaît dans l'écran Aujourd'hui.
- Dans l'**APK**, une **notification** est programmée au moment choisi : **le jour même, la
  veille, 2 ou 3 jours avant**, à l'**heure** choisie (6 h à 22 h ; par défaut la veille à 18 h),
  ou tout de suite si ce moment est déjà passé. Une seule par jour de poudreuse. Android demande
  l'autorisation à l'activation.
- Les prévisions ne sont mises à jour qu'à l'ouverture de l'appli : l'ouvrir de temps en temps
  garde les alertes à jour (une notification devenue fausse est annulée).
- **Grand beau après la neige** (case cochée par défaut) : prévient aussi des journées de soleil
  qui suivent une chute de neige. La veille, au moins le seuil de neige fraîche ; le jour même,
  6 h de soleil ou plus, plus de neige (≤ 1 cm) et des rafales ≤ 50 km/h. Bandeau « ☀️ Grand beau
  après la neige » dans Aujourd'hui et notification séparée (même moment que la poudreuse).
- Code : `src/lib/alerts.ts` (repérage et planification, testés), `src/lib/notifications.ts`
  (programmation Android via `@capacitor/local-notifications`).

## Installer sur la tablette

**Option 1 – appli web (PWA)** : ouvrir https://skygame-design.github.io/ubaye-ski/ dans
Chrome, menu **⋮** → **Ajouter à l'écran d'accueil** (ou **Installer l'application**). Elle se
met à jour toute seule.

**Option 2 – APK Android** :

1. Ouvrir le [lien de l'APK](https://github.com/skygame-design/ubaye-ski/releases/download/apk-latest/ubaye-ski.apk)
   dans Chrome ; confirmer le téléchargement si Chrome avertit que le fichier peut être
   dangereux (normal pour un APK hors Play Store).
2. Ouvrir le fichier téléchargé (notification, ou appli **Mes fichiers** → **Téléchargements**).
3. La première fois, autoriser l'installation d'applications inconnues : **Paramètres** →
   autoriser pour **Chrome** (ou **Mes fichiers**) → revenir → **Installer**.
4. Si Play Protect affiche « Application inconnue » : **Plus de détails** → **Installer quand
   même**.

Une nouvelle version de l'APK s'installe par-dessus l'ancienne de la même façon.

## Développer : lancer, tester

Prérequis : Node.js 22. Toutes les commandes se lancent à la racine du projet.

```bash
npm install          # installe les dépendances (une seule fois)
npm run dev          # serveur de développement (rechargement automatique)
npm test             # tests unitaires (Vitest)
npm run test:watch   # tests relancés à chaque modification
npm run lint         # ESLint : détecte les erreurs probables
npm run format       # Prettier : met en forme le code
npm run build        # compile le site dans dist/ (+ manifeste et service worker)
npm run preview      # sert le contenu de dist/
```

Le projet est développé avec **Claude Code** depuis une tablette : les commandes tournent dans
la session Claude Code, et la compilation de l'APK se fait sur GitHub Actions.

## Organisation du code

```
src/
├── main.ts               Point d'entrée : en-tête, onglets, chargement, choix de l'écran
├── style.css             Styles (mobile-first, mode clair et sombre)
├── config/
│   └── scoreConfig.ts    Poids et seuils par défaut du score
├── data/
│   └── stations.json     Stations et altitudes (à modifier pour en ajouter)
├── lib/                  Logique, sans affichage (testée : fichiers *.test.ts)
│   ├── types.ts          Types partagés
│   ├── api.ts            Appel à Open-Meteo et décodage de la réponse
│   ├── cache.ts          Cache local des prévisions
│   ├── forecast.ts       Choix cache / réseau, repli hors-ligne
│   ├── score.ts          Score d'une journée (0 à 100) et son détail
│   ├── summary.ts        Score de station, meilleure option, meilleur jour
│   ├── settings.ts       Réglages : validation, enregistrement
│   └── units.ts          Conversions °C/°F et km/h – m/s
└── ui/                   Un fichier par écran + mise en forme
    ├── todayView.ts · weekView.ts · compareView.ts · settingsView.ts
    └── format.ts
```

Autres fichiers : `vite.config.ts` (compilation et PWA), `capacitor.config.ts` (APK),
`android/` (projet Android), `public/` (icônes web), `.github/workflows/` (déploiement et APK),
`scripts/generate-android-icons.cjs` (régénère les icônes Android).

## Données et cache

- **Un seul appel** à l'API Open-Meteo pour toutes les stations et altitudes : la veille (pour la
  neige tombée la veille) + 7 jours, heure de Paris.
- **Heures de ski** : l'enneigement, les nuages, la visibilité et l'isotherme 0 °C sont résumés
  sur la tranche 9 h-17 h.
- **Cache** (`localStorage`) : la dernière réponse est réutilisée 30 minutes sans rappeler
  l'API, et affichée en cas de coupure réseau.
- **Erreurs gérées** : pas de réseau, limite de requêtes (HTTP 429), erreur du serveur, réponse
  incomplète ou illisible. La date du dernier relevé est toujours affichée.
- **PWA** : `vite-plugin-pwa` génère le manifeste et un service worker qui garde une copie de
  l'appli. Elle démarre donc aussi sans réseau. Le service worker n'est enregistré que sur le
  **site web** (`setupServiceWorker` dans `src/main.ts`). Dans l'APK il est inutile et il
  empêchait les mises à jour d'apparaître : `public/sw-apk-cleanup.js` le fait se supprimer
  lui-même dès qu'il s'active dans l'APK, puis recharge l'appli.

⚠️ La neige au sol vient d'un **modèle météo** : il ignore la neige de culture et le damage, et
peut sous-estimer l'enneigement réel des pistes.

## Score de journée de ski (0 à 100)

Calculé par `src/lib/score.ts`. Valeurs par défaut dans `src/config/scoreConfig.ts`.

Dans **Réglages**, on choisit un **profil** (`SCORE_PROFILES` dans `src/lib/settings.ts`) :

| Profil                   | Neige fraîche | Neige au sol | Rafales | Visibilité | Soleil | Température |
| ------------------------ | ------------: | -----------: | ------: | ---------: | -----: | ----------: |
| ❄️ Poudreuse             |            45 |           20 |      15 |          8 |      7 |           5 |
| ⚖️ Équilibré (défaut)    |            25 |           20 |      15 |         15 |     15 |          10 |
| ☀️ Grand beau et confort |            10 |           20 |      20 |         15 |     20 |          15 |

Les curseurs des poids et des pénalités restent disponibles, repliés dans « Réglages avancés » ;
dès qu'on en touche un, le réglage devient « personnalisé ». Le tableau ci-dessous donne le profil
Équilibré.

| Critère                        | Points | Note maximale quand…                         |
| ------------------------------ | -----: | -------------------------------------------- |
| Neige fraîche (veille + jour)  |     25 | ≥ 30 cm                                      |
| Neige au sol                   |     20 | ≥ 120 cm (0 point sous 20 cm)                |
| Rafales                        |     15 | ≤ 30 km/h (0 point au-delà de 60 km/h)       |
| Visibilité et nuages           |     15 | visibilité ≥ 10 km et ciel dégagé            |
| Ensoleillement                 |     15 | ≥ 8 h                                        |
| Température moyenne            |     10 | entre -8 °C et 0 °C                          |
| **Pénalité** pluie             |    −40 | dès 10 mm de pluie                           |
| **Pénalité** vent fort         |    −30 | de 40 km/h (vent moyen) jusqu'à 70 km/h      |
| **Plafond** neige insuffisante |        | score limité à 20 sous 20 cm de neige au sol |

- Une donnée absente rapporte la moitié des points du critère et elle est signalée.
- Score d'une station = moyenne de ses altitudes. La « meilleure option du jour » désigne une
  altitude précise.
- Aucun « meilleur jour » n'est mis en avant si tous les scores sont égaux.
- Cas types testés : poudreuse, grand beau, tempête, redoux.

## Déploiement GitHub Pages

- `.github/workflows/deploy.yml` se lance à **chaque push sur `main`** : `npm ci`, tests, lint,
  compilation, puis publication de `dist/`. Si un test échoue, rien n'est publié.
- Suivi : onglet **Actions** du dépôt (✅ = en ligne, ❌ = cliquer pour voir l'erreur).
- Relancer à la main : **Actions** → **Déploiement GitHub Pages** → **Run workflow**.
- Réglage du dépôt (fait une fois) : **Settings** → **Pages** → **Source : GitHub Actions**.

## Compilation de l'APK Android

L'APK est compilé par GitHub Actions : aucun outil Android n'est nécessaire sur la tablette.

- `.github/workflows/android.yml`, à **chaque push sur `main`** : tests, `npm run build`,
  `npx cap sync android`, Java 21, `./gradlew assembleDebug`, puis publication de l'APK dans la
  Release **`apk-latest`** (remplacée à chaque fois, lien fixe) et en artefact du workflow.
- `capacitor.config.ts` : identifiant `fr.ubayeski.app`, nom « Ubaye Ski », site dans `dist/`.
- Le numéro de version (`1.0.N`) est le numéro de compilation GitHub Actions.
- `android/app/debug.keystore` : clé de **debug** volontairement committée (mot de passe public
  `android`) pour que chaque APK puisse remplacer le précédent. Elle ne permet pas de publier sur
  le Play Store.
- Icônes et écran de démarrage : `android/app/src/main/res/`, régénérables avec
  `node scripts/generate-android-icons.cjs`.
- Solution de secours : [PWABuilder](https://www.pwabuilder.com/) à partir de l'adresse GitHub
  Pages.

## Faire évoluer l'appli

- **Ajouter une station** : ajouter une entrée dans `src/data/stations.json` (identifiant, nom,
  coordonnées, une ou plusieurs altitudes). Aucun code à modifier. Penser à ajouter une couleur
  `--series-4` dans `src/style.css` au-delà de 3 stations.
- **Changer les seuils du score** : `src/config/scoreConfig.ts`, puis `npm test`.
- **Idées d'évolutions** : voir les
  [issues du dépôt](https://github.com/skygame-design/ubaye-ski/issues).
- **Avancement du projet** : section « Journal d'avancement » de [CLAUDE.md](./CLAUDE.md).
