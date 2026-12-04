// Bandeau « Maintenant » : conditions de l'heure en cours pour chaque station (température en bas
// et en haut du domaine, temps qu'il fait, rafales). Fonction pure, testée dans now.test.ts.
import type { ForecastBundle, HourForecast, Station } from './types';

export interface LevelNow {
  label: string;
  elevation: number;
  hour: HourForecast;
}

export interface StationNow {
  station: Station;
  colorIndex: number;
  /** Altitudes de la plus basse à la plus haute. */
  levels: LevelNow[];
}

/** Heure en cours à Paris, au format des données horaires : « 2026-12-04T14:00 ». */
export function currentHourKey(now: Date = new Date()): string {
  const date = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const hour = now.toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    hour12: false,
  });
  return `${date}T${hour.slice(0, 2)}:00`;
}

/** Conditions de l'heure `hourKey` pour chaque station (stations sans données ignorées). */
export function currentConditions(
  bundle: ForecastBundle,
  stations: Station[],
  hourKey: string,
): StationNow[] {
  return stations.flatMap((station, index) => {
    const levels = station.levels.flatMap((level) => {
      const forecast = bundle.forecasts.find(
        (f) => f.stationId === station.id && f.levelId === level.id,
      );
      const hour = forecast?.hours?.find((h) => h.time === hourKey);
      return hour ? [{ label: level.label, elevation: level.elevation, hour }] : [];
    });
    return levels.length ? [{ station, colorIndex: station.colorIndex ?? index, levels }] : [];
  });
}
