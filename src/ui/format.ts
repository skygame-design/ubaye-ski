// Petites fonctions de mise en forme partagées par les écrans.
import type { Settings } from '../lib/settings';
import type { Station } from '../lib/types';
import { convertTemperature, convertWind, temperatureSymbol, windSymbol } from '../lib/units';

/** Unités choisies dans les réglages. */
export type Units = Settings['units'];

/** Date du jour à Paris, au format AAAA-MM-JJ (comme les dates de l'API). */
export function todayInParis(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
}

/** Affiche une valeur arrondie avec son unité, ou « – » si elle manque. */
export function show(value: number | null, unit: string, decimals = 0): string {
  if (value === null) return '–';
  const factor = 10 ** decimals;
  return `${Math.round(value * factor) / factor}\u00a0${unit}`;
}

/** Température (donnée en °C) dans l'unité choisie. */
export function showTemperature(celsius: number | null, units: Units): string {
  if (celsius === null) return '–';
  return show(convertTemperature(celsius, units.temperature), temperatureSymbol(units.temperature));
}

/** Vitesse du vent (donnée en km/h) dans l'unité choisie. */
export function showWind(kmh: number | null, units: Units): string {
  if (kmh === null) return '–';
  return show(convertWind(kmh, units.wind), windSymbol(units.wind));
}

/** « sam. 27 févr. » */
export function formatDay(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

/** « samedi 27 février » */
export function formatLongDay(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** Icône et libellé d'un code météo WMO (utilisé par Open-Meteo). */
export function weatherInfo(code: number | null): { icon: string; label: string } {
  if (code === null) return { icon: '❔', label: 'Inconnu' };
  if (code === 0) return { icon: '☀️', label: 'Ciel clair' };
  if (code <= 2) return { icon: '🌤️', label: 'Peu nuageux' };
  if (code === 3) return { icon: '☁️', label: 'Couvert' };
  if (code === 45 || code === 48) return { icon: '🌫️', label: 'Brouillard' };
  if (code >= 51 && code <= 57) return { icon: '🌦️', label: 'Bruine' };
  if (code >= 61 && code <= 67) return { icon: '🌧️', label: 'Pluie' };
  if (code >= 71 && code <= 77) return { icon: '🌨️', label: 'Neige' };
  if (code >= 80 && code <= 82) return { icon: '🌦️', label: 'Averses' };
  if (code === 85 || code === 86) return { icon: '🌨️', label: 'Averses de neige' };
  if (code >= 95) return { icon: '⛈️', label: 'Orage' };
  return { icon: '❔', label: `Code ${code}` };
}

/** Appréciation en mots d'un score. */
export function scoreLabel(score: number): string {
  if (score >= 80) return 'Excellent';
  if (score >= 60) return 'Bon';
  if (score >= 40) return 'Moyen';
  if (score >= 20) return 'Médiocre';
  return 'Mauvais';
}

/**
 * Classe CSS de couleur d'un score (score-1 à score-5) : échelle orange (mauvais) → gris
 * (moyen) → bleu (excellent), lisible par les daltoniens. Voir style.css.
 */
export function scoreClass(score: number): string {
  return `score-${Math.min(5, Math.floor(score / 20) + 1)}`;
}

/** Bouton « Retour » des écrans ouverts depuis une carte (plan, bulletin, webcams). */
export function backButton(): string {
  return '<button type="button" class="back-button" data-back>← Retour</button>';
}

/** Durée en heures décimales écrite en heures et minutes : 8.8 → « 8 h 48 », 0.5 → « 30 min ». */
export function formatDuration(hours: number | null): string {
  if (hours === null) return '–';
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60);
  const min = total % 60;
  if (h === 0) return `${min}\u00a0min`;
  return `${h}\u00a0h${min > 0 ? `\u00a0${String(min).padStart(2, '0')}` : ''}`;
}

/**
 * Repère d'une station devant son nom : son logo s'il existe, sinon la pastille de couleur
 * (le Comparateur garde toujours la pastille, qui rappelle la couleur des courbes).
 */
export function stationMark(station: Station): string {
  return station.logo
    ? `<img class="station-logo" src="${station.logo}" alt="" aria-hidden="true" />`
    : '<span class="swatch" aria-hidden="true"></span>';
}
