// Réglages du score de journée de ski.
// Toutes les valeurs sont modifiables ici (et, plus tard, depuis l'écran Réglages).
// Ce sont des données simples (pas de fonctions) pour pouvoir les enregistrer en JSON.

export interface ScoreConfig {
  /** Poids des critères positifs (en points ; leur somme vaut le score maximal, 100). */
  weights: {
    freshSnow: number;
    snowDepth: number;
    temperature: number;
    wind: number;
    visibility: number;
    sunshine: number;
  };
  /** Neige fraîche (veille + jour) : note maximale à partir de cette quantité. */
  freshSnow: { fullAtCm: number };
  /**
   * Neige au sol : note nulle en dessous du minimum, maximale au-delà de `fullAtCm`.
   * En dessous du minimum, on ne peut pas vraiment skier : le score total est plafonné.
   */
  snowDepth: { minCm: number; fullAtCm: number; maxScoreBelowMin: number };
  /** Température moyenne de la journée : zone idéale, puis baisse jusqu'aux limites. */
  temperature: { idealMin: number; idealMax: number; zeroBelow: number; zeroAbove: number };
  /** Rafales : confort maximal en dessous de `calmGustKmh`, nul au-delà de `zeroGustKmh`. */
  wind: { calmGustKmh: number; zeroGustKmh: number };
  /** Visibilité minimale sur les heures de ski (m). */
  visibility: { poorM: number; goodM: number };
  /** Ensoleillement : note maximale à partir de ce nombre d'heures. */
  sunshine: { fullAtHours: number };
  /** Pénalités : points retirés, de 0 jusqu'à `maxPoints`. */
  penalties: {
    /** Pluie (mm) : pénalité complète à partir de `fullAtMm`. */
    rain: { maxPoints: number; fullAtMm: number };
    /** Vent moyen (km/h) : risque de fermeture des remontées. */
    strongWind: { maxPoints: number; fromKmh: number; fullAtKmh: number };
  };
}

export const DEFAULT_SCORE_CONFIG: ScoreConfig = {
  weights: {
    freshSnow: 25,
    snowDepth: 20,
    temperature: 10,
    wind: 15,
    visibility: 15,
    sunshine: 15,
  },
  freshSnow: { fullAtCm: 30 },
  snowDepth: { minCm: 20, fullAtCm: 120, maxScoreBelowMin: 20 },
  temperature: { idealMin: -8, idealMax: 0, zeroBelow: -20, zeroAbove: 8 },
  wind: { calmGustKmh: 30, zeroGustKmh: 60 },
  visibility: { poorM: 1000, goodM: 10000 },
  sunshine: { fullAtHours: 8 },
  penalties: {
    rain: { maxPoints: 40, fullAtMm: 10 },
    strongWind: { maxPoints: 30, fromKmh: 40, fullAtKmh: 70 },
  },
};
