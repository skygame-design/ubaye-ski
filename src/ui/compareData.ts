// Prépare les séries du comparateur pour chaque période : une valeur par station et par
// colonne (heure, jour ou semaine). Sans affichage : testé dans compareData.test.ts.
import type { ScoreConfig } from '../config/scoreConfig';
import { historyDays, type HistoryFile } from '../lib/history';
import {
  combineDays,
  dateRange,
  groupByWeek,
  scoreDays,
  weekStart,
  type ScoredDay,
} from '../lib/periods';
import type { StationSummary } from '../lib/summary';
import type { ForecastBundle, HourForecast, Level } from '../lib/types';

/** Période affichée : heure par heure, 7 prochains jours, 30 derniers jours, 12 derniers mois. */
export type Period = 'day' | 'week' | 'month' | 'year';

/** Altitude comparée : le bas ou le haut du domaine de chaque station. */
export type AltitudeChoice = 'low' | 'high';

/** Une série : les valeurs d'une station, une par colonne (null si absente). */
export interface StationSeries<T> {
  name: string;
  colorIndex: number;
  points: (T | null)[];
}

/** Colonnes (dates AAAA-MM-JJ ou heures AAAA-MM-JJTHH:00) et séries des stations. */
export interface CompareData<T> {
  columns: string[];
  series: StationSeries<T>[];
}

/** Altitude retenue (une station à une seule altitude l'utilise toujours). */
export function pickLevel<T>(levels: T[], choice: AltitudeChoice): T | undefined {
  return choice === 'low' ? levels[0] : levels[levels.length - 1];
}

/** 7 prochains jours (prévisions). */
export function weekData(
  summaries: StationSummary[],
  choice: AltitudeChoice,
): CompareData<ScoredDay> {
  const columns = summaries.find((s) => s.days.length > 0)?.days.map((d) => d.date) ?? [];
  return {
    columns,
    series: summaries.map(({ station, colorIndex, days }) => ({
      name: station.name,
      colorIndex,
      points: columns.map((date) => {
        const day = days.find((d) => d.date === date);
        return (day && pickLevel(day.levels, choice)) ?? null;
      }),
    })),
  };
}

/** Jours (historique + prévisions) d'une station à l'altitude choisie, avec leurs scores. */
function scoredSeries(
  summary: StationSummary,
  level: Level,
  bundle: ForecastBundle,
  history: HistoryFile[],
  config: ScoreConfig,
): ScoredDay[] {
  const forecast = bundle.forecasts.find(
    (f) => f.stationId === summary.station.id && f.levelId === level.id,
  );
  const days = combineDays(
    historyDays(history, summary.station.id, level.id),
    forecast?.days ?? [],
  );
  return scoreDays(days, level.elevation, config);
}

/**
 * 30 derniers jours (jour par jour) ou 12 derniers mois (par semaine), jusqu'à aujourd'hui,
 * à partir de l'historique et des prévisions.
 */
export function pastData(
  period: 'month' | 'year',
  summaries: StationSummary[],
  choice: AltitudeChoice,
  bundle: ForecastBundle,
  history: HistoryFile[],
  config: ScoreConfig,
  today: string,
): CompareData<ScoredDay> {
  const dates = dateRange(today, period === 'month' ? 30 : 365);
  const first = dates[0];
  const columns = period === 'month' ? dates : [...new Set(dates.map(weekStart))].sort();

  const series = summaries.map((summary) => {
    const level = pickLevel(summary.station.levels, choice)!;
    const items = scoredSeries(summary, level, bundle, history, config).filter(
      (item) => item.day.date >= first && item.day.date <= today,
    );
    const values = period === 'month' ? items : groupByWeek(items);
    const byDate = new Map(values.map((item) => [item.day.date, item]));
    return {
      name: summary.station.name,
      colorIndex: summary.colorIndex,
      points: columns.map((column) => byDate.get(column) ?? null),
    };
  });
  return { columns, series };
}

/** Heure par heure d'un jour donné (prévisions). */
export function hourData(
  summaries: StationSummary[],
  choice: AltitudeChoice,
  bundle: ForecastBundle,
  date: string,
): CompareData<HourForecast> {
  const columns = Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, '0')}:00`);
  return {
    columns,
    series: summaries.map((summary) => {
      const level = pickLevel(summary.station.levels, choice)!;
      const hours =
        bundle.forecasts.find((f) => f.stationId === summary.station.id && f.levelId === level.id)
          ?.hours ?? [];
      const byTime = new Map(hours.map((h) => [h.time, h]));
      return {
        name: summary.station.name,
        colorIndex: summary.colorIndex,
        points: columns.map((time) => byTime.get(time) ?? null),
      };
    }),
  };
}

/** Vrai si aucune station n'a de valeur dans la période (historique pas encore disponible). */
export function isEmpty<T>(data: CompareData<T>): boolean {
  return data.series.every((s) => s.points.every((p) => p === null));
}
