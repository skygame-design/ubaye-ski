// Écran « Aujourd'hui » : score de chaque station, résumé météo, meilleure option du jour.
import { spotText, type PowderAlert } from '../lib/alerts';
import type { BraSummary } from '../lib/bra';
import { agreementText, consensusValuesText, snowConsensus } from '../lib/consensus';
import type { ScoreDetail } from '../lib/score';
import type { Correction } from '../lib/snowCorrection';
import type { StationNow } from '../lib/now';
import { snowLine } from '../lib/snowLine';
import { parisTime, sectorsSun, sunTimes } from '../lib/sun';
import { riskBadge } from './avalancheView';
import { bestOptionOn, type LevelDay, type StationSummary } from '../lib/summary';
import type { Sector, Station } from '../lib/types';
import { compassName, windAdvice } from '../lib/wind';
import {
  formatDuration,
  formatLongDay,
  scoreClass,
  scoreLabel,
  show,
  showTemperature,
  showWind,
  stationMark,
  weatherInfo,
  type Units,
} from './format';
import { ICON_SHARE } from './icons';
import { liftsSummary } from './infoView';
import type { StoredLifts } from '../lib/liftsStore';
import type { HistoryFile } from '../lib/history';
import { seasonTotal } from '../lib/season';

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

/**
 * Ligne « modèles » : neige fraîche prévue par AROME, ECMWF et ICON, et leur accord.
 * Affichée seulement si au moins un modèle prévoit de la neige (≥ 1 cm).
 */
function modelsLine(models: Record<string, number | null> | undefined): string {
  const consensus = snowConsensus(models);
  if (!consensus || consensus.max < 1) return '';
  const icon = consensus.agreement === 'agree' ? '✔' : '⚠';
  return `<li class="models-line ${consensus.agreement}">🧮 ${consensusValuesText(consensus)} · <strong>${icon} ${agreementText(consensus.agreement)}</strong></li>`;
}

/** Données Météo-France pour l'écran : bulletins par massif et recalages de la neige au sol. */
export interface AvalancheInfo {
  bulletins: Record<string, BraSummary | null>;
  corrections: Correction[];
}

