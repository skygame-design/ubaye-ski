import { describe, expect, it } from 'vitest';
import stationsData from '../data/stations.json';
import { noBra, type BraSummary } from './bra';
import { correctSnowDepth, stationSide } from './snowCorrection';
import type { DayForecast, ForecastBundle, Station } from './types';

const stations = stationsData as Station[];

function day(date: string, snowDepth: number | null): DayForecast {
  return { date, snowDepth } as DayForecast;
}

const bundle: ForecastBundle = {
  fetchedAt: '2025-03-21T08:00:00Z',
  forecasts: [
    {
      stationId: 'pra-loup',
      levelId: 'high',
      elevation: 2500,
      days: [day('2025-03-20', 20), day('2025-03-21', 25), day('2025-03-22', 15)],
    },
    {
      stationId: 'vallee',
      levelId: 'valley',
      elevation: 1135,
      days: [day('2025-03-20', 0), day('2025-03-21', 0)],
    },
  ],
};

/** Bulletin du 20 mars 2025 (épaisseurs réelles). */
const bra: BraSummary = {
  ...noBra('ubaye'),
  available: true,
  writtenOn: 'jeudi 20 mars 2025 à 16h',
  writtenDate: '2025-03-20',
  thickness: [
    { altitude: 2500, north: 130, south: 70 },
    { altitude: 2000, north: 80, south: 25 },
    { altitude: 1500, north: 0, south: 0 },
  ],
};

describe('stationSide (expositions IGN)', () => {
  it('Pra Loup, Le Sauze et La Foux : versant nord ; sans secteurs : moyenne', () => {
    const side = (id: string) => stationSide(stations.find((s) => s.id === id)!);
    expect(side('pra-loup')).toBe('north');
    expect(side('le-sauze')).toBe('north');
    expect(side('la-foux')).toBe('north');
    expect(stationSide({ ...stations[0], sectors: [] })).toBe('both');
  });
});

describe('correctSnowDepth', () => {
  it('fait partir le modèle de l’épaisseur observée et garde son évolution', () => {
    const { bundle: corrected, corrections } = correctSnowDepth(
      bundle,
      stations,
      { ubaye: bra },
      '2025-03-21',
    );
    // Observé 130 cm (nord, 2500 m) le 20 mars, modèle 20 cm → +110 cm sur tous les jours.
    expect(corrected.forecasts[0].days.map((d) => d.snowDepth)).toEqual([130, 135, 125]);
    expect(corrections).toEqual([
      {
        stationId: 'pra-loup',
        levelId: 'high',
        observed: 130,
        offset: 110,
        side: 'north',
        writtenOn: 'jeudi 20 mars 2025 à 16h',
      },
    ]);
    // Point sans massif d'avalanche (absent de stations.json) : inchangé.
    expect(corrected.forecasts[1]).toBe(bundle.forecasts[1]);
  });

  it('ignore un bulletin absent ou trop ancien', () => {
    expect(
      correctSnowDepth(bundle, stations, { ubaye: noBra('ubaye') }, '2025-03-21').corrections,
    ).toEqual([]);
    expect(correctSnowDepth(bundle, stations, { ubaye: bra }, '2025-03-25').corrections).toEqual(
      [],
    );
    expect(correctSnowDepth(bundle, stations, {}, '2025-03-21').corrections).toEqual([]);
  });
});
