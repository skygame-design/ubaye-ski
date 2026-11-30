// Alertes poudreuse : repérer les chutes de neige annoncées et planifier les notifications.
// Fonctions pures (sans appel au système), testées dans alerts.test.ts.
import type { StationSummary } from './summary';

/** Un endroit où la chute annoncée atteint le seuil. */
export interface PowderSpot {
  stationName: string;
  levelLabel: string;
  snowfall: number;
}

/** Une journée avec de la poudreuse annoncée, endroits triés du plus enneigé au moins enneigé. */
export interface PowderAlert {
  date: string;
  spots: PowderSpot[];
}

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

/** Heure de la notification : la veille du jour de poudreuse. */
export const NOTIFY_HOUR = 18;

/** Journées (à venir) où au moins un endroit reçoit `thresholdCm` de neige fraîche ou plus. */
export function findPowderAlerts(summaries: StationSummary[], thresholdCm: number): PowderAlert[] {
  const byDate = new Map<string, PowderSpot[]>();
  for (const { station, days } of summaries) {
    for (const day of days) {
      for (const { level, day: forecast } of day.levels) {
        if (forecast.snowfall === null || forecast.snowfall < thresholdCm) continue;
        const spots = byDate.get(day.date) ?? [];
        spots.push({
          stationName: station.name,
          levelLabel: level.label,
          snowfall: forecast.snowfall,
        });
        byDate.set(day.date, spots);
      }
    }
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, spots]) => ({ date, spots: spots.sort((a, b) => b.snowfall - a.snowfall) }));
}

/** Identifiant de notification stable pour une date (20270306 pour le 6 mars 2027). */
export function notificationId(date: string): number {
  return Number(date.replaceAll('-', ''));
}

/** « samedi 6 mars » */
function longDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** Texte d'un endroit : « Pra Loup (Haut du domaine) : 32 cm ». */
export function spotText(spot: PowderSpot): string {
  return `${spot.stationName} (${spot.levelLabel}) : ${Math.round(spot.snowfall * 10) / 10} cm`;
}

export function notificationText(alert: PowderAlert): { title: string; body: string } {
  return {
    title: `❄️ Poudreuse annoncée ${longDay(alert.date)}`,
    body: alert.spots.slice(0, 3).map(spotText).join(' · '),
  };
}

/** Heure prévue : la veille à 18 h (heure de l'appareil). */
function targetTime(date: string): Date {
  const eve = new Date(`${date}T${String(NOTIFY_HOUR).padStart(2, '0')}:00:00`);
  eve.setDate(eve.getDate() - 1);
  return eve;
}

/**
 * Calcule les notifications à (re)programmer et à annuler.
 * - Une notification par jour de poudreuse, la veille à 18 h (ou dans quelques secondes si
 *   cette heure est déjà passée).
 * - Une notification déjà partie (heure passée) n'est jamais renvoyée.
 * - Une notification encore à venir dont l'alerte a disparu (prévision changée) est annulée.
 */
export function planNotifications(
  alerts: PowderAlert[],
  planned: PlannedMap,
  now: Date,
): { toSchedule: PlannedNotification[]; toCancel: number[]; planned: PlannedMap } {
  const next: PlannedMap = {};
  const toSchedule: PlannedNotification[] = [];
  const toCancel: number[] = [];
  const soon = new Date(now.getTime() + 5000);
  const alertDates = new Set(alerts.map((a) => a.date));

  // On garde la trace des notifications déjà parties (une semaine), pour ne pas les renvoyer.
  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  for (const [date, at] of Object.entries(planned)) {
    const time = new Date(at);
    if (time <= now) {
      if (time > weekAgo) next[date] = at;
    } else if (!alertDates.has(date)) {
      toCancel.push(notificationId(date));
    }
  }

  for (const alert of alerts) {
    const previous = planned[alert.date];
    if (previous && new Date(previous) <= now) continue; // déjà envoyée
    const target = targetTime(alert.date);
    const at = target > soon ? target : soon;
    toSchedule.push({
      id: notificationId(alert.date),
      date: alert.date,
      at,
      ...notificationText(alert),
    });
    next[alert.date] = at.toISOString();
  }
  return { toSchedule, toCancel, planned: next };
}
