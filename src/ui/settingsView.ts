// Écran « Réglages » : stations affichées, alertes poudreuse, profil du score (et, repliés,
// ses poids et pénalités), unités.
// Chaque modification est enregistrée immédiatement (voir main.ts).
import { notificationsSupported } from '../lib/notifications';
import { timingText } from '../lib/alerts';
import {
  ALERT_HOUR_RANGE,
  currentProfile,
  SCORE_PROFILES,
  ALERT_THRESHOLD_RANGE,
  maxScore,
  orderBy,
  POINTS_RANGE,
  type Settings,
} from '../lib/settings';
import type { Station } from '../lib/types';
import { stationMark } from './format';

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

/** Texte affiché à côté d'un curseur (« −40 », « 20 cm »…). */
export function sliderText(name: string, value: number): string {
  if (name.startsWith('penalties.')) return `−${value}`;
  if (name === 'alerts.thresholdCm') return `${value} cm`;
  if (name === 'alerts.hour') return `${value} h`;
  return `${value}`;
}

/**
 * Curseur ; `name` indique le réglage modifié (ex. « weights.freshSnow »).
 * Par défaut de 0 à 50 points.
 */
function slider(
  name: string,
  label: string,
  value: number,
  range: { min: number; max: number; step?: number } = POINTS_RANGE,
): string {
  return `
    <label class="slider">
      <span class="slider-label">${label}</span>
      <input type="range" name="${name}" min="${range.min}" max="${range.max}"
             step="${range.step ?? 1}" value="${value}" />
      <output for="${name}">${sliderText(name, value)}</output>
    </label>`;
}

/** Explication sous les réglages d'alerte (dépend de l'APK et du moment choisi). */
export function alertsHowText(settings: Settings): string {
  return notificationsSupported()
    ? `Une notification est envoyée ${timingText(settings.alerts)}. Les prévisions sont mises à jour à chaque ouverture de l’appli : ouvrez-la de temps en temps pour que les alertes restent à jour.`
    : 'Sur le site web, l’alerte s’affiche dans l’écran Aujourd’hui. Les notifications sont disponibles dans l’appli Android (APK).';
}

/** Section « Alertes poudreuse » : interrupteur, seuil, moment de la notification. */
function renderAlerts(settings: Settings): string {
  const { enabled, thresholdCm, daysBefore, hour } = settings.alerts;
  const whenOptions = [
    [0, 'Le jour même'],
    [1, 'La veille'],
    [2, '2 jours avant'],
    [3, '3 jours avant'],
  ]
    .map(
      ([value, label]) =>
        `<option value="${value}" ${value === daysBefore ? 'selected' : ''}>${label}</option>`,
    )
    .join('');
  return `
      <fieldset>
        <legend>Alertes poudreuse</legend>
        <label class="choice">
          <input type="checkbox" name="alerts.enabled" ${enabled ? 'checked' : ''} />
          Me prévenir quand une chute de neige est annoncée
        </label>
        <label class="choice">
          <input type="checkbox" name="alerts.requireAgreement" ${settings.alerts.requireAgreement ? 'checked' : ''} />
          Seulement si les modèles (AROME, ECMWF, ICON) sont d’accord
        </label>
        <label class="choice">
          <input type="checkbox" name="alerts.bluebird" ${settings.alerts.bluebird ? 'checked' : ''} />
          Aussi le grand beau le lendemain d’une chute (6 h de soleil ou plus, peu de vent)
        </label>
        ${slider('alerts.thresholdCm', 'À partir de (neige fraîche sur la journée)', thresholdCm, ALERT_THRESHOLD_RANGE)}
        <label class="slider">
          <span class="slider-label">Notification</span>
          <select name="alerts.daysBefore">${whenOptions}</select>
        </label>
        ${slider('alerts.hour', 'Heure de la notification', hour, ALERT_HOUR_RANGE)}
        <p class="meta" id="alerts-hint" role="status"></p>
        <p class="meta" id="alerts-how">${alertsHowText(settings)}</p>
      </fieldset>`;
}

function radio(name: string, value: string, label: string, checked: boolean): string {
  return `
    <label class="choice">
      <input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''} />
      ${label}
    </label>`;
}

/** Texte de version : « Version 1.0.N » dans l'APK, « Version web » sur le site. */
export function versionText(build: typeof __BUILD_INFO__): string {
  const date = new Date(build.date).toLocaleDateString('fr-FR');
  const name = build.version ? `Version ${build.version}` : 'Version web';
  return `${name} · ${date} · ${build.commit}`;
}

