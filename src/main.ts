// Point d'entrée de l'application : en-tête, onglets, chargement des données, choix de l'écran.
import './style.css';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';
import stationsData from './data/stations.json';
import { findBluebirdAlerts, findPowderAlerts, type PowderAlert } from './lib/alerts';
import { loadForecast, type ForecastResult } from './lib/forecast';
import {
  notificationsSupported,
  requestNotificationPermission,
  syncPowderNotifications,
} from './lib/notifications';
import {
  DEFAULT_SETTINGS,
  applyProfile,
  currentProfile,
  loadSettings,
  makeFavorite,
  moveStation,
  orderBy,
  parseSettings,
  saveSettings,
  toScoreConfig,
  type Settings,
} from './lib/settings';
import type { BraSummary } from './lib/bra';
import { loadBra } from './lib/braStore';
import { currentConditions, currentHourKey } from './lib/now';
import { correctSnowDepth, type Correction } from './lib/snowCorrection';
import { buildSummaries, type StationSummary } from './lib/summary';
import type { ForecastBundle } from './lib/types';
import { renderAvalanche } from './ui/avalancheView';
import { renderWebcams } from './ui/webcamView';
import { renderInfo } from './ui/infoView';
import { loadLifts, type StoredLifts } from './lib/liftsStore';
import { setupPullToRefresh } from './ui/pullToRefresh';
import { shareText } from './ui/share';
import { buildShareText } from './lib/shareText';
import { ICON_COMPARE, ICON_REFRESH, ICON_SETTINGS, ICON_TODAY, ICON_WEEK } from './ui/icons';
import type { Station } from './lib/types';
import type { HistoryFile } from './lib/history';
import { loadHistory } from './lib/historyStore';
import { seasonYears } from './lib/season';
import { hourData, isEmpty, pastData, weekData } from './ui/compareData';
import {
  dayMetrics,
  hourMetrics,
  mountCompareChart,
  renderCompare,
  type AltitudeChoice,
  type Period,
} from './ui/compareView';
import { todayInParis } from './ui/format';
import {
  alertsHowText,
  profileText,
  renderSettings,
  sliderText,
  totalText,
} from './ui/settingsView';
import { renderPlan, ZOOM_LEVELS } from './ui/planView';
import { renderToday } from './ui/todayView';
import { renderWeek } from './ui/weekView';

const stations = stationsData as Station[];

/** Les écrans, repérés par l'adresse (#aujourdhui…) pour que le bouton Retour fonctionne. */
const VIEWS = [
  { hash: '#aujourdhui', label: 'Aujourd’hui', icon: ICON_TODAY },
  { hash: '#semaine', label: 'Semaine', icon: ICON_WEEK },
  { hash: '#comparateur', label: 'Comparateur', icon: ICON_COMPARE },
  { hash: '#reglages', label: 'Réglages', icon: ICON_SETTINGS },
] as const;

/** État de l'application (tout ce qui peut changer pendant l'utilisation). */
const state: {
  result: ForecastResult | null;
  settings: Settings;
  altitude: AltitudeChoice;
  /** Comparateur : période affichée et jour choisi pour la vue heure par heure. */
  period: Period;
  compareDay: string | null;
  /** Mesure affichée dans le comparateur (score, neige fraîche, vent…). */
  compareMetric: string;
  /** Historique (null tant qu'il n'est pas chargé ; chargé à la première vue Mois ou Année). */
  history: HistoryFile[] | null;
  historyLoading: boolean;
  /** Bulletins d'avalanche Météo-France par massif (null : inaccessible). */
  bulletins: Record<string, BraSummary | null>;
  /** Zoom du plan des pistes et du bulletin (largeur des images en %). */
  planZoom: number;
  /** Bulletins d'ouverture des pistes et remontées par station (APK seulement). */
  lifts: Record<string, StoredLifts | null>;
  /** Nettoyage de l'écran précédent (destruction des graphiques). */
  cleanup: (() => void) | null;
} = {
  result: null,
  settings: loadSettings(localStorage),
  altitude: 'high',
  period: 'week',
  compareDay: null,
  compareMetric: 'score',
  history: null,
  historyLoading: false,
  bulletins: {},
  planZoom: ZOOM_LEVELS[0],
  lifts: {},
  cleanup: null,
};

