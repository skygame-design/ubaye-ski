// Notifications Android des alertes poudreuse (APK uniquement, via Capacitor).
// Le calcul de ce qu'il faut programmer est fait par planNotifications (alerts.ts, testé) ;
// ce module se contente de le transmettre au système.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  DEFAULT_TIMING,
  planNotifications,
  type NotifyTiming,
  type PlannedMap,
  type PowderAlert,
} from './alerts';
import type { KeyValueStorage } from './cache';

const PLANNED_KEY = 'ubaye-ski:alerts:planned';
const CHANNEL_ID = 'powder';

/** Les notifications ne sont disponibles que dans l'APK. */
export function notificationsSupported(): boolean {
  return Capacitor.isNativePlatform();
}

/** Demande l'autorisation d'afficher des notifications. Renvoie vrai si elle est accordée. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!notificationsSupported()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') return true;
    const answer = await LocalNotifications.requestPermissions();
    return answer.display === 'granted';
  } catch {
    return false;
  }
}

function readPlanned(storage: KeyValueStorage): PlannedMap {
  try {
    return JSON.parse(storage.getItem(PLANNED_KEY) ?? '{}') as PlannedMap;
  } catch {
    return {};
  }
}

/**
 * Met les notifications programmées en accord avec les alertes du moment.
 * Alertes désactivées : toutes les notifications encore à venir sont annulées.
 */
export async function syncPowderNotifications(
  alerts: PowderAlert[],
  enabled: boolean,
  timing: NotifyTiming = DEFAULT_TIMING,
  storage: KeyValueStorage = localStorage,
): Promise<void> {
  if (!notificationsSupported()) return;
  try {
    const plan = planNotifications(enabled ? alerts : [], readPlanned(storage), new Date(), timing);
    if (plan.toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: plan.toCancel.map((id) => ({ id })) });
    }
    if (plan.toSchedule.length > 0) {
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Alertes poudreuse',
        description: 'Chutes de neige annoncées et grand beau après la neige',
        importance: 4,
      });
      // Une notification reprogrammée remplace la précédente (même identifiant).
      await LocalNotifications.cancel({
        notifications: plan.toSchedule.map((n) => ({ id: n.id })),
      });
      await LocalNotifications.schedule({
        notifications: plan.toSchedule.map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          channelId: CHANNEL_ID,
          schedule: { at: n.at, allowWhileIdle: true },
        })),
      });
    }
    storage.setItem(PLANNED_KEY, JSON.stringify(plan.planned));
  } catch {
    // Une erreur de notification ne doit pas empêcher l'appli de fonctionner.
  }
}
