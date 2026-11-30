import { describe, expect, it } from 'vitest';
import { addSnowfallModels } from './api';
import { consensusValuesText, snowConsensus } from './consensus';
import type { ForecastBundle } from './types';

describe('snowConsensus', () => {
  it('modèles proches : d’accord', () => {
    const c = snowConsensus({ meteofrance_seamless: 22, ecmwf_ifs025: 25, icon_seamless: 19 })!;
    expect(c).toMatchObject({ min: 19, max: 25, mean: 22, agreement: 'agree' });
    expect(consensusValuesText(c)).toBe('AROME 22 · ECMWF 25 · ICON 19 cm');
  });

  it('écart important : incertain', () => {
    const c = snowConsensus({ meteofrance_seamless: 5, ecmwf_ifs025: 30, icon_seamless: 12 })!;
    expect(c.agreement).toBe('uncertain');
  });

  it('pas de neige pour tous : d’accord (faible écart en cm)', () => {
    expect(
      snowConsensus({ meteofrance_seamless: 0, ecmwf_ifs025: 0.1, icon_seamless: 0 })?.agreement,
    ).toBe('agree');
  });

  it('AROME absent au-delà de 4 jours : consensus sur les autres ; moins de 2 modèles : rien', () => {
    expect(
      snowConsensus({
        meteofrance_seamless: null,
        ecmwf_ifs025: 10,
        icon_seamless: 11,
      })?.values.map((v) => v.label),
    ).toEqual(['ECMWF', 'ICON']);
    expect(
      snowConsensus({ meteofrance_seamless: null, ecmwf_ifs025: 10, icon_seamless: null }),
    ).toBeNull();
    expect(snowConsensus(undefined)).toBeNull();
  });
});

describe('addSnowfallModels', () => {
  const bundle: ForecastBundle = {
    fetchedAt: '',
    forecasts: [
      {
        stationId: 'a',
        levelId: 'high',
        elevation: 2500,
        days: [{ date: '2026-11-30' }, { date: '2026-12-01' }] as never,
      },
    ],
  };

  it('ajoute la neige de chaque modèle au bon jour (vraie forme de réponse Open-Meteo)', () => {
    const json = {
      daily: {
        time: ['2026-11-30', '2026-12-01'],
        snowfall_sum_meteofrance_seamless: [1.2, null],
        snowfall_sum_ecmwf_ifs025: [0.07, 3],
        snowfall_sum_icon_seamless: [0, 2.5],
      },
    };
    const days = addSnowfallModels(bundle, json).forecasts[0].days;
    expect(days[1].snowfallModels).toEqual({
      meteofrance_seamless: null,
      ecmwf_ifs025: 3,
      icon_seamless: 2.5,
    });
  });

  it('réponse inattendue : prévisions inchangées', () => {
    expect(addSnowfallModels(bundle, [{}, {}])).toBe(bundle);
  });
});