/** Préfixe de l'adresse des plans des pistes : #plan/pra-loup… */
const PLAN_PREFIX = '#plan/';
/** Préfixe de l'adresse des bulletins d'avalanche : #avalanche/ubaye… */
const AVALANCHE_PREFIX = '#avalanche/';
/** Préfixe de l'adresse des webcams : #webcams/pra-loup… */
const WEBCAMS_PREFIX = '#webcams/';
/** Préfixe de l'adresse « Ouvertures et infos » : #infos/pra-loup… */
const INFOS_PREFIX = '#infos/';
/** Écrans ouverts depuis une carte (avec bouton Retour). */
const DETAIL_PREFIXES = [PLAN_PREFIX, AVALANCHE_PREFIX, WEBCAMS_PREFIX, INFOS_PREFIX];
/** Nombre ajouté aux adresses des images de webcams pour les recharger (« Actualiser »). */
let webcamRefresh = Date.now();

/** Massifs des bulletins d'avalanche, et leur nom affiché. */
const MASSIF_NAMES: Record<string, string> = {
  ubaye: 'Ubaye',
  'haut-var-haut-verdon': 'Haut-Var / Haut-Verdon',
};
const massifs = [...new Set(stations.map((s) => s.avalancheMassif).filter((m) => m !== undefined))];

/** Lecture d'une page par requête native (APK) : pas de restriction CORS. */
async function fetchTextNative(url: string): Promise<string> {
  const response = await CapacitorHttp.get({ url, responseType: 'text' });
  if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
  return String(response.data);
}

/** Charge les ouvertures des pistes et remontées (APK seulement), puis réaffiche l'écran. */
async function loadAllLifts(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await Promise.all(
    stations
      .filter((s) => s.info?.lumiplan)
      .map(async (s) => {
        state.lifts[s.id] = await loadLifts(s.info!.lumiplan!, fetchTextNative);
      }),
  );
  renderView();
}

/** Charge les bulletins d'avalanche (site, ou copie locale), puis réaffiche l'écran. */
async function loadBulletins(): Promise<void> {
  for (const massif of massifs) state.bulletins[massif] = await loadBra(massif);
  renderView();
  syncNotifications();
}

