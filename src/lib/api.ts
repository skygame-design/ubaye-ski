// Module d'accès à l'API Open-Meteo : construction de l'URL, appel réseau, décodage.
// Documentation : https://open-meteo.com/en/docs
import { feelsLike } from './feelsLike';
import type { DayForecast, ForecastBundle, HourForecast, LevelForecast, Station } from './types';

export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

/**
 * Modèles comparés pour la neige fraîche (consolidation). AROME/ARPEGE de Météo-France
 * (le plus précis sur les Alpes, mais seulement ~4 jours), ECMWF (européen), ICON (allemand).
 */
export const SNOW_MODELS = [
  { id: 'meteofrance_seamless', label: 'AROME' },
  { id: 'ecmwf_ifs025', label: 'ECMWF' },
  { id: 'icon_seamless', label: 'ICON' },
] as const;

/** Prévisions passées (archive des modèles), pour l'historique : mêmes variables. */
export const HISTORICAL_URL = 'https://historical-forecast-api.open-meteo.com/v1/forecast';

export const DAILY_VARIABLES = [
  'weather_code',
  'snowfall_sum',
  'precipitation_sum',
  'rain_sum',
  'temperature_2m_min',
  'temperature_2m_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
  'sunshine_duration',
];

/** Variables horaires résumées en valeurs du jour (heures de ski). */
export const HOURLY_VARIABLES = [
  'snow_depth',
  'cloud_cover',
  'visibility',
  'freezing_level_height',
];

/** Variables horaires en plus pour la vue « Jour » (prévisions seulement, pas l'historique). */
const HOURLY_DETAIL_VARIABLES = [
  'temperature_2m',
  'snowfall',
  'wind_gusts_10m',
  'weather_code',
  'wind_speed_10m',
];

/** Heures de ski utilisées pour résumer les données horaires (9 h à 17 h inclus). */
const SKI_HOURS = { first: 9, last: 17 };

/** Délai maximal d'attente d'une réponse (ms). */
const REQUEST_TIMEOUT_MS = 15_000;

/** Les différentes causes d'échec, pour afficher un message adapté. */
export type ApiErrorKind = 'network' | 'rate-limit' | 'http' | 'invalid';

export class ApiError extends Error {
  readonly kind: ApiErrorKind;

  constructor(kind: ApiErrorKind, message: string) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
  }
}

/** Un point interrogé : une altitude d'une station. */
interface Point {
  station: Station;
  levelId: string;
  elevation: number;
}

function listPoints(stations: Station[]): Point[] {
  return stations.flatMap((station) =>
    station.levels.map((level) => ({ station, levelId: level.id, elevation: level.elevation })),
  );
}

/**
 * Construit l'URL d'un appel unique pour tous les points.
 * Open-Meteo accepte des listes de coordonnées séparées par des virgules.
 */
export function buildForecastUrl(stations: Station[]): string {
  const params = new URLSearchParams({
    ...pointParams(stations),
    daily: DAILY_VARIABLES.join(','),
    hourly: [...HOURLY_VARIABLES, ...HOURLY_DETAIL_VARIABLES].join(','),
    timezone: 'Europe/Paris',
    // La veille sert au calcul « neige tombée hier » du score.
    past_days: '1',
    forecast_days: '7',
  });
  return `${FORECAST_URL}?${params}`;
}

/** Coordonnées et altitudes de tous les points, au format attendu par Open-Meteo. */
function pointParams(stations: Station[]): Record<string, string> {
  const points = listPoints(stations);
  return {
    latitude: points.map((p) => p.station.latitude).join(','),
    longitude: points.map((p) => p.station.longitude).join(','),
    elevation: points.map((p) => p.elevation).join(','),
  };
}

/** URL de la neige fraîche prévue par chaque modèle (mêmes points et mêmes jours). */
export function buildModelsUrl(
  stations: Station[],
  range?: { start: string; end: string },
): string {
  const params = new URLSearchParams({
    ...pointParams(stations),
    daily: 'snowfall_sum',
    models: SNOW_MODELS.map((m) => m.id).join(','),
    timezone: 'Europe/Paris',
    // Prévisions : veille + 7 jours ; historique : période demandée (archive des modèles).
    ...(range
      ? { start_date: range.start, end_date: range.end }
      : { past_days: '1', forecast_days: '7' }),
  });
  return `${range ? HISTORICAL_URL : FORECAST_URL}?${params}`;
}

/**
 * Moyenne des modèles disponibles (cm), si au moins 2 en ont une valeur ; null sinon.
 * C'est la neige fraîche retenue : elle lisse les écarts propres à un seul modèle.
 */
