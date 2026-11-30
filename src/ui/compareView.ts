// Écran « Comparateur » : stations côte à côte, graphiques Chart.js, sur 4 périodes
// (Jour heure par heure, Semaine, Mois, Année). Les données sont préparées par compareData.ts.
import Chart from 'chart.js/auto';
import type { ChartConfiguration, ChartDataset } from 'chart.js';
import { snowConsensus } from '../lib/consensus';
import type { ScoredDay } from '../lib/periods';
import type { HourForecast } from '../lib/types';
import { convertTemperature, convertWind, temperatureSymbol, windSymbol } from '../lib/units';
import type { AltitudeChoice, CompareData, Period } from './compareData';
import { formatDay, type Units } from './format';

export type { AltitudeChoice, Period } from './compareData';

/**
 * Style de chaque station (en plus de sa couleur), pour distinguer les courbes même quand
 * elles se superposent : épaisseur décroissante (la plus fine est dessinée au-dessus),
 * type de trait et forme des points (reprise dans la légende).
 */
const STATION_STYLES = [
  { width: 6, dash: [] as number[], point: 'circle', radius: 6 },
  { width: 4, dash: [10, 5], point: 'triangle', radius: 6 },
  { width: 2, dash: [3, 3], point: 'rectRot', radius: 5 },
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
        `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]} ont les mêmes valeurs : leurs courbes se superposent (trait épais, tirets, pointillés).`,
    )
    .join(' ');
}

/** Lit une couleur définie dans style.css (elle change entre mode clair et sombre). */
function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Description d'un graphique : titre, unité et valeur à tracer pour chaque colonne. */
export interface ChartSpec<T> {
  id: string;
  title: string;
  unit: string;
  type: 'line' | 'bar';
  value: (x: T) => number | [number, number] | null;
}

/** Arrondi à 0,1 près (pour des infobulles lisibles après conversion d'unité). */
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Graphiques des périodes Semaine, Mois et Année (une valeur par jour ou par semaine). */
export function daySpecs(units: Units, period: Period): ChartSpec<ScoredDay>[] {
  const temp = (c: number) => round1(convertTemperature(c, units.temperature));
  const perWeek = period === 'year';
  // Fourchette des modèles : seulement pour les prévisions (pas dans l'historique).
  const modelsSpec: ChartSpec<ScoredDay>[] =
    period === 'week'
      ? [
          {
            id: 'models',
            title: 'Neige fraîche – fourchette des modèles AROME, ECMWF, ICON (min → max)',
            unit: 'cm',
            type: 'bar',
            value: (l) => {
              const c = snowConsensus(l.day.snowfallModels);
              return c ? [c.min, c.max] : null;
            },
          },
        ]
      : [];
  return [
    {
      id: 'score',
      title: perWeek ? 'Score moyen de la semaine' : 'Score de la journée',
      unit: '/100',
      type: 'line',
      value: (l) => l.score.score,
    },
    {
      id: 'snowfall',
      title: perWeek ? 'Neige fraîche (cumul de la semaine)' : 'Neige fraîche',
      unit: 'cm',
      type: 'bar',
      value: (l) => l.day.snowfall,
    },
    ...modelsSpec,
    {
      id: 'depth',
      title: perWeek ? 'Neige au sol (moyenne)' : 'Neige au sol',
      unit: 'cm',
      type: 'line',
      value: (l) => l.day.snowDepth,
    },
    {
      id: 'temp',
      title: 'Températures (min → max)',
      unit: temperatureSymbol(units.temperature),
      type: 'bar',
      // Barre « flottante » : de la température minimale à la maximale.
      value: (l) =>
        l.day.tempMin === null || l.day.tempMax === null
          ? null
          : [temp(l.day.tempMin), temp(l.day.tempMax)],
    },
    {
      id: 'gusts',
      title: perWeek ? 'Rafales (maximum de la semaine)' : 'Rafales',
      unit: windSymbol(units.wind),
      type: 'line',
      value: (l) =>
        l.day.gustMax === null ? null : round1(convertWind(l.day.gustMax, units.wind)),
    },
  ];
}

/** Graphiques de la période Jour (heure par heure). */
export function hourSpecs(units: Units): ChartSpec<HourForecast>[] {
  return [
    {
      id: 'h-temp',
      title: 'Température',
      unit: temperatureSymbol(units.temperature),
      type: 'line',
      value: (h) =>
        h.temperature === null
          ? null
          : round1(convertTemperature(h.temperature, units.temperature)),
    },
    { id: 'h-snow', title: 'Neige qui tombe', unit: 'cm/h', type: 'bar', value: (h) => h.snowfall },
    {
      id: 'h-gust',
      title: 'Rafales',
      unit: windSymbol(units.wind),
      type: 'line',
      value: (h) => (h.gust === null ? null : round1(convertWind(h.gust, units.wind))),
    },
    { id: 'h-cloud', title: 'Nuages', unit: '%', type: 'line', value: (h) => h.cloudCover },
  ];
}

const PERIODS: [Period, string, string][] = [
  ['day', 'Jour', 'Heure par heure'],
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
  /** Message à la place des graphiques (chargement, historique vide…). */
  message: string | null;
}