/** Carte « À propos » : nom, description, version et copyright (comme l'appli CAA). */
function renderAbout(): string {
  return `
    <section class="about" aria-label="À propos">
      <p class="about-name">Ubaye Ski</p>
      <p>Neige et météo pour skier dans l’Ubaye</p>
      <p class="about-version">${versionText(__BUILD_INFO__)}</p>
      <p class="about-copyright">© 2026 Skygame</p>
    </section>`;
}

/** Texte sous les poids : score maximal possible avec les poids choisis. */
export function totalText(settings: Settings): string {
  const total = maxScore(settings);
  if (total === 100) return 'Score maximal : 100 points.';
  const effect =
    total > 100 ? 'les scores seront plafonnés à 100' : 'une journée parfaite n’atteindra pas 100';
  return `Score maximal : ${total} points (${effect}).`;
}

/** Texte sous les profils : vide si un profil est choisi, sinon « réglage personnalisé ». */
export function profileText(settings: Settings): string {
  return currentProfile(settings)
    ? ''
    : 'Réglage personnalisé (curseurs des réglages avancés). Choisissez un profil pour revenir à un réglage tout prêt.';
}

/**
 * Section « Profil du score » : trois profils au choix ; les curseurs des poids et des
 * pénalités restent disponibles, repliés dans « Réglages avancés ».
 */
function renderProfiles(settings: Settings): string {
  const selected = currentProfile(settings)?.id;
  const options = SCORE_PROFILES.map(
    (p) => `
        <label class="choice profile-option">
          <input type="radio" name="profile" value="${p.id}" ${p.id === selected ? 'checked' : ''} />
          <span><strong>${p.icon} ${p.name}</strong><span class="meta">${p.description}</span></span>
        </label>`,
  ).join('');
  return `
      <fieldset>
        <legend>Profil du score</legend>
        <p class="meta">Ce qui compte le plus pour vous : le profil change les scores de tous les écrans.</p>
        <div class="profiles">${options}</div>
        <p class="meta" id="profile-text" role="status">${profileText(settings)}</p>
        <details class="fold">
          <summary>Réglages avancés : poids et pénalités</summary>
          <div class="fold-body">
            <p class="settings-subtitle">Poids (points)</p>
            ${WEIGHT_LABELS.map(([key, label]) => slider(`weights.${key}`, label, settings.weights[key])).join('')}
            <p class="meta" id="weights-total">${totalText(settings)}</p>
            <p class="settings-subtitle">Pénalités (points retirés au maximum)</p>
            ${PENALTY_LABELS.map(([key, label]) => slider(`penalties.${key}`, label, settings.penalties[key])).join('')}
          </div>
        </details>
      </fieldset>`;
}

export function renderSettings(settings: Settings, stations: Station[]): string {
  // Stations dans l'ordre choisi : interrupteur « affichée », boutons ↑ ↓ et ★ favorite.
  const ordered = orderBy(stations, (s) => s.id, settings.stationOrder);
  const stationBoxes = ordered
    .map((station, position) => {
      const favorite = position === 0;
      return `
      <div class="station-row">
        <label class="choice station-${(station.colorIndex ?? stations.indexOf(station)) + 1}">
          <input type="checkbox" name="station" value="${station.id}"
                 ${settings.hiddenStations.includes(station.id) ? '' : 'checked'} />
          ${stationMark(station)}${station.name}
        </label>
        <div class="row-actions">
          <button type="button" class="icon-button small" data-favorite="${station.id}"
            aria-pressed="${favorite}" title="${favorite ? 'Station favorite' : 'Mettre en favorite'}"
            aria-label="${favorite ? `${station.name} : station favorite` : `Mettre ${station.name} en favorite`}">${favorite ? '★' : '☆'}</button>
          <button type="button" class="icon-button small" data-move="${station.id}" data-delta="-1"
            aria-label="Monter ${station.name}" ${position === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="icon-button small" data-move="${station.id}" data-delta="1"
            aria-label="Descendre ${station.name}" ${position === ordered.length - 1 ? 'disabled' : ''}>↓</button>
        </div>
      </div>`;
    })
    .join('');

  return `
    <h2 class="view-title">Réglages</h2>
    <form id="settings-form" class="settings">
      <fieldset>
        <legend>Stations affichées</legend>
        <p class="meta">★ station favorite : affichée en premier partout. ↑ ↓ : ordre des stations.</p>
        ${stationBoxes}
        <p class="meta" id="stations-hint"></p>
      </fieldset>
${renderAlerts(settings)}

${renderProfiles(settings)}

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

    </form>
    ${renderAbout()}`;
}
