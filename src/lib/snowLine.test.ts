import { describe, expect, it } from 'vitest';
import { snowLine } from './snowLine';

describe('snowLine', () => {
  it('limite pluie-neige ≈ isotherme − 300 m, arrondie à 100 m', () => {
    const line = snowLine(2340, 0, [1600, 2500]);
    expect(line?.freezingLevel).toBe(2300);
    expect(line?.limit).toBe(2000);
    expect(line?.wet).toBe(false);
    expect(line?.rainyElevations).toEqual([]);
  });

  it('redoux avec précipitations : pluie en bas du domaine', () => {
    expect(snowLine(2300, 8, [1600, 2500])?.rainyElevations).toEqual([1600]);
  });

  it('isotherme très haut : pluie sur tout le domaine', () => {
    expect(snowLine(3200, 12, [1600, 2500])?.rainyElevations).toEqual([1600, 2500]);
  });

  it('froid : toute la précipitation tombe en neige', () => {
    expect(snowLine(900, 15, [1600, 2500])?.rainyElevations).toEqual([]);
  });

  it('donnée absente : rien à afficher', () => {
    expect(snowLine(null, 5, [1600])).toBeNull();
  });
});
