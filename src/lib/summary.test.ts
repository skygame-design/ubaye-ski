import { describe, expect, it } from 'vitest';
import { bestDateOverall, bestDayOf, bestOptionOn, buildSummaries } from './summary';
import type { DayForecast, ForecastBundle, LevelForecast, Station } from './types';

const stations: Station[] = [
  {
    id: 'a',
    name: 'Station A',
    latitude: 44,
    longitude: 6,
    levels: [
      { id: 'low', label: 'Bas', elevation: 1500 },
      { id: 'high', label: 'Haut', elevation: 2400 },
    ],
  },
  {
    id: 'b',
    name: 'Station B',
    latitude: 44,
    longitude: 6,
    levels: [{ id: 'low', label: 'Bas', elevation: 1500 }],
  },
];

const DATES = ['2027-02-26', '2027-02-27', '2027-02-28'];

/** Journée neutre ; `snowDepth` fait varier le score (0 cm => score plafonné). */
function day(date: string, snowDepth: number): DayForecast {
  return {
    date,
    weatherCode: 0,
    snowfall: 0,
    precipitation: 0,
    rain: 0,
    tempMin: -6,
    tempMax: -2,
    windMax: 10,
    gustMax: 20,
    windDirection: 270,
    sunshineHours: 8,
    snowDepth,
    cloudCover: 0,
    visibilityMin: 20000,
    freezingLevelMax: 1000,
  };
}

function level(stationId: string, levelId: string, depths: number[]): LevelForecast {
  return {
    stationId,
    levelId,
    elevation: 2000,
    days: DATES.map((date, i) => day(date, depths[i])),
  };
}

const bundle: ForecastBundle = {
  fetchedAt: '2027-02-27T07:00:00Z',
  forecasts: [
    level('a', 'low', [0, 0, 120]),
    level('a', 'high', [120, 120, 120]),
    level('b', 'low', [120, 120, 0]),
  ],
};

const summaries = buildSummaries(stations, bundle, '2027-02-27');

describe('buildSummaries', () => {
  it('retire les jours passés (la veille)', () => {
    expect(summaries[0].days.map((d) => d.date)).toEqual(['2027-02-27', '2027-02-28']);
  });

  it('le score de station est la moyenne de ses altitudes', () => {
    const [lowDay, highDay] = summaries[0].days[0].levels;
    expect(summaries[0].days[0].score).toBe(
      Math.round((lowDay.score.score + highDay.score.score) / 2),
    );
  });

  it('ignore une altitude absente de la réponse', () => {
    const partial = buildSummaries(stations, { ...bundle, forecasts: [bundle.forecasts[0]] }, '');
    expect(partial[0].days[0].levels).toHaveLength(1);
    expect(partial[1].days).toEqual([]);
  });
});

describe('meilleurs choix', () => {
  it('meilleure option du jour : station et altitude', () => {
    const best = bestOptionOn(summaries, '2027-02-27');
    // Le 27 : A = moyenne de son bas (sans neige, plafonné) et de son haut ; B = 120 cm partout.
    // La meilleure station est celle au meilleur score de station (comme dans sa carte).
    expect(best?.station.id).toBe('b');
    expect(best?.stationDay.score).toBe(summaries[1].days[0].score);
    // Le 28 : A a 120 cm en bas et en haut → A, et sa meilleure altitude.
    const next = bestOptionOn(summaries, '2027-02-28');
    expect(next?.station.id).toBe('a');
    expect(next?.stationDay.score).toBe(summaries[0].days[1].score);
  });

  it('pas d’option pour une date inconnue', () => {
    expect(bestOptionOn(summaries, '2030-01-01')).toBeNull();
  });

  it('meilleur jour d’une station', () => {
    expect(bestDayOf(summaries[0])?.date).toBe('2027-02-28');
    expect(bestDayOf(summaries[1])?.date).toBe('2027-02-27');
  });

  it('aucun meilleur jour quand tous les scores sont égaux', () => {
    const flat: ForecastBundle = {
      ...bundle,
      forecasts: [
        level('a', 'low', [0, 0, 0]),
        level('a', 'high', [0, 0, 0]),
        level('b', 'low', [0, 0, 0]),
      ],
    };
    const flatSummaries = buildSummaries(stations, flat, '2027-02-27');
    expect(bestDayOf(flatSummaries[0])).toBeNull();
    expect(bestDateOverall(flatSummaries)).toBeNull();
  });

  it('meilleure date toutes stations confondues', () => {
    // A le 28 (120 cm partout) égale B le 27 ; A est parcourue en premier.
    expect(bestDateOverall(summaries)).toBe('2027-02-28');
  });
});
