import { describe, expect, it } from 'vitest';
import { overlapNote } from './compareView';

describe('overlapNote', () => {
  it('signale les stations aux courbes identiques', () => {
    const note = overlapNote([
      { name: 'Pra Loup', data: [20, 20, 20] },
      { name: 'Le Sauze', data: [20, 20, 20] },
      { name: 'Barcelonnette', data: [20, 20, 20] },
    ]);
    expect(note).toContain('Pra Loup, Le Sauze et Barcelonnette ont les mêmes valeurs');
  });

  it('ne dit rien si les courbes diffèrent ou sont vides', () => {
    expect(
      overlapNote([
        { name: 'A', data: [1, 2] },
        { name: 'B', data: [1, 3] },
        { name: 'C', data: [null, null] },
        { name: 'D', data: [null, null] },
      ]),
    ).toBe('');
  });
});
