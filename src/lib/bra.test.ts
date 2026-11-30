import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { maxRisk, parseBra, riskLabel, thicknessAt } from './bra';

/** Vrais bulletins Météo-France de l'Ubaye (texte extrait par pdftotext). */
function bra(date: string) {
  const read = (kind: string) =>
    readFileSync(new URL(`./fixtures/bra-ubaye-${date}.${kind}.txt`, import.meta.url), 'utf8');
  return parseBra('Ubaye', read('layout'), read('raw'));
}

describe('parseBra (vrais bulletins de l’Ubaye)', () => {
  it('20 décembre 2024 : risque, dates, épaisseur, enneigement continu', () => {
    const b = bra('20241220');
    expect(b.writtenOn).toBe('vendredi 20 décembre 2024 à 16h');
    expect(b.writtenDate).toBe('2024-12-20');
    expect(b.validFor).toBe('SAMEDI 21 DÉCEMBRE');
    expect(b.title).toBe('QUELQUES PLAQUES FACILES À DÉCLENCHER EN ALTITUDE');
    expect(b.riskText).toBe('Au-dessus de 2400m indice de risque limité, plus bas indice faible.');
    expect(b.riskMax).toBe(2);
    expect(b.observed).toBeNull();
    expect(b.thickness).toEqual([
      { altitude: 2500, north: 55, south: 40 },
      { altitude: 2000, north: 30, south: 0 },
      { altitude: 1500, north: 5, south: 0 },
    ]);
    expect(b.continuousSnow).toEqual({ north: 1500, south: 2100 });
  });

  it('20 mars 2025 : phrase de risque courte, hauteurs observées à Praloup et au Sauze', () => {
    const b = bra('20250320');
    expect(b.riskText).toBe('Indice de risque limité.');
    expect(b.riskMax).toBe(2);
    expect(b.observed).toContain('94 cm au Sauze (2100m) et 126 cm à Praloup (2140 m)');
    expect(b.thickness[0]).toEqual({ altitude: 2500, north: 130, south: 70 });
    expect(b.continuousSnow).toEqual({ north: 1600, south: 1800 });
  });

  it('12 avril 2025 : risque plus fort en bas (neige humide)', () => {
    const b = bra('20250412');
    expect(b.riskText).toBe('Au-dessus de 2600m indice de risque limité, plus bas indice marqué.');
    expect(b.riskMax).toBe(3);
    expect(b.validFor).toBe('DIMANCHE 13 AVRIL');
  });
});

describe('indices de risque', () => {
  it('prend le plus fort cité, sans confondre « très fort » et « fort »', () => {
    expect(maxRisk('indice de risque très fort')).toBe(5);
    expect(maxRisk('Au-dessus de 2000m indice fort, plus bas indice marqué.')).toBe(4);
    expect(maxRisk('rien')).toBeNull();
    expect(riskLabel(3)).toBe('marqué');
  });
});

describe('thicknessAt', () => {
  const rows = [
    { altitude: 2500, north: 90, south: 40 },
    { altitude: 2000, north: 50, south: 10 },
    { altitude: 1500, north: 0, south: 0 },
  ];

  it('interpole entre les altitudes du bulletin', () => {
    expect(thicknessAt(rows, 2000, 'north')).toBe(50);
    expect(thicknessAt(rows, 2250, 'north')).toBe(70);
    expect(thicknessAt(rows, 2250, 'both')).toBe(48);
  });

  it('prolonge au-dessus et en dessous, sans valeur négative', () => {
    expect(thicknessAt(rows, 2600, 'north')).toBe(98);
    expect(thicknessAt(rows, 1135, 'north')).toBe(0);
    expect(thicknessAt([], 2000, 'north')).toBeNull();
  });
});
