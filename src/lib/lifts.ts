// Ouverture des pistes et des remontées : lecture du bulletin public Lumiplan de chaque station
// (page HTML https://bulletinv3.lumiplan.pro/bulletin.php?station=…, sans clé). Fonctions pures.

export type LiftStatus =
  'open' | 'closed' | 'delayed' | 'on_hold' | 'scheduled' | 'out_period' | 'unknown';

/** Remontée, piste de ski alpin, ou autre activité (fond, piéton, luge…). */
export type PoiKind = 'lift' | 'run' | 'other';

export type Difficulty = 'green' | 'blue' | 'red' | 'black';

export interface Poi {
  name: string;
  kind: PoiKind;
  /** Type Lumiplan : CHAIRLIFT, DOWNHILL_SKIING_BLUE… */
  type: string;
  difficulty: Difficulty | null;
  /** Horaires « 09:00 – 16:00 » (null si non indiqués). */
  hours: string | null;
  status: LiftStatus;
}

export interface LiftSector {
  name: string;
  pois: Poi[];
}

export interface LiftReport {
  /** « 04/12/2026 à 13:08 » (date de mise à jour du bulletin). */
  updatedAt: string | null;
  sectors: LiftSector[];
}

export const LUMIPLAN_URL = 'https://bulletinv3.lumiplan.pro/bulletin.php?station=';

/** Nom du pictogramme d'état dans la page (lp_runway_trail_<nom>.svg) → état. */
const STATUS_FILES: Record<string, LiftStatus> = {
  opened: 'open',
  closed: 'closed',
  delayed: 'delayed',
  on_hold: 'on_hold',
  scheduled: 'scheduled',
  out_period: 'out_period',
};

/** Libellés des états (toujours écrits : la couleur n'est qu'un repère). */
export const STATUS_LABELS: Record<LiftStatus, string> = {
  open: 'Ouverte',
  closed: 'Fermée',
  delayed: 'Ouverture retardée',
  on_hold: 'En attente',
  scheduled: 'Ouverture prévue',
  out_period: 'Hors période',
  unknown: 'État inconnu',
};

/** Noms français des types de remontées. */
const LIFT_TYPES: Record<string, string> = {
  CHAIRLIFT: 'Télésiège',
  DETACHABLE_CHAIRLIFT: 'Télésiège débrayable',
  DETACHABLE_BUBBLE_CHAIRLIFT: 'Télésiège à bulles',
  GONDOLA: 'Télécabine',
  CABRIOLET_GONDOLA: 'Cabriolet',
  SURFACE_LIFT: 'Téléski',
  ROPE_TOW: 'Fil neige',
  MAGIC_CARPET: 'Tapis',
  TRAM: 'Téléphérique',
  FUNICULAR: 'Funiculaire',
  FUNITEL: 'Funitel',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  green: 'verte',
  blue: 'bleue',
  red: 'rouge',
  black: 'noire',
};

export function liftTypeLabel(type: string): string {
  return LIFT_TYPES[type] ?? 'Remontée';
}

/** Décode les entités HTML courantes d'un nom (« L&#039;Observatoire »). */
function decodeEntities(text: string): string {
  return text
    .replace(/&#0*39;|&apos;/g, '’')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim();
}

/** « GRANDE MOTTE » → « Grande Motte » (les noms de secteurs sont souvent en capitales). */
function titleCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^|[\s'’-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

function parsePoi(chunk: string, section: string): Poi | null {
  const name = chunk.match(/<span class="nom">([^<]*)<\/span>/)?.[1];
  if (name === undefined) return null;
  const type = chunk.match(/image\/type\/([A-Z_]+)\.svg"\s+class="img_type"/)?.[1] ?? '';
  const statusRaw = chunk.match(/image\/etats\/lp_runway_trail_([a-z_]+)\.svg/)?.[1] ?? '';
  const hours = chunk.match(
    /<div class="heure">\s*<span>([^<]*)<\/span>\s*<span>[^<]*<\/span>\s*<span>([^<]*)<\/span>/,
  );
  const isLift = /remont/i.test(section);
  const isRun = !isLift && /^(DOWNHILL_SKIING|BOARDERCROSS|SNOWPARK|SLALOM)/.test(type);
  const color = type.match(/_(GREEN|BLUE|RED|BLACK)$/)?.[1]?.toLowerCase() as
    Difficulty | undefined;
  return {
    name: decodeEntities(name),
    kind: isLift ? 'lift' : isRun ? 'run' : 'other',
    type,
    difficulty: isRun ? (color ?? null) : null,
    hours: hours ? `${hours[1].trim()} – ${hours[2].trim()}` : null,
    status: STATUS_FILES[statusRaw] ?? 'unknown',
  };
}

/** Lit le bulletin HTML Lumiplan. Renvoie un bulletin vide si la page n'a pas la forme attendue. */
export function parseLumiplan(html: string): LiftReport {
  const updatedAt = html.match(/Mis à jour le ([^<]+)</)?.[1]?.trim() ?? null;
  const start = html.indexOf('Pistes et remontées</h1>');
  if (start < 0) return { updatedAt, sectors: [] };
  const sectors = html
    .slice(start)
    .split('<div class="bloc_title">')
    .slice(1)
    .map((block) => {
      const name = decodeEntities(block.match(/bloc_title_text">([^<]*)</)?.[1] ?? '');
      // Sections du secteur (« Remontées Mécaniques », « Pistes et activités », « Liaisons »).
      const pois = block
        .split('<div class="POI_title">')
        .slice(1)
        .flatMap((section) => {
          const title = section.match(/<div class="title">([^<]*)<\/div>/)?.[1] ?? '';
          return section
            .split('<div class="POI_info">')
            .slice(1)
            .map((chunk) => parsePoi(chunk, title))
            .filter((poi): poi is Poi => poi !== null);
        });
      return { name: titleCase(name), pois };
    })
    .filter((sector) => sector.pois.length > 0);
  return { updatedAt, sectors };
}

export interface LiftCount {
  open: number;
  total: number;
}

/** Remontées et pistes de ski alpin ouvertes, sur le total de la station. */
export function countOpen(report: LiftReport): { lifts: LiftCount; runs: LiftCount } {
  const pois = report.sectors.flatMap((s) => s.pois);
  const count = (kind: PoiKind): LiftCount => {
    const list = pois.filter((p) => p.kind === kind);
    return { open: list.filter((p) => p.status === 'open').length, total: list.length };
  };
  return { lifts: count('lift'), runs: count('run') };
}

/** Tout est « hors période » : la station n'est pas en saison. */
export function outOfSeason(report: LiftReport): boolean {
  const pois = report.sectors.flatMap((s) => s.pois).filter((p) => p.kind !== 'other');
  return pois.length === 0 || pois.every((p) => p.status === 'out_period');
}