function renderLevel(
  { level, day, score }: LevelDay,
  units: Units,
  corrected: Correction | undefined,
): string {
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
        <li>❄️ ${show(day.snowfall, 'cm', 1)} fraîche · ${show(day.snowDepth, 'cm')} au sol${
          corrected
            ? ' <abbr title="Recalée sur l’épaisseur mesurée par Météo-France">✓ MF</abbr>'
            : ''
        }</li>
        ${modelsLine(day.snowfallModels)}
        <li>💨 rafales ${showWind(day.gustMax, units)}</li>
        <li>🔆 ${formatDuration(day.sunshineHours)} de soleil</li>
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

/** Ligne « isotherme 0 °C et limite pluie-neige », avec alerte s'il risque de pleuvoir sur les pistes. */
function renderSnowLine(levels: LevelDay[]): string {
  const top = levels[levels.length - 1].day;
  const precipitation = Math.max(...levels.map((l) => l.day.precipitation ?? 0));
  const line = snowLine(
    top.freezingLevelMax,
    precipitation,
    levels.map((l) => l.level.elevation),
  );
  if (!line) return '';
  let rain = '';
  if (line.rainyElevations.length === levels.length) {
    rain = ' · <strong>pluie possible sur tout le domaine</strong>';
  } else if (line.rainyElevations.length > 0) {
    rain = ` · <strong>pluie possible en bas du domaine (${line.rainyElevations.join(', ')} m)</strong>`;
  } else if (line.wet) {
    rain = ' · précipitations en neige sur tout le domaine';
  }
  return `<p class="snow-line">🌨️ Isotherme 0 °C : ${line.freezingLevel}\u00a0m · limite pluie-neige ≈ ${line.limit}\u00a0m${rain}</p>`;
}

/**
 * Frise des prochaines heures (défilement horizontal) : heure, temps, température en haut
 * (en gras) et en bas du domaine, neige et rafales.
 */
function renderNextHours(now: StationNow | undefined, units: Units): string {
  if (!now) return '';
  const top = now.levels[now.levels.length - 1];
  const low = now.levels.length > 1 ? now.levels[0] : null;
  const items = top.next
    .map((hour, i) => {
      const weather = weatherInfo(hour.weatherCode ?? null);
      const lowTemp = low?.next[i] ? showTemperature(low.next[i].temperature, units) : '';
      const snow =
        (hour.snowfall ?? 0) >= 0.1
          ? `<span class="h-snow">❄️ ${show(hour.snowfall, 'cm', 1)}</span>`
          : '';
      return `
        <li class="hour">
          <span class="h-time">${i === 0 ? 'Maint.' : `${Number(hour.time.slice(11, 13))} h`}</span>
          <span class="h-icon" title="${weather.label}" aria-label="${weather.label}">${weather.icon}</span>
          <strong class="h-temp">${showTemperature(hour.temperature, units)}</strong>
          ${lowTemp ? `<span class="h-low">${lowTemp}</span>` : ''}
          ${snow}
          <span class="h-gust">💨 ${showWind(hour.gust, units)}</span>
        </li>`;
    })
    .join('');
  const legend = low
    ? `en gras : ${top.elevation} m · dessous : ${low.elevation} m`
    : `${top.elevation} m`;
  return `
    <section class="next-hours" aria-label="Prochaines heures">
      <p class="next-hours-title">Prochaines heures <span class="meta">(${legend})</span></p>
      <ol class="hours-strip">${items}</ol>
    </section>`;
}

/**
 * Soleil sur les pistes : lever et coucher, puis plage au soleil de chaque secteur (selon
 * l'orientation de ses pentes ; l'ombre des sommets voisins n'est pas comptée).
 */
function renderSun(station: Station, date: string): string {
  const { sunrise, sunset } = sunTimes(date, station.latitude, station.longitude);
  if (!sunrise || !sunset) return '';
  const head = `☀️ Soleil : lever ${parisTime(sunrise)} · coucher ${parisTime(sunset)}`;
  if (!station.sectors?.length) return `<p class="sun-line">${head}</p>`;
  const sectors = sectorsSun(date, station.latitude, station.longitude, station.sectors);
  const items = sectors
    .map((s) => {
      const when =
        s.from && s.to ? `${parisTime(s.from)} → ${parisTime(s.to)}` : 'à l’ombre toute la journée';
      return `<li><strong>${s.name}</strong> <span class="meta">(face ${compassName(s.aspect)})</span> : ${when}</li>`;
    })
    .join('');
  return `
    <details class="sun">
      <summary>${head}</summary>
      <p class="meta">Heures où le soleil éclaire les pentes de chaque secteur (sans compter l’ombre des sommets voisins).</p>
      <ul>${items}</ul>
    </details>`;
}

/** Cumul de neige de la saison (depuis le 1er novembre), et l'an dernier à la même date. */
function renderSeason(station: Station, today: string, history: HistoryFile[] | null): string {
  if (!history) return '';
  const parts = [...station.levels]
    .reverse()
    .map((level) => {
      const total = seasonTotal(history, station.id, level.id, today);
      if (total.current === null) return '';
      const previous =
        total.previous !== null
          ? ` <span class="meta">(an dernier : ${total.previous} cm)</span>`
          : '';
      return `${level.elevation} m : <strong>${total.current} cm</strong>${previous}`;
    })
    .filter(Boolean);
  if (parts.length === 0) return '';
  return `<p class="season-line">❄️ Cumul de la saison (depuis le 1er nov.) · ${parts.join(' · ')}</p>`;
}

/** Ligne « risque d'avalanche » d'une station (si son massif a un bulletin en cours). */
function renderAvalancheLine(massif: string | undefined, avalanche: AvalancheInfo): string {
  const bra = massif ? avalanche.bulletins[massif] : null;
  if (!bra?.available || bra.riskMax === null) return '';
  return `<p class="avalanche-line">⚠️ Avalanche ${riskBadge(bra.riskMax)} ${bra.riskText ?? ''}</p>`;
}

/**
 * Bandeau « Maintenant » : pour chaque station, temps qu'il fait, température de l'heure en cours
 * en haut puis en bas du domaine, et rafales. Lecture en un coup d'œil.
 */
function renderNow(now: StationNow[], units: Units): string {
  if (now.length === 0) return '';
  const hour = Number(now[0].levels[0].hour.time.slice(11, 13));
  const items = now
    .map(({ station, colorIndex, levels }) => {
      const top = levels[levels.length - 1].hour;
      const weather = weatherInfo(top.weatherCode ?? null);
      const temps = [...levels]
        .reverse()
        .map(
          (l) =>
            `<span class="now-temp">${showTemperature(l.hour.temperature, units)}<small> ${l.elevation} m</small></span>`,
        )
        .join('');
      const gusts = levels.map((l) => l.hour.gust).filter((g): g is number => g !== null);
      const wind = gusts.length
        ? `<span class="now-wind">💨 ${showWind(Math.max(...gusts), units)}</span>`
        : '';
      return `
        <div class="now-item station-${colorIndex + 1}">
          <p class="now-name">${stationMark(station)}${station.name}</p>
          <p class="now-values"><span class="now-icon" title="${weather.label}" aria-label="${weather.label}">${weather.icon}</span>${temps}${wind}</p>
        </div>`;
    })
    .join('');
  return `
    <section class="now-strip" aria-label="Météo maintenant">
      <p class="now-title">Maintenant · ${hour} h</p>
      <div class="now-items">${items}</div>
    </section>`;
}

export function renderToday(
  summaries: StationSummary[],
  today: string,
  units: Units,
  powder: { alerts: PowderAlert[]; thresholdCm: number } | null = null,
  avalanche: AvalancheInfo = { bulletins: {}, corrections: [] },
  now: StationNow[] = [],
  lifts: Record<string, StoredLifts | null> = {},
  history: HistoryFile[] | null = null,
): string {
  const best = bestOptionOn(summaries, today);
  const hero = best
    ? `
      <section class="hero">
        <div class="hero-top">
          <p class="hero-label">Meilleure option aujourd'hui</p>
          <button type="button" id="share" class="hero-share">${ICON_SHARE}<span>Partager</span></button>
        </div>
        <div class="hero-body">
          ${scoreBadge(best.stationDay.score, 'large')}
          <div>
            <p class="hero-title">${best.station.name}</p>
            <p>${scoreLabel(best.stationDay.score)} · le mieux : ${best.levelDay.level.label.toLowerCase()} (${best.levelDay.level.elevation} m) ${scoreBadge(best.levelDay.score.score)}</p>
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
            <h2>${stationMark(station)}${station.name}</h2>
            ${scoreBadge(stationDay.score, 'large')}
          </header>
          ${station.note ? `<p class="meta station-note">${station.note}</p>` : ''}
          ${liftsSummary(lifts[station.id]) ? `<p class="lifts-line">${liftsSummary(lifts[station.id])}</p>` : ''}
          ${renderAvalancheLine(station.avalancheMassif, avalanche)}
          ${renderWind(stationDay.levels, station.sectors, units)}
          ${renderSnowLine(stationDay.levels)}
          ${renderSeason(station, today, history)}
          ${renderSun(station, today)}
          ${renderNextHours(
            now.find((n) => n.station.id === station.id),
            units,
          )}
          <div class="card-links">
            ${station.pisteMap ? `<a class="plan-button" href="#plan/${station.id}">🗺️ Plan des pistes</a>` : ''}
            ${station.avalancheMassif ? `<a class="plan-button" href="#avalanche/${station.avalancheMassif}">⚠️ Bulletin avalanche</a>` : ''}
            ${station.webcams ? `<a class="plan-button" href="#webcams/${station.id}">📷 Webcams</a>` : ''}
            ${station.info ? `<a class="plan-button" href="#infos/${station.id}">🚡 Ouvertures et infos</a>` : ''}
          </div>
          ${stationDay.levels
            .map((l) =>
              renderLevel(
                l,
                units,
                avalanche.corrections.find(
                  (c) => c.stationId === station.id && c.levelId === l.level.id,
                ),
              ),
            )
            .join('')}
          ${
            avalanche.corrections.some((c) => c.stationId === station.id)
              ? `<p class="meta">✓ MF : neige au sol recalée sur l’épaisseur mesurée par Météo-France (bulletin du ${
                  avalanche.corrections.find((c) => c.stationId === station.id)!.writtenOn
                }).</p>`
              : ''
          }
        </article>`;
    })
    .join('');

  return `
    <h2 class="view-title">${formatLongDay(today)}</h2>
    ${renderNow(now, units)}
    ${powder ? renderPowderBanner(powder.alerts, powder.thresholdCm) : ''}
    ${hero}
    <div class="cards">${cards}</div>`;
}
