// Conversions d'unités pour l'affichage (les calculs restent en °C et km/h).
import type { TemperatureUnit, WindUnit } from './settings';

export function convertTemperature(celsius: number, unit: TemperatureUnit): number {
  return unit === 'fahrenheit' ? (celsius * 9) / 5 + 32 : celsius;
}

export function convertWind(kmh: number, unit: WindUnit): number {
  return unit === 'ms' ? kmh / 3.6 : kmh;
}

export function temperatureSymbol(unit: TemperatureUnit): string {
  return unit === 'fahrenheit' ? '°F' : '°C';
}

export function windSymbol(unit: WindUnit): string {
  return unit === 'ms' ? 'm/s' : 'km/h';
}
