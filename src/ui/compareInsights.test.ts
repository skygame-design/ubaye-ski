import { describe, expect, it } from 'vitest';
import type { CompareData } from './compareData';
import { insights, tableRows, type InsightSpec } from './compareInsights';

const data: CompareData<number> = {
  columns: ['lun', 'mar', 'mer'],
  series: [
    { name: 'Pra Loup', colorIndex: 0, points: [0, 12, 30] },
    { name: 'Le Sauze', colorIndex: 1, points: [0, 10, 25] },
    { name: 'Barcelonnette', colorIndex: 2, points: [null, 2, 5] },
  ],
};
const label = (i: number) => data.columns[i];
const spec = (
  summary: InsightSpec<number>['summary'],
  extra: Partial<InsightSpec<number>> = {},
) => ({
  unit: 'cm',
  summary,
  value: (x: number) => x,
  ...extra,
});

describe('insights', () => {
  it('neige fraîche : cumul par station et plus grosse chute', () => {
    expect(insights(data, spec('total'), label)).toEqual([
      'Cumul : Pra Loup 42 cm · Le Sauze 35 cm · Barcelonnette 7 cm.',
      'Plus grosse chute : Pra Loup, mer (30 cm).',
    ]);
  });

  it('score : meilleur et moyenne', () => {
    expect(insights(data, spec('best', { unit: '/100' }), label)[0]).toBe(
      'Meilleur : Pra Loup, mer (30/100).',
    );
  });

  it('température : extrêmes ; neige au sol : dernière valeur', () => {
    expect(insights(data, spec('extremes', { unit: '°C' }), label)).toEqual([
      'Plus froid : Pra Loup, lun (0 °C).',
      'Plus doux : Pra Loup, mer (30 °C).',
    ]);
    expect(insights(data, spec('last'), label)).toEqual([
      'Dernière valeur : Pra Loup 30 cm · Le Sauze 25 cm · Barcelonnette 5 cm.',
    ]);
  });

  it('vent : maximum et colonnes au-dessus du seuil', () => {
    const lines = insights(
      data,
      spec('max', { unit: 'km/h', threshold: { value: 25, text: 'Vent fort' } }),
      label,
    );
    expect(lines).toEqual(['Maximum : Pra Loup, mer (30 km/h).', 'Vent fort : 1 colonne (mer).']);
  });

  it('sans neige / sans données', () => {
    const dry: CompareData<number> = {
      columns: ['lun'],
      series: [{ name: 'A', colorIndex: 0, points: [0] }],
    };
    expect(insights(dry, spec('total'), label)).toEqual([
      'Pas de chute de neige notable sur la période.',
    ]);
    const empty: CompareData<number> = {
      columns: ['lun'],
      series: [{ name: 'A', colorIndex: 0, points: [null] }],
    };
    expect(insights(empty, spec('best'), label)).toEqual(['Pas de données pour cette période.']);
  });
});

describe('tableRows', () => {
  it('une ligne par station, valeurs arrondies', () => {
    expect(tableRows(data, (x) => x + 0.4)[2]).toEqual({
      name: 'Barcelonnette',
      colorIndex: 2,
      values: [null, 2, 5],
    });
  });
});
