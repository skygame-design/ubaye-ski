// Cohérence de stations.json (fichier fait pour être complété à la main).
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Station } from '../lib/types';
import stationsData from './stations.json';

const stations = stationsData as Station[];
/** Massifs d'avalanche connus du script de récupération et de l'appli. */
const MASSIFS = ['ubaye', 'haut-var-haut-verdon'];

describe('stations.json', () => {
  it('identifiants uniques, coordonnées dans les Alpes du Sud, altitudes croissantes', () => {
    expect(new Set(stations.map((s) => s.id)).size).toBe(stations.length);
    for (const s of stations) {
      expect(s.latitude).toBeGreaterThan(44);
      expect(s.latitude).toBeLessThan(44.6);
      expect(s.longitude).toBeGreaterThan(6.4);
      expect(s.longitude).toBeLessThan(7);
      const elevations = s.levels.map((l) => l.elevation);
      expect(elevations).toEqual([...elevations].sort((a, b) => a - b));
    }
  });

  it('liens webcams en https, massifs connus, secteurs valides', () => {
    for (const s of stations) {
      if (s.webcams) {
        expect(s.webcams.page).toMatch(/^https:\/\//);
        for (const cam of s.webcams.cameras) {
          // Chaque caméra a exactement une source : image ou lecteur, en https.
          expect([cam.image, cam.embed].filter(Boolean)).toHaveLength(1);
          expect(cam.image ?? cam.embed).toMatch(/^https:\/\//);
        }
      }
      if (s.avalancheMassif) expect(MASSIFS).toContain(s.avalancheMassif);
      for (const sector of s.sectors ?? []) {
        expect(sector.aspect).toBeGreaterThanOrEqual(0);
        expect(sector.aspect).toBeLessThan(360);
      }
    }
  });

  it('chaque station a une couleur différente (bleu, jaune, turquoise ou rouge)', () => {
    const colors = stations.map((s, i) => s.colorIndex ?? i);
    expect(new Set(colors).size).toBe(stations.length);
    for (const c of colors) expect([0, 1, 2, 3]).toContain(c);
  });

  it('Espace Lumière : La Foux, ses 5 secteurs IGN et son massif', () => {
    const foux = stations.find((s) => s.id === 'la-foux')!;
    expect(foux.sectors).toHaveLength(5);
    expect(foux.avalancheMassif).toBe('haut-var-haut-verdon');
    expect(foux.pisteMap?.image).toBe('plans/la-foux.webp');
  });

  it('infos pratiques : liens https et numéros de téléphone à 10 chiffres', () => {
    for (const s of stations) {
      const info = s.info;
      if (!info) continue;
      for (const url of [info.statusPage, info.skipass, info.tourismOffice?.url]) {
        if (url) expect(url, s.id).toMatch(/^https:\/\//);
      }
      if (info.tourismOffice) {
        expect(info.tourismOffice.phone.replace(/\s/g, ''), s.id).toMatch(/^0\d{9}$/);
      }
    }
  });

  it('chaque logo existe dans public/', () => {
    for (const s of stations) {
      if (s.logo) expect(existsSync(`public/${s.logo}`), s.logo).toBe(true);
    }
  });
});
