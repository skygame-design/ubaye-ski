import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORE_CONFIG } from '../config/scoreConfig';
import { ramp, scoreDay, scoreLevel } from './score';
import type { DayForecast } from './types';

const ELEVATION = 2000;

/** Journée « moyenne », que chaque cas type modifie. */
function makeDay(overrides: Partial<DayForecast> = {}): DayForecast {
  return {
    date: '2027-03-01',
    weatherCode: 2,
    snowfall: 0,
    precipitation: 0,
    rain: 0,
    tempMin: -6,
    tempMax: -2,
    windMax: 15,
    gustMax: 25,
    windDirection: 270,
    sunshineHours: 6,
    snowDepth: 100,
    cloudCover: 30,
    visibilityMin: 20000,
    freezingLevelMax: 1500,
    ...overrides,
  };
}

const yesterdayNoSnow = makeDay({ date: '2027-02-28' });

// ---------- Cas types ----------

/** Grosse chute la veille, grand ciel bleu aujourd'hui. */
const powder = scoreDay(
  makeDay({ snowfall: 2, snowDepth: 140, cloudCover: 10, sunshineHours: 8, gustMax: 15 }),
  makeDay({ date: '2027-02-28', snowfall: 35 }),
  ELEVATION,
);

/** Il neige en plein jour avec un vent violent et du brouillard. */
const storm = scoreDay(
  makeDay({
    snowfall: 25,
    precipitation: 20,
    tempMin: -14,
    tempMax: -8,
    windMax: 75,
    gustMax: 110,
    sunshineHours: 0,
    cloudCover: 100,
    visibilityMin: 150,
  }),
  makeDay({ date: '2027-02-28', snowfall: 5 }),
  ELEVATION,
);

/** Redoux : pluie sur la neige, isotherme 0 °C très haut. */
const thaw = scoreDay(
  makeDay({
    precipitation: 15,
    rain: 15,
    tempMin: 3,
    tempMax: 9,
    snowDepth: 40,
    cloudCover: 95,
    visibilityMin: 3000,
    sunshineHours: 0.5,
    freezingLevelMax: 2900,
  }),
  yesterdayNoSnow,
  ELEVATION,
);

/** Grand beau sans neige fraîche, bon enneigement. */
const bluebird = scoreDay(
  makeDay({ snowDepth: 150, cloudCover: 0, sunshineHours: 9, gustMax: 10, windMax: 5 }),
  yesterdayNoSnow,
  ELEVATION,
);

function detail(result: ReturnType<typeof scoreDay>, id: string) {
  return result.details.find((d) => d.id === id)!;
}

describe('scoreDay : cas types', () => {
  it('poudreuse sous le soleil : excellent', () => {
    expect(powder.score).toBeGreaterThanOrEqual(90);
    expect(detail(powder, 'freshSnow').points).toBe(25);
  });

  it('grand beau sans neige fraîche : bon, mais moins que la poudreuse', () => {
    expect(bluebird.score).toBeGreaterThanOrEqual(65);
    expect(bluebird.score).toBeLessThan(powder.score);
  });

  it('tempête : mauvais malgré la neige fraîche (vent fort pénalisé)', () => {
    expect(storm.score).toBeLessThanOrEqual(35);
    expect(detail(storm, 'strongWind').points).toBe(-30);
    expect(detail(storm, 'wind').points).toBe(0);
  });

  it('redoux avec pluie : très mauvais', () => {
    expect(thaw.score).toBeLessThanOrEqual(15);
    expect(detail(thaw, 'rain').points).toBe(-40);
  });

  it('classe les journées dans l’ordre attendu', () => {
    const ranking = [powder, bluebird, storm, thaw].map((r) => r.score);
    expect(ranking).toEqual([...ranking].sort((a, b) => b - a));
  });
});

