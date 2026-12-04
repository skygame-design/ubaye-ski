// Met à jour l'historique des données (public/history/AAAA.json) à partir de l'archive des
// prévisions Open-Meteo. Lancé chaque nuit par .github/workflows/history.yml.
//
// Utilisation :
//   node scripts/update-history.mjs                        → les 3 derniers jours (jusqu'à hier)
//   node scripts/update-history.mjs 2025-11-01 2026-11-30  → une période (remplissage initial)
// (dans une session Claude Code, ajouter NODE_USE_ENV_PROXY=1 devant la commande).
//
// Le code de l'appli est réutilisé tel quel (Node lit directement les fichiers TypeScript).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import {
  addSnowfallModels,
  buildHistoryUrl,
  buildModelsUrl,
  parseForecastResponse,
} from '../src/lib/api.ts';
import { addToHistory, sortedHistory } from '../src/lib/history.ts';

const HISTORY_DIR = 'public/history';
/** Taille des paquets de jours demandés à l'API (limite les erreurs et le poids des réponses). */
const CHUNK_DAYS = 31;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const stations = JSON.parse(readFileSync('src/data/stations.json', 'utf8'));

/** Date du jour à Paris (AAAA-MM-JJ) décalée de `offset` jours. */
function parisDate(offset) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  return addDays(today, offset);
}

function addDays(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const [start = parisDate(-3), end = parisDate(-1)] = process.argv.slice(2).filter(Boolean);
if (!DATE.test(start) || !DATE.test(end) || start > end) {
  console.error(`Dates invalides : « ${start} » → « ${end} » (format AAAA-MM-JJ attendu).`);
  process.exit(1);
}

/** Fichiers existants, à compléter. */
const files = new Map();
function loadYear(year) {
  if (files.has(year)) return;
  const path = `${HISTORY_DIR}/${year}.json`;
  if (existsSync(path)) files.set(year, JSON.parse(readFileSync(path, 'utf8')));
}

let from = start;
while (from <= end) {
  const to = [addDays(from, CHUNK_DAYS - 1), end].sort()[0];
  const response = await fetch(buildHistoryUrl(stations, from, to));
  const json = await response.json();
  if (!response.ok || json.error) {
    console.error(`Erreur Open-Meteo (${response.status}) pour ${from} → ${to} : ${json.reason ?? ''}`);
    process.exit(1);
  }
  let bundle = parseForecastResponse(json, stations, new Date());
  // Neige fraîche = moyenne des modèles AROME / ECMWF / ICON (comme dans l'appli).
  const models = await fetch(buildModelsUrl(stations, { start: from, end: to }));
  if (models.ok) bundle = addSnowfallModels(bundle, await models.json());
  else console.log(`  (modèles indisponibles pour ${from} → ${to} : neige du modèle principal)`);
  for (const year of new Set([from, to].map((d) => Number(d.slice(0, 4))))) loadYear(year);
  addToHistory(files, bundle.forecasts);
  console.log(`${from} → ${to} : ${bundle.forecasts[0].days.length} jours × ${bundle.forecasts.length} points`);
  from = addDays(to, 1);
}

mkdirSync(HISTORY_DIR, { recursive: true });
for (const [year, file] of files) {
  // Une ligne par jour : fichier compact mais lisible dans les différences git.
  const sorted = sortedHistory(file);
  const lines = Object.entries(sorted.data).map(
    ([key, days]) =>
      `    ${JSON.stringify(key)}: {\n${Object.entries(days)
        .map(([date, values]) => `      ${JSON.stringify(date)}: ${JSON.stringify(values)}`)
        .join(',\n')}\n    }`,
  );
  const text = `{\n  "year": ${year},\n  "fields": ${JSON.stringify(sorted.fields)},\n  "data": {\n${lines.join(',\n')}\n  }\n}\n`;
  writeFileSync(`${HISTORY_DIR}/${year}.json`, text);
  console.log(`${HISTORY_DIR}/${year}.json enregistré.`);
}
