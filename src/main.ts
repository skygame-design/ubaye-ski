// Point d'entrée de l'application : en-tête, onglets, chargement des données, choix de l'écran.
import './style.css';
import stationsData from './data/stations.json';
import { loadForecast, type ForecastResult } from './lib/forecast';
import { buildSummaries } from './lib/summary';
import type { Station } from './lib/types';
import { mountCompareCharts, renderCompare, type AltitudeChoice } from './ui/compareView';
import { todayInParis } from './ui/format';
import { renderToday } from './ui/todayView';
import { renderWeek } from './ui/weekView';

const stations = stationsData as Station[];

/** Les écrans, repérés par l'adresse (#aujourdhui…) pour que le bouton Retour fonctionne. */
const VIEWS = [
  { hash: '#aujourdhui', label: 'Aujourd’hui' },
  { hash: '#semaine', label: 'Semaine' },
  { hash: '#comparateur', label: 'Comparateur' },
] as const;

/** État de l'application (tout ce qui peut changer pendant l'utilisation). */
const state: {
  result: ForecastResult | null;
  altitude: AltitudeChoice;
  /** Nettoyage de l'écran précédent (destruction des graphiques). */
  cleanup: (() => void) | null;
} = { result: null, altitude: 'high', cleanup: null };

function currentHash(): string {
  return VIEWS.some((v) => v.hash === location.hash) ? location.hash : VIEWS[0].hash;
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
    parts.push(`<p class="error" role="alert">${result.error.message}. ${fallback}</p>`);
  }
  return parts.join('');
}

/** Affiche l'écran courant à partir des données déjà chargées (sans rappeler l'API). */
function renderView(): void {
  const content = document.querySelector<HTMLElement>('#content')!;
  const hash = currentHash();
  document.querySelectorAll<HTMLAnchorElement>('nav a').forEach((link) => {
    link.toggleAttribute('aria-current', link.hash === hash);
  });

  state.cleanup?.();
  state.cleanup = null;

  const bundle = state.result?.bundle;
  if (!bundle) {
    content.innerHTML = '';
    return;
  }
  const today = todayInParis();
  const summaries = buildSummaries(stations, bundle, today);

  if (hash === '#semaine') {
    content.innerHTML = renderWeek(summaries);
  } else if (hash === '#comparateur') {
    content.innerHTML = renderCompare(state.altitude);
    state.cleanup = mountCompareCharts(summaries, state.altitude);
  } else {
    content.innerHTML = renderToday(summaries, today);
  }
}

async function refresh(force: boolean): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status')!;
  const button = document.querySelector<HTMLButtonElement>('#refresh')!;
  button.disabled = true;
  status.innerHTML = '<p class="meta">Chargement des prévisions…</p>';

  state.result = await loadForecast(stations, { force });
  status.innerHTML = renderStatus(state.result);
  renderView();
  button.disabled = false;
}

function main(): void {
  const app = document.querySelector<HTMLDivElement>('#app')!;
  const tabs = VIEWS.map((v) => `<a href="${v.hash}">${v.label}</a>`).join('');
  app.innerHTML = `
    <header class="app-header">
      <div><h1>Ubaye Ski</h1><p>Neige et météo · Pra Loup, Le Sauze, Barcelonnette</p></div>
      <button id="refresh" type="button">Actualiser</button>
    </header>
    <nav aria-label="Écrans">${tabs}</nav>
    <main>
      <div id="status"></div>
      <div id="content"></div>
    </main>`;

  document.querySelector('#refresh')!.addEventListener('click', () => refresh(true));
  window.addEventListener('hashchange', renderView);

  // Choix de l'altitude dans le comparateur (boutons créés dynamiquement).
  document.querySelector('#content')!.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-altitude]');
    if (!button) return;
    state.altitude = button.dataset.altitude as AltitudeChoice;
    renderView();
  });

  // Les couleurs des graphiques dépendent du thème : on redessine s'il change.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderView);

  refresh(false);
}

main();
