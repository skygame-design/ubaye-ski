// Chargement des bulletins d'ouverture Lumiplan, avec copie locale (hors-ligne).
// Le site Lumiplan n'autorise pas la lecture depuis une autre page web (règle CORS des
// navigateurs) : seul l'APK peut le lire, par une requête native (CapacitorHttp).
import type { KeyValueStorage } from './cache';
import { LUMIPLAN_URL, parseLumiplan, type LiftReport } from './lifts';

/** Âge maximal de la copie locale avant de relire le bulletin (mis à jour dans la journée). */
const MAX_AGE_MS = 10 * 60 * 1000;

const storageKey = (id: string) => `ubaye-ski:lifts:${id}`;

export interface StoredLifts {
  /** Date de lecture du bulletin (ISO). */
  fetchedAt: string;
  report: LiftReport;
}

/** Lit une page et renvoie son texte (fourni par l'appli : requête native dans l'APK). */
export type FetchText = (url: string) => Promise<string>;

/** Bulletin d'ouverture d'une station ; null si inaccessible et jamais lu. */
export async function loadLifts(
  lumiplanId: string,
  fetchText: FetchText,
  storage: KeyValueStorage = localStorage,
  now: Date = new Date(),
): Promise<StoredLifts | null> {
  let stored: StoredLifts | null;
  try {
    stored = JSON.parse(storage.getItem(storageKey(lumiplanId)) ?? 'null');
  } catch {
    stored = null;
  }
  if (stored && now.getTime() - new Date(stored.fetchedAt).getTime() < MAX_AGE_MS) return stored;
  try {
    const report = parseLumiplan(await fetchText(`${LUMIPLAN_URL}${lumiplanId}`));
    const fresh = { fetchedAt: now.toISOString(), report };
    try {
      storage.setItem(storageKey(lumiplanId), JSON.stringify(fresh));
    } catch {
      // Stockage plein : le bulletin sera simplement relu.
    }
    return fresh;
  } catch {
    // Hors-ligne : dernière copie connue, même ancienne.
    return stored;
  }
}
