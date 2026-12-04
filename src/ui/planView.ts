// Écran « Plan des pistes » d'une station : image zoomable, secteurs et leur exposition.
// Adresse : #plan/<identifiant de la station> (ex. #plan/pra-loup).
import type { Station } from '../lib/types';
import { compassName } from '../lib/wind';
import { backButton } from './format';

/** Niveaux de zoom proposés (largeur de l'image en % de l'écran). */
export const ZOOM_LEVELS = [100, 150, 200, 300];

export function renderPlan(station: Station, zoom: number, showPdfLink: boolean): string {
  if (!station.pisteMap) {
    return `<p class="meta">Pas de plan des pistes pour ${station.name}.</p>`;
  }
  const sectors = (station.sectors ?? [])
    .map(
      (sector) =>
        `<li><strong>${sector.name}</strong> : exposition ${compassName(sector.aspect)} (${sector.aspect}°)</li>`,
    )
    .join('');
  const zoomButtons = ZOOM_LEVELS.map(
    (level) =>
      `<button type="button" data-zoom="${level}" aria-pressed="${level === zoom}">${level} %</button>`,
  ).join('');
  const pdfLink =
    showPdfLink && station.pisteMap.pdf
      ? `<a class="pdf-link" href="${station.pisteMap.pdf}" target="_blank" rel="noopener">Ouvrir le PDF d’origine</a>`
      : '';

  return `
    ${backButton()}
    <div class="view-head">
      <h2 class="view-title">Plan des pistes – ${station.name}</h2>
      <div class="segmented" role="group" aria-label="Zoom">${zoomButtons}</div>
    </div>
    <p class="meta">Faites glisser l’image pour vous déplacer. ${pdfLink}</p>
    <div class="plan-viewport">
      <img src="${station.pisteMap.image}" alt="Plan des pistes de ${station.name}"
           style="width: ${zoom}%" />
    </div>
    ${
      sectors
        ? `<section class="plan-sectors">
             <h3>Secteurs et exposition des pentes</h3>
             <ul>${sectors}</ul>
             <p class="meta">Exposition calculée avec le relief de l’IGN (RGE ALTI) le long des
             remontées mécaniques de chaque secteur (BD TOPO, API Carto).</p>
           </section>`
        : ''
    }`;
}
