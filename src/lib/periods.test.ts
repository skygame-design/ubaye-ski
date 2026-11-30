import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORE_CONFIG } from '../config/scoreConfig';
import { addDays, combineDays, dateRange, groupByWeek, scoreDays, weekStart } from './periods';
import type { DayForecast } from './types';

function day(date: string, snowfall: number, extra: Partial<DayForecast> = {}): DayForecast {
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
    ...extra,
  };
}

describe('dates', () => {
  it('décale, liste et trouve le lundi', () => {
    expect(addDays('2027-02-27', 3)).toBe('2027-03-02');
    expect(dateRange('2027-03-02', 3)).toEqual(['2027-02-28', '2027-03-01', '2027-03-02']);
    expect(weekStart('2027-03-03')).toBe('2027-03-01'); // mercredi → lundi
    expect(weekStart('2027-03-07')).toBe('2027-03-01'); // dimanche → lundi
    expect(weekStart('2027-03-01')).toBe('2027-03-01');
  });
});

describe('combineDays', () => {
  it('réunit historique et prévisions, la prévision l’emporte', () => {
    const merged = combineDays(
      [day('2027-02-26', 1), day('2027-02-27', 2)],
      [day('2027-02-27', 20), day('2027-02-28', 3)],
    );
    expect(merged.map((d) => `${d.date}:${d.snowfall}`)).toEqual([
      '2027-02-26:1',
      '2027-02-27:20',
      '2027-02-28:3',
    ]);
  });
});

describe('scoreDays', () => {
  it('utilise la neige de la veille, donc une série continue', () => {
    const scored = scoreDays(
      [day('2027-02-26', 30), day('2027-02-27', 0)],
      2000,
      DEFAULT_SCORE_CONFIG,
    );
    const fresh = scored[1].score.details.find((d) => d.id === 'freshSnow');
    expect(fresh?.value).toBe(30);
  });
});

describe('groupByWeek', () => {
  it('cumule la neige, garde les extrêmes et moyenne le score', () => {
    const items = scoreDays(
      [
        day('2027-03-01', 10, { tempMin: -10, gustMax: 30 }),
        day('2027-03-02', 5, { tempMax: 4, gustMax: 70 }),
        day('2027-03-08', 0),
      ],
      2000,
      DEFAULT_SCORE_CONFIG,
    );
    const weeks = groupByWeek(items);
    expect(weeks.map((w) => w.day.date)).toEqual(['2027-03-01', '2027-03-08']);
    expect(weeks[0].day).toMatchObject({ snowfall: 15, tempMin: -10, tempMax: 4, gustMax: 70 });
    expect(weeks[0].score.score).toBe(
      Math.round((items[0].score.score + items[1].score.score) / 2),
    );
  });
});
