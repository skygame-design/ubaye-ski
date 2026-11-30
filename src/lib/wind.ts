// Conseils selon le vent : quel versant, quelle altitude, quels secteurs privilégier.
// Fonctions pures, testées dans wind.test.ts.
//
// Principe : le vent « vient de » une direction. Les pentes orientées dans la direction opposée
// (sous le vent) sont abritées, et c'est souvent là que le vent dépose la neige.
import type { LevelDay } from './summary';
import type { Sector } from './types';

/** Les 8 directions, dans l'ordre des degrés (0 = nord). */
const DIRECTIONS = [
  'nord',
  'nord-est',
  'est',
  'sud-est',
  'sud',
  'sud-ouest',
  'ouest',
  'nord-ouest',
];

/** En dessous de ces rafales, le vent ne gêne pas : tous les versants conviennent. */
export const LIGHT_WIND_KMH = 25;

/** Écart de rafales (bas / haut) à partir duquel on conseille le bas du domaine. */
const ALTITUDE_GAP_KMH = 15;

/** Tolérance pour qu'un secteur soit considéré comme abrité (± 67,5° : 3 directions sur 8). */
const SHELTER_TOLERANCE = 67.5;

/** Ramène un angle entre 0 et 360 degrés. */
function normalize(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Nom de la direction la plus proche : 315 → « nord-ouest ». */
export function compassName(degrees: number): string {
  return DIRECTIONS[Math.round(normalize(degrees) / 45) % 8];
}

/** Écart entre deux directions, de 0 à 180 degrés. */
export function angleBetween(a: number, b: number): number {
  const diff = Math.abs(normalize(a) - normalize(b));
  return diff > 180 ? 360 - diff : diff;
}

/** Orientation des pentes abritées d'un vent venant de `windFrom` (le côté opposé). */
export function shelteredAspect(windFrom: number): number {
  return normalize(windFrom + 180);
}

export interface WindAdvice {
  /** Vent faible : pas de versant à éviter. */
  light: boolean;
  /** Direction d'où vient le vent (« nord-ouest »), null si inconnue. */
  windFrom: string | null;
  /** Rafales maximales sur la station (km/h). */
  gustMax: number | null;
  /** Versant abrité à privilégier (« sud-est »), null si vent faible ou direction inconnue. */
  shelteredSide: string | null;
  /** Conseil d'altitude quand le vent est nettement plus fort en haut. */
  preferLowLevel: boolean;
  /** Secteurs abrités (si leurs orientations sont renseignées dans stations.json). */
  shelteredSectors: string[];
  /** Aucun secteur abrité : celui dont l'exposition est la plus proche du versant abrité. */
  leastExposedSector: string | null;
}

/**
 * Conseil de vent pour une station et un jour.
 * La direction retenue est celle de l'altitude la plus haute (moins perturbée par le relief).
 */
export function windAdvice(levels: LevelDay[], sectors: Sector[] = []): WindAdvice {
  const gusts = levels.map((l) => l.day.gustMax).filter((g): g is number => g !== null);
  const gustMax = gusts.length > 0 ? Math.max(...gusts) : null;
  const top = levels[levels.length - 1]?.day;
  const direction = top?.windDirection ?? null;
  const light = gustMax !== null && gustMax < LIGHT_WIND_KMH;

  const lowGust = levels[0]?.day.gustMax ?? null;
  const highGust = top?.gustMax ?? null;
  const preferLowLevel =
    levels.length > 1 &&
    lowGust !== null &&
    highGust !== null &&
    highGust >= 40 &&
    highGust - lowGust >= ALTITUDE_GAP_KMH;

  if (direction === null || light) {
    return {
      light,
      windFrom: direction === null ? null : compassName(direction),
      gustMax,
      shelteredSide: null,
      preferLowLevel,
      shelteredSectors: [],
      leastExposedSector: null,
    };
  }

  const aspect = shelteredAspect(direction);
  const sheltered = sectors.filter(
    (sector) => angleBetween(sector.aspect, aspect) <= SHELTER_TOLERANCE,
  );
  const leastExposed = [...sectors].sort(
    (a, b) => angleBetween(a.aspect, aspect) - angleBetween(b.aspect, aspect),
  )[0];
  return {
    light,
    windFrom: compassName(direction),
    gustMax,
    shelteredSide: compassName(aspect),
    preferLowLevel,
    shelteredSectors: sheltered.map((sector) => sector.name),
    leastExposedSector: sheltered.length === 0 && leastExposed ? leastExposed.name : null,
  };
}
