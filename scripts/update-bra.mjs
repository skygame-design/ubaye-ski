// Récupère le dernier bulletin d'avalanche Météo-France (BERA) de chaque massif des stations,
// et le prépare pour l'appli dans public/bra/<massif>/ :
//   bulletin.pdf, page-1.jpg, page-2.jpg (images pour l'APK) et bulletin.json (résumé).
// Source : données publiques Météo-France, sans clé (donneespubliques.meteofrance.fr).
// Lancé par .github/workflows/deploy.yml avant la compilation du site.
// Hors saison (environ mi-décembre à fin avril) ou en cas d'erreur : bulletin.json indique
// « pas de bulletin », sans faire échouer la publication du site.
//
// Prérequis : pdftotext et pdftoppm (paquet poppler-utils). Utilisation :
//   node scripts/update-bra.mjs   (dans Claude Code : NODE_USE_ENV_PROXY=1 devant)
//   BRA_DATE=20250320 node scripts/update-bra.mjs   → bulletin de ce jour-là (pour tester)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { noBra, parseBra } from '../src/lib/bra.ts';

const BASE = 'https://donneespubliques.meteofrance.fr/donnees_libres/Pdf/BRA';
/** Nom des massifs chez Météo-France (identifiant utilisé dans stations.json → nom officiel). */
const MASSIF_NAMES = { ubaye: 'UBAYE', 'haut-var-haut-verdon': 'HAUT-VAR-HAUT-VERDON' };

const stations = JSON.parse(readFileSync('src/data/stations.json', 'utf8'));
const massifs = [...new Set(stations.map((s) => s.avalancheMassif).filter(Boolean))];

/** Test : BRA_DATE=20250320 fait comme si on était ce jour-là (bulletins d'une saison passée). */
const reference = process.env.BRA_DATE
  ? Date.parse(`${process.env.BRA_DATE.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')}T12:00:00Z`)
  : Date.now();

/** Date à Paris (AAAAMMJJ) décalée de `offset` jours. */
function parisDay(offset) {
  const d = new Date(reference + offset * 86400000);
  return d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }).replaceAll('-', '');
}

/** Dernier bulletin publié pour un massif (aujourd'hui, sinon les 2 jours précédents). */
async function latestBulletin(officialName) {
  for (const offset of [0, -1, -2]) {
    const response = await fetch(`${BASE}/bra.${parisDay(offset)}.json`, { redirect: 'manual' });
    if (!response.ok) continue; // pas de liste ce jour-là (hors saison : redirection)
    const list = await response.json();
    const entry = list.find((m) => m.massif === officialName);
    if (entry?.heures?.length) return `${BASE}/BRA.${officialName}.${entry.heures.at(-1)}.pdf`;
  }
  return null;
}

for (const massif of massifs) {
  const dir = `public/bra/${massif}`;
  mkdirSync(dir, { recursive: true });
  let summary = noBra(massif);
  try {
    const url = await latestBulletin(MASSIF_NAMES[massif]);
    if (!url) throw new Error('aucun bulletin publié ces derniers jours (hors saison ?)');
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} pour ${url}`);
    writeFileSync(`${dir}/bulletin.pdf`, Buffer.from(await response.arrayBuffer()));

    const text = (...args) => execFileSync('pdftotext', [...args, `${dir}/bulletin.pdf`, '-'], { encoding: 'utf8' });
    summary = parseBra(massif, text('-layout'), text());
    // Pages en images (l'APK ne sait pas afficher les PDF) : page-1.jpg, page-2.jpg…
    execFileSync('pdftoppm', ['-jpeg', '-jpegopt', 'quality=82', '-r', '110', `${dir}/bulletin.pdf`, `${dir}/page`]);
    const pages = execFileSync('ls', [dir], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => /^page-\d+\.jpg$/.test(f))
      .sort();
    summary.pdf = 'bulletin.pdf';
    summary.pages = pages;
    console.log(`${massif} : bulletin du ${summary.writtenOn}, risque ${summary.riskMax}, ${pages.length} pages.`);
  } catch (error) {
    console.log(`${massif} : pas de bulletin (${error.message}).`);
  }
  writeFileSync(`${dir}/bulletin.json`, `${JSON.stringify(summary, null, 2)}\n`);
}
