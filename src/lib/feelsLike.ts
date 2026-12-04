// Température ressentie : refroidissement éolien (« wind chill »), formule d'Environnement
// Canada utilisée aussi par Météo-France. Le vent emporte la chaleur du corps : par −5 °C et
// 40 km/h de vent, on ressent environ −14 °C. Fonction pure, testée dans feelsLike.test.ts.

/** Au-dessus de cette température, le refroidissement éolien ne s'applique pas (°C). */
export const WIND_CHILL_MAX_TEMP = 10;
/** En dessous de ce vent, il est négligeable (km/h). */
export const WIND_CHILL_MIN_WIND = 4.8;

/**
 * Température ressentie (°C) pour une température (°C) et un vent moyen à 10 m (km/h).
 * Sans vent ou par temps doux, c'est la température elle-même. Null si une donnée manque.
 */
export function feelsLike(temperature: number | null, wind: number | null): number | null {
  if (temperature === null || wind === null) return null;
  if (temperature > WIND_CHILL_MAX_TEMP || wind < WIND_CHILL_MIN_WIND) return temperature;
  const v = wind ** 0.16;
  const chill = 13.12 + 0.6215 * temperature - 11.37 * v + 0.3965 * temperature * v;
  // La formule ne doit jamais donner plus chaud que la température réelle.
  return Math.min(temperature, Math.round(chill * 10) / 10);
}
