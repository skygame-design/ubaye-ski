// Séries de jours pour les périodes du comparateur (Mois, Année) : historique + prévisions,
// scores recalculés avec les réglages, regroupement par semaine pour l'année.
// Fonctions pures, testées dans periods.test.ts.
import type { ScoreConfig } from '../config/scoreConfig';
import { scoreLevel, type DayScore } from './score';
import type { DayForecast } from './types';

/** Un jour (ou une semaine regroupée) avec son score. */
export interface ScoredDay {
  day: DayForecast;
  score: DayScore;
}

/** Réunit historique et prévisions ; pour une même date, la prévision (plus récente) l'emporte. */
export function combineDays(history: DayForecast[], forecast: DayForecast[]): DayForecast[] {
  const byDate = new Map<string, DayForecast>();
  for (const day of history) byDate.set(day.date, day);
  for (const day of forecast) byDate.set(day.date, day);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Score de chaque jour (la veille sert à la neige fraîche, d'où une série continue). */
export function scoreDays(
  days: DayForecast[],
  elevation: number,
  config: ScoreConfig,
): ScoredDay[] {
  const scores = scoreLevel({ stationId: '', levelId: '', elevation, days }, config);
  return days.map((day, i) => ({ day, score: scores[i] }));
}

/** Date AAAA-MM-JJ décalée de `days` jours. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Les `count` dates qui se terminent à `lastDate` incluse, dans l'ordre. */
export function dateRange(lastDate: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(lastDate, i - count + 1));
}

/** Lundi de la semaine d'une date. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = dimanche
  return addDays(date, -((day + 6) % 7));
}

const known = (values: (number | null)[]) => values.filter((v): v is number => v !== null);
const sum = (values: (number | null)[]) => {
  const k = known(values);
  return k.length ? Math.round(k.reduce((a, b) => a + b, 0) * 10) / 10 : null;
};
const mean = (values: (number | null)[]) => {
  const k = known(values);
  return k.length ? Math.round((k.reduce((a, b) => a + b, 0) / k.length) * 10) / 10 : null;
};
const min = (values: (number | null)[]) =>
  known(values).length ? Math.min(...known(values)) : null;
const max = (values: (number | null)[]) =>
  known(values).length ? Math.max(...known(values)) : null;

/**
 * Regroupe des jours par semaine (lundi → dimanche) : neige et pluie cumulées, températures
 * extrêmes, rafales maximales, neige au sol et score moyens. La date est celle du lundi.
 */
export function groupByWeek(items: ScoredDay[]): ScoredDay[] {
  const weeks = new Map<string, ScoredDay[]>();
  for (const item of items) {
    const key = weekStart(item.day.date);
    weeks.set(key, [...(weeks.get(key) ?? []), item]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monday, group]) => {
      const days = group.map((g) => g.day);
      const pick = <K extends keyof DayForecast>(key: K) =>
        days.map((d) => d[key] as number | null);
      const day: DayForecast = {
        date: monday,
        weatherCode: null,
        snowfall: sum(pick('snowfall')),
        precipitation: sum(pick('precipitation')),
        rain: sum(pick('rain')),
        tempMin: min(pick('tempMin')),
        tempMax: max(pick('tempMax')),
        windMax: max(pick('windMax')),
        gustMax: max(pick('gustMax')),
        windDirection: null,
        sunshineHours: mean(pick('sunshineHours')),
        snowDepth: mean(pick('snowDepth')),
        cloudCover: mean(pick('cloudCover')),
        visibilityMin: min(pick('visibilityMin')),
        freezingLevelMax: max(pick('freezingLevelMax')),
      };
      const score = Math.round(group.reduce((s, g) => s + g.score.score, 0) / group.length);
      return { day, score: { date: monday, score, details: [] } };
    });
}
