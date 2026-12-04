// Écran « Comparateur » : UN graphique à la fois (mesure au choix), les 3 stations côte à côte,
// puis une lecture en quelques phrases et le tableau des valeurs.
// Périodes : Jour (heure par heure), Semaine, Mois, Année. Données préparées par compareData.ts.
import Chart from 'chart.js/auto';
import type { ChartConfiguration, ChartDataset } from 'chart.js';
import { agreementText, consensusValuesText, snowConsensus } from '../lib/consensus';
import type { ScoredDay } from '../lib/periods';
import type { HourForecast } from '../lib/types';
import { convertTemperature, convertWind, temperatureSymbol, windSymbol } from '../lib/units';
import type { AltitudeChoice, CompareData, Period } from './compareData';
import { insights, tableRows, type InsightSpec } from './compareInsights';
import { formatDay, type Units } from './format';

// Même police que le reste de l'appli dans les graphiques.
Chart.defaults.font.family = "'Inter', system-ui, sans-serif";

export type { AltitudeChoice, Period } from './compareData';

/**
 * Style de chaque station en plus de sa couleur : même épaisseur, motif de trait différent
 * (plein, tirets, pointillés) et forme des points. Deux courbes égales restent visibles :
 * les pointillés du dessus laissent voir le trait du dessous.
 */
const STATION_STYLES = [
  { dash: [] as number[], point: 'circle' },
  { dash: [10, 6], point: 'triangle' },
  { dash: [2, 5], point: 'rectRot' },
  { dash: [12, 4, 2, 4], point: 'rect' },
] as const;

/** Phrase signalant les stations dont les courbes sont identiques (donc superposées). */
export function overlapNote(series: { name: string; data: unknown[] }[]): string {
  const groups = new Map<string, string[]>();
  for (const { name, data } of series) {
    if (data.every((v) => v === null)) continue;
    const key = JSON.stringify(data);
    groups.set(key, [...(groups.get(key) ?? []), name]);
  }
  const same = [...groups.values()].filter((names) => names.length > 1);
  return same
    .map(
      (names) =>
        `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]} ont les mêmes valeurs : leurs courbes se superposent.`,
    )
    .join(' ');
}

/** Lit une couleur définie dans style.css (elle change entre mode clair et sombre). */
function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Une mesure du comparateur : bouton, graphique, lecture et infobulle. */
export interface MetricSpec<T> extends InsightSpec<T> {
  id: string;
  /** Texte du bouton. */
  label: string;
  /** Titre du graphique. */
  title: string;
  type: 'line' | 'bar';
  /** Axe de 0 à 100 (score, nuages). */
  percent?: boolean;
  /** Ligne supplémentaire dans l'infobulle (min → max, détail des modèles…). */
  tooltip?: (x: T) => string | null;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Mesures des périodes Semaine, Mois et Année (une valeur par jour ou par semaine). */
export function dayMetrics(units: Units, period: Period): MetricSpec<ScoredDay>[] {
  const temp = (c: number) => round1(convertTemperature(c, units.temperature));
  const tUnit = temperatureSymbol(units.temperature);
  const wUnit = windSymbol(units.wind);
  const perWeek = period === 'year';
  const noun: [string, string] = perWeek ? ['semaine', 'semaines'] : ['jour', 'jours'];
  return [
    {
      id: 'score',
      label: 'Score',
      title: perWeek ? 'Score moyen de la semaine' : 'Score de la journée',
      unit: '/100',
      type: 'line',
      percent: true,
      summary: 'best',
      value: (l) => l.score.score,
    },
    {
      id: 'snowfall',
      label: 'Neige fraîche',
      title: perWeek ? 'Neige fraîche (cumul de la semaine)' : 'Neige fraîche',
      unit: 'cm',
      type: 'bar',
      summary: 'total',
      value: (l) => l.day.snowfall,
      // Détail des modèles AROME / ECMWF / ICON (prévisions seulement).
      tooltip: (l) => {
        const c = snowConsensus(l.day.snowfallModels);
        return c && c.max >= 1 ? `${consensusValuesText(c)} (${agreementText(c.agreement)})` : null;
      },
    },
    {
      id: 'depth',
      label: 'Neige au sol',
      title: perWeek ? 'Neige au sol (moyenne de la semaine)' : 'Neige au sol',
      unit: 'cm',
      type: 'line',
      summary: 'last',
      value: (l) => l.day.snowDepth,
    },
    {
      id: 'temp',
      label: 'Température',
      title: 'Température moyenne de la journée',
      unit: tUnit,
      type: 'line',
      summary: 'extremes',
      value: (l) =>
        l.day.tempMin === null || l.day.tempMax === null
          ? null
          : temp((l.day.tempMin + l.day.tempMax) / 2),
      tooltip: (l) =>
        l.day.tempMin === null || l.day.tempMax === null
          ? null
          : `min ${temp(l.day.tempMin)} → max ${temp(l.day.tempMax)} ${tUnit}`,
    },
    {
      id: 'wind',
      label: 'Vent',
      title: perWeek ? 'Rafales (maximum de la semaine)' : 'Rafales maximales',
      unit: wUnit,
      type: 'line',
      summary: 'max',
      columnNoun: noun,
      // Au-delà de 60 km/h, les remontées risquent de fermer.
      threshold: { value: round1(convertWind(60, units.wind)), text: 'Rafales ≥ 60 km/h' },
      value: (l) =>
        l.day.gustMax === null ? null : round1(convertWind(l.day.gustMax, units.wind)),
    },
  ];
}

/** Mesures de la période Jour (heure par heure). */
export function hourMetrics(units: Units): MetricSpec<HourForecast>[] {
  return [
    {
      id: 'temp',
      label: 'Température',
      title: 'Température',
      unit: temperatureSymbol(units.temperature),
      type: 'line',
      summary: 'extremes',
      value: (h) =>
        h.temperature === null
          ? null
          : round1(convertTemperature(h.temperature, units.temperature)),
    },
    {
      id: 'snowfall',
      label: 'Neige',
      title: 'Neige qui tombe',
      unit: 'cm',
      type: 'bar',
      summary: 'total',
      value: (h) => h.snowfall,
    },
    {
      id: 'wind',
      label: 'Vent',
      title: 'Rafales',
      unit: windSymbol(units.wind),
      type: 'line',
      summary: 'max',
      columnNoun: ['heure', 'heures'],
      threshold: { value: round1(convertWind(60, units.wind)), text: 'Rafales ≥ 60 km/h' },
      value: (h) => (h.gust === null ? null : round1(convertWind(h.gust, units.wind))),
    },
    {
      id: 'cloud',
      label: 'Nuages',
      title: 'Couverture nuageuse',
      unit: '%',
      type: 'line',
      percent: true,
      summary: 'max',
      columnNoun: ['heure', 'heures'],
      value: (h) => h.cloudCover,
    },
  ];
}

const PERIODS: [Period, string, string][] = [
  ['day', 'Jour', 'heure par heure'],
  ['week', 'Semaine', '7 prochains jours'],
  ['month', 'Mois', '30 derniers jours'],
  ['year', 'Année', '12 derniers mois, par semaine'],
];

/** Libellé d'une colonne : « 9 h », « lun. 3 févr. » ou « 3 févr. » (semaine). */
export function columnLabel(column: string, period: Period): string {
  if (period === 'day') return `${Number(column.slice(11, 13))} h`;
  if (period === 'year') {
    return new Date(`${column}T12:00:00`).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
    });
  }
  return formatDay(column);
}

