// Données de test communes : stations fictives et réponse type d'Open-Meteo.
import type { Station } from './types';

export const TEST_STATIONS: Station[] = [
  {
    id: 'pra-loup',
    name: 'Pra Loup',
    latitude: 44.37,
    longitude: 6.6,
    levels: [
      { id: 'low', label: 'Bas', elevation: 1600 },
      { id: 'high', label: 'Haut', elevation: 2500 },
    ],
  },
  {
    id: 'barcelonnette',
    name: 'Barcelonnette',
    latitude: 44.39,
    longitude: 6.65,
    levels: [{ id: 'valley', label: 'Vallée', elevation: 1135 }],
  },
];

/** Les 24 heures d'une journée au format de l'API (« 2027-02-27T09:00 »). */
function hoursOf(date: string): string[] {
  return Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, '0')}:00`);
}

/** Série horaire : `skiValue` de 9 h à 17 h, `otherValue` le reste du temps. */
function hourlySeries(skiValue: number, otherValue: number): number[] {
  return Array.from({ length: 24 }, (_, h) => (h >= 9 && h <= 17 ? skiValue : otherValue));
}

/** Réponse Open-Meteo pour un lieu, sur 2 jours (seul le 1er a des données horaires). */
export function makeLocation() {
  return {
    latitude: 44.39,
    longitude: 6.65,
    elevation: 1135,
    timezone: 'Europe/Paris',
    daily: {
      time: ['2027-02-27', '2027-02-28'],
      weather_code: [73, 0],
      snowfall_sum: [12.6, 0] as (number | null)[],
      precipitation_sum: [9, 0],
      rain_sum: [0, 0],
      temperature_2m_min: [-9.5, -12],
      temperature_2m_max: [-2.1, -1],
      wind_speed_10m_max: [25, 10],
      wind_gusts_10m_max: [48, 20],
      wind_direction_10m_dominant: [315, 180],
      sunshine_duration: [18000, 30000],
    },
    hourly: {
      time: hoursOf('2027-02-27'),
      snow_depth: hourlySeries(0.8, 2),
      cloud_cover: hourlySeries(40, 100),
      visibility: hourlySeries(2000, 100),
      freezing_level_height: hourlySeries(1800, 3000),
      temperature_2m: hourlySeries(-4, -9),
      snowfall: hourlySeries(1.4, 0),
      wind_gusts_10m: hourlySeries(30, 12),
      wind_speed_10m: hourlySeries(20, 5),
    },
  };
}
