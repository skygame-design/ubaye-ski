import { describe, expect, it } from 'vitest';
import { formatDuration } from './format';

describe('formatDuration', () => {
  it('écrit les heures décimales en heures et minutes', () => {
    expect(formatDuration(8.8)).toBe('8 h 48');
    expect(formatDuration(2.05)).toBe('2 h 03');
    expect(formatDuration(6)).toBe('6 h');
  });

  it('moins d’une heure : en minutes ; valeur absente : tiret', () => {
    expect(formatDuration(0.5)).toBe('30 min');
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(null)).toBe('–');
  });
});
