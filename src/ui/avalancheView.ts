// Écran « Bulletin d'avalanche » d'un massif (Météo-France) : risque, neige mesurée,
// épaisseur hors-piste et bulletin complet (pages zoomables). Adresse : #avalanche/<massif>.
import { riskLabel, type BraSummary } from '../lib/bra';
import { braFileUrl } from '../lib/braStore';
import type { Station } from '../lib/types';
import { backButton } from './format';
import { ZOOM_LEVELS } from './planView';

/** Pastille de risque : chiffre et libellé toujours écrits (la couleur n'est qu'un repère). */
export function riskBadge(level: number | null, size: 'large' | 'small' = 'small'): string {
  if (level === null) return '';
  return `<span class="risk-badge ${size} risk-${level}" title="Risque ${riskLabel(level)}">
    <strong>${level}</strong><span class="risk-of">/5</span> ${riskLabel(level)}</span>`;
}

function thicknessTable(bra: BraSummary): string {
  if (bra.thickness.length === 0) return '';
  const rows = bra.thickness
    .map(
      (t) =>
        `<tr><th scope="row">${t.altitude} m</th><td class="num">${t.north} cm</td><td class="num">${t.south} cm</td></tr>`,
    )
    .join('');
  const continuous =
    bra.continuousSnow.north !== null
      ? `<p class="meta">Enneigement continu à partir de ${bra.continuousSnow.north} m en versant nord, ${bra.continuousSnow.south} m en versant sud.</p>`
      : '';
  return `
    <h3>Épaisseur de neige hors-piste</h3>
    <table class="details-table thickness">
      <thead><tr><th></th><th class="num">Versant nord</th><th class="num">Versant sud</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${continuous}`;
}

export function renderAvalanche(
  massifName: string,
  bra: BraSummary | null,
  stations: Station[],
  zoom: number,
  showPdfLink: boolean,
): string {
  const concerned = stations.map((s) => s.name).join(', ');
  const head = `${backButton()}<h2 class="view-title">Bulletin d’avalanche – massif ${massifName}</h2>
    <p class="meta">Stations concernées : ${concerned}. Source : Météo-France. Valable en dehors des pistes balisées et ouvertes.</p>`;

  if (!bra) {
    return `${head}<p class="compare-message">Bulletin inaccessible pour le moment (pas de connexion ?).</p>`;
  }
  if (!bra.available) {
    return `${head}<p class="compare-message">Pas de bulletin en cours. Météo-France publie les bulletins d’avalanche environ de mi-décembre à fin avril, chaque jour vers 16 h pour le lendemain.</p>`;
  }

  const zoomButtons = ZOOM_LEVELS.map(
    (level) =>
      `<button type="button" data-zoom="${level}" aria-pressed="${level === zoom}">${level} %</button>`,
  ).join('');
  const pages = (bra.pages ?? [])
    .map(
      (page, i) =>
        `<img src="${braFileUrl(bra.massif, page)}" alt="Bulletin, page ${i + 1}" style="width: ${zoom}%" loading="lazy" />`,
    )
    .join('');
  const pdf =
    showPdfLink && bra.pdf
      ? `<a class="pdf-link" href="${braFileUrl(bra.massif, bra.pdf)}" target="_blank" rel="noopener">Ouvrir le PDF Météo-France</a>`
      : '';

  return `
    ${head}
    <section class="card avalanche-summary">
      <p class="meta">Rédigé le ${bra.writtenOn ?? '?'} · pour le <strong>${bra.validFor ?? '?'}</strong></p>
      <div class="avalanche-risk">
        ${riskBadge(bra.riskMax, 'large')}
        <div>
          ${bra.title ? `<p class="avalanche-title">${bra.title}</p>` : ''}
          ${bra.riskText ? `<p>${bra.riskText}</p>` : ''}
        </div>
      </div>
      ${bra.observed ? `<p>❄️ <strong>Neige mesurée :</strong> ${bra.observed}</p>` : ''}
      ${thicknessTable(bra)}
      <p class="meta">Échelle européenne : 1 faible · 2 limité · 3 marqué · 4 fort · 5 très fort.</p>
    </section>
    <div class="view-head">
      <h3>Bulletin complet</h3>
      <div class="segmented" role="group" aria-label="Zoom">${zoomButtons}</div>
    </div>
    <p class="meta">Faites glisser pour vous déplacer. ${pdf}</p>
    <div class="plan-viewport avalanche-pages">${pages}</div>`;
}
