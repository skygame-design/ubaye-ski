// Écran « Semaine » : 7 jours, score par jour et par station, meilleur jour mis en évidence.
import { bestDateOverall, bestDayOf, type StationSummary } from '../lib/summary';
import { formatDay, scoreClass, scoreLabel, weatherInfo } from './format';

export function renderWeek(summaries: StationSummary[]): string {
  const dates = summaries.find((s) => s.days.length > 0)?.days.map((d) => d.date) ?? [];
  if (dates.length === 0) return '<p class="meta">Pas de prévision disponible.</p>';
  const bestDate = bestDateOverall(summaries);

  const headCells = dates
    .map((date) => {
      const isBest = date === bestDate;
      return `<th scope="col" class="${isBest ? 'best-col' : ''}">${formatDay(date)}${
        isBest ? '<br><span class="best-tag">★ meilleur jour</span>' : ''
      }</th>`;
    })
    .join('');

  /** Case d'une station pour un jour : score, icône météo et détail par altitude. */
  const cell = (summary: StationSummary, date: string): string => {
    const day = summary.days.find((d) => d.date === date);
    if (!day) return '<td>–</td>';
    // L'icône météo est celle de l'altitude la plus haute (la plus représentative du ski).
    const weather = weatherInfo(day.levels[day.levels.length - 1].day.weatherCode);
    const isBest = day === bestDayOf(summary);
    // Détail par altitude écrit dans la case (« B 45 · H 60 »), lisible au toucher.
    const levels =
      day.levels.length > 1
        ? day.levels.map((l) => `${l.level.label.charAt(0)}\u00a0${l.score.score}`).join(' · ')
        : '';
    return `
      <td class="score-cell ${scoreClass(day.score)} ${isBest ? 'best-cell' : ''}"
          title="${scoreLabel(day.score)}">
        <span class="cell-score">${isBest ? '★\u00a0' : ''}${day.score}</span>
        <span class="cell-icon" aria-label="${weather.label}">${weather.icon}</span>
        ${levels ? `<span class="cell-levels">${levels}</span>` : ''}
        ${isBest ? '<span class="sr-only">meilleur jour de la station</span>' : ''}
      </td>`;
  };
  const stationName = (summary: StationSummary): string =>
    `<span class="swatch" aria-hidden="true"></span>${summary.station.name}`;

  // Tablette : une ligne par station, les jours en colonnes (défilement de gauche à droite).
  const rows = summaries
    .map(
      (summary) => `
        <tr class="station-${summary.colorIndex + 1}">
          <th scope="row">${stationName(summary)}</th>
          ${dates.map((date) => cell(summary, date)).join('')}
        </tr>`,
    )
    .join('');

  // Téléphone : une ligne par jour, les stations en colonnes (défilement de haut en bas).
  const tallHead = summaries
    .map((s) => `<th scope="col" class="station-${s.colorIndex + 1}">${stationName(s)}</th>`)
    .join('');
  const tallRows = dates
    .map((date) => {
      const isBest = date === bestDate;
      return `
        <tr class="${isBest ? 'best-row' : ''}">
          <th scope="row">${formatDay(date)}${isBest ? '<br><span class="best-tag">★ meilleur jour</span>' : ''}</th>
          ${summaries.map((summary) => cell(summary, date)).join('')}
        </tr>`;
    })
    .join('');

  return `
    <h2 class="view-title">Les 7 prochains jours</h2>
    <div class="table-wrap week-wide">
      <table class="week-table">
        <thead><tr><th scope="col">Station</th>${headCells}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="table-wrap week-tall">
      <table class="week-table">
        <thead><tr><th scope="col">Jour</th>${tallHead}</tr></thead>
        <tbody>${tallRows}</tbody>
      </table>
    </div>
    <p class="meta legend-line">
      Score de station = moyenne de ses altitudes (B = bas, H = haut du domaine).
      ★ et case encadrée : meilleur jour de la station.
    </p>
    <div class="scale" aria-label="Échelle des scores">
      <span class="score-1">0-19 Mauvais</span><span class="score-2">20-39 Médiocre</span
      ><span class="score-3">40-59 Moyen</span><span class="score-4">60-79 Bon</span
      ><span class="score-5">80-100 Excellent</span>
    </div>`;
}