describe('scoreDay : règles de calcul', () => {
  it('le score est la somme des points du détail, arrondie', () => {
    const total = bluebird.details.reduce((sum, d) => sum + d.points, 0);
    expect(bluebird.score).toBe(Math.round(total));
  });

  it('reste toujours entre 0 et 100', () => {
    const worst = scoreDay(
      makeDay({ rain: 50, windMax: 120, gustMax: 150, snowDepth: 0, tempMax: 20, tempMin: 15 }),
      null,
      ELEVATION,
    );
    expect(worst.score).toBe(0);
    const best = scoreDay(makeDay({ snowfall: 200 }), null, ELEVATION, {
      ...DEFAULT_SCORE_CONFIG,
      penalties: {
        rain: { maxPoints: 0, fullAtMm: 1 },
        strongWind: { maxPoints: 0, fromKmh: 0, fullAtKmh: 1 },
      },
      weights: { ...DEFAULT_SCORE_CONFIG.weights, freshSnow: 500 },
    });
    expect(best.score).toBe(100);
  });

  it('zone de température idéale entre -8 °C et 0 °C', () => {
    const at = (tempMin: number, tempMax: number) =>
      detail(scoreDay(makeDay({ tempMin, tempMax }), null, ELEVATION), 'temperature').points;
    expect(at(-8, 0)).toBe(10);
    expect(at(-6, -2)).toBe(10);
    expect(at(2, 6)).toBe(5); // moyenne 4 °C : à mi-chemin entre 0 et 8 °C
    expect(at(-22, -18)).toBe(0);
  });

  it('plafonne le score quand la neige au sol est insuffisante', () => {
    const sunnyNoSnow = scoreDay(
      makeDay({ snowDepth: 10, cloudCover: 0, sunshineHours: 9 }),
      null,
      ELEVATION,
    );
    expect(sunnyNoSnow.score).toBe(20);
    expect(detail(sunnyNoSnow, 'insufficientSnow').points).toBeLessThan(0);
    // Le détail reste cohérent avec le score.
    const total = sunnyNoSnow.details.reduce((sum, d) => sum + d.points, 0);
    expect(Math.round(total)).toBe(20);
  });

  it('pas de plafond avec assez de neige au sol', () => {
    expect(bluebird.details.some((d) => d.id === 'insufficientSnow')).toBe(false);
  });

  it('une donnée manquante donne la moitié des points et est signalée', () => {
    const result = scoreDay(makeDay({ snowDepth: null }), null, ELEVATION);
    expect(detail(result, 'snowDepth')).toMatchObject({ points: 10, missing: true });
  });

  it('une donnée manquante ne déclenche pas de pénalité', () => {
    const result = scoreDay(makeDay({ windMax: null }), null, ELEVATION);
    expect(detail(result, 'strongWind').points).toBe(0);
  });

  it('sans la veille, la neige fraîche ne compte que le jour même', () => {
    const result = scoreDay(makeDay({ snowfall: 15 }), null, ELEVATION);
    expect(detail(result, 'freshSnow')).toMatchObject({ value: 15, points: 12.5 });
  });

  it('sans pluie mesurée, se fie à l’isotherme 0 °C', () => {
    const above = scoreDay(
      makeDay({ rain: null, precipitation: 10, freezingLevelMax: 2500 }),
      null,
      ELEVATION,
    );
    const below = scoreDay(
      makeDay({ rain: null, precipitation: 10, freezingLevelMax: 1500 }),
      null,
      ELEVATION,
    );
    expect(detail(above, 'rain').points).toBe(-40);
    expect(detail(below, 'rain').points).toBe(0);
  });

  it('les pondérations de la configuration sont prises en compte', () => {
    const noFreshSnowWeight = scoreDay(makeDay({ snowfall: 30 }), null, ELEVATION, {
      ...DEFAULT_SCORE_CONFIG,
      weights: { ...DEFAULT_SCORE_CONFIG.weights, freshSnow: 0 },
    });
    expect(detail(noFreshSnowWeight, 'freshSnow').points).toBe(0);
  });

  it('les poids par défaut totalisent 100 points', () => {
    const total = Object.values(DEFAULT_SCORE_CONFIG.weights).reduce((a, b) => a + b, 0);
    expect(total).toBe(100);
  });
});

describe('scoreLevel', () => {
  it('utilise la neige de la veille pour chaque jour', () => {
    const scores = scoreLevel({
      stationId: 'test',
      levelId: 'low',
      elevation: ELEVATION,
      days: [
        makeDay({ date: '2027-02-28', snowfall: 20 }),
        makeDay({ date: '2027-03-01', snowfall: 0 }),
      ],
    });
    expect(scores.map((s) => s.date)).toEqual(['2027-02-28', '2027-03-01']);
    expect(detail(scores[1], 'freshSnow').value).toBe(20);
  });
});

describe('ramp', () => {
  it('monte et descend de façon bornée', () => {
    expect(ramp(5, 0, 10)).toBe(0.5);
    expect(ramp(-5, 0, 10)).toBe(0);
    expect(ramp(50, 0, 10)).toBe(1);
    expect(ramp(45, 60, 30)).toBe(0.5);
  });
});
