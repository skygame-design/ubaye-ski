// Écran « Aujourd'hui » : score de chaque station, résumé météo, meilleure option du jour.
import type { ScoreDetail } from '../lib/score';
import { bestOptionOn, type LevelDay, type StationSummary } from '../lib/summary';
import { formatLongDay, scoreClass, scoreLabel, show, weatherInfo } from './format';

function scoreBadge(score: number, size: 'large' | 'small' = 'small'): string {
  return `<span class="score-badge ${size} ${scoreClass(score)}" title="${scoreLabel(score)}">${score}</span>`;
}

function renderDetailRow(detail: ScoreDetail): string {
  const sign = detail.points > 0 ? '+' : '';
  const points = `${sign}${Math.round(detail.points * 10) / 10}`;
  const max = detail.points < 0 ? `−${detail.maxPoints}` : `${detail.maxPoints}`;
  const value = detail.missing ? 'donnée absente' : show(detail.value, detail.unit, 1);
  return `<tr><td>${detail.label}</td><td>${value}</td><td class="num">${points} / ${max}</td></tr>`;
}

function renderLevel({ level, day, score }: LevelDay): string {
  const weather = weatherInfo(day.weatherCode);
  return `
    <div class="level">
      <div class="level-head">
        <span>${level.label} · ${level.elevation} m</span>
        ${scoreBadge(score.score)}
      </div>
      <ul class="facts">
        <li title="${weather.label}"><span aria-hidden="true">${weather.icon}</span> ${weather.label}</li>
        <li>🌡️ ${show(day.tempMin, '°C')} / ${show(day.tempMax, '°C')}</li>
        <li>❄️ ${show(day.snowfall, 'cm', 1)} fraîche · ${show(day.snowDepth, 'cm')} au sol</li>
        <li>💨 rafales ${show(day.gustMax, 'km/h')}</li>
        <li>🔆 ${show(day.sunshineHours, 'h', 1)} de soleil</li>
      </ul>
      <details>
        <summary>Pourquoi ${score.score} ?</summary>
        <table class="details-table">
          <tbody>${score.details.map(renderDetailRow).join('')}</tbody>
        </table>
      </details>
    </div>`;
}

export function renderToday(summaries: StationSummary[], today: string): string {
  const best = bestOptionOn(summaries, today);
  const hero = best
    ? `
      <section class="hero">
        <p class="hero-label">Meilleure option aujourd'hui</p>
        <div class="hero-body">
          ${scoreBadge(best.levelDay.score.score, 'large')}
          <div>
            <p class="hero-title">${best.station.name}</p>
            <p>${best.levelDay.level.label} · ${best.levelDay.level.elevation} m · ${scoreLabel(best.levelDay.score.score)}</p>
          </div>
        </div>
      </section>`
    : '<p class="meta">Pas de prévision disponible pour aujourd’hui.</p>';

  const cards = summaries
    .map(({ station, days }, index) => {
      const stationDay = days.find((d) => d.date === today);
      if (!stationDay) return '';
      return `
        <article class="card station-${index + 1}">
          <header class="card-head">
            <h2><span class="swatch" aria-hidden="true"></span>${station.name}</h2>
            ${scoreBadge(stationDay.score, 'large')}
          </header>
          ${stationDay.levels.map(renderLevel).join('')}
        </article>`;
    })
    .join('');

  return `
    <h2 class="view-title">${formatLongDay(today)}</h2>
    ${hero}
    <div class="cards">${cards}</div>`;
}
