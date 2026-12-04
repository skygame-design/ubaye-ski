import { describe, expect, it } from 'vitest';
import { APP_URL, buildShareText } from './shareText';
import { buildSummaries } from './summary';
import type { DayForecast, ForecastBundle, Station } from './types';

const stations: Station[] = [
  {
    id: 'a',
    name: 'Pra Loup',
    latitude: 44,
    longitude: 6,
    levels: [{ id: 'high', label: 'Haut du domaine', elevation: 2500 }],
  },
  {
    id: 'b',
    name: 'Le Sauze',
    latitude: 44,
    longitude: 6,
    levels: [{ id: 'high', label: 'Haut du domaine', elevation: 2400 }],
  },
];

function day(date: string, snowfall: number, snowDepth: number): DayForecast {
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
    windDirection: 270,
    sunshineHours: 8,
    snowDepth,
    cloudCover: 0,
    visibilityMin: 20000,
    freezingLevelMax: 1000,
  };
}

const bundle: ForecastBundle = {
  fetchedAt: '',
  forecasts: [
    {
      stationId: 'a',
      levelId: 'high',
      elevation: 2500,
      days: [day('2027-02-27', 25, 150), day('2027-02-28', 0, 150)],
    },
    {
      stationId: 'b',
      levelId: 'high',
      elevation: 2400,
      days: [day('2027-02-27', 0, 40), day('2027-02-28', 0, 0)],
    },
  ],
};

describe('texte à partager', () => {
  const text = buildShareText(buildSummaries(stations, bundle, '2027-02-27'), '2027-02-27');

  it('meilleure option du jour et du lendemain, avec la date', () => {
    expect(text).toContain('⛷️ Aujourd’hui (samedi 27 février) : Pra Loup');
    expect(text).toContain('📅 Demain (dimanche 28 février) : Pra Loup');
    expect(text).toContain('le mieux en haut du domaine (2500 m)');
  });

  it('une ligne par station, neige fraîche seulement si elle tombe', () => {
    expect(text).toMatch(/• Pra Loup : \d+\/100 · ❄️ 25 cm de fraîche/);
    expect(text).toMatch(/• Le Sauze : \d+\/100\n/);
  });

  it('se termine par l’adresse de l’appli', () => {
    expect(text.endsWith(APP_URL)).toBe(true);
  });
});
