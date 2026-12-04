// Icônes de l'interface : petits dessins SVG en ligne (traits arrondis, style « contour »),
// dessinés pour l'appli. Ils prennent la couleur du texte (currentColor).

function icon(paths: string): string {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

/** Aujourd'hui : un soleil. */
export const ICON_TODAY = icon(
  '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
);

/** Semaine : un calendrier. */
export const ICON_WEEK = icon(
  '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 14h.01M12 14h.01M16.5 14h.01M7.5 17.5h.01M12 17.5h.01"/>',
);

/** Comparateur : des courbes. */
export const ICON_COMPARE = icon('<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>');

/** Réglages : des curseurs. */
export const ICON_SETTINGS = icon(
  '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
);

/** Actualiser : une flèche circulaire. */
export const ICON_REFRESH = icon('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>');

/** Partager : trois points reliés. */
export const ICON_SHARE = icon(
  '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
);
