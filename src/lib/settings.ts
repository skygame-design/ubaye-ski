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
  };
}

export const DEFAULT_SETTINGS: Settings = {
  weights: { ...DEFAULT_SCORE_CONFIG.weights },
  penalties: {
    rain: DEFAULT_SCORE_CONFIG.penalties.rain.maxPoints,
    strongWind: DEFAULT_SCORE_CONFIG.penalties.strongWind.maxPoints,
  },
  hiddenStations: [],
  units: { temperature: 'celsius', wind: 'kmh' },
  alerts: { enabled: false, thresholdCm: 20, daysBefore: 1, hour: 18, requireAgreement: false },
};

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
    hiddenStations: Array.isArray(input.hiddenStations)
      ? input.hiddenStations.filter((id): id is string => typeof id === 'string')
      : [],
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
