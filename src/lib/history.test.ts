import { describe, expect, it } from 'vitest';
import {
  addToHistory,
  decodeDay,
  encodeDay,
  historyDays,
  HISTORY_FIELDS,
  sortedHistory,
  type HistoryFile,
} from './history';
import type { DayForecast } from './types';

function day(date: string, snowfall: number | null): DayForecast {
  return {
    date,
    weatherCode: 71,
    snowfall,
    precipitation: 5,
    rain: 0,
    tempMin: -9,
    tempMax: -2,
    windMax: 20,
    gustMax: 45,
    windDirection: 300,
    sunshineHours: 3,
    snowDepth: 120,
    cloudCover: 60,
    visibilityMin: 4000,
    freezingLevelMax: 1500,
  };
}

describe('encodage d’un jour', () => {
  it('encode puis relit un jour à l’identique', () => {
    const original = day('2027-02-27', 12.5);
    const values = encodeDay(original);
    expect(values).toHaveLength(HISTORY_FIELDS.length);
    expect(decodeDay('2027-02-27', values, HISTORY_FIELDS)).toEqual(original);
  });

  it('tolère un fichier d’une ancienne version (champ absent)', () => {
    const decoded = decodeDay('2027-02-27', [71, 12], ['weatherCode', 'snowfall']);
    expect(decoded.snowfall).toBe(12);
    expect(decoded.windDirection).toBeNull();
  });
});

describe('fichiers d’historique', () => {
  it('range les jours par année et remplace un jour déjà présent', () => {
    const files = new Map<number, HistoryFile>();
    addToHistory(files, [
      {
        stationId: 'pra-loup',
        levelId: 'high',
        elevation: 2500,
        days: [day('2026-12-31', 5), day('2027-01-01', 10)],
      },
    ]);
    expect([...files.keys()].sort()).toEqual([2026, 2027]);
    addToHistory(files, [
      { stationId: 'pra-loup', levelId: 'high', elevation: 2500, days: [day('2027-01-01', 30)] },
    ]);
    const days = historyDays([...files.values()], 'pra-loup', 'high');
    expect(days.map((d) => `${d.date}:${d.snowfall}`)).toEqual(['2026-12-31:5', '2027-01-01:30']);
  });

  it('trie les dates pour des fichiers lisibles', () => {
    const file: HistoryFile = {
      year: 2027,
      fields: HISTORY_FIELDS,
      data: { 'b/x': { '2027-01-02': [], '2027-01-01': [] }, 'a/x': {} },
    };
    const sorted = sortedHistory(file);
    expect(Object.keys(sorted.data)).toEqual(['a/x', 'b/x']);
    expect(Object.keys(sorted.data['b/x'])).toEqual(['2027-01-01', '2027-01-02']);
  });

  it('station absente de l’historique : aucun jour', () => {
    expect(historyDays([], 'pra-loup', 'high')).toEqual([]);
  });
});