export interface CompareViewOptions {
  period: Period;
  altitude: AltitudeChoice;
  /** Période Jour : jour affiché et jours proposés. */
  day: string;
  days: string[];
  /** Message à la place du graphique (chargement, historique vide…). */
  message: string | null;
}

const button = (attr: string, value: string, label: string, pressed: boolean) =>
  `<button type="button" ${attr}="${value}" aria-pressed="${pressed}">${label}</button>`;

/** Tableau des valeurs (Semaine : 7 jours ; Jour : une heure sur trois). */
function renderTable<T>(data: CompareData<T>, metric: MetricSpec<T>, period: Period): string {
  if (period !== 'week' && period !== 'day') return '';
  const step = period === 'day' ? 3 : 1;
  const keep = data.columns.map((_, i) => i).filter((i) => i % step === 0);
  const head = keep
    .map((i) => `<th scope="col">${columnLabel(data.columns[i], period)}</th>`)
    .join('');
  const rows = tableRows(data, metric.value)
    .map(
      (row) => `
      <tr class="station-${row.colorIndex + 1}">
        <th scope="row"><span class="swatch" aria-hidden="true"></span>${row.name}</th>
        ${keep.map((i) => `<td class="num">${row.values[i] ?? '–'}</td>`).join('')}
      </tr>`,
    )
    .join('');
  return `
    <div class="table-wrap compare-table">
      <table>
        <caption class="meta">${metric.title} (${metric.unit})</caption>
        <thead><tr><th></th>${head}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

export function renderCompare<T>(
  options: CompareViewOptions,
  metrics: MetricSpec<T>[],
  metric: MetricSpec<T>,
  data: CompareData<T> | null,
): string {
  const { period, altitude, day, days, message } = options;
  const caption = PERIODS.find(([value]) => value === period)![2];

  const controls = `
    <div class="compare-controls">
      <div class="segmented" role="group" aria-label="Période">${PERIODS.map(([v, l]) =>
        button('data-period', v, l, v === period),
      ).join('')}</div>
      <div class="segmented" role="group" aria-label="Mesure">${metrics
        .map((m) => button('data-metric', m.id, m.label, m.id === metric.id))
        .join('')}</div>
      <div class="segmented" role="group" aria-label="Altitude">${
        button('data-altitude', 'low', 'Bas du domaine', altitude === 'low') +
        button('data-altitude', 'high', 'Haut du domaine', altitude === 'high')
      }</div>
      ${
        period === 'day'
          ? `<div class="segmented day-picker" role="group" aria-label="Jour affiché">${days
              .map((d) => button('data-day', d, formatDay(d), d === day))
              .join('')}</div>`
          : ''
      }
    </div>`;

  if (message || !data) {
    return `<h2 class="view-title">Comparateur <span class="meta">· ${caption}</span></h2>
      ${controls}<p class="meta compare-message">${message ?? ''}</p>`;
  }

  const label = (i: number) =>
    period === 'year'
      ? `semaine du ${columnLabel(data.columns[i], period)}`
      : columnLabel(data.columns[i], period);
  const lines = insights(data, metric, label);
  const overlap =
    metric.type === 'line'
      ? overlapNote(
          data.series.map((s) => ({
            name: s.name,
            data: s.points.map((p) => (p === null ? null : metric.value(p))),
          })),
        )
      : '';
  if (overlap) lines.push(overlap);

  return `
    <h2 class="view-title">Comparateur <span class="meta">· ${caption}</span></h2>
    ${controls}
    <figure class="chart-card compare-chart">
      <figcaption>${metric.title} <span class="meta">(${metric.unit})</span></figcaption>
      <div class="chart-box big"><canvas id="compare-chart" role="img" aria-label="${metric.title}"></canvas></div>
    </figure>
    <section class="compare-reading">
      <h3>Lecture</h3>
      <ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>
    </section>
    ${renderTable(data, metric, period)}`;
}

/**
 * Dessine le graphique. Renvoie une fonction qui le détruit
 * (à appeler avant de changer d'écran, sinon Chart.js garde des écouteurs actifs).
 */
export function mountCompareChart<T>(
  data: CompareData<T>,
  metric: MetricSpec<T>,
  period: Period,
): () => void {
  const textColor = cssColor('--muted');
  const gridColor = cssColor('--grid');
  const surface = cssColor('--surface');
  const labels = data.columns.map((c) => columnLabel(c, period));
  const many = labels.length > 14;

  const datasets = data.series.map((series) => {
    const color = cssColor(`--series-${series.colorIndex + 1}`);
    const style = STATION_STYLES[series.colorIndex % STATION_STYLES.length];
    return {
      label: series.name,
      data: series.points.map((p) => (p === null ? null : metric.value(p))),
      borderColor: metric.type === 'bar' ? surface : color,
      backgroundColor: color,
      borderWidth: metric.type === 'line' ? 3 : many ? 0 : { top: 0, right: 2, bottom: 0, left: 2 },
      borderDash: metric.type === 'line' ? [...style.dash] : [],
      pointStyle: style.point,
      pointRadius: metric.type === 'line' && !many ? 4 : 0,
      pointHoverRadius: 6,
      pointBackgroundColor: color,
      pointBorderColor: surface,
      // Courbes : pointillés au-dessus, puis tirets, trait plein dessous (ordre le plus petit =
      // dessiné au-dessus) ; deux stations égales restent visibles. Barres : ordre normal.
      order:
        metric.type === 'line'
          ? STATION_STYLES.length - 1 - (series.colorIndex % STATION_STYLES.length)
          : 0,
      borderRadius: 4,
      barPercentage: many ? 1 : 0.9,
      categoryPercentage: many ? 0.9 : 0.75,
      spanGaps: true,
    };
  });

  const config: ChartConfiguration = {
    type: metric.type,
    data: { labels, datasets: datasets as ChartDataset[] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      // Au toucher : une infobulle avec les valeurs des 3 stations pour cette colonne.
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          // Légende dans l'ordre des stations (l'ordre de dessin, lui, est inversé).
          labels: {
            color: textColor,
            usePointStyle: true,
            boxHeight: 8,
            font: { size: 14 },
            sort: (a, b) => (a.datasetIndex ?? 0) - (b.datasetIndex ?? 0),
          },
        },
        tooltip: {
          itemSort: (a, b) => a.datasetIndex - b.datasetIndex,
          callbacks: {
            title: (items) =>
              period === 'year' ? `Semaine du ${items[0]?.label ?? ''}` : (items[0]?.label ?? ''),
            label: (item) => {
              const raw = item.raw as number | null;
              const text = raw === null || raw === undefined ? '–' : `${raw} ${metric.unit}`;
              return `${item.dataset.label} : ${text}`;
            },
            afterLabel: (item) => {
              const point = data.series[item.datasetIndex]?.points[item.dataIndex];
              return point != null && metric.tooltip ? (metric.tooltip(point) ?? '') : '';
            },
          },
        },
      },
      scales: {
        x: {
          ticks: { color: textColor, autoSkip: true, maxRotation: 0, font: { size: 13 } },
          grid: { display: false },
        },
        y: {
          beginAtZero: metric.id !== 'temp',
          ...(metric.percent ? { max: 100 } : {}),
          ticks: { color: textColor, font: { size: 13 }, maxTicksLimit: 6 },
          grid: { color: gridColor },
        },
      },
    },
  };
  const canvas = document.querySelector<HTMLCanvasElement>('#compare-chart')!;
  const chart = new Chart(canvas, config);
  return () => chart.destroy();
}