function currentHash(): string {
  if (DETAIL_PREFIXES.some((prefix) => location.hash.startsWith(prefix))) {
    return location.hash;
  }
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

/** Scores des stations affichées (null tant qu'aucune prévision n'est chargée). */
/** Prévisions avec la neige au sol recalée sur Météo-France (si un bulletin récent existe). */
function correctedForecast(): { bundle: ForecastBundle; corrections: Correction[] } | null {
  const bundle = state.result?.bundle;
  if (!bundle) return null;
  return correctSnowDepth(bundle, stations, state.bulletins, todayInParis());
}

function visibleSummaries(): StationSummary[] | null {
  const bundle = correctedForecast()?.bundle;
  if (!bundle) return null;
  const { settings } = state;
  // Toutes les stations sont calculées (couleurs fixes), puis on retire celles masquées.
  // Puis rangées dans l'ordre choisi (station favorite en premier).
  return orderBy(
    buildSummaries(stations, bundle, todayInParis(), toScoreConfig(settings)).filter(
      (s) => !settings.hiddenStations.includes(s.station.id),
    ),
    (s) => s.station.id,
    settings.stationOrder,
  );
}

/** Alertes du moment : poudreuse, puis grand beau après la neige (vide si désactivées). */
function currentAlerts(summaries: StationSummary[]): PowderAlert[] {
  const { enabled, thresholdCm, requireAgreement, bluebird } = state.settings.alerts;
  if (!enabled) return [];
  return [
    ...findPowderAlerts(summaries, thresholdCm, requireAgreement),
    ...(bluebird ? findBluebirdAlerts(summaries, thresholdCm, requireAgreement) : []),
  ];
}

/** Met à jour les notifications programmées (APK) selon les prévisions et les réglages. */
function syncNotifications(): void {
  const summaries = visibleSummaries();
  if (!summaries) return;
  const { enabled, daysBefore, hour } = state.settings.alerts;
  syncPowderNotifications(currentAlerts(summaries), enabled, { daysBefore, hour });
}

/** Charge l'historique (années en cours et précédente), puis réaffiche l'écran. */
async function ensureHistory(): Promise<void> {
  if (state.history || state.historyLoading) return;
  state.historyLoading = true;
  const today = todayInParis();
  const year = Number(today.slice(0, 4));
  // Comparateur (année en cours et précédente) et cumul de saison (depuis le 1er novembre).
  const years = [...new Set([year - 1, year, ...seasonYears(today)])].sort();
  state.history = await loadHistory(years);
  state.historyLoading = false;
  renderView();
}

/** Comparateur : choisit les données selon la période, puis dessine les graphiques. */
function renderComparator(content: HTMLElement, summaries: StationSummary[], today: string): void {
  const bundle = correctedForecast()!.bundle;
  const { period, altitude } = state;
  const days = summaries.find((s) => s.days.length > 0)?.days.map((d) => d.date) ?? [];
  const day = state.compareDay && days.includes(state.compareDay) ? state.compareDay : days[0];
  const options = { period, altitude, day, days, message: null as string | null };
  const units = state.settings.units;

  // Jour : heure par heure. La mesure choisie est gardée si elle existe aussi pour cette période.
  if (period === 'day') {
    const metrics = hourMetrics(units);
    const metric = metrics.find((m) => m.id === state.compareMetric) ?? metrics[0];
    const data = hourData(summaries, altitude, bundle, day);
    content.innerHTML = renderCompare(options, metrics, metric, data);
    state.cleanup = mountCompareChart(data, metric, period);
    return;
  }

  const metrics = dayMetrics(units, period);
  const metric = metrics.find((m) => m.id === state.compareMetric) ?? metrics[0];
  if (period === 'week') {
    const data = weekData(summaries, altitude);
    content.innerHTML = renderCompare(options, metrics, metric, data);
    state.cleanup = mountCompareChart(data, metric, period);
    return;
  }
  // Mois et Année : historique publié chaque nuit + prévisions.
  if (!state.history) {
    content.innerHTML = renderCompare(
      { ...options, message: 'Chargement de l’historique…' },
      metrics,
      metric,
      null,
    );
    ensureHistory();
    return;
  }
  const config = toScoreConfig(state.settings);
  const data = pastData(period, summaries, altitude, bundle, state.history, config, today);
  if (isEmpty(data)) {
    options.message =
      'Pas encore d’historique : il est enregistré chaque nuit et apparaîtra ici dès qu’il sera disponible (une connexion est nécessaire la première fois).';
    content.innerHTML = renderCompare(options, metrics, metric, null);
    return;
  }
  content.innerHTML = renderCompare(options, metrics, metric, data);
  state.cleanup = mountCompareChart(data, metric, period);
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

  // Les réglages s'affichent même sans données météo.
  if (hash === '#reglages') {
    content.innerHTML = renderSettings(state.settings, stations);
    return;
  }

  // Plan des pistes : affiché même sans données météo (image enregistrée dans l'appli).
  if (hash.startsWith(PLAN_PREFIX)) {
    const station = stations.find((s) => s.id === hash.slice(PLAN_PREFIX.length));
    // Dans l'APK, le PDF ne peut pas s'afficher : le lien n'est proposé que sur le site web.
    content.innerHTML = station
      ? renderPlan(station, state.planZoom, !notificationsSupported())
      : '<p class="meta">Station inconnue.</p>';
    return;
  }

  // Ouvertures et infos pratiques : affichées même sans prévisions météo.
  if (hash.startsWith(INFOS_PREFIX)) {
    const station = stations.find((s) => s.id === hash.slice(INFOS_PREFIX.length));
    content.innerHTML = station
      ? renderInfo(station, state.lifts[station.id] ?? null, Capacitor.isNativePlatform())
      : '<p class="meta">Station inconnue.</p>';
    return;
  }

  // Webcams : affichées même sans prévisions météo.
  if (hash.startsWith(WEBCAMS_PREFIX)) {
    const station = stations.find((s) => s.id === hash.slice(WEBCAMS_PREFIX.length));
    content.innerHTML = station
      ? renderWebcams(station, webcamRefresh)
      : '<p class="meta">Station inconnue.</p>';
    return;
  }

  // Bulletin d'avalanche : affiché même sans prévisions météo.
  if (hash.startsWith(AVALANCHE_PREFIX)) {
    const massif = hash.slice(AVALANCHE_PREFIX.length);
    content.innerHTML = renderAvalanche(
      MASSIF_NAMES[massif] ?? massif,
      state.bulletins[massif] ?? null,
      stations.filter((s) => s.avalancheMassif === massif),
      state.planZoom,
      !notificationsSupported(),
    );
    return;
  }

  const summaries = visibleSummaries();
  if (!summaries) {
    content.innerHTML = '';
    return;
  }
  const { settings } = state;
  const today = todayInParis();

  if (hash === '#semaine') {
    content.innerHTML = renderWeek(summaries);
  } else if (hash === '#comparateur') {
    renderComparator(content, summaries, today);
  } else {
    const powder = settings.alerts.enabled
      ? { alerts: currentAlerts(summaries), thresholdCm: settings.alerts.thresholdCm }
      : null;
    const visibleStations = orderBy(
      stations.filter((s) => !settings.hiddenStations.includes(s.id)),
      (s) => s.id,
      settings.stationOrder,
    );
    const now = currentConditions(state.result!.bundle!, visibleStations, currentHourKey());
    content.innerHTML = renderToday(
      summaries,
      today,
      settings.units,
      powder,
      { bulletins: state.bulletins, corrections: correctedForecast()?.corrections ?? [] },
      now,
      state.lifts,
      state.history,
    );
    // Historique chargé en arrière-plan pour le cumul de saison (l'écran se réaffiche ensuite).
    void ensureHistory();
  }
}

async function refresh(force: boolean): Promise<void> {
  const status = document.querySelector<HTMLElement>('#status')!;
  const button = document.querySelector<HTMLButtonElement>('#refresh')!;
  button.disabled = true;
  button.classList.add('spinning');
  status.innerHTML = '<p class="meta">Chargement des prévisions…</p>';

  state.result = await loadForecast(stations, { force });
  status.innerHTML = renderStatus(state.result);
  renderView();
  syncNotifications();
  void loadAllLifts();
  button.disabled = false;
  button.classList.remove('spinning');
}

/** Enregistre de nouveaux réglages (validés au passage). */
function updateSettings(next: Settings): void {
  state.settings = parseSettings(next);
  saveSettings(state.settings, localStorage);
}

/** Réagit à une modification dans le formulaire des réglages. */
function onSettingsInput(input: HTMLInputElement): void {
  const form = input.form!;
  const current = state.settings;

  if (input.name === 'station') {
    const hidden = stations
      .map((s) => s.id)
      .filter(
        (id) =>
          !form.querySelector<HTMLInputElement>(`input[name="station"][value="${id}"]`)!.checked,
      );
    const hint = form.querySelector('#stations-hint')!;
    if (hidden.length === stations.length) {
      // Au moins une station doit rester affichée.
      input.checked = true;
      hint.textContent = 'Gardez au moins une station affichée.';
      return;
    }
    hint.textContent = '';
    updateSettings({ ...current, hiddenStations: hidden });
    syncNotifications();
    return;
  }

  if (input.name === 'alerts.requireAgreement' || input.name === 'alerts.bluebird') {
    const key = input.name === 'alerts.bluebird' ? 'bluebird' : 'requireAgreement';
    updateSettings({ ...current, alerts: { ...current.alerts, [key]: input.checked } });
    syncNotifications();
    return;
  }

  if (input.name === 'alerts.enabled') {
    updateSettings({ ...current, alerts: { ...current.alerts, enabled: input.checked } });
    syncNotifications();
    if (input.checked && notificationsSupported()) askNotificationPermission(form);
    return;
  }

  if (input.name === 'profile') {
    // Nouveau profil : les curseurs des réglages avancés sont redessinés avec ses valeurs.
    updateSettings(applyProfile(current, input.value));
    renderView();
    return;
  }

  const [group, key] = input.name.split('.');
  if (group === 'weights' || group === 'penalties') {
    const value = Number(input.value);
    updateSettings({ ...current, [group]: { ...current[group], [key]: value } });
    input.parentElement!.querySelector('output')!.textContent = sliderText(input.name, value);
    form.querySelector('#weights-total')!.textContent = totalText(state.settings);
    // Le curseur peut faire quitter un profil (ou y revenir) : on met à jour le choix affiché.
    const profile = currentProfile(state.settings)?.id;
    form.querySelectorAll<HTMLInputElement>('input[name="profile"]').forEach((radio) => {
      radio.checked = radio.value === profile;
    });
    form.querySelector('#profile-text')!.textContent = profileText(state.settings);
  } else if (group === 'units') {
    updateSettings({ ...current, units: { ...current.units, [key]: input.value } });
  } else if (group === 'alerts') {
    // Seuil (cm), jours avant ou heure de la notification.
    const value = Number(input.value);
    updateSettings({ ...current, alerts: { ...current.alerts, [key]: value } });
    const output = input.parentElement!.querySelector('output');
    if (output) output.textContent = sliderText(input.name, value);
    form.querySelector('#alerts-how')!.textContent = alertsHowText(state.settings);
    syncNotifications();
  }
}

/** Demande l'autorisation des notifications ; explique quoi faire si elle est refusée. */
async function askNotificationPermission(form: HTMLFormElement): Promise<void> {
  const granted = await requestNotificationPermission();
  const hint = form.querySelector('#alerts-hint');
  if (hint) {
    hint.textContent = granted
      ? 'Notifications autorisées.'
      : 'Notifications refusées : l’alerte s’affichera seulement dans l’écran Aujourd’hui. Pour les autoriser : Paramètres Android → Applications → Ubaye Ski → Notifications.';
  }
  if (granted) syncNotifications();
}

/**
 * Service worker (copie de l'appli pour le mode hors-ligne) :
 * - sur le site web, il est enregistré et se met à jour tout seul ;
 * - dans l'APK, il est inutile (les fichiers sont déjà dans l'appli) et gênant : il continuait
 *   d'afficher l'ancienne version après une mise à jour. On supprime donc celui qu'une version
 *   précédente a pu installer, ainsi que ses fichiers en cache.
 */
async function setupServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  if (!Capacitor.isNativePlatform()) {
    registerSW({ immediate: true });
    return;
  }
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Sans conséquence : l'appli fonctionne quand même.
  }
}

