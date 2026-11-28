// Phase 0 : premier appel à l'API Open-Meteo, affiché tel quel.
// Ce fichier sera remplacé par les vrais écrans en Phase 3.
import './style.css';

// Barcelonnette (vallée) — coordonnées provisoires, vérifiées en Phase 1.
const BARCELONNETTE = { name: 'Barcelonnette', latitude: 44.39, longitude: 6.65, elevation: 1135 };

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

/** Forme (partielle) de la réponse journalière d'Open-Meteo. */
interface DailyForecast {
  time: string[];
  snowfall_sum: (number | null)[];
  temperature_2m_min: (number | null)[];
  temperature_2m_max: (number | null)[];
  wind_gusts_10m_max: (number | null)[];
}

async function fetchDailyForecast(): Promise<DailyForecast> {
  const params = new URLSearchParams({
    latitude: String(BARCELONNETTE.latitude),
    longitude: String(BARCELONNETTE.longitude),
    elevation: String(BARCELONNETTE.elevation),
    timezone: 'Europe/Paris',
    forecast_days: '7',
    daily: 'snowfall_sum,temperature_2m_min,temperature_2m_max,wind_gusts_10m_max',
  });
  const response = await fetch(`${FORECAST_URL}?${params}`);
  if (!response.ok) {
    throw new Error(`Erreur HTTP ${response.status}`);
  }
  const json = await response.json();
  if (!json.daily?.time) {
    throw new Error('Réponse incomplète de l’API');
  }
  return json.daily as DailyForecast;
}

/** Affiche une valeur numérique ou « – » si elle manque. */
function show(value: number | null | undefined, unit: string): string {
  return value == null ? '–' : `${Math.round(value * 10) / 10} ${unit}`;
}

function formatDay(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function renderTable(daily: DailyForecast): string {
  const rows = daily.time
    .map(
      (day, i) => `
      <tr>
        <td>${formatDay(day)}</td>
        <td>${show(daily.snowfall_sum[i], 'cm')}</td>
        <td>${show(daily.temperature_2m_min[i], '°C')} / ${show(daily.temperature_2m_max[i], '°C')}</td>
        <td>${show(daily.wind_gusts_10m_max[i], 'km/h')}</td>
      </tr>`,
    )
    .join('');
  return `
    <table>
      <thead>
        <tr><th>Jour</th><th>Neige</th><th>Min / Max</th><th>Rafales</th></tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

async function main(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app')!;
  app.innerHTML = `
    <header><h1>Ubaye Ski</h1><p>${BARCELONNETTE.name} · ${BARCELONNETTE.elevation} m</p></header>
    <main id="content"><p>Chargement des prévisions…</p></main>`;
  const content = app.querySelector<HTMLElement>('#content')!;

  try {
    const daily = await fetchDailyForecast();
    const updatedAt = new Date().toLocaleString('fr-FR');
    content.innerHTML = `${renderTable(daily)}<p class="meta">Relevé du ${updatedAt} · Open-Meteo</p>`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    content.innerHTML = `<p class="error">Impossible de charger les prévisions (${message}).</p>`;
  }
}

main();
