// Écran « Comparateur » : stations côte à côte, graphiques Chart.js.
import Chart from 'chart.js/auto';
import type { ChartConfiguration, ChartDataset } from 'chart.js';
import type { LevelDay, StationSummary } from '../lib/summary';
import { convertTemperature, convertWind, temperatureSymbol, windSymbol } from '../lib/units';
import { formatDay, type Units } from './format';

/** Altitude comparée : le bas ou le haut du domaine de chaque station. */
export type AltitudeChoice = 'low' | 'high';

/** Altitude retenue pour une station (une station à une seule altitude l'utilise toujours). */
function pickLevel(levels: LevelDay[], choice: AltitudeChoice): LevelDay | undefined {
  return choice === 'low' ? levels[0] : levels[levels.length - 1];
}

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

/** Description d'un graphique : titre, unité et valeur à tracer pour chaque jour. */
interface ChartSpec {
  id: string;
  title: string;
  unit: string;
  type: 'line' | 'bar';
  value: (l: LevelDay) => number | [number, number] | null;
}

/** Arrondi à 0,1 près (pour des infobulles lisibles après conversion d'unité). */
const round1 = (value: number) => Math.round(value * 10) / 10;

/** Les graphiques, dans les unités choisies. */
function chartSpecs(units: Units): ChartSpec[] {
  const temp = (c: number) => round1(convertTemperature(c, units.temperature));
  return [
    {
      id: 'score',
      title: 'Score de la journée',
      unit: '/100',
      type: 'line',
      value: (l) => l.score.score,
    },
    {
      id: 'snowfall',
      title: 'Neige fraîche',
      unit: 'cm',
      type: 'bar',
      value: (l) => l.day.snowfall,
    },
    { id: 'depth', title: 'Neige au sol', unit: 'cm', type: 'line', value: (l) => l.day.snowDepth },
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
      title: 'Rafales',
      unit: windSymbol(units.wind),
      type: 'line',
      value: (l) =>
        l.day.gustMax === null ? null : round1(convertWind(l.day.gustMax, units.wind)),
    },
  ];
}

export function renderCompare(choice: AltitudeChoice, units: Units): string {
  const option = (value: AltitudeChoice, label: string) =>
    `<button type="button" data-altitude="${value}" aria-pressed="${choice === value}">${label}</button>`;
  const charts = chartSpecs(units)
    .map(
      (c) => `
      <figure class="chart-card">
        <figcaption>${c.title} <span class="meta">(${c.unit})</span></figcaption>
        <div class="chart-box"><canvas id="chart-${c.id}" role="img" aria-label="${c.title}"></canvas></div>
        <p class="meta chart-note" id="note-${c.id}"></p>
      </figure>`,
    )
    .join('');
  return `
    <div class="view-head">
      <h2 class="view-title">Comparateur</h2>
      <div class="segmented" role="group" aria-label="Altitude comparée">
        ${option('low', 'Bas du domaine')}${option('high', 'Haut du domaine')}
      </div>
    </div>
    <div class="charts">${charts}</div>
    <p class="meta">Barcelonnette n’a qu’une altitude (vallée) : elle apparaît dans les deux cas.</p>`;
}

/**
 * Crée les graphiques dans la page. Renvoie une fonction qui les détruit
 * (à appeler avant de changer d'écran, sinon Chart.js garde des écouteurs actifs).
 */
export function mountCompareCharts(
  summaries: StationSummary[],
  choice: AltitudeChoice,
  units: Units,
): () => void {
  const dates = summaries.find((s) => s.days.length > 0)?.days.map((d) => d.date) ?? [];
  const textColor = cssColor('--muted');
  const gridColor = cssColor('--grid');
  const surface = cssColor('--surface');

  const charts = chartSpecs(units).map((spec) => {
    const datasets = summaries.map((summary) => {
      const color = cssColor(`--series-${summary.colorIndex + 1}`);
      const data = dates.map((date) => {
        const day = summary.days.find((d) => d.date === date);
        const level = day && pickLevel(day.levels, choice);
        return level ? spec.value(level) : null;
      });
      const style = STATION_STYLES[summary.colorIndex % STATION_STYLES.length];
      return {
        label: summary.station.name,
        data,
        borderColor: color,
        backgroundColor: color,
        // Courbes : épaisseur et trait propres à chaque station ; barres séparées par un liseré.
        borderWidth: spec.type === 'line' ? style.width : { top: 0, right: 2, bottom: 0, left: 2 },
        borderDash: spec.type === 'line' ? [...style.dash] : [],
        pointStyle: style.point,
        pointRadius: style.radius,
        pointHoverRadius: style.radius + 2,
        pointBorderColor: surface,
        pointBorderWidth: 1,
        borderRadius: 4,
        // Ordre de dessin : la courbe la plus fine au-dessus (ordre le plus petit).
        order: STATION_STYLES.length - 1 - (summary.colorIndex % STATION_STYLES.length),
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
      data: { labels: dates.map(formatDay), datasets: datasets as ChartDataset[] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        // Au toucher : une infobulle avec les valeurs de toutes les stations pour ce jour.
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
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: {
            beginAtZero: spec.id !== 'temp',
            ...(spec.id === 'score' ? { max: 100 } : {}),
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
