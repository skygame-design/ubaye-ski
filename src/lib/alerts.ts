// Alertes poudreuse : repérer les chutes de neige annoncées, puis les journées de « grand beau »
// qui suivent une chute de neige, et planifier les notifications.
// Fonctions pures (sans appel au système), testées dans alerts.test.ts.
import { agreementText, snowConsensus, type Agreement } from './consensus';
import type { StationSummary } from './summary';

/** Un endroit où la chute annoncée atteint le seuil. */
export interface PowderSpot {
  stationName: string;
  levelLabel: string;
  snowfall: number;
  /** Accord des modèles AROME / ECMWF / ICON (null si inconnu, par exemple hors connexion). */
  agreement: Agreement | null;
  /** Grand beau : durée d'ensoleillement du jour (heures). */
  sunshineHours?: number | null;
}

/** Une journée avec de la poudreuse annoncée, endroits triés du plus enneigé au moins enneigé. */
export interface PowderAlert {
  date: string;
  spots: PowderSpot[];
  /**
   * « powder » (par défaut) : chute de neige annoncée ce jour-là. « bluebird » : grand beau le
   * lendemain d'une chute (`snowfall` est alors la neige tombée la veille).
   */
  kind?: 'powder' | 'bluebird';
}

/** Critères d'une journée « grand beau après la neige ». */
export const BLUEBIRD = {
  /** Ensoleillement minimal du jour (heures). */
  minSunHours: 6,
  /** Neige fraîche maximale du jour (cm) : il ne neige plus. */
  maxSnowfallCm: 1,
  /** Rafales maximales (km/h) : au-delà, les remontées risquent de fermer. */
  maxGustKmh: 50,
};

/** Une notification à programmer. */
export interface PlannedNotification {
  id: number;
  date: string;
  at: Date;
  title: string;
  body: string;
}

/** Date (AAAA-MM-JJ) → heure de notification déjà programmée (ISO 8601). */
export type PlannedMap = Record<string, string>;

/** Moment de la notification : `daysBefore` jours avant le jour de poudreuse, à `hour` heures. */
export interface NotifyTiming {
  daysBefore: number;
  hour: number;
}

/** Par défaut : la veille à 18 h. */
export const DEFAULT_TIMING: NotifyTiming = { daysBefore: 1, hour: 18 };

/**
 * Jours où la neige fraîche prévue atteint le seuil. Avec `requireAgreement`, les endroits où
 * les modèles divergent (prévision incertaine) sont ignorés.
 */
export function findPowderAlerts(
  summaries: StationSummary[],
  thresholdCm: number,
  requireAgreement = false,
): PowderAlert[] {
  const byDate = new Map<string, PowderSpot[]>();
  for (const { station, days } of summaries) {
    for (const day of days) {
      for (const { level, day: forecast } of day.levels) {
        if (forecast.snowfall === null || forecast.snowfall < thresholdCm) continue;
        const agreement = snowConsensus(forecast.snowfallModels)?.agreement ?? null;
        if (requireAgreement && agreement === 'uncertain') continue;
        const spots = byDate.get(day.date) ?? [];
        spots.push({
          stationName: station.name,
          levelLabel: level.label,
          snowfall: forecast.snowfall,
          agreement,
        });
        byDate.set(day.date, spots);
      }
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, spots]) => ({
      date,
      kind: 'powder' as const,
      spots: spots.sort((a, b) => b.snowfall - a.snowfall),
    }));
}

/**
 * Journées de « grand beau après la neige » : la veille, au moins `thresholdCm` de neige
 * fraîche ; le jour même, du soleil (6 h ou plus), plus de neige et peu de vent.
 * Avec `requireAgreement`, une chute de la veille jugée incertaine par les modèles est ignorée.
 */
export function findBluebirdAlerts(
  summaries: StationSummary[],
  thresholdCm: number,
  requireAgreement = false,
): PowderAlert[] {
  const byDate = new Map<string, PowderSpot[]>();
  for (const { station, days } of summaries) {
    for (const day of days) {
      for (const { level, day: forecast, previousDay } of day.levels) {
        const fallen = previousDay?.snowfall ?? null;
        if (fallen === null || fallen < thresholdCm) continue;
        if ((forecast.sunshineHours ?? 0) < BLUEBIRD.minSunHours) continue;
        if ((forecast.snowfall ?? 0) > BLUEBIRD.maxSnowfallCm) continue;
        if ((forecast.gustMax ?? 0) > BLUEBIRD.maxGustKmh) continue;
        const agreement = snowConsensus(previousDay?.snowfallModels)?.agreement ?? null;
        if (requireAgreement && agreement === 'uncertain') continue;
        const spots = byDate.get(day.date) ?? [];
        spots.push({
          stationName: station.name,
          levelLabel: level.label,
          snowfall: fallen,
          agreement,
          sunshineHours: forecast.sunshineHours,
        });
        byDate.set(day.date, spots);
      }
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, spots]) => ({
      date,
      kind: 'bluebird' as const,
      spots: spots.sort((a, b) => b.snowfall - a.snowfall),
    }));
}

