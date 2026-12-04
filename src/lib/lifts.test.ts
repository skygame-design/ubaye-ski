import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countOpen, liftTypeLabel, outOfSeason, parseLumiplan } from './lifts';

const sample = readFileSync('src/lib/fixtures/lumiplan-sample.html', 'utf8');

describe('bulletin Lumiplan', () => {
  const report = parseLumiplan(sample);

  it('date de mise à jour et secteurs (noms remis en forme)', () => {
    expect(report.updatedAt).toBe('27/02/2027 à 08:15');
    expect(report.sectors.map((s) => s.name)).toEqual(['Le Molanes', 'Pra Loup 1500']);
  });

  it('remontées : nom, type, horaires et état', () => {
    const [chairlift, tow] = report.sectors[0].pois;
    expect(chairlift).toMatchObject({
      name: 'TSD DU MOLANES',
      kind: 'lift',
      hours: '09:00 – 16:45',
      status: 'open',
    });
    expect(liftTypeLabel(chairlift.type)).toBe('Télésiège débrayable');
    expect(tow).toMatchObject({ name: 'TK L’ADRET', kind: 'lift', hours: null, status: 'delayed' });
  });

  it('pistes de ski alpin avec leur couleur ; les autres activités à part', () => {
    const [run, path] = report.sectors[0].pois.slice(2);
    expect(run).toMatchObject({ kind: 'run', difficulty: 'red', status: 'closed' });
    expect(path.kind).toBe('other');
  });

  it('compte des ouvertures (sans les activités hors ski alpin)', () => {
    expect(countOpen(report)).toEqual({
      lifts: { open: 1, total: 2 },
      runs: { open: 1, total: 2 },
    });
    expect(outOfSeason(report)).toBe(false);
  });

  it('page sans liste (hors saison ou format inattendu)', () => {
    const empty = parseLumiplan('<p>Mis à jour le 04/12/2026 à 13:08</p>');
    expect(empty.sectors).toEqual([]);
    expect(outOfSeason(empty)).toBe(true);
  });
});
