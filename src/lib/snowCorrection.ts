// Recalage de la neige au sol du modèle météo sur les épaisseurs mesurées par Météo-France
// (bulletin d'avalanche). Le modèle sous-estime fortement la neige en montagne ; on garde son
// évolution (chutes, fonte) mais on la fait partir de la hauteur observée.
// Fonctions pures, testées dans snowCorrection.test.ts.
import { thicknessAt, type BraSummary } from './bra';
import type { ForecastBundle, Station } from './types';

/** Âge maximal du bulletin pour s'en servir (jours). */
export const MAX_BULLETIN_AGE_DAYS = 3;

export type Side = 'north' | 'south' | 'both';

/** Recalage appliqué à une altitude d'une station (pour l'afficher). */
export interface Correction {
  stationId: string;
  levelId: string;
  /** Épaisseur Météo-France à cette altitude, sur le versant de la station (cm). */
  observed: number;
  /** Écart ajouté au modèle (cm). */
  offset: number;
  side: Side;
  writtenOn: string | null;
}

/**
 * Versant dominant d'une station d'après l'exposition de ses secteurs (moyenne des directions) :
 * « north » si les pentes regardent plutôt vers le nord, « south » sinon, « both » si inconnu.
 */
export function stationSide(station: Station): Side {
  const sectors = station.sectors ?? [];
  if (sectors.length === 0) return 'both';
  // Composante nord-sud moyenne : positive si les pentes regardent plutôt vers le nord.
  const northward = sectors.reduce((sum, s) => sum + Math.cos((s.aspect * Math.PI) / 180), 0);
  return northward >= 0 ? 'north' : 'south';
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

/** Prévisions avec la neige au sol recalée, et la liste des recalages appliqués. */
export function correctSnowDepth(
  bundle: ForecastBundle,
  stations: Station[],
  bulletins: Record<string, BraSummary | null>,
  today: string,
): { bundle: ForecastBundle; corrections: Correction[] } {
  const corrections: Correction[] = [];
  const forecasts = bundle.forecasts.map((forecast) => {
    const station = stations.find((s) => s.id === forecast.stationId);
    const bra = station?.avalancheMassif ? bulletins[station.avalancheMassif] : null;
    if (!station || !bra?.available || !bra.writtenDate) return forecast;
    const age = daysBetween(bra.writtenDate, today);
    if (age < 0 || age > MAX_BULLETIN_AGE_DAYS) return forecast;

    const side = stationSide(station);
    const observed = thicknessAt(bra.thickness, forecast.elevation, side);
    // Hauteur du modèle le jour du bulletin (ou aujourd'hui s'il n'est plus dans les données).
    const model =
      forecast.days.find((d) => d.date === bra.writtenDate) ??
      forecast.days.find((d) => d.date === today);
    if (observed === null || model?.snowDepth == null) return forecast;

    const offset = observed - model.snowDepth;
    corrections.push({
      stationId: station.id,
      levelId: forecast.levelId,
      observed,
      offset: Math.round(offset),
      side,
      writtenOn: bra.writtenOn,
    });
    return {
      ...forecast,
      days: forecast.days.map((day) => ({
        ...day,
        snowDepth: day.snowDepth === null ? null : Math.max(0, Math.round(day.snowDepth + offset)),
      })),
    };
  });
  return { bundle: { ...bundle, forecasts }, corrections };
}
