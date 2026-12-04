// Écran « Aujourd'hui » : score de chaque station, résumé météo, meilleure option du jour.
// Chaque carte montre d'abord l'essentiel (score, haut et bas du domaine côte à côte, prochaines
// heures) ; le détail (météo heure par heure, vent, neige, soleil) se déplie d'un toucher.
import { spotText, type PowderAlert } from '../lib/alerts';
import type { BraSummary } from '../lib/bra';
import { agreementText, consensusValuesText, snowConsensus } from '../lib/consensus';
import type { Correction } from '../lib/snowCorrection';
import type { StationNow } from '../lib/now';
import { snowLine } from '../lib/snowLine';
import { parisTime, sectorsSun, sunTimes } from '../lib/sun';
import { riskBadge } from './avalancheView';
import { bestOptionOn, type LevelDay, type StationSummary } from '../lib/summary';
import type { HourForecast, Sector, Station } from '../lib/types';
import { compassName, windAdvice } from '../lib/wind';
import {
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

/** Données Météo-France pour l'écran : bulletins par massif et recalages de la neige au sol. */
export interface AvalancheInfo {
  bulletins: Record<string, BraSummary | null>;
  corrections: Correction[];
}

/** Les niveaux du haut vers le bas du domaine (même ordre que le bandeau « Maintenant »). */
function topFirst(levels: LevelDay[]): LevelDay[] {
  return [...levels].reverse();
}

/** « Haut du domaine » → « Haut » : la colonne est étroite sur téléphone. */
function shortLabel(label: string): string {
  return label.replace(/ du domaine$/, '');
}

/**
 * Une colonne « Haut » ou « Bas » : score, temps, températures, neige, rafales. (Le soleil est
 * détaillé par secteur dans la ligne « Soleil ».)
 */
function renderLevel(
  { level, day, score }: LevelDay,
  units: Units,
  corrected: Correction | undefined,
): string {
  const weather = weatherInfo(day.weatherCode);
  const mf = corrected
    ? ' <abbr title="Recalée sur l’épaisseur mesurée par Météo-France">✓ MF</abbr>'
    : '';
  return `
    <div class="level">
      <div class="level-head">
        <span class="level-name" title="${level.label}">${shortLabel(level.label)}<small>${level.elevation} m</small></span>
        ${scoreBadge(score.score)}
      </div>
      <ul class="facts">
        <li><span aria-hidden="true">${weather.icon}</span> ${weather.label}</li>
        <li>🌡️ ${showTemperature(day.tempMin, units)} / ${showTemperature(day.tempMax, units)}</li>
        ${
          day.feelsLikeMin !== null && day.feelsLikeMin !== undefined
            ? `<li title="Température ressentie la plus froide entre 9 h et 17 h, vent compris">🥶 ressenti ${showTemperature(day.feelsLikeMin, units)}</li>`
            : ''
        }
        <li>❄️ <strong>${show(day.snowfall, 'cm', 1)}</strong> fraîche</li>
        <li>🏔️ ${show(day.snowDepth, 'cm')} au sol${mf}</li>
        <li>💨 rafales ${showWind(day.gustMax, units)}</li>
      </ul>
    </div>`;
}

/**
 * Bandeaux des alertes : jours de poudreuse (chute qui atteint le seuil choisi), puis journées
 * de grand beau qui suivent une chute de neige.
 */
function renderPowderBanner(alerts: PowderAlert[], thresholdCm: number): string {
  const section = (list: PowderAlert[], title: string, kind: string) => {
    if (list.length === 0) return '';
    const items = list
      .map(
        (alert) =>
          `<li><strong>${formatLongDay(alert.date)}</strong> : ${alert.spots.slice(0, 3).map(spotText).join(' · ')}</li>`,
      )
      .join('');
    return `
      <section class="powder-banner ${kind}" role="status">
        <p class="powder-title">${title}</p>
        <ul>${items}</ul>
      </section>`;
  };
  return (
    section(
      alerts.filter((a) => a.kind !== 'bluebird'),
      `❄️ Poudreuse annoncée (${thresholdCm} cm ou plus)`,
      'powder',
    ) +
    section(
      alerts.filter((a) => a.kind === 'bluebird'),
      '☀️ Grand beau après la neige',
      'bluebird',
    )
  );
}

/**
 * Section repliable « Vent » : d'où il vient et les rafales (visibles), puis versant abrité,
 * secteurs et altitude à privilégier (dépliés).
 */
function renderWind(levels: LevelDay[], sectors: Sector[] | undefined, units: Units): string {
  const advice = windAdvice(levels, sectors);
  if (advice.gustMax === null && advice.windFrom === null) return '';
  const from = advice.windFrom ? `Vent de ${advice.windFrom}` : 'Vent';
  const lowHint = advice.preferLowLevel ? ' · <strong>préférez le bas</strong>' : '';
  const lines: string[] = [];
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
  if (lines.length === 0) {
    return `<p class="fold-line">🧭 ${from} · rafales ${showWind(advice.gustMax, units)}</p>`;
  }
  return `
    <details class="fold">
      <summary>🧭 ${from} · rafales ${showWind(advice.gustMax, units)}${lowHint}</summary>
      <div class="fold-body">${lines.map((l) => `<p>${l}</p>`).join('')}</div>
    </details>`;
}

/** Cumul de neige de la saison (depuis le 1er novembre), et l'an dernier à la même date. */
function seasonText(station: Station, today: string, history: HistoryFile[] | null): string {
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
  return `<p>📈 Cumul de la saison (depuis le 1er nov.) · ${parts.join(' · ')}</p>`;
}

/**
 * Section repliable « Neige » : limite pluie-neige (et alerte pluie) visible ; isotherme,
 * cumul de la saison, avis des modèles et recalage Météo-France dépliés.
 */
function renderSnow(
  station: Station,
  levels: LevelDay[],
  today: string,
  history: HistoryFile[] | null,
  corrections: Correction[],
): string {
  const body: string[] = [];
  let summary = '❄️ Neige';

  const top = levels[levels.length - 1].day;
  const precipitation = Math.max(...levels.map((l) => l.day.precipitation ?? 0));
  const line = snowLine(
    top.freezingLevelMax,
    precipitation,
    levels.map((l) => l.level.elevation),
  );
  if (line) {
    summary += ` · limite pluie-neige ≈ ${line.limit}\u00a0m`;
    if (line.rainyElevations.length === levels.length) {
      summary += ' · <strong>⚠ pluie possible partout</strong>';
    } else if (line.rainyElevations.length > 0) {
      summary += ' · <strong>⚠ pluie possible en bas</strong>';
    }
    let rain = '';
    if (line.rainyElevations.length > 0) {
      rain = ` Pluie possible à ${line.rainyElevations.join(', ')}\u00a0m.`;
    } else if (line.wet) {
      rain = ' Précipitations en neige sur tout le domaine.';
    }
    body.push(
      `<p>🌨️ Isotherme 0 °C : ${line.freezingLevel}\u00a0m · limite pluie-neige ≈ ${line.limit}\u00a0m.${rain}</p>`,
    );
  }

  // Avis des modèles AROME / ECMWF / ICON, s'il est annoncé de la neige.
  let uncertain = false;
  for (const { level, day } of topFirst(levels)) {
    const consensus = snowConsensus(day.snowfallModels);
    if (!consensus || consensus.max < 1) continue;
    if (consensus.agreement === 'uncertain') uncertain = true;
    const icon = consensus.agreement === 'agree' ? '✔' : '⚠';
    body.push(
      `<p class="models-line ${consensus.agreement}">🧮 ${level.elevation} m : ${consensusValuesText(consensus)} · <strong>${icon} ${agreementText(consensus.agreement)}</strong></p>`,
    );
  }
  if (uncertain) summary += ' · ⚠ prévision incertaine';

  const season = seasonText(station, today, history);
  if (season) body.push(season);

  const correction = corrections.find((c) => c.stationId === station.id);
  if (correction) {
    body.push(
      `<p class="meta">✓ MF : neige au sol recalée sur l’épaisseur mesurée par Météo-France (bulletin du ${correction.writtenOn}).</p>`,
    );
  }

  if (body.length === 0) return '';
  return `
    <details class="fold">
      <summary>${summary}</summary>
      <div class="fold-body">${body.join('')}</div>
    </details>`;
}

/** Écart à partir duquel le ressenti est signalé dans la frise et le bandeau « Maintenant » (°C). */
const FEELS_LIKE_GAP = 3;

/** Vrai si le vent rend l'heure nettement plus froide que la température affichée. */
function chilly(hour: HourForecast): boolean {
  return (
    hour.temperature !== null &&
    hour.feelsLike !== null &&
    hour.feelsLike !== undefined &&
    hour.feelsLike <= hour.temperature - FEELS_LIKE_GAP
  );
}

/**
 * Section repliable « Météo heure par heure » : frise des prochaines heures (défilement
 * horizontal) avec heure, temps, température en haut (en gras) et en bas du domaine, neige et
 * rafales (et le ressenti quand le vent refroidit nettement). Le résumé visible annonce la
 * neige attendue d'ici 24 h.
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
          ${chilly(hour) ? `<span class="h-feel" title="Température ressentie, vent compris">ress. ${showTemperature(hour.feelsLike!, units)}</span>` : ''}
          ${snow}
          <span class="h-gust">💨 ${showWind(hour.gust, units)}</span>
        </li>`;
    })
    .join('');
  const legend = low
    ? `En gras : ${top.elevation} m · dessous : ${low.elevation} m · « ress. » : ressenti à ${top.elevation} m, vent compris`
    : `Altitude : ${top.elevation} m · « ress. » : ressenti, vent compris`;
  const snowTotal = top.next.reduce((sum, hour) => sum + (hour.snowfall ?? 0), 0);
  const snowHint =
    snowTotal >= 0.5
      ? ` · ❄️ <strong>${show(snowTotal, 'cm', 1)}</strong> d’ici ${top.next.length} h`
      : '';
  return `
    <details class="fold">
      <summary>🌤️ Météo heure par heure${snowHint}</summary>
      <div class="fold-body">
        <p class="meta">${legend}</p>
        <ol class="hours-strip">${items}</ol>
      </div>
    </details>`;
}

/**
 * Soleil sur les pistes : lever et coucher (visibles), puis plage au soleil de chaque secteur
 * (dépliée ; selon l'orientation de ses pentes, sans l'ombre des sommets voisins).
 */
function renderSun(station: Station, date: string): string {
  const { sunrise, sunset } = sunTimes(date, station.latitude, station.longitude);
  if (!sunrise || !sunset) return '';
  const head = `☀️ Soleil ${parisTime(sunrise)} → ${parisTime(sunset)}`;
  if (!station.sectors?.length) return `<p class="fold-line">${head}</p>`;
  const sectors = sectorsSun(date, station.latitude, station.longitude, station.sectors);
  const items = sectors
    .map((s) => {
      const when =
        s.from && s.to ? `${parisTime(s.from)} → ${parisTime(s.to)}` : 'à l’ombre toute la journée';
      return `<li><strong>${s.name}</strong> <span class="meta">(face ${compassName(s.aspect)})</span> : ${when}</li>`;
    })
    .join('');
  return `
    <details class="fold">
      <summary>${head} · par secteur</summary>
      <div class="fold-body">
        <p class="meta">Heures où le soleil éclaire les pentes de chaque secteur (sans compter l’ombre des sommets voisins).</p>
        <ul class="sun-sectors">${items}</ul>
      </div>
    </details>`;
}

/** Pastilles d'état sous le nom : remontées ouvertes et risque d'avalanche. */
function renderStatus(
  station: Station,
  lifts: StoredLifts | null | undefined,
  avalanche: AvalancheInfo,
): string {
  const chips: string[] = [];
  const liftsText = liftsSummary(lifts);
  if (liftsText) chips.push(`<span class="chip">${liftsText}</span>`);
  const bra = station.avalancheMassif ? avalanche.bulletins[station.avalancheMassif] : null;
  if (bra?.available && bra.riskMax !== null) {
    chips.push(`<span class="chip">⚠️ Avalanche ${riskBadge(bra.riskMax)}</span>`);
  }
  return chips.length ? `<div class="chips">${chips.join('')}</div>` : '';
}

/** Raccourcis de la station : une rangée de tuiles (icône + mot court). */
function renderLinks(station: Station): string {
  const links: [string, string, string][] = [];
  if (station.pisteMap) links.push([`#plan/${station.id}`, '🗺️', 'Plan']);
  if (station.avalancheMassif) {
    links.push([`#avalanche/${station.avalancheMassif}`, '⚠️', 'Avalanche']);
  }
  if (station.webcams) links.push([`#webcams/${station.id}`, '📷', 'Webcams']);
  if (station.info) links.push([`#infos/${station.id}`, '🚡', 'Ouvertures']);
  if (links.length === 0) return '';
  return `
    <nav class="card-links" aria-label="Plus d’infos sur ${station.name}">
      ${links
        .map(
          ([href, icon, label]) =>
            `<a class="link-tile" href="${href}"><span aria-hidden="true">${icon}</span>${label}</a>`,
        )
        .join('')}
    </nav>`;
}

/**
 * Bandeau « Maintenant » : un tableau compact, une ligne par station (temps qu'il fait,
 * température de l'heure en cours en haut et en bas du domaine, rafales).
 */
function renderNow(now: StationNow[], units: Units): string {
  if (now.length === 0) return '';
  const hour = Number(now[0].levels[0].hour.time.slice(11, 13));
  const rows = now
    .map(({ station, colorIndex, levels }) => {
      const top = levels[levels.length - 1];
      const low = levels.length > 1 ? levels[0] : null;
      const weather = weatherInfo(top.hour.weatherCode ?? null);
      const gusts = levels.map((l) => l.hour.gust).filter((g): g is number => g !== null);
      return `
        <tr class="station-${colorIndex + 1}">
          <th scope="row"><span class="now-station">${stationMark(station)}<span class="now-name">${station.name}</span></span></th>
          <td class="now-icon" title="${weather.label}"><span role="img" aria-label="${weather.label}">${weather.icon}</span></td>
          <td class="now-temp" title="${top.elevation} m">${showTemperature(top.hour.temperature, units)}${
            chilly(top.hour)
              ? `<small class="now-feel" title="Température ressentie, vent compris">ress. ${showTemperature(top.hour.feelsLike!, units)}</small>`
              : ''
          }</td>
          <td class="now-low" title="${low ? `${low.elevation} m` : ''}">${low ? showTemperature(low.hour.temperature, units) : ''}</td>
          <td class="now-wind">${gusts.length ? `💨 ${showWind(Math.max(...gusts), units)}` : ''}</td>
        </tr>`;
    })
    .join('');
  return `
    <section class="now-strip" aria-label="Météo maintenant">
      <table class="now-table">
        <caption class="now-title">Maintenant · ${hour} h</caption>
        <thead>
          <tr>
            <td></td><td></td>
            <th scope="col">Haut</th>
            <th scope="col">Bas</th>
            <th scope="col">Rafales</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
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
      const levels = stationDay.levels;
      return `
        <article class="card station-${colorIndex + 1}">
          <header class="card-head">
            <div class="card-title">
              <h2>${stationMark(station)}${station.name}</h2>
              <p class="card-subtitle">${scoreLabel(stationDay.score)}</p>
            </div>
            ${scoreBadge(stationDay.score, 'large')}
          </header>
          ${station.note ? `<p class="meta station-note">${station.note}</p>` : ''}
          ${renderStatus(station, lifts[station.id], avalanche)}
          <div class="levels">
            ${topFirst(levels)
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
          </div>
          <div class="folds">
            ${renderNextHours(
              now.find((n) => n.station.id === station.id),
              units,
            )}
            ${renderWind(levels, station.sectors, units)}
            ${renderSnow(station, levels, today, history, avalanche.corrections)}
            ${renderSun(station, today)}
          </div>
          ${renderLinks(station)}
        </article>`;
    })
    .join('');

  return `
    <h2 class="view-title">${formatLongDay(today)}</h2>
    ${powder ? renderPowderBanner(powder.alerts, powder.thresholdCm) : ''}
    ${hero}
    ${renderNow(now, units)}
    <div class="cards">${cards}</div>`;
}
