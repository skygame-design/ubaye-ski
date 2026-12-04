// Texte du résumé à partager (bouton « Partager ») : meilleure option du jour et du lendemain,
// score et neige fraîche de chaque station. Fonction pure, testée dans shareText.test.ts.
import { bestOptionOn, type StationDay, type StationSummary } from './summary';

/** Adresse publique de l'appli, ajoutée à la fin du message. */
export const APP_URL = 'https://skygame-design.github.io/ubaye-ski/';

function longDay(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** Neige fraîche la plus forte des altitudes de la station (cm, arrondie). */
function freshSnow(day: StationDay): number {
  return Math.round(Math.max(0, ...day.levels.map((l) => l.day.snowfall ?? 0)));
}

function stationLine(summary: StationSummary, date: string): string | null {
  const day = summary.days.find((d) => d.date === date);
  if (!day) return null;
  const snow = freshSnow(day);
  return `• ${summary.station.name} : ${day.score}/100${snow > 0 ? ` · ❄️ ${snow} cm de fraîche` : ''}`;
}

function dayBlock(summaries: StationSummary[], date: string, title: string): string[] {
  const best = bestOptionOn(summaries, date);
  if (!best) return [];
  const lines = summaries
    .map((s) => stationLine(s, date))
    .filter((line): line is string => line !== null);
  return [
    `${title} (${longDay(date)}) : ${best.station.name} ${best.stationDay.score}/100, le mieux en ${best.levelDay.level.label.toLowerCase()} (${best.levelDay.level.elevation} m)`,
    ...lines,
  ];
}

export function buildShareText(summaries: StationSummary[], today: string): string {
  const dates = summaries.find((s) => s.days.length > 0)?.days.map((d) => d.date) ?? [];
  const tomorrow = dates[dates.indexOf(today) + 1];
  const blocks = [
    dayBlock(summaries, today, '⛷️ Aujourd’hui'),
    tomorrow ? dayBlock(summaries, tomorrow, '📅 Demain') : [],
  ].filter((block) => block.length > 0);
  return ['❄️ Ubaye Ski – neige et météo', ...blocks.map((b) => b.join('\n')), APP_URL].join(
    '\n\n',
  );
}