/** Clé d'une alerte dans la liste des notifications programmées : « 2027-03-06 » ou « bluebird:2027-03-06 ». */
export function alertKey(alert: PowderAlert): string {
  return alert.kind === 'bluebird' ? `bluebird:${alert.date}` : alert.date;
}

/**
 * Identifiant de notification stable pour une clé d'alerte : 20270306 pour la poudreuse du
 * 6 mars 2027, 1020270306 pour le grand beau du même jour.
 */
export function notificationId(key: string): number {
  const bluebird = key.startsWith('bluebird:');
  const date = bluebird ? key.slice('bluebird:'.length) : key;
  return Number(date.replaceAll('-', '')) + (bluebird ? 1_000_000_000 : 0);
}

/** « samedi 6 mars » */
function longDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/**
 * Texte d'un endroit : « Pra Loup (Haut du domaine) : 32 cm » ; pour le grand beau,
 * « Pra Loup (Haut du domaine) : 32 cm la veille, 7 h de soleil ».
 */
export function spotText(spot: PowderSpot): string {
  if (spot.sunshineHours !== undefined) {
    const sun =
      spot.sunshineHours === null ? '' : `, ${Math.round(spot.sunshineHours)} h de soleil`;
    return `${spot.stationName} (${spot.levelLabel}) : ${Math.round(spot.snowfall * 10) / 10} cm la veille${sun}`;
  }
  const confidence = spot.agreement ? ` (${agreementText(spot.agreement)})` : '';
  return `${spot.stationName} (${spot.levelLabel}) : ${Math.round(spot.snowfall * 10) / 10} cm${confidence}`;
}

export function notificationText(alert: PowderAlert): { title: string; body: string } {
  return {
    title:
      alert.kind === 'bluebird'
        ? `☀️ Grand beau après la neige ${longDay(alert.date)}`
        : `❄️ Poudreuse annoncée ${longDay(alert.date)}`,
    body: alert.spots.slice(0, 3).map(spotText).join(' · '),
  };
}

/** Heure prévue (heure de l'appareil) : `daysBefore` jours avant, à `hour` heures. */
export function targetTime(date: string, timing: NotifyTiming): Date {
  const at = new Date(`${date}T${String(timing.hour).padStart(2, '0')}:00:00`);
  at.setDate(at.getDate() - timing.daysBefore);
  return at;
}

/** Texte du moment choisi : « la veille à 18 h », « 2 jours avant à 7 h »… */
export function timingText(timing: NotifyTiming): string {
  const when =
    timing.daysBefore === 0
      ? 'le jour même'
      : timing.daysBefore === 1
        ? 'la veille'
        : `${timing.daysBefore} jours avant`;
  return `${when} à ${timing.hour} h`;
}

/**
 * Calcule les notifications à (re)programmer et à annuler.
 * - Une notification par alerte (jour de poudreuse ou de grand beau), au moment choisi (par défaut la veille à 18 h),
 *   ou dans quelques secondes si ce moment est déjà passé.
 * - Une notification déjà partie (heure passée) n'est jamais renvoyée.
 * - Une notification encore à venir dont l'alerte a disparu (prévision changée) est annulée.
 */
export function planNotifications(
  alerts: PowderAlert[],
  planned: PlannedMap,
  now: Date,
  timing: NotifyTiming = DEFAULT_TIMING,
): { toSchedule: PlannedNotification[]; toCancel: number[]; planned: PlannedMap } {
  const next: PlannedMap = {};
  const toSchedule: PlannedNotification[] = [];
  const toCancel: number[] = [];
  const soon = new Date(now.getTime() + 5000);
  const alertKeys = new Set(alerts.map(alertKey));

  // On garde la trace des notifications déjà parties (une semaine), pour ne pas les renvoyer.
  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  for (const [key, at] of Object.entries(planned)) {
    const time = new Date(at);
    if (time <= now) {
      if (time > weekAgo) next[key] = at;
    } else if (!alertKeys.has(key)) {
      toCancel.push(notificationId(key));
    }
  }

  for (const alert of alerts) {
    const key = alertKey(alert);
    const previous = planned[key];
    if (previous && new Date(previous) <= now) continue; // déjà envoyée
    const target = targetTime(alert.date, timing);
    const at = target > soon ? target : soon;
    toSchedule.push({
      id: notificationId(key),
      date: alert.date,
      at,
      ...notificationText(alert),
    });
    next[key] = at.toISOString();
  }
  return { toSchedule, toCancel, planned: next };
}
