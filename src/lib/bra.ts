// Bulletin d'estimation du risque d'avalanche (BERA / BRA) de Météo-France.
// Lecture des informations clés à partir du texte du PDF (extrait par pdftotext) :
// - `layout` : texte en colonnes (pdftotext -layout), pour les tableaux ;
// - `raw` : texte dans l'ordre de lecture (pdftotext), pour les phrases.
// Fonctions pures, testées avec de vrais bulletins (bra.test.ts). Aucun import :
// le script scripts/update-bra.mjs utilise ce fichier directement avec Node.

/** Épaisseur de neige hors-piste à une altitude, versants nord et sud (cm). */
export interface SnowThickness {
  altitude: number;
  north: number;
  south: number;
}

export interface BraSummary {
  /** false hors saison ou si le bulletin n'a pas pu être récupéré. */
  available: boolean;
  massif: string;
  /** « vendredi 20 décembre 2024 à 16h » */
  writtenOn: string | null;
  /** Date de rédaction au format AAAA-MM-JJ (pour savoir si le bulletin est récent). */
  writtenDate: string | null;
  /** Jour concerné : « SAMEDI 21 DÉCEMBRE » */
  validFor: string | null;
  /** Titre en majuscules (situation du jour). */
  title: string | null;
  /** Phrase sur l'indice de risque : « Au-dessus de 2400m indice de risque limité, plus bas… » */
  riskText: string | null;
  /** Indice de risque le plus élevé cité (1 à 5). */
  riskMax: number | null;
  /** Hauteurs de neige mesurées citées par le bulletin. */
  observed: string | null;
  /** Épaisseur de neige hors-piste par altitude (de la plus haute à la plus basse). */
  thickness: SnowThickness[];
  /** Altitude de l'enneigement continu, versants nord et sud (m). */
  continuousSnow: { north: number | null; south: number | null };
  /** Fichiers publiés à côté du résumé (chemins relatifs). */
  pdf?: string;
  pages?: string[];
}

/** Indices de risque, du plus fort au plus faible (l'ordre compte : « très fort » avant « fort »). */
export const RISK_LEVELS: [number, string][] = [
  [5, 'très fort'],
  [4, 'fort'],
  [3, 'marqué'],
  [2, 'limité'],
  [1, 'faible'],
];

export function riskLabel(level: number): string {
  return RISK_LEVELS.find(([value]) => value === level)?.[1] ?? '?';
}

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** Texte nettoyé : sans caractères invisibles, espaces normalisés. */
function clean(text: string): string {
  return text.replace(/\ufeff/g, '').replace(/[ \t]+/g, ' ');
}

/** Plus fort indice cité dans une phrase (« … limité, plus bas indice marqué. » → 3). */
export function maxRisk(sentence: string): number | null {
  let text = sentence.toLowerCase();
  let best: number | null = null;
  for (const [value, word] of RISK_LEVELS) {
    if (text.includes(word)) {
      best = Math.max(best ?? 0, value);
      text = text.replaceAll(word, ''); // « très fort » ne doit pas compter aussi comme « fort »
    }
  }
  return best;
}

/** « 20 décembre 2024 » → « 2024-12-20 ». */
function isoDate(text: string): string | null {
  const m = text.match(/(\d{1,2})\s+([a-zéû]+)\s+(\d{4})/i);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2].toLowerCase());
  if (month < 0) return null;
  return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * Tableau « Épaisseur de neige hors-piste » : chaque ligne d'altitude (« 2500 m 2500 m ») suit
 * la ligne de ses valeurs N et S (« 55 cm 40 cm »), parfois séparées par des lignes vides.
 */
