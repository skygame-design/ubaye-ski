import { describe, expect, it } from 'vitest';
import { loadLifts } from './liftsStore';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

const page = '<span>Mis à jour le 27/02/2027 à 08:15</span>';

describe('chargement des ouvertures', () => {
  it('lit la page, la garde 10 minutes, puis la relit', async () => {
    const storage = memoryStorage();
    let calls = 0;
    const fetchText = async () => {
      calls++;
      return page;
    };
    const t0 = new Date('2027-02-27T08:00:00Z');
    expect((await loadLifts('praloup', fetchText, storage, t0))?.report.updatedAt).toBe(
      '27/02/2027 à 08:15',
    );
    await loadLifts('praloup', fetchText, storage, new Date('2027-02-27T08:05:00Z'));
    expect(calls).toBe(1);
    await loadLifts('praloup', fetchText, storage, new Date('2027-02-27T08:20:00Z'));
    expect(calls).toBe(2);
  });

  it('hors-ligne : dernière copie connue, ou rien', async () => {
    const storage = memoryStorage();
    const fail = async (): Promise<string> => {
      throw new Error('réseau');
    };
    expect(await loadLifts('sauze', fail, storage)).toBeNull();
    await loadLifts('sauze', async () => page, storage, new Date('2027-02-27T08:00:00Z'));
    const offline = await loadLifts('sauze', fail, storage, new Date('2027-02-28T08:00:00Z'));
    expect(offline?.fetchedAt).toBe('2027-02-27T08:00:00.000Z');
  });
});
