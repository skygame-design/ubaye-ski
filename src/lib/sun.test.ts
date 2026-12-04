import { describe, expect, it } from 'vitest';
import { parisTime, sectorsSun, slopeLit, sunPosition, sunTimes } from './sun';

const BARCELONNETTE = { lat: 44.39, lon: 6.65 };

/** Minutes depuis minuit (heure de Paris). */
function minutes(date: Date | null): number {
  const [h, m] = date!
    .toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
    .split(':');
  return Number(h) * 60 + Number(m);
}

describe('soleil', () => {
  it('lever et coucher à Barcelonnette (à 10 min près)', () => {
    const winter = sunTimes('2026-12-21', BARCELONNETTE.lat, BARCELONNETTE.lon);
    expect(Math.abs(minutes(winter.sunrise) - (8 * 60 + 5))).toBeLessThanOrEqual(10);
    expect(Math.abs(minutes(winter.sunset) - (16 * 60 + 54))).toBeLessThanOrEqual(10);
    const summer = sunTimes('2027-06-21', BARCELONNETTE.lat, BARCELONNETTE.lon);
    expect(Math.abs(minutes(summer.sunrise) - (5 * 60 + 52))).toBeLessThanOrEqual(10);
  });

  it('à midi solaire, le soleil est plein sud et bas en hiver', () => {
    const noon = sunPosition(
      new Date('2026-12-21T11:32:00Z'),
      BARCELONNETTE.lat,
      BARCELONNETTE.lon,
    );
    expect(Math.abs(noon.azimuth - 180)).toBeLessThan(3);
    expect(noon.altitude).toBeGreaterThan(20);
    expect(noon.altitude).toBeLessThan(24);
  });

  it('une pente éclairée doit faire face au soleil', () => {
    const lowSouthSun = { altitude: 20, azimuth: 180 };
    expect(slopeLit(lowSouthSun, 180)).toBe(true);
    expect(slopeLit(lowSouthSun, 0)).toBe(false);
    expect(slopeLit({ altitude: -2, azimuth: 180 }, 180)).toBe(false);
  });

  it('secteurs en décembre : est le matin, ouest l’après-midi, nord à l’ombre', () => {
    const result = sectorsSun('2026-12-21', 44.37, 6.6, [
      { name: 'Ouest', aspect: 270 },
      { name: 'Nord', aspect: 0 },
      { name: 'Est', aspect: 90 },
    ]);
    expect(result.map((s) => s.name)).toEqual(['Est', 'Ouest', 'Nord']);
    const [east, west, north] = result;
    expect(minutes(east.to)).toBeLessThan(15 * 60);
    expect(minutes(west.from)).toBeGreaterThan(10 * 60);
    expect(north.from).toBeNull();
  });

  it('heure écrite à la française', () => {
    expect(parisTime(new Date('2026-12-21T07:05:00Z'))).toBe('8 h 05');
  });
});
