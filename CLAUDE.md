# CLAUDE.md — Projet « Ski Dashboard »

> Ce fichier est le brief complet du projet. Lis-le en entier avant toute action.
> L'utilisateur développe UNIQUEMENT avec Claude Code, depuis une tablette Android (Galaxy Tab A9+), sans PC.
> Il a des bases en programmation mais te laisse écrire le code. Explique brièvement chaque étape importante, en français.

---

## 1. Contexte et objectif

Construire un **tableau de bord neige et météo** pour choisir où et quand skier dans l'Ubaye (Alpes-de-Haute-Provence).
Usage principal : séjour de ski à Barcelonnette du **27/02/2027 au 06/03/2027**, mais l'outil doit rester utile après.

Objectifs de l'utilisateur :

- **Apprendre** : appels d'API, graphiques, PWA, GitHub Pages, GitHub Actions, empaquetage Android.
- Obtenir un outil **utilisable dès la fin d'un voyage de ~15h**, puis **facile à perfectionner**.
- Usage **perso, mono-utilisateur**, aucune donnée sensible, aucun compte, aucune clé d'API.

## 2. Contraintes et règles de travail

- Environnement : tablette Android seule + Claude Code (web). Aucune compilation locale Android possible : **l'APK est compilé par GitHub Actions**.
- **Toutes les réponses à l'utilisateur sont en français.**
- Interface et commentaires en **français**. Noms de variables et de fonctions en **anglais**.
- Interface **mobile-first**, pensée pour un écran de tablette (≈ 11") en portrait et paysage.
- Pas de secrets, de clés ou de jetons dans le dépôt. Aucune dépendance payante.
- Fais des **commits petits et fréquents**, avec des messages clairs, et pousse après chaque phase terminée.
- Avant toute action irréversible ou à risque (suppression, force push, changement de visibilité du dépôt), **demande confirmation**.
- Garde le code simple et lisible : l'utilisateur doit pouvoir le comprendre et le faire évoluer. Pas de sur-ingénierie.
- À la fin de chaque phase : résume en 3 à 5 lignes ce qui marche, comment le tester, et la suite.
- Garde `README.md` et la section « Journal d'avancement » (en bas de ce fichier) à jour.

## 3. Stack technique

- **Vite + TypeScript**, sans framework lourd (JavaScript « vanilla » + modules). Si un framework s'impose, proposer Svelte et demander validation.
- **Chart.js** pour les graphiques.
- **Vitest** pour les tests unitaires (surtout le calcul du score).
- **vite-plugin-pwa** (ou service worker écrit à la main) pour le mode hors-ligne.
- **GitHub Pages** pour l'hébergement web, via **GitHub Actions**.
- **Capacitor** pour l'APK Android, compilé dans **GitHub Actions** (runner Ubuntu, JDK 17, Android SDK, Gradle).
- Solution de secours pour l'APK : **PWABuilder** à partir de l'URL GitHub Pages.

## 4. Création du dépôt GitHub (première étape, à faire avec l'utilisateur)

Objectif : ne pas faire d'erreur de configuration. Procède pas à pas :

1. Vérifie ce qui est disponible : `gh --version` et `gh auth status`, ou un accès GitHub déjà connecté à la session.
2. Si l'accès GitHub n'est pas en place, **guide l'utilisateur** pour autoriser Claude à accéder à son compte GitHub (une seule fois, sur la tablette) et dis-lui précisément quoi cliquer.
3. **Demande à l'utilisateur** : nom du dépôt (suggestion : `ski-dashboard`) et visibilité (suggestion : **public**, nécessaire pour GitHub Pages gratuit ; **privé** possible, mais Pages peut alors dépendre du plan GitHub).
4. Crée le dépôt, initialise-le avec ce `CLAUDE.md`, un `README.md` minimal et un `.gitignore` adapté (Node, Android, `.env`).
5. Branche par défaut : `main`.
6. Active GitHub Pages avec la source « GitHub Actions » et vérifie que les Actions sont autorisées sur le dépôt.
7. Confirme à l'utilisateur ce qui a été créé (URL du dépôt, URL future de Pages).

Si un outil de création de dépôt n'est pas disponible, donne à l'utilisateur la liste exacte des clics à faire sur github.com, puis continue.

## 5. Données : API Open-Meteo

- API gratuite, **sans clé**, usage non commercial. Documentation : https://open-meteo.com/en/docs
- Endpoint prévisions : `https://api.open-meteo.com/v1/forecast`
- Paramètres utiles : `latitude`, `longitude`, `elevation` (altitude de la station, en m), `timezone=Europe/Paris`, `forecast_days=7`.
- Variables journalières (`daily`) : `snowfall_sum`, `temperature_2m_max`, `temperature_2m_min`, `wind_speed_10m_max`, `wind_gusts_10m_max`, `precipitation_sum`, `sunshine_duration`.
- Variables horaires (`hourly`) : `snow_depth`, `cloud_cover`, `visibility`, `freezing_level_height`.
- Vérifie la liste exacte des variables dans la documentation avant de coder, car les noms peuvent évoluer.
- Gérer proprement : échec réseau, limite de débit, réponse incomplète. Afficher la date du dernier relevé.
- **Cache local** (localStorage ou IndexedDB) pour afficher les dernières données hors-ligne.

### Stations (fichier `src/data/stations.json`)

Coordonnées **approximatives, à vérifier** (utiliser l'API de géocodage Open-Meteo ou une source fiable) :

| Station                | Latitude | Longitude | Altitude de référence            |
| ---------------------- | -------- | --------- | -------------------------------- |
| Pra Loup (1600)        | ~44.37   | ~6.60     | ~1600 m, domaine jusqu'à ~2500 m |
| Le Sauze / Super-Sauze | ~44.37   | ~6.70     | ~1400 m, domaine jusqu'à ~2400 m |
| Barcelonnette (vallée) | ~44.39   | ~6.65     | ~1135 m                          |

Prévoir deux altitudes par station (bas et haut du domaine) car la neige diffère beaucoup. Structure extensible pour ajouter d'autres stations sans toucher au code.

## 6. Score de journée de ski (0 à 100)

Fonction pure, testée, dans `src/lib/score.ts`. Proposition de départ, **pondérations réglables** dans un fichier de configuration :

- Neige fraîche (24h et veille) : +
- Hauteur de neige au sol : +
- Température (confort, qualité de neige) : zone idéale entre -8 °C et 0 °C
- Vent moyen et rafales : − fort au-delà de 40 km/h (risque de remontées fermées)
- Visibilité et nébulosité : +
- Ensoleillement : +
- Précipitations en pluie (isotherme 0 °C élevé) : − fort

Retourner le score ET le détail par critère (pour l'afficher et l'expliquer). Tests unitaires sur des cas types (poudreuse, tempête, redoux, grand beau).

## 7. Écrans

1. **Aujourd'hui** : score de chaque station, résumé météo, meilleure option du jour.
2. **Semaine** : 7 jours, score par jour et par station, meilleur jour mis en évidence.
3. **Comparateur** : stations côte à côte, graphiques (neige, vent, températures).
4. **Réglages** : pondérations du score, stations affichées, unités.

## 8. Plan par phases (~15h)

Après chaque phase : tests, commit, push, résumé.

- **Phase 0 (1h)** : création du dépôt (section 4), projet Vite + TypeScript, README, ESLint/Prettier légers, premier appel à l'API affiché.
- **Phase 1 (3h)** : données (stations, module API, cache, gestion d'erreurs).
- **Phase 2 (2h)** : score + tests unitaires + fichier de config.
- **Phase 3 (3h)** : interface (écrans 1 à 3) et graphiques Chart.js, mobile-first.
- **Phase 4 (1h30)** : PWA installable et fonctionnement hors-ligne.
- **Phase 5 (1h)** : déploiement GitHub Pages par GitHub Actions ; vérifier l'URL en ligne.
- **Phase 6 (2h30)** : APK Android (section 9).
- **Phase 7 (1h)** : écran Réglages, icône, écran de démarrage, README complet, issues GitHub pour les évolutions.

## 9. APK Android (Phase 6)

- Ajouter **Capacitor** (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`). Identifiant d'application suggéré : `fr.skydashboard.app` (à confirmer avec l'utilisateur).
- Workflow GitHub Actions `.github/workflows/android.yml` :
  1. checkout, Node, `npm ci`, `npm run build`
  2. `npx cap sync android`
  3. JDK 17, Gradle, `./gradlew assembleDebug` dans `android/`
  4. publier `app-debug.apk` comme **artefact** téléchargeable (et idéalement en « Release » du dépôt)
- Un APK **debug** suffit (installation directe, pas de Play Store, pas de signature à gérer).
- Expliquer à l'utilisateur comment télécharger l'APK depuis la tablette et l'installer (autorisation « sources inconnues » à activer pour le navigateur ou le gestionnaire de fichiers).
- Si la compilation Capacitor pose trop de problèmes : repli sur **PWABuilder**.

## 10. Idées d'évolutions (à mettre en issues GitHub, pas à coder tout de suite)

- Historique d'enneigement : un workflow planifié (cron) qui enregistre un relevé par jour dans le dépôt.
- Alertes poudreuse (notifications).
- Plus de stations et massifs, état des pistes et des remontées si une source ouverte existe.
- Ski de randonnée : indice de risque d'avalanche (source officielle Météo-France, à vérifier), itinéraires.
- Comparaison prévu vs observé.

## 11. Critères de réussite

- L'appli affiche les prévisions et un score pour au moins 3 stations, **sans erreur**, sur la tablette.
- Elle fonctionne **hors-ligne** avec les dernières données en cache.
- Elle est **en ligne** sur GitHub Pages et **installable en APK**.
- Le score est testé et ses pondérations sont modifiables.
- Le README explique en français comment lancer, tester, déployer et compiler l'APK.

## 12. Premier message à envoyer à Claude Code

> Lis CLAUDE.md. Commence par la section 4 : aide-moi à créer le dépôt GitHub et à l'initialiser sans faire d'erreur, puis enchaîne sur la Phase 0. Explique-moi chaque étape en français.

---

## Journal d'avancement

- [x] Phase 0 — Dépôt et projet de base (dépôt privé `skygame-design/ubaye-ski`, Vite + TS 6, ESLint/Prettier, premier appel Open-Meteo)
- [x] Phase 1 — Données (stations vérifiées par géocodage, appel unique multi-points, cache 30 min + repli hors-ligne, erreurs typées, 18 tests)
- [x] Phase 2 — Score (6 critères + 2 pénalités + plafond neige insuffisante, config `src/config/scoreConfig.ts`, détail par critère, 18 tests)
- [x] Phase 3 — Interface (écrans Aujourd'hui / Semaine / Comparateur, onglets avec adresse #, Chart.js, mode sombre, 44 tests)
- [x] Phase 4 — PWA hors-ligne (vite-plugin-pwa, manifeste + service worker Workbox, icônes provisoires, installabilité et démarrage hors-ligne vérifiés sous /ubaye-ski/)
- [x] Phase 5 — GitHub Pages (dépôt passé en public, workflow `deploy.yml` tests+lint+build+deploy, en ligne sur https://skygame-design.github.io/ubaye-ski/ : vraies données, installable, hors-ligne vérifiés)
- [x] Phase 6 — APK Android (Capacitor 8, `fr.ubayeski.app`, workflow `android.yml` Java 21, Release `apk-latest` au lien fixe, clé de debug fixe vérifiée dans l'APK ; test sur tablette à confirmer)
- [x] Phase 7 — Finitions (écran Réglages : poids, pénalités, stations, unités °C/°F km/h–m/s, enregistrés localement ; icône et écran de démarrage APK ; README complet ; issues #1 à #5 pour les évolutions ; 53 tests)
- [x] Après la Phase 7 — APK : mises à jour visibles dès le 1er lancement (service worker supprimé dans l'APK) ; carte « À propos » (version, © 2026 Skygame) ; alertes poudreuse (Réglages : activation + seuil 5–60 cm, bandeau Aujourd'hui, notifications Android la veille à 18 h) ; 63 tests
- [x] Vent et moment des alertes — direction du vent (Open-Meteo), versant abrité, conseil bas du domaine, secteurs conseillés si leurs orientations sont renseignées (`sectors` dans stations.json, à compléter) ; notification réglable (jour même à 3 jours avant, 6 h–22 h) ; 72 tests
- [x] Plans des pistes et secteurs IGN — plans PDF intégrés (images zoomables hors-ligne, écran `#plan/<station>`) ; 12 secteurs nommés d'après les plans, exposition calculée avec l'IGN (API Carto BD TOPO remontées + API Altimétrie RGE ALTI, `scripts/compute-sector-aspects.mjs`) ; secteurs conseillés ou le moins exposé selon le vent ; 76 tests
- [x] Couleurs adaptées au daltonisme — échelle des scores orange ↔ gris ↔ bleu (au lieu d'un dégradé de bleu), écart ≥ 14 entre niveaux voisins en vision daltonienne simulée ; bandeau poudreuse en bleu
- [x] Comparateur lisible — Le Sauze en jaune ; courbes superposées distinctes (épaisseur, tirets/pointillés, forme des points) + remarque quand elles se confondent
- [x] Historique et périodes — comparateur Jour (heure par heure) / Semaine / Mois / Année ; historique enregistré chaque nuit par GitHub Actions (`history.yml`, `public/history/AAAA.json`), lu par l'appli avec copie hors-ligne ; 93 tests
- [x] Bulletin d'avalanche Météo-France — BERA de l'Ubaye (données publiques sans clé) : écran `#avalanche/ubaye`, risque dans les cartes, neige mesurée et épaisseurs ; neige au sol du modèle recalée sur Météo-France (✓ MF) ; sources Snowsat/RapidAPI/Stormglass étudiées et écartées ; 102 tests
- [x] Consolidation multi-modèles — neige fraîche AROME / ECMWF / ICON (Open-Meteo, sans clé) : accord ou prévision incertaine dans les cartes, fourchette dans le Comparateur, option d'alerte « seulement si les modèles sont d'accord » ; OpenWeatherMap étudié et écarté (clé, pas de neige au sol par point) ; 110 tests
- [x] Comparateur repensé — un seul grand graphique à la fois (choix de la mesure), traits simplifiés, lecture en phrases et tableau des valeurs ; graphique des modèles remplacé par l'infobulle ; 116 tests
- [x] Webcams et Espace Lumière — liens vers les webcams officielles ; nouvelle station Val d'Allos – La Foux (reliée à Pra Loup) : 2 altitudes, plan officiel, 5 secteurs IGN, bulletin d'avalanche Haut-Var / Haut-Verdon, 4ᵉ couleur (rouge) validée daltonisme ; tests de cohérence de stations.json ; 119 tests
- [x] Bandeau « Maintenant » et Barcelonnette retirée — température de l'heure en cours (haut et bas du domaine), temps qu'il fait et rafales pour chaque station ; Barcelonnette (sans domaine skiable) retirée, couleurs conservées (`colorIndex`) ; écart de neige La Foux / Pra Loup analysé (modèle vs mesures Météo-France) ; 123 tests
- [x] Moyenne des modèles, meilleure option, Retour et webcams intégrées — neige fraîche = moyenne AROME / ECMWF / ICON (appli et historique) ; « Meilleure option » classée par score de station (comme les cartes) avec sa meilleure altitude ; bouton « ← Retour » (plan, bulletin, webcams) ; webcams affichées dans l'appli (`#webcams/<station>`, images Viewsurf et lecteurs Skaping / webcam-hd) ; 125 tests
- [x] Rendu téléphone — plus de défilement horizontal de la page (textes cachés du tableau Semaine, cartes et onglets sur écran de 320 px), marges réduites sous 480 px ; vérifié en Pixel 7 et Galaxy S9+
- [x] Semaine sur téléphone et ensoleillement — tableau Semaine vertical sous 600 px (jours en lignes, stations en colonnes) ; ensoleillement en heures et minutes (« 8 h 48 ») ; 127 tests
- [x] Logos des stations — logos officiels (Pra Loup, Le Sauze, Val d'Allos) en pastilles carrées à fond blanc sur Aujourd'hui et Semaine ; pastilles de couleur conservées dans le Comparateur ; 128 tests
- [x] Design moderne — logos dans Réglages ; barre d'onglets en bas avec icônes SVG, barre du haut translucide et bouton Actualiser rond, police Inter intégrée (hors-ligne), cartes arrondies avec ombre, boutons pilules, sélecteurs à pastilles, interrupteurs, carte « Meilleure option » en dégradé ; échelle des scores daltonisme inchangée ; 128 tests
- [x] Fonctions des applis de ski — frise des 24 prochaines heures, isotherme et limite pluie-neige, tirer pour actualiser, soleil sur les pistes par secteur (calcul astronomique), bouton Partager (@capacitor/share), ordre des stations et favorite, écran « Ouvertures et infos » (bulletin Lumiplan lu nativement dans l'APK, affiché tel quel sur le web ; office de tourisme, forfaits, routes, 112), cumul de neige de la saison vs an dernier (historique complété depuis le 01/11/2025) ; 158 tests
- [x] Aujourd'hui réorganisé pour le téléphone — « Maintenant » en tableau compact sous la Meilleure option ; cartes : score + pastilles (remontées, avalanche), Haut et Bas côte à côte, prochaines heures, lignes repliables Vent / Neige / Soleil / Pourquoi (alertes pluie et modèles incertains visibles), raccourcis en tuiles ; page téléphone ≈ 4 500 → 3 100 px ; 158 tests
- [x] Cartes allégées — durée de soleil retirée des colonnes Haut/Bas (doublon avec le soleil par secteur) ; « Météo heure par heure » repliable (neige d'ici 24 h dans le résumé) ; page téléphone ≈ 2 500 px ; 158 tests
- [x] Profils du score — « Pourquoi ces scores ? » retiré d'Aujourd'hui ; Réglages : 3 profils (❄️ Poudreuse, ⚖️ Équilibré, ☀️ Grand beau et confort, tous à 100 points), curseurs repliés dans « Réglages avancés » (réglage « personnalisé » dès qu'on en touche un) ; 162 tests
- [x] Ressenti et grand beau — température ressentie (refroidissement éolien, `feelsLike.ts`) dans les colonnes Haut/Bas, « Maintenant » et la frise ; alerte « ☀️ Grand beau après la neige » (veille ≥ seuil, jour ≥ 6 h de soleil, ≤ 1 cm, rafales ≤ 50 km/h), bandeau et notification distincte, option dans Réglages ; 171 tests
- [x] Correctif ressenti — cache des prévisions passé en v6 : après la mise à jour, les prévisions sont rechargées (l'ancien cache, sans vent horaire, masquait le ressenti jusqu'à 30 min)
