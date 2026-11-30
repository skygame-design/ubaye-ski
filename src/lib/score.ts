// Calcul du score d'une journée de ski (0 à 100).
// Fonctions pures : mêmes données en entrée => même résultat. Testées dans score.test.ts.
import { DEFAULT_SCORE_CONFIG, type ScoreConfig } from '../config/scoreConfig';
import type { DayForecast, LevelForecast } from './types';

/** Détail d'un critère (positif) ou d'une pénalité (négative), pour l'affichage. */
export interface ScoreDetail {
  id: string;
  label: string;
  /** Valeur mesurée utilisée pour le calcul (null si absente). */
  value: number | null;
  unit: string;
  /** Points obtenus (négatifs pour une pénalité). */
  points: number;
  /** Points maximum possibles (en valeur absolue pour une pénalité). */
  maxPoints: number;
  /** Vrai si la donnée manquait : le critère reçoit alors la moitié des points. */
  missing: boolean;
}

export interface DayScore {
  date: string;
  /** Score final, arrondi et borné entre 0 et 100. */
  score: number;
  details: ScoreDetail[];
}

/**
 * Rampe linéaire bornée : 0 quand `value` vaut `from`, 1 quand elle vaut `to`.
 * Fonctionne dans les deux sens (`from` > `to` donne une rampe descendante).
 */
export function ramp(value: number, from: number, to: number): number {
  if (from === to) return value >= to ? 1 : 0;
  const ratio = (value - from) / (to - from);
  return Math.min(1, Math.max(0, ratio));
}

/** Somme de valeurs dont certaines peuvent manquer ; null si toutes manquent. */
function sumKnown(...values: (number | null)[]): number | null {
  const known = values.filter((v): v is number => v !== null);
  return known.length === 0 ? null : known.reduce((a, b) => a + b, 0);
}

/** Note de 0 à 1 de la température moyenne (zone idéale en plateau). */
function temperatureQuality(temp: number, cfg: ScoreConfig['temperature']): number {
  if (temp < cfg.idealMin) return ramp(temp, cfg.zeroBelow, cfg.idealMin);
  if (temp > cfg.idealMax) return ramp(temp, cfg.zeroAbove, cfg.idealMax);
  return 1;
}

/** Note de 0 à 1 de la visibilité et des nuages (moyenne des deux si disponibles). */
function visibilityQuality(
  visibilityMin: number | null,
  cloudCover: number | null,
  cfg: ScoreConfig['visibility'],
): number | null {
  const parts: number[] = [];
  if (visibilityMin !== null) parts.push(ramp(visibilityMin, cfg.poorM, cfg.goodM));
  if (cloudCover !== null) parts.push(1 - cloudCover / 100);
  return parts.length === 0 ? null : parts.reduce((a, b) => a + b, 0) / parts.length;
}

/**
 * Pluie de la journée (mm). Si l'API ne la fournit pas, on considère que les précipitations
 * tombent en pluie quand l'isotherme 0 °C dépasse l'altitude du point.
 */
function rainAmount(day: DayForecast, elevation: number): number | null {
  if (day.rain !== null) return day.rain;
  if (day.precipitation === null || day.freezingLevelMax === null) return null;
  return day.freezingLevelMax > elevation ? day.precipitation : 0;
}

/** Fabrique le détail d'un critère positif à partir de sa note (0 à 1, ou null). */
function criterion(
  id: string,
  label: string,
  value: number | null,
  unit: string,
  quality: number | null,
  weight: number,
): ScoreDetail {
  const missing = quality === null;
  return {
    id,
    label,
    value,
    unit,
    points: weight * (missing ? 0.5 : quality),
    maxPoints: weight,
    missing,
  };
}

/** Fabrique le détail d'une pénalité (une donnée manquante ne pénalise pas). */
function penalty(
  id: string,
  label: string,
  value: number | null,
  unit: string,
  severity: number | null,
  maxPoints: number,
): ScoreDetail {
  return {
    id,
    label,
    value,
    unit,
    // « severity ? … : 0 » évite d'afficher « -0 » quand il n'y a pas de pénalité.
    points: severity ? -maxPoints * severity : 0,
    maxPoints,
    missing: severity === null,
  };
}

