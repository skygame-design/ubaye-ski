// Écran « Aujourd'hui » : score de chaque station, résumé météo, meilleure option du jour.
import { spotText, type PowderAlert } from '../lib/alerts';
import type { ScoreDetail } from '../lib/score';
import { bestOptionOn, type LevelDay, type StationSummary } from '../lib/summary';
import type { Sector } from '../lib/types';
import { windAdvice } from '../lib/wind';
import {
  formatLongDay,
  scoreClass,
  scoreLabel,
  show,
  showTemperature,
  showWind,
  weatherInfo,
  type Units,
} from './format';

function scoreBadge(score: number, size: 'large' | 'small' = 'small'): string {
  return `<span class="score-badge ${size} ${scoreClass(score)}" title="${scoreLabel(score)}">${score}</span>`;
}

/** Valeur d'un critère, convertie si c'est une température ou un vent. */
function detailValue(detail: ScoreDetail, units: Units): string {
  if (detail.missing) return 'donnée absente';
  if (detail.unit === '°C') return showTemperature(detail.value, units);
  if (detail.unit === 'km/h') return showWind(detail.value, units);
  return show(detail.value, detail.unit, 1);
}

function renderDetailRow(detail: ScoreDetail, units: Units): string {
  const sign = detail.points > 0 ? '+' : '';
  const points = `${sign}${Math.round(detail.points * 10) / 10}`;
  const max = detail.points < 0 ? `−${detail.maxPoints}` : `${detail.maxPoints}`;
  const value = detailValue(detail, units);
  return `<tr><td>${detail.label}</td><td>${value}</td><td class="num">${points} / ${max}</td></tr>`;
}

function renderLevel({ level, day, score }: LevelDay, units: Units): string {
  const weather = weatherInfo(day.weatherCode);
  return `
    <div class="level">
      <div class="level-head">
        <span>${level.label} · ${level.elevation} m</span>
        ${scoreBadge(score.score)}
      </div>
      <ul class="facts">
        <li title="${weather.label}"><span aria-hidden="true">${weather.icon}</span> ${weather.label}</li>
        <li>🌡️ ${showTemperature(day.tempMin, units)} / ${showTemperature(day.tempMax, units)}</li>
        <li>❄️ ${show(day.snowfall, 'cm', 1)} fraîche · ${show(day.snowDepth, 'cm')} au sol</li>
        <li>💨 rafales ${showWind(day.gustMax, units)}</li>
        <li>🔆 ${show(day.sunshineHours, 'h', 1)} de soleil</li>
      </ul>
      <details>
        <summary>Pourquoi ${score.score} ?</summary>
        <table class="details-table">
          <tbody>${score.details.map((d) => renderDetailRow(d, units)).join('')}</tbody>
        </table>
      </details>
    </div>`;
}

/** Bandeau des alertes poudreuse (jours à venir où la chute atteint le seuil choisi). */
function renderPowderBanner(alerts: PowderAlert[], thresholdCm: number): string {
  if (alerts.length === 0) return '';
  const items = alerts
    .map(
      (alert) =>
        `<li><strong>${formatLongDay(alert.date)}</strong> : ${alert.spots.slice(0, 3).map(spotText).join(' · ')}</li>`,
    )
    .join('');
  return `
    <section class="powder-banner" role="status">
      <p class="powder-title">❄️ Poudreuse annoncée (${thresholdCm} cm ou plus)</p>
      <ul>${items}</ul>
    </section>`;
}

/** Encadré « Vent » : d'où il vient, versant abrité, altitude et secteurs à privilégier. */
function renderWind(levels: LevelDay[], sectors: Sector[] | undefined, units: Units): string {
  const advice = windAdvice(levels, sectors);
  if (advice.gustMax === null && advice.windFrom === null) return '';
  const lines: string[] = [];
  const from = advice.windFrom ? `Vent de ${advice.windFrom}` : 'Vent';
  lines.push(`<strong>🧭 ${from}</strong>, rafales jusqu’à ${showWind(advice.gustMax, units)}`);
  if (advice.light) {
    lines.push('Vent faible : tous les versants conviennent.');
  } else if (advice.shelteredSide) {
    lines.push(`Versants abrités : exposition <strong>${advice.shelteredSide}</strong>.`);
    if (advice.shelteredSectors.length > 0) {
      lines.push(`Secteurs conseillés : <strong>${advice.shelteredSectors.join(', ')}</strong>.`);
    } else if (advice.leastExposedSector) {
      lines.push(
        `Aucun secteur vraiment abrité ; le moins exposé : <strong>${advice.leastExposedSector}</strong>.`,
      );
    }
  }
  if (advice.preferLowLevel) {
    lines.push('Vent bien plus fort en altitude : préférez le <strong>bas du domaine</strong>.');
  }
  return `<div class="wind-advice">${lines.map((l) => `<p>${l}</p>`).join('')}</div>`;
}

export function renderToday(
  summaries: StationSummary[],
  today: string,
  units: Units,
  powder: { alerts: PowderAlert[]; thresholdCm: number } | null = null,
): string {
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
    .map(({ station, colorIndex, days }) => {
      const stationDay = days.find((d) => d.date === today);
      if (!stationDay) return '';
      return `
        <article class="card station-${colorIndex + 1}">
          <header class="card-head">
            <h2><span class="swatch" aria-hidden="true"></span>${station.name}</h2>
            ${scoreBadge(stationDay.score, 'large')}
          </header>
          ${renderWind(stationDay.levels, station.sectors, units)}
          ${station.pisteMap ? `<a class="plan-button" href="#plan/${station.id}">🗺️ Plan des pistes</a>` : ''}
          ${stationDay.levels.map((l) => renderLevel(l, units)).join('')}
        </article>`;
    })
    .join('');

  return `
    <h2 class="view-title">${formatLongDay(today)}</h2>
    ${powder ? renderPowderBanner(powder.alerts, powder.thresholdCm) : ''}
    ${hero}
    <div class="cards">${cards}</div>`;
}
