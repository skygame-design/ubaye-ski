// Point d'entrée des données : choisit entre le cache et un nouvel appel à l'API.
import { ApiError, fetchForecast } from './api';
import { readCache, writeCache, type KeyValueStorage } from './cache';
import type { ForecastBundle, Station } from './types';

/** En dessous de cet âge, le cache est réutilisé sans rappeler l'API (économise le quota). */
export const CACHE_MAX_AGE_MS = 30 * 60 * 1000;

/** D'où viennent les données affichées. */
export type ForecastSource = 'network' | 'cache';

export interface ForecastResult {
  /** Les prévisions, ou `null` si ni le réseau ni le cache n'ont rien donné. */
  bundle: ForecastBundle | null;
  source: ForecastSource | null;
  /** L'erreur réseau éventuelle (les données du cache peuvent quand même être affichées). */
  error: ApiError | null;
}

interface LoadOptions {
  /** Ignore le cache récent et interroge l'API (bouton « Actualiser »). */
  force?: boolean;
  storage?: KeyValueStorage;
  now?: Date;
}

export async function loadForecast(
  stations: Station[],
  { force = false, storage = localStorage, now = new Date() }: LoadOptions = {},
): Promise<ForecastResult> {
  const cached = readCache(stations, storage);

  if (cached && !force) {
    const age = now.getTime() - new Date(cached.fetchedAt).getTime();
    if (age >= 0 && age < CACHE_MAX_AGE_MS) {
      return { bundle: cached, source: 'cache', error: null };
    }
  }

  try {
    const bundle = await fetchForecast(stations);
    writeCache(stations, bundle, storage);
    return { bundle, source: 'network', error: null };
  } catch (error) {
    const apiError =
      error instanceof ApiError ? error : new ApiError('invalid', 'Erreur inattendue');
    // Hors-ligne ou serveur en erreur : on se rabat sur les dernières données connues.
    return { bundle: cached, source: cached ? 'cache' : null, error: apiError };
  }
}