/**
 * Score d'une journée pour une altitude.
 * @param day        la journée à noter
 * @param previous   la veille (pour la neige tombée la veille), ou null si inconnue
 * @param elevation  altitude du point (m), pour juger si les précipitations sont de la pluie
 */
export function scoreDay(
  day: DayForecast,
  previous: DayForecast | null,
  elevation: number,
  config: ScoreConfig = DEFAULT_SCORE_CONFIG,
): DayScore {
  const { weights } = config;

  const freshSnow = sumKnown(previous?.snowfall ?? null, day.snowfall);
  const meanTemp =
    day.tempMin !== null && day.tempMax !== null ? (day.tempMin + day.tempMax) / 2 : null;
  const rain = rainAmount(day, elevation);
  const { rain: rainCfg, strongWind: windCfg } = config.penalties;

  const details: ScoreDetail[] = [
    criterion(
      'freshSnow',
      'Neige fraîche (veille + jour)',
      freshSnow,
      'cm',
      freshSnow === null ? null : ramp(freshSnow, 0, config.freshSnow.fullAtCm),
      weights.freshSnow,
    ),
    criterion(
      'snowDepth',
      'Neige au sol',
      day.snowDepth,
      'cm',
      day.snowDepth === null
        ? null
        : ramp(day.snowDepth, config.snowDepth.minCm, config.snowDepth.fullAtCm),
      weights.snowDepth,
    ),
    criterion(
      'temperature',
      'Température moyenne',
      meanTemp,
      '°C',
      meanTemp === null ? null : temperatureQuality(meanTemp, config.temperature),
      weights.temperature,
    ),
    criterion(
      'wind',
      'Rafales',
      day.gustMax,
      'km/h',
      day.gustMax === null
        ? null
        : ramp(day.gustMax, config.wind.zeroGustKmh, config.wind.calmGustKmh),
      weights.wind,
    ),
    criterion(
      'visibility',
      'Visibilité et nuages',
      day.cloudCover,
      '% nuages',
      visibilityQuality(day.visibilityMin, day.cloudCover, config.visibility),
      weights.visibility,
    ),
    criterion(
      'sunshine',
      'Ensoleillement',
      day.sunshineHours,
      'h',
      day.sunshineHours === null ? null : ramp(day.sunshineHours, 0, config.sunshine.fullAtHours),
      weights.sunshine,
    ),
    penalty(
      'rain',
      'Pluie',
      rain,
      'mm',
      rain === null ? null : ramp(rain, 0, rainCfg.fullAtMm),
      rainCfg.maxPoints,
    ),
    penalty(
      'strongWind',
      'Vent fort (remontées)',
      day.windMax,
      'km/h',
      day.windMax === null ? null : ramp(day.windMax, windCfg.fromKmh, windCfg.fullAtKmh),
      windCfg.maxPoints,
    ),
  ];

  // Pas assez de neige pour skier : le score est plafonné, quelle que soit la météo.
  // Le plafond apparaît comme une pénalité, pour que le détail reste égal au score.
  const subtotal = details.reduce((sum, d) => sum + d.points, 0);
  const { minCm, maxScoreBelowMin } = config.snowDepth;
  if (day.snowDepth !== null && day.snowDepth < minCm && subtotal > maxScoreBelowMin) {
    details.push({
      id: 'insufficientSnow',
      label: 'Neige au sol insuffisante',
      value: day.snowDepth,
      unit: 'cm',
      points: maxScoreBelowMin - subtotal,
      maxPoints: 100 - maxScoreBelowMin,
      missing: false,
    });
  }

  const total = details.reduce((sum, d) => sum + d.points, 0);
  return {
    date: day.date,
    score: Math.round(Math.min(100, Math.max(0, total))),
    details,
  };
}

/** Score de chaque jour d'une prévision (la veille sert au calcul de la neige fraîche). */
export function scoreLevel(
  forecast: LevelForecast,
  config: ScoreConfig = DEFAULT_SCORE_CONFIG,
): DayScore[] {
  return forecast.days.map((day, i) =>
    scoreDay(day, i > 0 ? forecast.days[i - 1] : null, forecast.elevation, config),
  );
}
