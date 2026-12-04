import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  buildForecastUrl,
  buildHistoryUrl,
  fetchForecast,
  parseForecastResponse,
} from './api';
import { makeLocation, TEST_STATIONS } from './testFixtures';

afterEach(() => vi.unstubAllGlobals());

describe('buildForecastUrl', () => {
  it('interroge tous les points (station × altitude) en un seul appel', () => {
    const url = new URL(buildForecastUrl(TEST_STATIONS));
    expect(url.searchParams.get('latitude')).toBe('44.37,44.37,44.39');
    expect(url.searchParams.get('elevation')).toBe('1600,2500,1135');
    expect(url.searchParams.get('timezone')).toBe('Europe/Paris');
    expect(url.searchParams.get('daily')).toContain('snowfall_sum');
    expect(url.searchParams.get('hourly')).toContain('freezing_level_height');
  });
});

describe('buildHistoryUrl', () => {
  it('interroge l’archive entre deux dates, sans le détail horaire de la vue Jour', () => {
    const url = new URL(buildHistoryUrl(TEST_STATIONS, '2026-01-01', '2026-01-31'));
    expect(url.origin).toBe('https://historical-forecast-api.open-meteo.com');
    expect(url.searchParams.get('start_date')).toBe('2026-01-01');
    expect(url.searchParams.get('end_date')).toBe('2026-01-31');
    expect(url.searchParams.get('hourly')).not.toContain('temperature_2m');
  });
});

describe('parseForecastResponse', () => {
  const fetchedAt = new Date('2027-02-27T08:00:00Z');

  it('associe chaque lieu reçu à sa station et à son altitude', () => {
    const json = [makeLocation(), makeLocation(), makeLocation()];
    const bundle = parseForecastResponse(json, TEST_STATIONS, fetchedAt);
    expect(bundle.fetchedAt).toBe('2027-02-27T08:00:00.000Z');
    expect(bundle.forecasts.map((f) => `${f.stationId}/${f.levelId}@${f.elevation}`)).toEqual([
      'pra-loup/low@1600',
      'pra-loup/high@2500',
      'barcelonnette/valley@1135',
    ]);
  });

  it('convertit les unités et résume les heures de ski', () => {
    const [day] = parseForecastResponse([makeLocation()], [TEST_STATIONS[1]], fetchedAt)
      .forecasts[0].days;
    expect(day.date).toBe('2027-02-27');
    expect(day.snowfall).toBe(12.6);
    expect(day.sunshineHours).toBe(5); // 18 000 s
    // Neige au sol : 0,8 m de 9 h à 17 h (les 2 m de 3 h du matin sont ignorés).
    expect(day.snowDepth).toBe(80);
    expect(day.cloudCover).toBe(40);
    expect(day.visibilityMin).toBe(2000);
    expect(day.freezingLevelMax).toBe(1800);
    expect(day.windDirection).toBe(315);
  });

  it('garde le détail heure par heure pour la vue Jour', () => {
    const [forecast] = parseForecastResponse(
      [makeLocation()],
      [TEST_STATIONS[1]],
      fetchedAt,
    ).forecasts;
    expect(forecast.hours).toHaveLength(24);
    expect(forecast.hours![10]).toEqual({
      time: '2027-02-27T10:00',
      temperature: -4,
      snowfall: 1.4,
      gust: 30,
      cloudCover: 40,
      weatherCode: null,
      // −4 °C avec 20 km/h de vent moyen.
      feelsLike: -10.3,
    });
  });

  it('calcule le ressenti le plus froid des heures de ski', () => {
    const [day] = parseForecastResponse([makeLocation()], [TEST_STATIONS[1]], fetchedAt)
      .forecasts[0].days;
    expect(day.feelsLikeMin).toBe(-10.3);
  });

  it('sans vent horaire (historique) : pas de ressenti', () => {
    const location = makeLocation();
    delete (location.hourly as Record<string, unknown>).wind_speed_10m;
    const [forecast] = parseForecastResponse([location], [TEST_STATIONS[1]], fetchedAt).forecasts;
    expect(forecast.days[0].feelsLikeMin).toBeNull();
    expect(forecast.hours![10].feelsLike).toBeNull();
  });

  it('accepte un objet seul (cas d’une unique altitude)', () => {
    const bundle = parseForecastResponse(makeLocation(), [TEST_STATIONS[1]], fetchedAt);
    expect(bundle.forecasts).toHaveLength(1);
  });

  it('remplace les valeurs manquantes par null', () => {
    const location = makeLocation();
    location.daily.snowfall_sum = [null, null];
    delete (location.daily as Record<string, unknown>).wind_gusts_10m_max;
    delete (location as Record<string, unknown>).hourly;
    const [day] = parseForecastResponse(location, [TEST_STATIONS[1]], fetchedAt).forecasts[0].days;
    expect(day.snowfall).toBeNull();
    expect(day.gustMax).toBeNull();
    expect(day.snowDepth).toBeNull();
  });

  it('signale une réponse incomplète', () => {
    expect(() => parseForecastResponse([makeLocation()], TEST_STATIONS, fetchedAt)).toThrow(
      ApiError,
    );
    expect(() => parseForecastResponse({}, [TEST_STATIONS[1]], fetchedAt)).toThrow(
      /journalières absentes/,
    );
  });
});

describe('fetchForecast', () => {
  const valley = [TEST_STATIONS[1]];

  function stubFetch(implementation: () => Promise<Response>) {
    vi.stubGlobal('fetch', vi.fn(implementation));
  }

  it('renvoie les prévisions quand tout va bien', async () => {
    stubFetch(async () => Response.json(makeLocation()));
    const bundle = await fetchForecast(valley);
    expect(bundle.forecasts[0].days).toHaveLength(2);
  });

  it('détecte l’absence de réseau', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(fetchForecast(valley)).rejects.toMatchObject({ kind: 'network' });
  });

  it('détecte la limite de débit (HTTP 429)', async () => {
    stubFetch(async () => Response.json({ error: true, reason: 'limit' }, { status: 429 }));
    await expect(fetchForecast(valley)).rejects.toMatchObject({ kind: 'rate-limit' });
  });

  it('relaie le message d’erreur du serveur', async () => {
    stubFetch(async () =>
      Response.json({ error: true, reason: 'Invalid elevation' }, { status: 400 }),
    );
    await expect(fetchForecast(valley)).rejects.toMatchObject({
      kind: 'http',
      message: expect.stringContaining('Invalid elevation'),
    });
  });

  it('détecte une réponse qui n’est pas du JSON', async () => {
    stubFetch(async () => new Response('<html>panne</html>'));
    await expect(fetchForecast(valley)).rejects.toMatchObject({ kind: 'invalid' });
  });
});
