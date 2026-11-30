// Lecture des bulletins d'avalanche préparés à chaque publication du site (public/bra/),
// avec copie locale pour le mode hors-ligne. Adresse absolue : l'APK lit aussi le bulletin du jour.
import type { BraSummary } from './bra';
import type { KeyValueStorage } from './cache';

export const BRA_BASE_URL = 'https://skygame-design.github.io/ubaye-ski/bra/';

/** Âge maximal de la copie locale avant de relire le site (le bulletin change une fois par jour). */
const MAX_AGE_MS = 3 * 3600 * 1000;

const storageKey = (massif: string) => `ubaye-ski:bra:${massif}`;

/** Adresse d'un fichier du bulletin (pages en images, PDF). */
export function braFileUrl(massif: string, file: string): string {
  return `${BRA_BASE_URL}${massif}/${file}`;
}

/** Résumé du bulletin d'un massif ; null si inaccessible et jamais téléchargé. */
export async function loadBra(
  massif: string,
  storage: KeyValueStorage = localStorage,
  now: Date = new Date(),
): Promise<BraSummary | null> {
  let stored: { fetchedAt: string; summary: BraSummary } | null;
  try {
    stored = JSON.parse(storage.getItem(storageKey(massif)) ?? 'null');
  } catch {
    stored = null; // copie locale illisible : on l'ignore
  }
  if (stored && now.getTime() - new Date(stored.fetchedAt).getTime() < MAX_AGE_MS) {
    return stored.summary;
  }
  try {
    const response = await fetch(braFileUrl(massif, 'bulletin.json'), {
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const summary = (await response.json()) as BraSummary;
    try {
      storage.setItem(
        storageKey(massif),
        JSON.stringify({ fetchedAt: now.toISOString(), summary }),
      );
    } catch {
      // Stockage indisponible : le bulletin sera relu au prochain lancement.
    }
    return summary;
  } catch {
    return stored?.summary ?? null; // hors-ligne : dernière copie connue
  }
}
