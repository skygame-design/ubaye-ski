import { describe, expect, it } from 'vitest';
import { addToHistory, type HistoryFile } from './history';
import { seasonStart, seasonTotal, seasonYears } from './season';
import type { DayForecast } from './types';

function day(date: string, snowfall: number | null): DayForecast {
  return {
    date,
    weatherCode: 0,
    snowfall,
    precipitation: 0,
    rain: 0,
    tempMin: 0,
    tempMax: 0,
    windMax: 0,
    gustMax: 0,
    windDirection: 0,
    sunshineHours: 0,
    snowDepth: 0,
    cloudCover: 0,
    visibilityMin: 0,
    freezingLevelMax: 0,
  };
}

/** Jours consécutifs à partir de `from`, avec la même neige fraîche chaque jour. */
function days(from: string, count: number, snowfall: number | null): DayForecast[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(`${from}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return day(d.toISOString().slice(0, 10), snowfall);
  });
}

function history(list: DayForecast[]): HistoryFile[] {
  const files = new Map<number, HistoryFile>();
  addToHistory(files, [{ stationId: 'a', levelId: 'high', elevation: 2500, days: list }]);
  return [...files.values()];
}

describe('cumul de la saison', () => {
  it('la saison commence le 1er novembre', () => {
    expect(seasonStart('2026-12-04')).toBe('2026-11-01');
    expect(seasonStart('2027-02-27')).toBe('2026-11-01');
    expect(seasonStart('2026-11-01')).toBe('2026-11-01');
    expect(seasonYears('2027-02-27')).toEqual([2025, 2026, 2027]);
    expect(seasonYears('2026-12-04')).toEqual([2025, 2026]);
  });

  it('cumul jusqu’à hier, et la saison précédente à la même date', () => {
    // Saison 2025-2026 : 2 cm/jour ; saison 2026-2027 : 3 cm/jour, du 1er nov. au 3 déc. (33 j).
    const files = history([...days('2025-11-01', 60, 2), ...days('2026-11-01', 33, 3)]);
    expect(seasonTotal(files, 'a', 'high', '2026-12-04')).toEqual({ current: 99, previous: 66 });
  });

  it('historique incomplet : pas de cumul trompeur', () => {
    const files = history(days('2026-11-20', 14, 5));
    expect(seasonTotal(files, 'a', 'high', '2026-12-04')).toEqual({
      current: null,
      previous: null,
    });
  });

  it('premier jour de la saison : rien encore', () => {
    expect(seasonTotal([], 'a', 'high', '2026-11-01').current).toBe(0);
  });
});