function parseThickness(layout: string): SnowThickness[] {
  const lines = clean(layout).split('\n');
  const start = lines.findIndex((l) => l.includes('Épaisseur de neige hors-piste'));
  if (start < 0) return [];
  const rows: SnowThickness[] = [];
  let previous = start; // dernière ligne déjà utilisée
  for (let i = start + 1; i < Math.min(lines.length, start + 25); i++) {
    const altitude = lines[i].match(/^\s*(\d{4}) m\s+\d{4} m/);
    if (!altitude) continue;
    // Ligne de valeurs la plus proche au-dessus de l'altitude.
    for (let j = i - 1; j > previous; j--) {
      const values = [...lines[j].matchAll(/(\d+) cm/g)].map((m) => Number(m[1]));
      if (values.length >= 2) {
        rows.push({ altitude: Number(altitude[1]), north: values[0], south: values[1] });
        break;
      }
    }
    previous = i;
  }
  return rows;
}

/** Résumé du bulletin à partir des deux extractions de texte du PDF. */
export function parseBra(massif: string, layout: string, raw: string): BraSummary {
  const flat = clean(raw).replace(/\s+/g, ' ');
  const layoutFlat = clean(layout).replace(/\s+/g, ' ');

  const written = flat.match(/Rédigé le (\S+ \d{1,2} \S+ \d{4} à \d{1,2}h)/);
  const valid = layoutFlat.match(
    /Estimation des risques pour le ?: ([A-ZÉÈÛÔÎ]+ \d{1,2} [A-ZÉÈÛÔÎÀ]+)/,
  );
  const risk = flat.match(/((?:Au-dessus|Au dessus|En dessous|Sous|Indice)[^.]{0,160}?\.)/);
  const observed = flat.match(/Données observées ?: ([^.]{0,300}\.)/);
  const title = clean(raw)
    .split('\n')
    .map((l) => l.trim())
    .find((l) => /^[A-ZÉÈÀÙÂÊÎÔÛÇ' ,/+0-9-]{20,}$/.test(l) && !l.startsWith('BULLETIN'));
  const continuous = layoutFlat.match(/Versant NORD : ([\d ]+) m Versant SUD : ([\d ]+) m/);
  const toMeters = (s: string | undefined) => (s ? Number(s.replace(/\s/g, '')) : null);

  return {
    available: true,
    massif,
    writtenOn: written?.[1] ?? null,
    writtenDate: written ? isoDate(written[1]) : null,
    validFor: valid?.[1] ?? null,
    title: title ?? null,
    riskText: risk?.[1] ?? null,
    riskMax: risk ? maxRisk(risk[1]) : null,
    observed: observed?.[1] ?? null,
    thickness: parseThickness(layout),
    continuousSnow: { north: toMeters(continuous?.[1]), south: toMeters(continuous?.[2]) },
  };
}

/** Résumé « pas de bulletin » (hors saison ou erreur). */
export function noBra(massif: string): BraSummary {
  return {
    available: false,
    massif,
    writtenOn: null,
    writtenDate: null,
    validFor: null,
    title: null,
    riskText: null,
    riskMax: null,
    observed: null,
    thickness: [],
    continuousSnow: { north: null, south: null },
  };
}

/**
 * Épaisseur de neige à une altitude, sur un versant, interpolée entre les altitudes du bulletin
 * (et prolongée au-dessus et en dessous, sans descendre sous 0). `side` « both » = moyenne N/S.
 */
export function thicknessAt(
  rows: SnowThickness[],
  elevation: number,
  side: 'north' | 'south' | 'both',
): number | null {
  if (rows.length === 0) return null;
  const value = (r: SnowThickness) =>
    side === 'both' ? (r.north + r.south) / 2 : side === 'north' ? r.north : r.south;
  const sorted = [...rows].sort((a, b) => a.altitude - b.altitude);
  if (sorted.length === 1) return value(sorted[0]);
  // Segment encadrant l'altitude (ou le premier/dernier pour prolonger la pente).
  let i = sorted.findIndex((r) => r.altitude >= elevation);
  if (i === -1) i = sorted.length - 1; // au-dessus de la plus haute altitude
  if (i === 0) i = 1; // en dessous de la plus basse
  const a = sorted[i - 1];
  const b = sorted[i];
  const t = (elevation - a.altitude) / (b.altitude - a.altitude);
  return Math.max(0, Math.round(value(a) + t * (value(b) - value(a))));
}