export function modelMean(models: Record<string, number | null> | undefined): number | null {
  const values = Object.values(models ?? {}).filter((v): v is number => typeof v === 'number');
  if (values.length < 2) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

/** URL de l'historique (prévisions passées) entre deux dates incluses (AAAA-MM-JJ). */
export function buildHistoryUrl(stations: Station[], startDate: string, endDate: string): string {
  const params = new URLSearchParams({
    ...pointParams(stations),
    daily: DAILY_VARIABLES.join(','),
    hourly: HOURLY_VARIABLES.join(','),
    timezone: 'Europe/Paris',
    start_date: startDate,
    end_date: endDate,
  });
  return `${HISTORICAL_URL}?${params}`;
}

// ---------- Décodage de la réponse ----------

type Series = (number | null)[];

/** Bloc de données d'Open-Meteo : une liste de dates + une série par variable. */
interface RawBlock {
  time: string[];
  [variable: string]: Series | string[];
}

interface RawLocation {
  daily?: RawBlock;
  hourly?: RawBlock;
}

/** Lit la valeur n° `index` d'une variable, ou `null` si elle est absente. */
function valueAt(block: RawBlock, variable: string, index: number): number | null {
  const series = block[variable];
  if (!Array.isArray(series)) return null;
  const value = series[index];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Valeurs horaires d'une variable pour une date, limitées aux heures de ski. */
function skiHourValues(hourly: RawBlock | undefined, variable: string, date: string): number[] {
  if (!hourly) return [];
  const values: number[] = [];
  hourly.time.forEach((time, index) => {
    if (!time.startsWith(date)) return;
    const hour = Number(time.slice(11, 13));
    if (hour < SKI_HOURS.first || hour > SKI_HOURS.last) return;
    const value = valueAt(hourly, variable, index);
    if (value !== null) values.push(value);
  });
  return values;
}

function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}

function minimum(values: number[]): number | null {
  return values.length === 0 ? null : Math.min(...values);
}

function maximum(values: number[]): number | null {
  return values.length === 0 ? null : Math.max(...values);
}

function round(value: number | null, decimals = 1): number | null {
  if (value === null) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Ressenti le plus froid des heures de ski (température et vent moyen de chaque heure).
 * Null si le vent horaire n'est pas dans la réponse (historique, anciennes données en cache).
 */
function skiFeelsLikeMin(hourly: RawBlock | undefined, date: string): number | null {
  if (!hourly || !Array.isArray(hourly.wind_speed_10m)) return null;
  const values: number[] = [];
  hourly.time.forEach((time, index) => {
    if (!time.startsWith(date)) return;
    const hour = Number(time.slice(11, 13));
    if (hour < SKI_HOURS.first || hour > SKI_HOURS.last) return;
    const value = feelsLike(
      valueAt(hourly, 'temperature_2m', index),
      valueAt(hourly, 'wind_speed_10m', index),
    );
    if (value !== null) values.push(value);
  });
  return minimum(values);
}

function parseDays(location: RawLocation): DayForecast[] {
  const { daily, hourly } = location;
  if (!daily || !Array.isArray(daily.time)) {
    throw new ApiError('invalid', 'Réponse incomplète : données journalières absentes');
  }
  return daily.time.map((date, i) => {
    const sunshineSeconds = valueAt(daily, 'sunshine_duration', i);
    // snow_depth est donné en mètres : conversion en centimètres.
    const snowDepthMeters = average(skiHourValues(hourly, 'snow_depth', date));
    return {
      date,
      weatherCode: valueAt(daily, 'weather_code', i),
      snowfall: valueAt(daily, 'snowfall_sum', i),
      precipitation: valueAt(daily, 'precipitation_sum', i),
      rain: valueAt(daily, 'rain_sum', i),
      tempMin: valueAt(daily, 'temperature_2m_min', i),
      tempMax: valueAt(daily, 'temperature_2m_max', i),
      windMax: valueAt(daily, 'wind_speed_10m_max', i),
      gustMax: valueAt(daily, 'wind_gusts_10m_max', i),
      windDirection: valueAt(daily, 'wind_direction_10m_dominant', i),
      sunshineHours: round(sunshineSeconds === null ? null : sunshineSeconds / 3600),
      snowDepth: round(snowDepthMeters === null ? null : snowDepthMeters * 100),
      cloudCover: round(average(skiHourValues(hourly, 'cloud_cover', date)), 0),
      visibilityMin: minimum(skiHourValues(hourly, 'visibility', date)),
      freezingLevelMax: maximum(skiHourValues(hourly, 'freezing_level_height', date)),
      feelsLikeMin: skiFeelsLikeMin(hourly, date),
    };
  });
}

/**
 * Transforme la réponse brute de l'API en prévisions par station et par altitude.
 * Fonction pure (pas d'appel réseau) : elle est testée dans api.test.ts.
 */
/** Détail heure par heure (seulement si la réponse contient les variables de la vue Jour). */
function parseHours(location: RawLocation): HourForecast[] | undefined {
  const { hourly } = location;
  if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.temperature_2m)) {
    return undefined;
  }
  return hourly.time.map((time, i) => ({
    time,
    temperature: valueAt(hourly, 'temperature_2m', i),
    snowfall: valueAt(hourly, 'snowfall', i),
    gust: valueAt(hourly, 'wind_gusts_10m', i),
    cloudCover: valueAt(hourly, 'cloud_cover', i),
    weatherCode: valueAt(hourly, 'weather_code', i),
    feelsLike: feelsLike(
      valueAt(hourly, 'temperature_2m', i),
      valueAt(hourly, 'wind_speed_10m', i),
    ),
  }));
}

