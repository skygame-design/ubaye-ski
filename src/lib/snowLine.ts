// Limite pluie-neige : à partir de l'isotherme 0 °C (altitude où il fait 0 °C), on estime
// l'altitude au-dessus de laquelle les précipitations tombent en neige. Fonctions pures, testées.

/**
 * Écart habituel entre l'isotherme 0 °C et la limite pluie-neige : la neige fond en tombant
 * sur environ 300 m sous l'isotherme (règle des prévisionnistes de montagne).
 */
export const SNOW_LINE_OFFSET_M = 300;

/** Précipitations (mm) à partir desquelles on parle de pluie ou de neige prévue. */
export const WET_DAY_MM = 1;

export interface SnowLine {
  /** Isotherme 0 °C (m). */
  freezingLevel: number;
  /** Limite pluie-neige estimée (m), arrondie à 100 m. */
  limit: number;
  /** Des précipitations sont prévues ce jour-là. */
  wet: boolean;
  /** Altitudes du domaine sous la limite (pluie possible) si des précipitations sont prévues. */
  rainyElevations: number[];
}

/**
 * Isotherme et limite pluie-neige du jour.
 * `elevations` : altitudes de la station (bas, haut…) ; `precipitation` : cumul du jour (mm).
 */
export function snowLine(
  freezingLevel: number | null,
  precipitation: number | null,
  elevations: number[],
): SnowLine | null {
  if (freezingLevel === null) return null;
  const limit = Math.max(0, Math.round((freezingLevel - SNOW_LINE_OFFSET_M) / 100) * 100);
  const wet = (precipitation ?? 0) >= WET_DAY_MM;
  return {
    freezingLevel: Math.round(freezingLevel / 100) * 100,
    limit,
    wet,
    rainyElevations: wet ? elevations.filter((e) => e < limit) : [],
  };
}
