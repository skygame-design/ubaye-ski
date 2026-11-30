// Téléchargement des fichiers d'historique publiés sur le site, avec copie locale (hors-ligne).
// L'adresse est absolue : l'APK lit lui aussi l'historique à jour publié chaque nuit.
import type { KeyValueStorage } from './cache';
import type { HistoryFile } from './history';

export const HISTORY_BASE_URL = 'https://skygame-design.github.io/ubaye-ski/history/';

/** Âge maximal de la copie locale avant de retélécharger (l'historique change une fois par nuit). */
const MAX_AGE_MS = 6 * 3600 * 1000;

const storageKey = (year: number) => `ubaye-ski:history:${year}`;

interface StoredHistory {
  fetchedAt: string;
  /** null : pas de fichier pour cette année (pas encore d'historique). */
  file: HistoryFile | null;
}

function readStored(year: number, storage: KeyValueStorage): StoredHistory | null {
  try {
    const raw = storage.getItem(storageKey(year));
    return raw ? (JSON.parse(raw) as StoredHistory) : null;
  } catch {
    return null;
  }
}

async function loadYear(
  year: number,
  storage: KeyValueStorage,
  now: Date,
): Promise<HistoryFile | null> {
  const stored = readStored(year, storage);
  if (stored && now.getTime() - new Date(stored.fetchedAt).getTime() < MAX_AGE_MS) {
    return stored.file;
  }
  try {
    const response = await fetch(`${HISTORY_BASE_URL}${year}.json`, {
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 404) {
      storage.setItem(
        storageKey(year),
        JSON.stringify({ fetchedAt: now.toISOString(), file: null }),
      );
      return null;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const file = (await response.json()) as HistoryFile;
    try {
      storage.setItem(storageKey(year), JSON.stringify({ fetchedAt: now.toISOString(), file }));
    } catch {
      // Stockage plein ou bloqué : l'historique sera simplement retéléchargé.
    }
    return file;
  } catch {
    // Hors-ligne ou serveur indisponible : dernière copie connue, même ancienne.
    return stored?.file ?? null;
  }
}

/** Historique des années demandées (les années sans fichier sont ignorées). */
export async function loadHistory(
  years: number[],
  storage: KeyValueStorage = localStorage,
  now: Date = new Date(),
): Promise<HistoryFile[]> {
  const files = await Promise.all(years.map((year) => loadYear(year, storage, now)));
  return files.filter((file): file is HistoryFile => file !== null);
}
