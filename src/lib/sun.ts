// Soleil sur les pistes : position du soleil (calcul astronomique, sans appel réseau), heures de
// lever et de coucher, et plage d'ensoleillement de chaque secteur selon l'orientation de ses
// pentes. Estimation sans relief : l'ombre des montagnes voisines n'est pas comptée.
// Formules astronomiques simplifiées (précision de l'ordre de la minute), fonctions testées.
import type { Sector } from './types';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
/** Jour julien du 1er janvier 1970 et de l'époque J2000. */
const J1970 = 2_440_588;
const J2000 = 2_451_545;
/** Inclinaison de l'axe de la Terre. */
const OBLIQUITY = RAD * 23.4397;

/** Pente typique d'une piste (degrés), pour savoir si le soleil l'éclaire. */
export const SLOPE_DEG = 25;
/** Hauteur du soleil sous laquelle on le considère couché (réfraction comprise), en degrés. */
const SUNRISE_ALTITUDE = -0.833;
/** Pas de calcul sur la journée (minutes). */
const STEP_MIN = 5;

export interface SunPosition {
  /** Hauteur au-dessus de l'horizon (degrés). */
  altitude: number;
  /** Direction depuis le nord, dans le sens des aiguilles d'une montre (degrés, 90 = est). */
  azimuth: number;
}

export function sunPosition(date: Date, latitude: number, longitude: number): SunPosition {
  const days = date.getTime() / DAY_MS - 0.5 + J1970 - J2000;
  const meanAnomaly = RAD * (357.5291 + 0.98560028 * days);
  const center =
    RAD *
    (1.9148 * Math.sin(meanAnomaly) +
      0.02 * Math.sin(2 * meanAnomaly) +
      0.0003 * Math.sin(3 * meanAnomaly));
  const eclipticLongitude = meanAnomaly + center + RAD * 102.9372 + Math.PI;
  const declination = Math.asin(Math.sin(OBLIQUITY) * Math.sin(eclipticLongitude));
  const rightAscension = Math.atan2(
    Math.sin(eclipticLongitude) * Math.cos(OBLIQUITY),
    Math.cos(eclipticLongitude),
  );
  const siderealTime = RAD * (280.16 + 360.9856235 * days) + RAD * longitude;
  const hourAngle = siderealTime - rightAscension;
  const phi = RAD * latitude;
  const altitude = Math.asin(
    Math.sin(phi) * Math.sin(declination) +
      Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle),
  );
  // Azimut mesuré depuis le sud par la formule, ramené au nord.
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
  );
  return {
    altitude: altitude / RAD,
    azimuth: (((fromSouth / RAD + 180) % 360) + 360) % 360,
  };
}

/** Heure de Paris « 7 h 52 » d'un instant. */
export function parisTime(date: Date): string {
  const [h, m] = date
    .toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' })
    .split(':');
  return `${Number(h)}\u00a0h\u00a0${m}`;
}

/** Instants de la journée `date` (AAAA-MM-JJ, heure de Paris), toutes les 5 minutes. */
function dayInstants(date: string): Date[] {
  // Minuit à Paris = 23 h ou 22 h UTC la veille : on balaie large puis on garde la bonne date.
  const start = new Date(`${date}T00:00:00Z`).getTime() - 3 * 3600_000;
  const instants: Date[] = [];
  for (let t = start; t < start + 27 * 3600_000; t += STEP_MIN * 60_000) {
    const instant = new Date(t);
    if (instant.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) === date) {
      instants.push(instant);
    }
  }
  return instants;
}

export interface SunDay {
  sunrise: Date | null;
  sunset: Date | null;
}

/** Lever et coucher du soleil (horizon dégagé) pour la date donnée. */
export function sunTimes(date: string, latitude: number, longitude: number): SunDay {
  const up = dayInstants(date).filter(
    (t) => sunPosition(t, latitude, longitude).altitude > SUNRISE_ALTITUDE,
  );
  return { sunrise: up[0] ?? null, sunset: up[up.length - 1] ?? null };
}

/**
 * Le soleil éclaire-t-il une pente de `slope` degrés orientée vers `aspect` ?
 * (Le rayon arrive sur la pente si l'angle avec sa perpendiculaire est inférieur à 90°.)
 */
export function slopeLit(sun: SunPosition, aspect: number, slope = SLOPE_DEG): boolean {
  if (sun.altitude <= 0) return false;
  const incidence =
    Math.sin(sun.altitude * RAD) * Math.cos(slope * RAD) +
    Math.cos(sun.altitude * RAD) * Math.sin(slope * RAD) * Math.cos((sun.azimuth - aspect) * RAD);
  return incidence > 0.05;
}

export interface SectorSun {
  name: string;
  aspect: number;
  /** Début et fin de la plage au soleil (null : à l'ombre toute la journée). */
  from: Date | null;
  to: Date | null;
}

/** Plage d'ensoleillement de chaque secteur, triée de la plus matinale à la plus tardive. */
export function sectorsSun(
  date: string,
  latitude: number,
  longitude: number,
  sectors: Sector[],
): SectorSun[] {
  const positions = dayInstants(date).map((t) => ({
    t,
    sun: sunPosition(t, latitude, longitude),
  }));
  return sectors
    .map((sector) => {
      const lit = positions.filter((p) => slopeLit(p.sun, sector.aspect));
      return {
        name: sector.name,
        aspect: sector.aspect,
        from: lit[0]?.t ?? null,
        to: lit[lit.length - 1]?.t ?? null,
      };
    })
    .sort((a, b) => (a.from?.getTime() ?? Infinity) - (b.from?.getTime() ?? Infinity));
}
