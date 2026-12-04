// Cumul de neige de la saison (depuis le 1er novembre), comparé à la saison précédente à la même
// date. Calculé avec l'historique enregistré chaque nuit. Fonctions pures, testées.
import { historyDays, type HistoryFile } from './history';

/** La saison commence le 1er novembre. */
const SEASON_START_MONTH = 11;
/** Part minimale de jours connus pour donner un cumul (sinon il serait trompeur). */
const MIN_COVERAGE = 0.9;

function shiftYear(isoDate: string, years: number): string {
  return `${Number(isoDate.slice(0, 4)) + years}${isoDate.slice(4)}`;
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Début de la saison en cours (1er novembre de cette année ou de la précédente). */
export function seasonStart(today: string): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return `${month >= SEASON_START_MONTH ? year : year - 1}-11-01`;
}

/** Années d'historique utiles (saison en cours et saison précédente). */
export function seasonYears(today: string): number[] {
  const first = Number(seasonStart(today).slice(0, 4)) - 1;
  const last = Number(today.slice(0, 4));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export interface SeasonTotal {
  /** Cumul de neige fraîche (cm) du 1er novembre à hier ; null si l'historique est incomplet. */
  current: number | null;
  /** Même période de la saison précédente. */
  previous: number | null;
}

/** Somme de la neige fraîche entre deux dates incluses ; null si trop de jours manquent. */
function snowBetween(
  files: HistoryFile[],
  stationId: string,
  levelId: string,
  from: string,
  to: string,
): number | null {
  if (to < from) return 0;
  const days = historyDays(files, stationId, levelId).filter((d) => d.date >= from && d.date <= to);
  const expected =
    (new Date(`${to}T12:00:00Z`).getTime() - new Date(`${from}T12:00:00Z`).getTime()) / 864e5 + 1;
  const known = days.filter((d) => d.snowfall !== null);
  if (known.length < expected * MIN_COVERAGE) return null;
  return Math.round(known.reduce((sum, d) => sum + (d.snowfall ?? 0), 0));
}

export function seasonTotal(
  files: HistoryFile[],
  stationId: string,
  levelId: string,
  today: string,
): SeasonTotal {
  const start = seasonStart(today);
  const yesterday = addDays(today, -1);
  return {
    current: snowBetween(files, stationId, levelId, start, yesterday),
    previous: snowBetween(
      files,
      stationId,
      levelId,
      shiftYear(start, -1),
      shiftYear(yesterday, -1),
    ),
  };
}