export function parseForecastResponse(
  json: unknown,
  stations: Station[],
  fetchedAt: Date,
): ForecastBundle {
  const points = listPoints(stations);
  // Avec un seul point, l'API renvoie un objet ; avec plusieurs, un tableau.
  const locations = (Array.isArray(json) ? json : [json]) as RawLocation[];
  if (locations.length !== points.length) {
    throw new ApiError(
      'invalid',
      `Réponse incomplète : ${locations.length} lieu(x) reçu(s) au lieu de ${points.length}`,
    );
  }
  const forecasts: LevelForecast[] = points.map((point, i) => ({
    stationId: point.station.id,
    levelId: point.levelId,
    elevation: point.elevation,
    days: parseDays(locations[i]),
    hours: parseHours(locations[i]),
  }));
  return { fetchedAt: fetchedAt.toISOString(), forecasts };
}

// ---------- Appel réseau ----------

/** Lit le message d'erreur renvoyé par Open-Meteo ({ error: true, reason: "…" }). */
async function readErrorReason(response: Response): Promise<string> {
  try {
    const body = await response.json();
    return typeof body?.reason === 'string' ? body.reason : '';
  } catch {
    return '';
  }
}

/** Interroge Open-Meteo pour toutes les stations. Lève une ApiError en cas d'échec. */
/**
 * Ajoute aux prévisions la neige fraîche de chaque modèle (réponse de buildModelsUrl).
 * Fonction pure ; une réponse inattendue laisse simplement les prévisions telles quelles.
 */
export function addSnowfallModels(bundle: ForecastBundle, json: unknown): ForecastBundle {
  const locations = (Array.isArray(json) ? json : [json]) as RawLocation[];
  if (locations.length !== bundle.forecasts.length) return bundle;
  return {
    ...bundle,
    forecasts: bundle.forecasts.map((forecast, i) => {
      const daily = locations[i]?.daily;
      if (!daily || !Array.isArray(daily.time)) return forecast;
      return {
        ...forecast,
        days: forecast.days.map((day) => {
          const index = daily.time.indexOf(day.date);
          if (index < 0) return day;
          const snowfallModels = Object.fromEntries(
            SNOW_MODELS.map((m) => [m.id, valueAt(daily, `snowfall_sum_${m.id}`, index)]),
          );
          // Neige fraîche = moyenne des modèles (si au moins 2), sinon prévision principale.
          const mean = modelMean(snowfallModels);
          return { ...day, snowfall: mean ?? day.snowfall, snowfallModels };
        }),
      };
    }),
  };
}

/** Neige par modèle : en cas d'échec, l'appli fonctionne sans (null). */
async function fetchSnowfallModels(stations: Station[]): Promise<unknown | null> {
  try {
    const response = await fetch(buildModelsUrl(stations), {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export async function fetchForecast(stations: Station[]): Promise<ForecastBundle> {
  // Les deux appels partent en même temps ; celui des modèles est facultatif.
  const models = fetchSnowfallModels(stations);
  let response: Response;
  try {
    response = await fetch(buildForecastUrl(stations), {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError('network', 'Pas de connexion au serveur météo');
  }

  if (response.status === 429) {
    throw new ApiError('rate-limit', 'Trop de requêtes envoyées à Open-Meteo, réessayez plus tard');
  }
  if (!response.ok) {
    const reason = await readErrorReason(response);
    throw new ApiError('http', `Erreur du serveur météo (${response.status}) ${reason}`.trim());
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ApiError('invalid', 'Réponse illisible du serveur météo');
  }
  const bundle = parseForecastResponse(json, stations, new Date());
  const modelsJson = await models;
  return modelsJson ? addSnowfallModels(bundle, modelsJson) : bundle;
}