export function renderCompare(options: CompareViewOptions, specs: ChartSpec<never>[]): string {
  const { period, altitude, day, days, message } = options;
  const button = (attr: string, value: string, label: string, pressed: boolean) =>
    `<button type="button" ${attr}="${value}" aria-pressed="${pressed}">${label}</button>`;

  const periodButtons = PERIODS.map(([value, label]) =>
    button('data-period', value, label, value === period),
  ).join('');
  const altitudeButtons =
    button('data-altitude', 'low', 'Bas du domaine', altitude === 'low') +
    button('data-altitude', 'high', 'Haut du domaine', altitude === 'high');
  const dayButtons =
    period === 'day'
      ? `<div class="segmented day-picker" role="group" aria-label="Jour affiché">${days
          .map((d) => button('data-day', d, formatDay(d), d === day))
          .join('')}</div>`
      : '';
  const caption = PERIODS.find(([value]) => value === period)![2];

  const charts = message
    ? `<p class="meta compare-message">${message}</p>`
    : `<div class="charts">${specs
        .map(
          (c) => `
      <figure class="chart-card">
        <figcaption>${c.title} <span class="meta">(${c.unit})</span></figcaption>
        <div class="chart-box"><canvas id="chart-${c.id}" role="img" aria-label="${c.title}"></canvas></div>
        <p class="meta chart-note" id="note-${c.id}"></p>
      </figure>`,
        )
        .join('')}</div>`;

  return `
    <div class="view-head">
      <h2 class="view-title">Comparateur <span class="meta">· ${caption}</span></h2>
      <div class="segmented" role="group" aria-label="Période">${periodButtons}</div>
    </div>
    <div class="compare-controls">
      <div class="segmented" role="group" aria-label="Altitude comparée">${altitudeButtons}</div>
      ${dayButtons}
    </div>
    ${charts}
    <p class="meta">Barcelonnette n’a qu’une altitude (vallée) : elle apparaît dans les deux cas.</p>`;
}

/**
 * Crée les graphiques dans la page. Renvoie une fonction qui les détruit
 * (à appeler avant de changer d'écran, sinon Chart.js garde des écouteurs actifs).
 */
export function mountCompareCharts<T>(
  data: CompareData<T>,
  specs: ChartSpec<T>[],
  period: Period,
): () => void {
  const textColor = cssColor('--muted');
  const gridColor = cssColor('--grid');
  const surface = cssColor('--surface');
  const labels = data.columns.map((c) => columnLabel(c, period));
  // Beaucoup de colonnes (mois, année) : points plus petits pour garder les courbes lisibles.
  const pointScale = labels.length > 40 ? 0.35 : labels.length > 14 ? 0.6 : 1;
  const manyColumns = labels.length > 10;

  const charts = specs.map((spec) => {
    const datasets = data.series.map((series) => {
      const color = cssColor(`--series-${series.colorIndex + 1}`);
      const style = STATION_STYLES[series.colorIndex % STATION_STYLES.length];
      return {
        label: series.name,
        data: series.points.map((p) => (p === null ? null : spec.value(p))),
        borderColor: color,
        backgroundColor: color,
        // Courbes : épaisseur et trait propres à chaque station. Barres : séparées par un liseré
        // quand il y a peu de colonnes ; sans liseré sinon (il mangerait toute la barre).
        borderWidth:
          spec.type === 'line'
            ? style.width
            : manyColumns
              ? 0
              : { top: 0, right: 2, bottom: 0, left: 2 },
        barPercentage: manyColumns ? 1 : 0.9,
        categoryPercentage: manyColumns ? 0.9 : 0.8,
        borderDash: spec.type === 'line' ? [...style.dash] : [],
        pointStyle: style.point,
        pointRadius: Math.round(style.radius * pointScale),
        pointHoverRadius: style.radius + 2,
        pointBorderColor: surface,
        pointBorderWidth: 1,
        borderRadius: 4,
        // Courbes : la plus fine dessinée au-dessus (ordre le plus petit). Barres : ordre normal
        // (sinon les stations seraient affichées à l'envers dans chaque groupe de barres).
        order:
          spec.type === 'line'
            ? STATION_STYLES.length - 1 - (series.colorIndex % STATION_STYLES.length)
            : 0,
        ...(spec.type === 'bar' ? { borderColor: surface } : {}),
        spanGaps: true,
      };
    });

    const note = document.querySelector(`#note-${spec.id}`);
    if (note) {
      note.textContent =
        spec.type === 'line'
          ? overlapNote(datasets.map((d) => ({ name: d.label, data: d.data })))
          : '';
    }

    const config: ChartConfiguration = {
      type: spec.type,
      data: { labels, datasets: datasets as ChartDataset[] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // Au toucher : une infobulle avec les valeurs de toutes les stations pour cette colonne.
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            // Forme des points de chaque station dans la légende ; ordre des stations conservé.
            labels: {
              color: textColor,
              usePointStyle: true,
              boxHeight: 8,
              sort: (a, b) => (a.datasetIndex ?? 0) - (b.datasetIndex ?? 0),
            },
          },
          tooltip: {
            itemSort: (a, b) => a.datasetIndex - b.datasetIndex,
            callbacks: {
              title: (items) =>
                period === 'year' ? `Semaine du ${items[0]?.label ?? ''}` : (items[0]?.label ?? ''),
              label: (item) => {
                const raw = item.raw as number | [number, number] | null;
                if (raw === null || raw === undefined) return `${item.dataset.label} : –`;
                const text = Array.isArray(raw) ? `${raw[0]} → ${raw[1]}` : `${raw}`;
                return `${item.dataset.label} : ${text} ${spec.unit}`;
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: textColor, autoSkip: true, maxRotation: 0 },
            grid: { display: false },
          },
          y: {
            beginAtZero: !spec.id.includes('temp'),
            ...(spec.id === 'score' || spec.id === 'h-cloud' ? { max: 100 } : {}),
            ticks: { color: textColor },
            grid: { color: gridColor },
          },
        },
      },
    };
    const canvas = document.querySelector<HTMLCanvasElement>(`#chart-${spec.id}`)!;
    return new Chart(canvas, config);
  });

  return () => charts.forEach((chart) => chart.destroy());
}
