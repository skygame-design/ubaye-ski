// Cache local des prévisions (localStorage) pour l'affichage hors-ligne.
import type { ForecastBundle, Station } from './types';

// Le numéro change quand la forme des données change : les anciennes données en cache sont
// alors ignorées et les prévisions rechargées (v5 : météo heure par heure ; v6 : ressenti).
const CACHE_KEY = 'ubaye-ski:forecast:v6';

/** Ce qui est enregistré : les prévisions + la liste des points interrogés. */
interface CacheEntry {
  signature: string;
  bundle: ForecastBundle;
}

/** Interface minimale de stockage (localStorage, ou un faux stockage dans les tests). */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

/**
 * « Empreinte » de la liste des stations : si elle change (station ajoutée,
 * altitude modifiée…), l'ancien cache ne correspond plus et il est ignoré.
 */
export function stationsSignature(stations: Station[]): string {
  return stations
    .flatMap((s) =>
      s.levels.map((l) => `${s.id}/${l.id}@${s.latitude},${s.longitude},${l.elevation}`),
    )
    .join('|');
}

/** Lit le cache. Renvoie `null` s'il est vide, illisible ou périmé. */
export function readCache(stations: Station[], storage: KeyValueStorage): ForecastBundle | null {
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (entry.signature !== stationsSignature(stations)) return null;
    return entry.bundle;
  } catch {
    // Stockage indisponible (navigation privée…) ou contenu corrompu : on fait sans cache.
    return null;
  }
}

/** Enregistre les prévisions. Un échec (stockage plein ou bloqué) est sans conséquence. */
export function writeCache(
  stations: Station[],
  bundle: ForecastBundle,
  storage: KeyValueStorage,
): void {
  try {
    const entry: CacheEntry = { signature: stationsSignature(stations), bundle };
    storage.setItem(CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Rien à faire : l'appli fonctionne simplement sans cache.
  }
}
