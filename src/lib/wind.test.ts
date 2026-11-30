import { describe, expect, it } from 'vitest';
import type { LevelDay } from './summary';
import type { DayForecast } from './types';
import { angleBetween, compassName, shelteredAspect, windAdvice } from './wind';

function levelDay(gustMax: number | null, windDirection: number | null): LevelDay {
  const day = { date: '2027-03-01', gustMax, windDirection } as DayForecast;
  return { level: { id: 'x', label: 'x', elevation: 2000 }, day, score: null as never };
}

describe('directions', () => {
  it('nomme la direction la plus proche', () => {
    expect(compassName(0)).toBe('nord');
    expect(compassName(274)).toBe('ouest');
    expect(compassName(315)).toBe('nord-ouest');
    expect(compassName(350)).toBe('nord');
    expect(compassName(-90)).toBe('ouest');
  });

  it('écart entre deux directions et versant abrité', () => {
    expect(angleBetween(350, 10)).toBe(20);
    expect(angleBetween(90, 270)).toBe(180);
    expect(shelteredAspect(315)).toBe(135); // vent de nord-ouest → pentes sud-est abritées
    expect(shelteredAspect(90)).toBe(270);
  });
});

describe('windAdvice', () => {
  it('vent de nord-ouest : versant sud-est abrité', () => {
    const advice = windAdvice([levelDay(30, 300), levelDay(45, 315)]);
    expect(advice).toMatchObject({
      light: false,
      windFrom: 'nord-ouest',
      shelteredSide: 'sud-est',
      gustMax: 45,
    });
  });

  it('vent faible : aucun versant à éviter', () => {
    const advice = windAdvice([levelDay(10, 300), levelDay(18, 315)]);
    expect(advice.light).toBe(true);
    expect(advice.shelteredSide).toBeNull();
  });

  it('conseille le bas du domaine si le vent est bien plus fort en haut', () => {
    expect(windAdvice([levelDay(25, 270), levelDay(60, 270)]).preferLowLevel).toBe(true);
    expect(windAdvice([levelDay(40, 270), levelDay(50, 270)]).preferLowLevel).toBe(false);
    expect(windAdvice([levelDay(60, 270)]).preferLowLevel).toBe(false); // une seule altitude
  });

  it('nomme les secteurs abrités quand leurs orientations sont connues', () => {
    const sectors = [
      { name: 'Face nord', aspect: 0 },
      { name: 'Face est', aspect: 90 },
      { name: 'Face sud-est', aspect: 135 },
      { name: 'Face sud', aspect: 180 },
    ];
    // Vent de nord-ouest (315°) → versant abrité 135° (± 67,5°).
    const advice = windAdvice([levelDay(50, 315)], sectors);
    expect(advice.shelteredSectors).toEqual(['Face est', 'Face sud-est', 'Face sud']);
  });

  it('direction inconnue : pas de conseil de versant', () => {
    const advice = windAdvice([levelDay(50, null)]);
    expect(advice.windFrom).toBeNull();
    expect(advice.shelteredSide).toBeNull();
  });
});
