import { describe, expect, it } from 'vitest';
import { convertTemperature, convertWind, temperatureSymbol, windSymbol } from './units';

describe('conversions d’unités', () => {
  it('températures', () => {
    expect(convertTemperature(-8, 'celsius')).toBe(-8);
    expect(convertTemperature(0, 'fahrenheit')).toBe(32);
    expect(convertTemperature(-10, 'fahrenheit')).toBe(14);
    expect(temperatureSymbol('fahrenheit')).toBe('°F');
  });

  it('vent', () => {
    expect(convertWind(36, 'kmh')).toBe(36);
    expect(convertWind(36, 'ms')).toBe(10);
    expect(windSymbol('ms')).toBe('m/s');
  });
});
