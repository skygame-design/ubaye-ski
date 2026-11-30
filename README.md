# Ubaye Ski

**Appli en ligne : https://skygame-design.github.io/ubaye-ski/**

Tableau de bord neige et météo pour choisir où et quand skier dans l'Ubaye
(Pra Loup, Le Sauze / Super-Sauze, Barcelonnette).

Données : [Open-Meteo](https://open-meteo.com/) (gratuit, sans clé d'API).

## Lancer le projet

```bash
npm install      # installe les dépendances (une seule fois)
npm run dev      # serveur de développement
npm run build    # compile le site dans dist/
npm run preview  # sert le contenu de dist/
```

## Tests

```bash
npm test             # lance les tests unitaires (Vitest) une fois
npm run test:watch   # relance les tests à chaque modification
```

## Qualité du code

```bash
npm run lint     # ESLint : détecte les erreurs probables
npm run format   # Prettier : met en forme le code
```

## Écrans

| Écran           | Adresse        | Contenu                                                                                                  |
| --------------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| **Aujourd'hui** | `#aujourdhui`  | Meilleure option du jour, score et météo par station et altitude, « Pourquoi ce score ? »                |
| **Semaine**     | `#semaine`     | Tableau des scores sur 7 jours, meilleur jour (★) par station                                            |
| **Comparateur** | `#comparateur` | Graphiques Chart.js : score, neige fraîche, neige au sol, températures, rafales (bas ou haut du domaine) |

Le code des écrans est dans `src/ui/` (un fichier par écran). Les calculs pour l'affichage
(score de station, meilleurs choix) sont dans `src/lib/summary.ts`.

## Données

- **Source** : API de prévisions Open-Meteo, interrogée en **un seul appel** pour toutes les
  stations et altitudes (veille + 7 jours, heure de Paris).
- **Stations** : `src/data/stations.json`. Chaque station a une ou plusieurs altitudes
  (`levels`). Pour ajouter une station, il suffit d'ajouter une entrée dans ce fichier.
- **Heures de ski** : l'enneigement, les nuages, la visibilité et l'isotherme 0 °C sont résumés
  sur la tranche 9 h-17 h.
- **Cache** : la dernière réponse est enregistrée dans le navigateur (`localStorage`). Elle est
  réutilisée pendant 30 minutes sans rappeler l'API, et affichée en cas de coupure réseau.
- **Erreurs gérées** : pas de réseau, limite de requêtes dépassée (HTTP 429), erreur du
  serveur, réponse incomplète ou illisible.

| Fichier               | Rôle                                          |
| --------------------- | --------------------------------------------- |
| `src/lib/types.ts`    | Types partagés (station, prévision du jour…)  |
| `src/lib/api.ts`      | Construction de l'URL, appel réseau, décodage |
| `src/lib/cache.ts`    | Lecture et écriture du cache local            |
| `src/lib/forecast.ts` | Choix entre cache et réseau, repli hors-ligne |

## Application installable et hors-ligne (PWA)

- `vite-plugin-pwa` génère, à chaque `npm run build`, le **manifeste** (nom, icônes, couleurs)
  et le **service worker** (`sw.js`), qui garde une copie de tous les fichiers de l'appli.
- Sans réseau, l'appli démarre depuis cette copie et affiche les dernières prévisions
  enregistrées (cache des données, voir plus haut).
- Une nouvelle version publiée s'installe automatiquement au lancement suivant.
- Configuration : `vite.config.ts`. Icônes : `public/` (provisoires, à remplacer en Phase 7).

**Installer sur la tablette** (une fois l'appli en ligne) : ouvrir l'adresse dans Chrome,
menu **⋮** → **Ajouter à l'écran d'accueil** (ou **Installer l'application**). L'appli s'ouvre
ensuite en plein écran, comme une application normale.

## Mise en ligne (GitHub Pages)

- Adresse : **https://skygame-design.github.io/ubaye-ski/**
- Le workflow `.github/workflows/deploy.yml` se lance à chaque push sur `main` : installation,
  tests, lint, compilation, puis publication du dossier `dist/`. Si un test échoue, rien n'est
  publié.
- Suivi : onglet **Actions** du dépôt (✅ vert = en ligne, ❌ rouge = cliquer pour voir l'erreur).
- Relancer à la main : **Actions** → **Déploiement GitHub Pages** → **Run workflow**.
- Réglage nécessaire (une seule fois) : **Settings** → **Pages** → **Source : GitHub Actions**.

## Score de journée de ski (0 à 100)

Calculé par `src/lib/score.ts`, réglable dans `src/config/scoreConfig.ts`.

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
- Le détail de chaque critère est conservé, pour pouvoir expliquer le score.

## Avancement

Voir la section « Journal d'avancement » de [CLAUDE.md](./CLAUDE.md).
