// Historique des données jour par jour : un fichier par année (public/history/AAAA.json),
// rempli chaque nuit par GitHub Actions (scripts/update-history.mjs) et lu par l'appli.
// Ce module n'importe que des types : le script de collecte peut l'utiliser tel quel avec Node.
import type { DayForecast, LevelForecast } from './types';

/** Valeurs enregistrées pour chaque jour, dans cet ordre (la date sert de clé). */
export const HISTORY_FIELDS = [
  'weatherCode',
  'snowfall',
  'precipitation',
  'rain',
  'tempMin',
  'tempMax',
  'windMax',
  'gustMax',
  'windDirection',
  'sunshineHours',
  'snowDepth',
  'cloudCover',
  'visibilityMin',
  'freezingLevelMax',
] as const satisfies readonly (keyof DayForecast)[];

type HistoryField = (typeof HISTORY_FIELDS)[number];

/**
 * Contenu d'un fichier d'historique (une année).
 * data["pra-loup/high"]["2027-02-27"] = [valeurs dans l'ordre de `fields`]
 */
export interface HistoryFile {
  year: number;
  fields: readonly string[];
  data: Record<string, Record<string, (number | null)[]>>;
}

export function emptyHistory(year: number): HistoryFile {
  return { year, fields: [...HISTORY_FIELDS], data: {} };
}

/** Clé d'une altitude d'une station : « pra-loup/high ». */
export function levelKey(stationId: string, levelId: string): string {
  return `${stationId}/${levelId}`;
}

export function encodeDay(day: DayForecast): (number | null)[] {
  return HISTORY_FIELDS.map((field) => day[field] ?? null);
}

/** Relit un jour ; les champs inconnus du fichier (ancienne version) restent vides. */
export function decodeDay(
  date: string,
  values: (number | null)[],
  fields: readonly string[],
): DayForecast {
  const day = { date } as DayForecast;
  for (const field of HISTORY_FIELDS) {
    const index = fields.indexOf(field);
    (day as Record<HistoryField, number | null>)[field] =
      index >= 0 ? (values[index] ?? null) : null;
  }
  return day;
}

/**
 * Ajoute (ou remplace) des jours dans les fichiers d'historique, rangés par année.
 * `files` est modifié ; les fichiers des nouvelles années y sont créés.
 */
export function addToHistory(files: Map<number, HistoryFile>, forecasts: LevelForecast[]): void {
  for (const forecast of forecasts) {
    const key = levelKey(forecast.stationId, forecast.levelId);
    for (const day of forecast.days) {
      const year = Number(day.date.slice(0, 4));
      if (!files.has(year)) files.set(year, emptyHistory(year));
      const file = files.get(year)!;
      file.data[key] ??= {};
      file.data[key][day.date] = encodeDay(day);
    }
  }
}

/** Fichier prêt à être enregistré : clés et dates triées, pour des différences git lisibles. */
export function sortedHistory(file: HistoryFile): HistoryFile {
  const data: HistoryFile['data'] = {};
  for (const key of Object.keys(file.data).sort()) {
    data[key] = Object.fromEntries(
      Object.entries(file.data[key]).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  return { year: file.year, fields: file.fields, data };
}

/** Jours enregistrés pour une altitude d'une station, toutes années confondues, triés. */
export function historyDays(
  files: HistoryFile[],
  stationId: string,
  levelId: string,
): DayForecast[] {
  const key = levelKey(stationId, levelId);
  return files
    .flatMap((file) =>
      Object.entries(file.data[key] ?? {}).map(([date, values]) =>
        decodeDay(date, values, file.fields),
      ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
