import { describe, expect, it } from 'vitest';
import { currentConditions, currentHourKey } from './now';
import type { ForecastBundle, Station } from './types';

const station: Station = {
  id: 'a',
  name: 'Station A',
  latitude: 44,
  longitude: 6,
  colorIndex: 3,
  levels: [
    { id: 'low', label: 'Bas', elevation: 1800 },
    { id: 'high', label: 'Haut', elevation: 2500 },
  ],
};

const hour = (time: string, temperature: number) => ({
  time,
  temperature,
  snowfall: 0,
  gust: 20,
  cloudCover: 10,
  weatherCode: 0,
});

const bundle: ForecastBundle = {
  fetchedAt: '',
  forecasts: [
    {
      stationId: 'a',
      levelId: 'low',
      elevation: 1800,
      days: [],
      hours: [hour('2026-12-04T13:00', 2), hour('2026-12-04T14:00', 3)],
    },
    {
      stationId: 'a',
      levelId: 'high',
      elevation: 2500,
      days: [],
      hours: [hour('2026-12-04T14:00', -4)],
    },
  ],
};

describe('bandeau Maintenant', () => {
  it('heure en cours à Paris (hiver : UTC + 1)', () => {
    expect(currentHourKey(new Date('2026-12-04T13:25:00Z'))).toBe('2026-12-04T14:00');
    expect(currentHourKey(new Date('2026-12-04T23:10:00Z'))).toBe('2026-12-05T00:00');
  });

  it('température de l’heure en cours en bas et en haut, couleur de la station', () => {
    const [now] = currentConditions(bundle, [station], '2026-12-04T14:00');
    expect(now.colorIndex).toBe(3);
    expect(now.levels.map((l) => `${l.label} ${l.hour.temperature}`)).toEqual(['Bas 3', 'Haut -4']);
  });

  it('prochaines heures : à partir de l’heure en cours, 24 au plus', () => {
    const [now] = currentConditions(bundle, [station], '2026-12-04T13:00');
    expect(now.levels[0].next.map((h) => h.time)).toEqual(['2026-12-04T13:00', '2026-12-04T14:00']);
    const many = Array.from({ length: 40 }, (_, i) =>
      hour(`2026-12-0${5 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`, i),
    );
    const long: ForecastBundle = {
      fetchedAt: '',
      forecasts: [{ stationId: 'a', levelId: 'low', elevation: 1800, days: [], hours: many }],
    };
    expect(currentConditions(long, [station], '2026-12-05T02:00')[0].levels[0].next).toHaveLength(
      24,
    );
  });

  it('heure absente des données : station ignorée', () => {
    expect(currentConditions(bundle, [station], '2026-12-10T09:00')).toEqual([]);
  });
});
