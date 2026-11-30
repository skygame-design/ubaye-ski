import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORE_CONFIG } from '../config/scoreConfig';
import { addToHistory, type HistoryFile } from '../lib/history';
import type { StationSummary } from '../lib/summary';
import type { DayForecast, ForecastBundle } from '../lib/types';
import { hourData, isEmpty, pastData } from './compareData';

function day(date: string, snowfall: number): DayForecast {
  return {
    date,
    weatherCode: 0,
    snowfall,
    precipitation: 0,
    rain: 0,
    tempMin: -6,
    tempMax: -2,
    windMax: 10,
    gustMax: 20,
    windDirection: 0,
    sunshineHours: 8,
    snowDepth: 100,
    cloudCover: 0,
    visibilityMin: 20000,
    freezingLevelMax: 1000,
  };
}

const summary: StationSummary = {
  station: {
    id: 'pra-loup',
    name: 'Pra Loup',
    latitude: 44,
    longitude: 6,
    levels: [
      { id: 'low', label: 'Bas', elevation: 1600 },
      { id: 'high', label: 'Haut', elevation: 2500 },
    ],
  },
  colorIndex: 0,
  days: [],
};

const bundle: ForecastBundle = {
  fetchedAt: '2027-03-01T08:00:00Z',
  forecasts: [
    {
      stationId: 'pra-loup',
      levelId: 'high',
      elevation: 2500,
      days: [day('2027-03-01', 7)],
      hours: [{ time: '2027-03-01T09:00', temperature: -5, snowfall: 1, gust: 30, cloudCover: 50 }],
    },
  ],
};

function historyWith(days: DayForecast[]): HistoryFile[] {
  const files = new Map<number, HistoryFile>();
  addToHistory(files, [{ stationId: 'pra-loup', levelId: 'high', elevation: 2500, days }]);
  return [...files.values()];
}

describe('pastData', () => {
  it('Mois : 30 colonnes jusqu’à aujourd’hui, historique + prévision du jour', () => {
    const history = historyWith([day('2027-02-27', 3), day('2027-02-28', 5)]);
    const data = pastData(
      'month',
      [summary],
      'high',
      bundle,
      history,
      DEFAULT_SCORE_CONFIG,
      '2027-03-01',
    );
    expect(data.columns).toHaveLength(30);
    expect(data.columns.at(-1)).toBe('2027-03-01');
    const snow = data.series[0].points.map((p) => p?.day.snowfall ?? null);
    expect(snow.slice(-3)).toEqual([3, 5, 7]);
    expect(snow[0]).toBeNull();
  });

  it('Année : colonnes par semaine, neige cumulée', () => {
    const history = historyWith([day('2027-02-22', 3), day('2027-02-23', 5)]);
    const data = pastData(
      'year',
      [summary],
      'high',
      bundle,
      history,
      DEFAULT_SCORE_CONFIG,
      '2027-03-01',
    );
    expect(data.columns.at(-1)).toBe('2027-03-01'); // lundi de la semaine en cours
    const lastWeeks = data.series[0].points.slice(-2).map((p) => p?.day.snowfall ?? null);
    expect(lastWeeks).toEqual([8, 7]);
    expect(data.columns.length).toBeGreaterThanOrEqual(52);
  });

  it('sans historique ni prévision dans la période : vide', () => {
    const data = pastData(
      'month',
      [summary],
      'low',
      bundle,
      [],
      DEFAULT_SCORE_CONFIG,
      '2027-03-01',
    );
    expect(isEmpty(data)).toBe(true);
  });
});

describe('hourData', () => {
  it('24 colonnes horaires du jour choisi', () => {
    const data = hourData([summary], 'high', bundle, '2027-03-01');
    expect(data.columns).toHaveLength(24);
    expect(data.series[0].points[9]?.temperature).toBe(-5);
    expect(data.series[0].points[8]).toBeNull();
  });
});
