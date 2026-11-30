# Ubaye Ski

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

## Avancement

Voir la section « Journal d'avancement » de [CLAUDE.md](./CLAUDE.md).