function main(): void {
  const app = document.querySelector<HTMLDivElement>('#app')!;
  // Onglets en barre du bas (à portée de pouce), avec icône et libellé.
  const tabs = VIEWS.map(
    (v) => `<a href="${v.hash}"><span class="tab-icon">${v.icon}</span>${v.label}</a>`,
  ).join('');
  app.innerHTML = `
    <header class="app-header">
      <div class="brand">
        <img class="brand-logo" src="./favicon.svg" alt="" aria-hidden="true" />
        <div><h1>Ubaye Ski</h1><p>Neige et météo · Ubaye et Espace Lumière</p></div>
      </div>
      <button id="refresh" class="icon-button" type="button" aria-label="Actualiser les prévisions"
        title="Actualiser">${ICON_REFRESH}</button>
    </header>
    <nav class="tab-bar" aria-label="Écrans">${tabs}</nav>
    <main>
      <div id="status"></div>
      <div id="content"></div>
    </main>`;

  document.querySelector('#refresh')!.addEventListener('click', () => refresh(true));
  setupPullToRefresh(() => refresh(true));
  window.addEventListener('hashchange', () => {
    renderView();
    // Plan, bulletin et webcams s'ouvrent en haut de page (pas à la hauteur de la carte cliquée).
    if (DETAIL_PREFIXES.some((prefix) => location.hash.startsWith(prefix))) {
      window.scrollTo(0, 0);
    }
  });

  const content = document.querySelector<HTMLElement>('#content')!;

  // Boutons créés dynamiquement : altitude du comparateur, remise à zéro des réglages.
  content.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const altitudeButton = target.closest<HTMLButtonElement>('[data-altitude]');
    const zoomButton = target.closest<HTMLButtonElement>('[data-zoom]');
    const periodButton = target.closest<HTMLButtonElement>('[data-period]');
    const metricButton = target.closest<HTMLButtonElement>('[data-metric]');
    // Réglages : ordre des stations et station favorite.
    const moveButton = target.closest<HTMLButtonElement>('[data-move]');
    const favoriteButton = target.closest<HTMLButtonElement>('[data-favorite]');
    if (moveButton || favoriteButton) {
      const ids = stations.map((s) => s.id);
      const { stationOrder } = state.settings;
      const order = moveButton
        ? moveStation(
            stationOrder,
            ids,
            moveButton.dataset.move!,
            Number(moveButton.dataset.delta) as -1 | 1,
          )
        : makeFavorite(stationOrder, ids, favoriteButton!.dataset.favorite!);
      updateSettings({ ...state.settings, stationOrder: order });
      renderView();
      return;
    }
    // Retour : écran précédent, ou Aujourd'hui si l'écran a été ouvert directement.
    if (target.closest('[data-back]')) {
      if (history.length > 1) history.back();
      else location.hash = '#aujourdhui';
      return;
    }
    // Partager le résumé du jour et du lendemain.
    const shareButton = target.closest<HTMLButtonElement>('#share');
    if (shareButton) {
      const summaries = visibleSummaries();
      if (!summaries) return;
      void shareText(buildShareText(summaries, todayInParis())).then((result) => {
        const label = shareButton.querySelector('span')!;
        const messages = { copied: '✓ Copié', failed: 'Partage impossible' } as const;
        if (result === 'copied' || result === 'failed') {
          label.textContent = messages[result];
          setTimeout(() => (label.textContent = 'Partager'), 2500);
        }
      });
      return;
    }
    if (target.closest('#webcams-refresh')) {
      webcamRefresh = Date.now();
      renderView();
      return;
    }
    if (metricButton) {
      state.compareMetric = metricButton.dataset.metric!;
      renderView();
      return;
    }
    const dayButton = target.closest<HTMLButtonElement>('[data-day]');
    if (periodButton) {
      state.period = periodButton.dataset.period as Period;
      renderView();
    } else if (dayButton) {
      state.compareDay = dayButton.dataset.day!;
      renderView();
    } else if (zoomButton) {
      state.planZoom = Number(zoomButton.dataset.zoom);
      renderView();
    } else if (altitudeButton) {
      state.altitude = altitudeButton.dataset.altitude as AltitudeChoice;
      renderView();
    } else if (target.closest('#settings-reset')) {
      updateSettings(structuredClone(DEFAULT_SETTINGS));
      renderView();
    }
  });

  // Curseurs, cases à cocher et boutons radio des réglages.
  content.addEventListener('input', (event) => {
    const input = event.target as HTMLInputElement;
    if (input.form?.id === 'settings-form') onSettingsInput(input);
  });

  // Les couleurs des graphiques dépendent du thème : on redessine s'il change.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderView);

  setupServiceWorker();
  refresh(false);
  loadBulletins();
}

main();
