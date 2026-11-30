import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeCache, type KeyValueStorage } from './cache';
import { loadForecast } from './forecast';
import { makeLocation, TEST_STATIONS } from './testFixtures';
import type { ForecastBundle } from './types';

const valley = [TEST_STATIONS[1]];
const now = new Date('2027-02-27T10:00:00Z');

/** Faux localStorage en mémoire. */
function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

function cachedBundle(minutesAgo: number): ForecastBundle {
  const fetchedAt = new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  return { fetchedAt, forecasts: [] };
}

const fetchMock = vi.fn();
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

function onlineApi() {
  fetchMock.mockImplementation(async () => Response.json(makeLocation()));
  vi.stubGlobal('fetch', fetchMock);
}

function offlineApi() {
  fetchMock.mockImplementation(async () => {
    throw new TypeError('Failed to fetch');
  });
  vi.stubGlobal('fetch', fetchMock);
}

describe('loadForecast', () => {
  it('réutilise un cache récent sans appeler l’API', async () => {
    onlineApi();
    const storage = memoryStorage();
    writeCache(valley, cachedBundle(10), storage);
    const result = await loadForecast(valley, { storage, now });
    expect(result.source).toBe('cache');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rappelle l’API si le cache a plus de 30 minutes, puis le met à jour', async () => {
    onlineApi();
    const storage = memoryStorage();
    writeCache(valley, cachedBundle(45), storage);
    const result = await loadForecast(valley, { storage, now });
    expect(result.source).toBe('network');
    expect(result.bundle?.forecasts).toHaveLength(1);
    const second = await loadForecast(valley, { storage, now: new Date() });
    expect(second.source).toBe('cache');
  });

  it('« Actualiser » ignore le cache récent', async () => {
    onlineApi();
    const storage = memoryStorage();
    writeCache(valley, cachedBundle(5), storage);
    const result = await loadForecast(valley, { storage, now, force: true });
    expect(result.source).toBe('network');
  });

  it('hors-ligne : affiche le cache, même ancien, avec l’erreur', async () => {
    offlineApi();
    const storage = memoryStorage();
    writeCache(valley, cachedBundle(24 * 60), storage);
    const result = await loadForecast(valley, { storage, now });
    expect(result.source).toBe('cache');
    expect(result.bundle).not.toBeNull();
    expect(result.error?.kind).toBe('network');
  });

  it('hors-ligne sans cache : aucune donnée, mais une erreur claire', async () => {
    offlineApi();
    const result = await loadForecast(valley, { storage: memoryStorage(), now });
    expect(result.bundle).toBeNull();
    expect(result.error?.kind).toBe('network');
  });

  it('ignore le cache si la liste des stations a changé', async () => {
    offlineApi();
    const storage = memoryStorage();
    writeCache(TEST_STATIONS, cachedBundle(5), storage);
    const result = await loadForecast(valley, { storage, now });
    expect(result.bundle).toBeNull();
  });

  it('survit à un stockage indisponible', async () => {
    onlineApi();
    const broken: KeyValueStorage = {
      getItem: () => {
        throw new Error('bloqué');
      },
      setItem: () => {
        throw new Error('bloqué');
      },
    };
    const result = await loadForecast(valley, { storage: broken, now });
    expect(result.source).toBe('network');
  });
});
