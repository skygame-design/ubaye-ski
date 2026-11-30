// Écran provisoire (Phases 1-2) : toutes les stations, avec cache et gestion d'erreurs.
// Il sera remplacé par les vrais écrans (Aujourd'hui, Semaine, Comparateur) en Phase 3.
import './style.css';
import stationsData from './data/stations.json';
import { loadForecast, type ForecastResult } from './lib/forecast';
import { scoreLevel } from './lib/score';
import type { DayForecast, LevelForecast, Station } from './lib/types';

const stations = stationsData as Station[];

/** Date du jour à Paris, au format AAAA-MM-JJ (comme les dates de l'API). */
function todayInParis(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
}

/** Affiche une valeur numérique ou « – » si elle manque. */
function show(value: number | null, unit: string): string {
  return value === null ? '–' : `${Math.round(value * 10) / 10} ${unit}`;
}

function formatDay(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function renderRow(day: DayForecast, score: number): string {
  return `
    <tr>
      <td>${formatDay(day.date)}</td>
      <td><strong>${score}</strong></td>
      <td>${show(day.snowfall, 'cm')}</td>
      <td>${show(day.snowDepth, 'cm')}</td>
      <td>${show(day.tempMin, '°')} / ${show(day.tempMax, '°')}</td>
      <td>${show(day.gustMax, 'km/h')}</td>
      <td>${show(day.freezingLevelMax === null ? null : Math.round(day.freezingLevelMax), 'm')}</td>
    </tr>`;
}

function renderLevel(station: Station, forecast: LevelForecast): string {
  const level = station.levels.find((l) => l.id === forecast.levelId);
  const today = todayInParis();
  const scores = scoreLevel(forecast);
  const rows = forecast.days
    .map((day, i) => ({ day, score: scores[i].score }))
    .filter(({ day }) => day.date >= today)
    .map(({ day, score }) => renderRow(day, score))
    .join('');
  return `
    <h3>${level?.label ?? forecast.levelId} · ${forecast.elevation} m</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Jour</th><th>Score</th><th>Neige fraîche</th><th>Au sol</th><th>Min / Max</th><th>Rafales</th><th>Iso 0 °C</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function renderForecasts(result: ForecastResult): string {
  if (!result.bundle) return '';
  return stations
    .map((station) => {
      const levels = result.bundle!.forecasts.filter((f) => f.stationId === station.id);
      return `<section class="station"><h2>${station.name}</h2>${levels
        .map((forecast) => renderLevel(station, forecast))
        .join('')}</section>`;
    })
    .join('');
}

/** Bandeau d'état : date du relevé, origine des données, erreur éventuelle. */
function renderStatus(result: ForecastResult): string {
  const parts: string[] = [];
  if (result.bundle) {
    const fetchedAt = new Date(result.bundle.fetchedAt).toLocaleString('fr-FR', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    const origin = result.source === 'cache' ? ' (données enregistrées)' : '';
    parts.push(`<p class="meta">Relevé du ${fetchedAt}${origin} · Open-Meteo</p>`);
  }
  if (result.error) {
    const fallback = result.bundle
      ? 'Affichage des dernières données connues.'
      : 'Aucune donnée enregistrée pour l’instant.';
    parts.push(`<p class="error">${result.error.message}. ${fallback}</p>`);
  }
  return parts.join('');
}

async function refresh(force: boolean): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status')!;
  const content = document.querySelector<HTMLElement>('#content')!;
  const button = document.querySelector<HTMLButtonElement>('#refresh')!;
  button.disabled = true;
  status.innerHTML = '<p class="meta">Chargement des prévisions…</p>';

  const result = await loadForecast(stations, { force });
  status.innerHTML = renderStatus(result);
  content.innerHTML = renderForecasts(result);
  button.disabled = false;
}

function main(): void {
  const app = document.querySelector<HTMLDivElement>('#app')!;
  app.innerHTML = `
    <header>
      <div><h1>Ubaye Ski</h1><p>Prévisions neige et météo</p></div>
      <button id="refresh" type="button">Actualiser</button>
    </header>
    <main>
      <div id="status"></div>
      <div id="content"></div>
    </main>`;
  document.querySelector('#refresh')!.addEventListener('click', () => refresh(true));
  refresh(false);
}

main();
