// Écran « Réglages » : poids du score, stations affichées, unités.
// Chaque modification est enregistrée immédiatement (voir main.ts).
import { maxScore, POINTS_RANGE, type Settings } from '../lib/settings';
import type { Station } from '../lib/types';

/** Libellés des critères, dans l'ordre d'affichage. */
const WEIGHT_LABELS: [keyof Settings['weights'], string][] = [
  ['freshSnow', 'Neige fraîche (veille + jour)'],
  ['snowDepth', 'Neige au sol'],
  ['wind', 'Rafales (confort)'],
  ['visibility', 'Visibilité et nuages'],
  ['sunshine', 'Ensoleillement'],
  ['temperature', 'Température'],
];

const PENALTY_LABELS: [keyof Settings['penalties'], string][] = [
  ['rain', 'Pluie'],
  ['strongWind', 'Vent fort (remontées fermées)'],
];

/** Curseur de 0 à 50 points ; `name` indique le réglage modifié (ex. « weights.freshSnow »). */
function slider(name: string, label: string, value: number, prefix = ''): string {
  return `
    <label class="slider">
      <span class="slider-label">${label}</span>
      <input type="range" name="${name}" min="${POINTS_RANGE.min}" max="${POINTS_RANGE.max}"
             step="1" value="${value}" />
      <output for="${name}">${prefix}${value}</output>
    </label>`;
}

function radio(name: string, value: string, label: string, checked: boolean): string {
  return `
    <label class="choice">
      <input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''} />
      ${label}
    </label>`;
}

/** Version de l'appli : date de compilation et commit (utile pour vérifier une mise à jour). */
function buildText(): string {
  const date = new Date(__BUILD_INFO__.date).toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return `Version du ${date} (${__BUILD_INFO__.commit})`;
}

/** Texte sous les poids : score maximal possible avec les poids choisis. */
export function totalText(settings: Settings): string {
  const total = maxScore(settings);
  if (total === 100) return 'Score maximal : 100 points.';
  const effect =
    total > 100 ? 'les scores seront plafonnés à 100' : 'une journée parfaite n’atteindra pas 100';
  return `Score maximal : ${total} points (${effect}).`;
}

export function renderSettings(settings: Settings, stations: Station[]): string {
  const stationBoxes = stations
    .map(
      (station, index) => `
      <label class="choice station-${index + 1}">
        <input type="checkbox" name="station" value="${station.id}"
               ${settings.hiddenStations.includes(station.id) ? '' : 'checked'} />
        <span class="swatch" aria-hidden="true"></span>${station.name}
      </label>`,
    )
    .join('');

  return `
    <h2 class="view-title">Réglages</h2>
    <form id="settings-form" class="settings">
      <fieldset>
        <legend>Stations affichées</legend>
        ${stationBoxes}
        <p class="meta" id="stations-hint"></p>
      </fieldset>

      <fieldset>
        <legend>Poids du score (points)</legend>
        ${WEIGHT_LABELS.map(([key, label]) => slider(`weights.${key}`, label, settings.weights[key])).join('')}
        <p class="meta" id="weights-total">${totalText(settings)}</p>
      </fieldset>

      <fieldset>
        <legend>Pénalités (points retirés au maximum)</legend>
        ${PENALTY_LABELS.map(([key, label]) => slider(`penalties.${key}`, label, settings.penalties[key], '−')).join('')}
      </fieldset>

      <fieldset>
        <legend>Unités</legend>
        <div class="choices">
          ${radio('units.temperature', 'celsius', '°C', settings.units.temperature === 'celsius')}
          ${radio('units.temperature', 'fahrenheit', '°F', settings.units.temperature === 'fahrenheit')}
        </div>
        <div class="choices">
          ${radio('units.wind', 'kmh', 'km/h', settings.units.wind === 'kmh')}
          ${radio('units.wind', 'ms', 'm/s', settings.units.wind === 'ms')}
        </div>
      </fieldset>

      <button type="button" id="settings-reset">Rétablir les réglages par défaut</button>
      <p class="meta">Les réglages sont enregistrés sur cet appareil et appliqués à tous les écrans.</p>
      <p class="meta">${buildText()}</p>
    </form>`;
}
