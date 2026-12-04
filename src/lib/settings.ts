// Réglages de l'utilisateur : poids du score, stations affichées, unités.
// Enregistrés dans le navigateur (localStorage). Fonctions pures testées dans settings.test.ts.
import { DEFAULT_SCORE_CONFIG, type ScoreConfig } from '../config/scoreConfig';
import type { KeyValueStorage } from './cache';

export type TemperatureUnit = 'celsius' | 'fahrenheit';
export type WindUnit = 'kmh' | 'ms';

export interface Settings {
  /** Poids des critères positifs du score (points). */
  weights: ScoreConfig['weights'];
  /** Points retirés au maximum par chaque pénalité. */
  penalties: { rain: number; strongWind: number };
  /** Identifiants des stations masquées (une station ajoutée plus tard est donc visible). */
  hiddenStations: string[];
  /**
   * Ordre d'affichage des stations (identifiants) ; la première est la station favorite.
   * Une station absente de la liste (ajoutée plus tard) se place à la suite.
   */
  stationOrder: string[];
  units: { temperature: TemperatureUnit; wind: WindUnit };
  /**
   * Alertes poudreuse : activées ou non, chute de neige minimale (cm) qui les déclenche,
   * et moment de la notification (nombre de jours avant le jour de poudreuse, heure).
   */
  alerts: {
    enabled: boolean;
    thresholdCm: number;
    daysBefore: number;
    hour: number;
    /** Ne prévenir que si les modèles AROME / ECMWF / ICON sont d'accord. */
    requireAgreement: boolean;
    /** Prévenir aussi des journées de grand beau qui suivent une chute de neige. */
    bluebird: boolean;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  weights: { ...DEFAULT_SCORE_CONFIG.weights },
  penalties: {
    rain: DEFAULT_SCORE_CONFIG.penalties.rain.maxPoints,
    strongWind: DEFAULT_SCORE_CONFIG.penalties.strongWind.maxPoints,
  },
  hiddenStations: [],
  stationOrder: [],
  units: { temperature: 'celsius', wind: 'kmh' },
  alerts: {
    enabled: false,
    thresholdCm: 20,
    daysBefore: 1,
    hour: 18,
    requireAgreement: false,
    bluebird: true,
  },
};

/**
 * Profils du score : des jeux de poids et de pénalités tout prêts, plus parlants que les
 * curseurs. « Équilibré » correspond aux réglages par défaut. Chaque profil fait 100 points.
 */
export interface ScoreProfile {
  id: 'powder' | 'balanced' | 'comfort';
  icon: string;
  name: string;
  description: string;
  weights: Settings['weights'];
  penalties: Settings['penalties'];
}

export const SCORE_PROFILES: ScoreProfile[] = [
  {
    id: 'powder',
    icon: '❄️',
    name: 'Poudreuse',
    description: 'La neige fraîche avant tout ; le soleil et les nuages comptent peu.',
    weights: { freshSnow: 45, snowDepth: 20, temperature: 5, wind: 15, visibility: 8, sunshine: 7 },
    penalties: { rain: 40, strongWind: 30 },
  },
  {
    id: 'balanced',
    icon: '⚖️',
    name: 'Équilibré',
    description: 'Neige, météo et confort à parts égales (réglage par défaut).',
    weights: { ...DEFAULT_SETTINGS.weights },
    penalties: { ...DEFAULT_SETTINGS.penalties },
  },
  {
    id: 'comfort',
    icon: '☀️',
    name: 'Grand beau et confort',
    description:
      'Soleil, bonne visibilité, peu de vent et douceur ; la neige fraîche compte moins.',
    weights: {
      freshSnow: 10,
      snowDepth: 20,
      temperature: 15,
      wind: 20,
      visibility: 15,
      sunshine: 20,
    },
    penalties: { rain: 40, strongWind: 30 },
  },
];

/** Profil correspondant exactement aux poids et pénalités choisis (null : réglage personnalisé). */
export function currentProfile(settings: Settings): ScoreProfile | null {
  const same = <T extends object>(a: T, b: T) =>
    (Object.keys(a) as (keyof T)[]).every((key) => a[key] === b[key]);
  return (
    SCORE_PROFILES.find(
      (p) => same(p.weights, settings.weights) && same(p.penalties, settings.penalties),
    ) ?? null
  );
}

/** Applique un profil : remplace les poids et les pénalités, garde les autres réglages. */
export function applyProfile(settings: Settings, id: string): Settings {
  const profile = SCORE_PROFILES.find((p) => p.id === id);
  if (!profile) return settings;
  return { ...settings, weights: { ...profile.weights }, penalties: { ...profile.penalties } };
}

/** Bornes des curseurs de réglage (en points). */
export const POINTS_RANGE = { min: 0, max: 50 };

/** Bornes du seuil d'alerte poudreuse (cm de neige fraîche annoncée). */
export const ALERT_THRESHOLD_RANGE = { min: 5, max: 60, step: 5 };

/** Moment de la notification : de 0 (le jour même) à 3 jours avant, entre 6 h et 22 h. */
export const ALERT_DAYS_BEFORE_RANGE = { min: 0, max: 3 };
export const ALERT_HOUR_RANGE = { min: 6, max: 22, step: 1 };

/** Nombre entier entre deux bornes, ou la valeur par défaut si ce n'est pas un nombre. */
function clampInt(value: unknown, range: { min: number; max: number }, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(range.max, Math.max(range.min, value)));
}

