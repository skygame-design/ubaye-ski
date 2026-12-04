// Prépare les données pour les écrans : scores par station et par jour, meilleurs choix.
// Fonctions pures, testées dans summary.test.ts.
import { DEFAULT_SCORE_CONFIG, type ScoreConfig } from '../config/scoreConfig';
import { scoreLevel, type DayScore } from './score';
import type { DayForecast, ForecastBundle, Level, Station } from './types';

/** Une altitude d'une station, pour un jour donné. */
export interface LevelDay {
  level: Level;
  day: DayForecast;
  score: DayScore;
  /** La veille (neige tombée la veille, pour l'alerte « grand beau après la neige »). */
  previousDay?: DayForecast | null;
}

/** Une station pour un jour : score global + détail par altitude. */
export interface StationDay {
  date: string;
  /** Moyenne des scores des altitudes (bas et haut du domaine), arrondie. */
  score: number;
  levels: LevelDay[];
}

export interface StationSummary {
  station: Station;
  /** Position de la station dans stations.json : fixe sa couleur, même si d'autres sont masquées. */
  colorIndex: number;
  /** Les jours à partir d'aujourd'hui (la veille, utile au calcul, est retirée). */
  days: StationDay[];
}

/**
 * Meilleure option d'une journée : la station au meilleur score (le même que dans sa carte),
 * et sa meilleure altitude ce jour-là.
 */
export interface BestOption {
  station: Station;
  stationDay: StationDay;
  /** Altitude la mieux notée de cette station. */
  levelDay: LevelDay;
}

export function buildSummaries(
  stations: Station[],
  bundle: ForecastBundle,
  today: string,
  config: ScoreConfig = DEFAULT_SCORE_CONFIG,
): StationSummary[] {
  return stations.map((station, index) => {
    const colorIndex = station.colorIndex ?? index;
    // Pour chaque altitude : ses jours, chacun avec son score.
    const levelSeries = station.levels.flatMap((level) => {
      const forecast = bundle.forecasts.find(
        (f) => f.stationId === station.id && f.levelId === level.id,
      );
      if (!forecast) return [];
      const scores = scoreLevel(forecast, config);
      return [
        forecast.days.map((day, i): LevelDay => ({
          level,
          day,
          score: scores[i],
          previousDay: forecast.days[i - 1] ?? null,
        })),
      ];
    });

    const dates = levelSeries[0]?.map((d) => d.day.date).filter((date) => date >= today) ?? [];
    const days = dates.map((date) => {
      const levels = levelSeries
        .map((series) => series.find((d) => d.day.date === date))
        .filter((d): d is LevelDay => d !== undefined);
      const mean = levels.reduce((sum, l) => sum + l.score.score, 0) / levels.length;
      return { date, score: Math.round(mean), levels };
    });
    return { station, colorIndex, days };
  });
}

/** Meilleure station + altitude pour une date (null si aucune donnée). */
export function bestOptionOn(summaries: StationSummary[], date: string): BestOption | null {
  let best: BestOption | null = null;
  for (const { station, days } of summaries) {
    const stationDay = days.find((d) => d.date === date);
    if (!stationDay || stationDay.levels.length === 0) continue;
    const levelDay = stationDay.levels.reduce((a, b) => (b.score.score > a.score.score ? b : a));
    // Classement par score de station ; à égalité, la meilleure altitude départage.
    if (
      !best ||
      stationDay.score > best.stationDay.score ||
      (stationDay.score === best.stationDay.score &&
        levelDay.score.score > best.levelDay.score.score)
    ) {
      best = { station, stationDay, levelDay };
    }
  }
  return best;
}

/** Vrai si tous les scores sont identiques : aucun jour ne se distingue. */
function allEqual(scores: number[]): boolean {
  return scores.every((score) => score === scores[0]);
}

/**
 * Meilleur jour d'une station (le premier en cas d'égalité).
 * Null si tous les jours ont le même score : mettre l'un d'eux en avant serait trompeur.
 */
export function bestDayOf(summary: StationSummary): StationDay | null {
  if (allEqual(summary.days.map((d) => d.score))) return null;
  return summary.days.reduce<StationDay | null>(
    (best, day) => (!best || day.score > best.score ? day : best),
    null,
  );
}

/** Meilleure date toutes stations confondues (null si tous les scores sont identiques). */
export function bestDateOverall(summaries: StationSummary[]): string | null {
  if (allEqual(summaries.flatMap((s) => s.days.map((d) => d.score)))) return null;
  let best: { date: string; score: number } | null = null;
  for (const summary of summaries) {
    for (const day of summary.days) {
      if (!best || day.score > best.score) best = { date: day.date, score: day.score };
    }
  }
  return best?.date ?? null;
}
