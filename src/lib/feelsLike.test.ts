import { describe, expect, it } from 'vitest';
import { feelsLike } from './feelsLike';

describe('température ressentie', () => {
  it('suit les tables de refroidissement éolien', () => {
    // Valeurs de référence (Environnement Canada) : −10 °C et 20 km/h → −17,9 °C.
    expect(feelsLike(-10, 20)).toBeCloseTo(-17.9, 1);
    // −5 °C et 40 km/h → −13,8 °C environ.
    expect(feelsLike(-5, 40)).toBeCloseTo(-13.8, 0);
  });

  it('vent faible ou temps doux : la température elle-même', () => {
    expect(feelsLike(-3, 2)).toBe(-3);
    expect(feelsLike(12, 50)).toBe(12);
  });

  it('jamais plus chaud que la température réelle', () => {
    expect(feelsLike(9, 5)).toBeLessThanOrEqual(9);
  });

  it('donnée absente : null', () => {
    expect(feelsLike(null, 20)).toBeNull();
    expect(feelsLike(-5, null)).toBeNull();
  });
});