const SETTINGS_KEY = 'ubaye-ski:settings:v1';

/** Nombre entier entre les bornes, ou la valeur par défaut si ce n'est pas un nombre. */
function clampPoints(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.min(POINTS_RANGE.max, Math.max(POINTS_RANGE.min, value)));
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Transforme n'importe quelle valeur (lue dans le stockage) en réglages valides :
 * chaque champ absent ou incorrect reprend sa valeur par défaut.
 */
export function parseSettings(raw: unknown): Settings {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<
    Record<keyof Settings, unknown>
  >;
  const weightsIn = (input.weights ?? {}) as Record<string, unknown>;
  const penaltiesIn = (input.penalties ?? {}) as Record<string, unknown>;
  const unitsIn = (input.units ?? {}) as Record<string, unknown>;
  const alertsIn = (input.alerts ?? {}) as Record<string, unknown>;
  const alertDefaults = DEFAULT_SETTINGS.alerts;

  const weights = { ...DEFAULT_SETTINGS.weights };
  for (const key of Object.keys(weights) as (keyof Settings['weights'])[]) {
    weights[key] = clampPoints(weightsIn[key], weights[key]);
  }

  return {
    weights,
    penalties: {
      rain: clampPoints(penaltiesIn.rain, DEFAULT_SETTINGS.penalties.rain),
      strongWind: clampPoints(penaltiesIn.strongWind, DEFAULT_SETTINGS.penalties.strongWind),
    },
    hiddenStations: stringList(input.hiddenStations),
    stationOrder: stringList(input.stationOrder),
    units: {
      temperature: pick(unitsIn.temperature, ['celsius', 'fahrenheit'], 'celsius'),
      wind: pick(unitsIn.wind, ['kmh', 'ms'], 'kmh'),
    },
    alerts: {
      enabled: alertsIn.enabled === true,
      thresholdCm: clampInt(alertsIn.thresholdCm, ALERT_THRESHOLD_RANGE, alertDefaults.thresholdCm),
      daysBefore: clampInt(alertsIn.daysBefore, ALERT_DAYS_BEFORE_RANGE, alertDefaults.daysBefore),
      hour: clampInt(alertsIn.hour, ALERT_HOUR_RANGE, alertDefaults.hour),
      requireAgreement: alertsIn.requireAgreement === true,
      bluebird: typeof alertsIn.bluebird === 'boolean' ? alertsIn.bluebird : alertDefaults.bluebird,
    },
  };
}

export function loadSettings(storage: KeyValueStorage): Settings {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    return parseSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return parseSettings(null);
  }
}

export function saveSettings(settings: Settings, storage: KeyValueStorage): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Stockage indisponible : les réglages ne seront simplement pas conservés.
  }
}

/** Configuration du score correspondant aux réglages (les seuils restent ceux par défaut). */
export function toScoreConfig(settings: Settings): ScoreConfig {
  return {
    ...DEFAULT_SCORE_CONFIG,
    weights: { ...settings.weights },
    penalties: {
      rain: { ...DEFAULT_SCORE_CONFIG.penalties.rain, maxPoints: settings.penalties.rain },
      strongWind: {
        ...DEFAULT_SCORE_CONFIG.penalties.strongWind,
        maxPoints: settings.penalties.strongWind,
      },
    },
  };
}

/** Score maximal possible avec ces poids (somme des critères positifs). */
export function maxScore(settings: Settings): number {
  return Object.values(settings.weights).reduce((sum, w) => sum + w, 0);
}

/**
 * Range des éléments (stations, résumés…) selon l'ordre choisi ; ceux qui n'y figurent pas
 * gardent leur ordre d'origine, à la suite.
 */
export function orderBy<T>(items: T[], id: (item: T) => string, order: string[]): T[] {
  const rank = (item: T) => {
    const index = order.indexOf(id(item));
    return index < 0 ? order.length + items.indexOf(item) : index;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

/** Ordre complet des stations (toutes les stations connues, dans l'ordre choisi). */
export function fullOrder(order: string[], allIds: string[]): string[] {
  return orderBy(allIds, (id) => id, order);
}

/** Déplace une station d'un cran vers le haut (−1) ou le bas (+1). */
export function moveStation(
  order: string[],
  allIds: string[],
  id: string,
  delta: -1 | 1,
): string[] {
  const list = fullOrder(order, allIds);
  const from = list.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return list;
  [list[from], list[to]] = [list[to], list[from]];
  return list;
}

/** Met une station en favorite : elle passe en tête de liste. */
export function makeFavorite(order: string[], allIds: string[], id: string): string[] {
  return [id, ...fullOrder(order, allIds).filter((other) => other !== id)];
}
