import { describe, expect, it } from 'vitest';
import { DEFAULT_SCORE_CONFIG } from '../config/scoreConfig';
import type { KeyValueStorage } from './cache';
import {
  applyProfile,
  currentProfile,
  DEFAULT_SETTINGS,
  loadSettings,
  makeFavorite,
  moveStation,
  orderBy,
  maxScore,
  parseSettings,
  saveSettings,
  SCORE_PROFILES,
  toScoreConfig,
} from './settings';

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('parseSettings', () => {
  it('donne les réglages par défaut si rien n’est enregistré', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('n’importe quoi')).toEqual(DEFAULT_SETTINGS);
  });

  it('garde les valeurs valides et corrige les autres', () => {
    const settings = parseSettings({
      weights: { freshSnow: 40, snowDepth: 'beaucoup', wind: 999, sunshine: -5 },
      penalties: { rain: 12.6 },
      hiddenStations: ['barcelonnette', 42],
      units: { temperature: 'fahrenheit', wind: 'nœuds' },
    });
    expect(settings.weights.freshSnow).toBe(40);
    expect(settings.weights.snowDepth).toBe(DEFAULT_SETTINGS.weights.snowDepth);
    expect(settings.weights.wind).toBe(50); // borné au maximum
    expect(settings.weights.sunshine).toBe(0); // borné au minimum
    expect(settings.penalties).toEqual({ rain: 13, strongWind: 30 });
    expect(settings.hiddenStations).toEqual(['barcelonnette']);
    expect(settings.units).toEqual({ temperature: 'fahrenheit', wind: 'kmh' });
  });

  it('alertes poudreuse : désactivées par défaut, seuil borné', () => {
    expect(DEFAULT_SETTINGS.alerts).toEqual({
      enabled: false,
      thresholdCm: 20,
      daysBefore: 1,
      hour: 18,
      requireAgreement: false,
      bluebird: true,
    });
    expect(
      parseSettings({ alerts: { enabled: true, thresholdCm: 35, daysBefore: 2, hour: 7 } }).alerts,
    ).toEqual({
      enabled: true,
      thresholdCm: 35,
      daysBefore: 2,
      hour: 7,
      requireAgreement: false,
      bluebird: true,
    });
    expect(
      parseSettings({ alerts: { enabled: 'oui', thresholdCm: 500, daysBefore: 9, hour: 3 } })
        .alerts,
    ).toEqual({
      enabled: false,
      thresholdCm: 60,
      daysBefore: 3,
      hour: 6,
      requireAgreement: false,
      bluebird: true,
    });
    expect(parseSettings({ alerts: { requireAgreement: true } }).alerts.requireAgreement).toBe(
      true,
    );
    expect(parseSettings({ alerts: { thresholdCm: 1 } }).alerts.thresholdCm).toBe(5);
    // Grand beau après la neige : activé par défaut, désactivable.
    expect(parseSettings({ alerts: { bluebird: false } }).alerts.bluebird).toBe(false);
  });
});

describe('enregistrement', () => {
  it('relit ce qui a été enregistré', () => {
    const storage = memoryStorage();
    const settings = { ...DEFAULT_SETTINGS, hiddenStations: ['le-sauze'] };
    saveSettings(settings, storage);
    expect(loadSettings(storage)).toEqual(settings);
  });

  it('survit à un contenu corrompu ou à un stockage bloqué', () => {
    const corrupted: KeyValueStorage = { getItem: () => '{pas du json', setItem: () => {} };
    expect(loadSettings(corrupted)).toEqual(DEFAULT_SETTINGS);
    const blocked: KeyValueStorage = {
      getItem: () => {
        throw new Error('bloqué');
      },
      setItem: () => {
        throw new Error('bloqué');
      },
    };
    expect(loadSettings(blocked)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(DEFAULT_SETTINGS, blocked)).not.toThrow();
  });
});

describe('toScoreConfig', () => {
  it('par défaut, redonne la configuration d’origine', () => {
    expect(toScoreConfig(DEFAULT_SETTINGS)).toEqual(DEFAULT_SCORE_CONFIG);
  });

  it('applique les poids et pénalités choisis sans toucher aux seuils', () => {
    const config = toScoreConfig({
      ...DEFAULT_SETTINGS,
      weights: { ...DEFAULT_SETTINGS.weights, freshSnow: 50 },
      penalties: { rain: 10, strongWind: 0 },
    });
    expect(config.weights.freshSnow).toBe(50);
    expect(config.penalties.rain).toEqual({ maxPoints: 10, fullAtMm: 10 });
    expect(config.penalties.strongWind.maxPoints).toBe(0);
    expect(config.temperature).toEqual(DEFAULT_SCORE_CONFIG.temperature);
  });

  it('calcule le score maximal possible', () => {
    expect(maxScore(DEFAULT_SETTINGS)).toBe(100);
  });
});

describe('ordre des stations et favorite', () => {
  const all = ['pra-loup', 'le-sauze', 'la-foux'];

  it('range selon l’ordre choisi, les stations inconnues à la suite', () => {
    expect(orderBy(all, (id) => id, ['la-foux'])).toEqual(['la-foux', 'pra-loup', 'le-sauze']);
    expect(orderBy(all, (id) => id, [])).toEqual(all);
  });

  it('monter, descendre (sans sortir de la liste)', () => {
    expect(moveStation([], all, 'le-sauze', -1)).toEqual(['le-sauze', 'pra-loup', 'la-foux']);
    expect(moveStation([], all, 'la-foux', 1)).toEqual(all);
  });

  it('favorite : passe en tête', () => {
    expect(makeFavorite(['le-sauze'], all, 'la-foux')).toEqual(['la-foux', 'le-sauze', 'pra-loup']);
  });

  it('ordre relu depuis le stockage (valeurs incorrectes ignorées)', () => {
    expect(parseSettings({ stationOrder: ['la-foux', 3, null] }).stationOrder).toEqual(['la-foux']);
    expect(parseSettings(null).stationOrder).toEqual([]);
  });
});

describe('profils du score', () => {
  it('chaque profil fait 100 points', () => {
    for (const profile of SCORE_PROFILES) {
      const total = Object.values(profile.weights).reduce((sum, w) => sum + w, 0);
      expect(total, profile.name).toBe(100);
    }
  });

  it('les réglages par défaut correspondent au profil « Équilibré »', () => {
    expect(currentProfile(DEFAULT_SETTINGS)?.id).toBe('balanced');
  });

  it('appliquer un profil change les poids et garde le reste', () => {
    const base = { ...DEFAULT_SETTINGS, hiddenStations: ['le-sauze'] };
    const powder = applyProfile(base, 'powder');
    expect(currentProfile(powder)?.id).toBe('powder');
    expect(powder.weights.freshSnow).toBe(45);
    expect(powder.hiddenStations).toEqual(['le-sauze']);
    expect(applyProfile(base, 'inconnu')).toBe(base);
  });

  it('un curseur modifié donne un réglage personnalisé', () => {
    const custom = { ...DEFAULT_SETTINGS, weights: { ...DEFAULT_SETTINGS.weights, wind: 16 } };
    expect(currentProfile(custom)).toBeNull();
  });
});
