import { describe, expect, it } from 'vitest';
import { addSnowfallModels, buildModelsUrl, modelMean } from './api';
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
    // Neige fraîche retenue : moyenne des modèles disponibles.
    expect(days[0].snowfall).toBe(0.4); // (1,2 + 0,07 + 0) / 3
    expect(days[1].snowfall).toBe(2.8); // (3 + 2,5) / 2
  });

  it('réponse inattendue : prévisions inchangées', () => {
    expect(addSnowfallModels(bundle, [{}, {}])).toBe(bundle);
  });
});

describe('moyenne des modèles (neige fraîche retenue)', () => {
  it('au moins 2 modèles, sinon rien', () => {
    expect(modelMean({ a: 20, b: 30, c: 13 })).toBe(21);
    expect(modelMean({ a: null, b: 10, c: 11 })).toBe(10.5);
    expect(modelMean({ a: null, b: 10, c: null })).toBeNull();
    expect(modelMean(undefined)).toBeNull();
  });

  it('URL de l’archive des modèles pour l’historique', () => {
    const station = {
      id: 'a',
      name: 'A',
      latitude: 44,
      longitude: 6,
      levels: [{ id: 'high', label: 'Haut', elevation: 2500 }],
    };
    const url = new URL(buildModelsUrl([station], { start: '2026-01-01', end: '2026-01-31' }));
    expect(url.origin).toBe('https://historical-forecast-api.open-meteo.com');
    expect(url.searchParams.get('models')).toBe('meteofrance_seamless,ecmwf_ifs025,icon_seamless');
    expect(url.searchParams.get('start_date')).toBe('2026-01-01');
  });
});
