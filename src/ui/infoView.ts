// Écran « Ouvertures et infos » d'une station : pistes et remontées ouvertes (bulletin
// Lumiplan), puis infos pratiques (office de tourisme, forfaits, routes, urgences).
// Adresse : #infos/<station>.
import {
  countOpen,
  DIFFICULTY_LABELS,
  LUMIPLAN_URL,
  liftTypeLabel,
  outOfSeason,
  STATUS_LABELS,
  type Poi,
} from '../lib/lifts';
import type { StoredLifts } from '../lib/liftsStore';
import type { Station } from '../lib/types';
import { backButton } from './format';

/** Pictogramme d'état (repère visuel ; le libellé est toujours écrit). */
const STATUS_ICONS: Record<Poi['status'], string> = {
  open: '✅',
  closed: '⛔',
  delayed: '⏳',
  on_hold: '⏸️',
  scheduled: '🕒',
  out_period: '➖',
  unknown: '❔',
};

/** Résumé court pour la carte de la station : « 🚡 8/14 remontées · ⛷️ 25/40 pistes ouvertes ». */
export function liftsSummary(lifts: StoredLifts | null | undefined): string {
  if (!lifts) return '';
  if (outOfSeason(lifts.report)) return '🚡 Domaine fermé (hors saison)';
  const { lifts: l, runs: r } = countOpen(lifts.report);
  return `🚡 ${l.open}/${l.total} remontées · ⛷️ ${r.open}/${r.total} pistes ouvertes`;
}

function poiRow(poi: Poi): string {
  const what =
    poi.kind === 'lift'
      ? liftTypeLabel(poi.type)
      : poi.difficulty
        ? `Piste ${DIFFICULTY_LABELS[poi.difficulty]}`
        : 'Piste';
  return `
    <li class="poi status-${poi.status}">
      <span class="poi-name"><strong>${poi.name}</strong> <span class="meta">${what}${poi.hours ? ` · ${poi.hours}` : ''}</span></span>
      <span class="poi-status">${STATUS_ICONS[poi.status]} ${STATUS_LABELS[poi.status]}</span>
    </li>`;
}

function renderLifts(station: Station, lifts: StoredLifts | null, native: boolean): string {
  const id = station.info?.lumiplan;
  if (!id) return '';
  const officialPage = station.info?.statusPage
    ? `<a class="pdf-link" href="${station.info.statusPage}" target="_blank" rel="noopener">Page officielle de la station</a>`
    : '';

  // Site web : le navigateur ne peut pas lire le bulletin, on l'affiche tel quel.
  if (!native) {
    return `
      <section class="card info-section">
        <h3>🚡 Pistes et remontées</h3>
        <p class="meta">Bulletin officiel de la station (Lumiplan). Dans l’appli Android, il est résumé ici. ${officialPage}</p>
        <iframe class="lumiplan-frame" src="${LUMIPLAN_URL}${id}" title="Bulletin d’ouverture ${station.name}" loading="lazy"></iframe>
      </section>`;
  }

  if (!lifts) {
    return `
      <section class="card info-section">
        <h3>🚡 Pistes et remontées</h3>
        <p>Bulletin d’ouverture inaccessible pour le moment (pas de connexion ?). ${officialPage}</p>
      </section>`;
  }

  const { report } = lifts;
  const read = new Date(lifts.fetchedAt).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const head = `<p class="meta">Bulletin mis à jour le ${report.updatedAt ?? '?'} · lu le ${read}. ${officialPage}</p>`;
  if (outOfSeason(report)) {
    return `
      <section class="card info-section">
        <h3>🚡 Pistes et remontées</h3>
        ${head}
        <p><strong>Domaine fermé (hors saison).</strong> La liste des pistes et des remontées s’affichera ici dès l’ouverture de la station.</p>
      </section>`;
  }
  const { lifts: l, runs: r } = countOpen(report);
  const sectors = report.sectors
    .map((sector) => {
      const pois = sector.pois.filter((p) => p.kind !== 'other');
      if (pois.length === 0) return '';
      const open = pois.filter((p) => p.status === 'open').length;
      return `
        <details class="lift-sector">
          <summary>${sector.name} <span class="meta">· ${open}/${pois.length} ouvertes</span></summary>
          <ul class="poi-list">${pois.map(poiRow).join('')}</ul>
        </details>`;
    })
    .join('');
  return `
    <section class="card info-section">
      <h3>🚡 Pistes et remontées</h3>
      ${head}
      <div class="lift-counts">
        <p><strong>${l.open}</strong>/${l.total} remontées ouvertes</p>
        <p><strong>${r.open}</strong>/${r.total} pistes ouvertes</p>
      </div>
      ${sectors}
    </section>`;
}

function renderPractical(station: Station): string {
  const info = station.info;
  const lines: string[] = [];
  if (info?.tourismOffice) {
    const tel = info.tourismOffice.phone.replace(/\s/g, '');
    lines.push(
      `<li>🏠 Office de tourisme : <a href="tel:${tel}">${info.tourismOffice.phone}</a> · <a href="${info.tourismOffice.url}" target="_blank" rel="noopener">site</a></li>`,
    );
  }
  if (info?.skipass) {
    lines.push(
      `<li>🎫 <a href="${info.skipass}" target="_blank" rel="noopener">Forfaits et billetterie</a></li>`,
    );
  }
  lines.push(
    '<li>🚗 <a href="https://www.inforoute04.fr/" target="_blank" rel="noopener">État des routes (Inforoute 04)</a></li>',
    '<li>🆘 Urgences, secours sur les pistes : <a href="tel:112"><strong>112</strong></a></li>',
  );
  return `
    <section class="card info-section">
      <h3>ℹ️ Infos pratiques</h3>
      <ul class="info-list">${lines.join('')}</ul>
    </section>`;
}

export function renderInfo(station: Station, lifts: StoredLifts | null, native: boolean): string {
  return `
    ${backButton()}
    <h2 class="view-title">Ouvertures et infos – ${station.name}</h2>
    ${renderLifts(station, lifts, native)}
    ${renderPractical(station)}`;
}
