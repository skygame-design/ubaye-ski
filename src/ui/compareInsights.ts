// Lecture du graphique du comparateur : quelques phrases qui en tirent l'essentiel, et le
// tableau des valeurs. Fonctions pures, testées dans compareInsights.test.ts.
import type { CompareData } from './compareData';

/** Manière de résumer une mesure. */
export type SummaryKind =
  | 'best' // score : meilleure colonne + moyenne par station
  | 'total' // neige fraîche : cumul par station + plus grosse chute
  | 'last' // neige au sol : dernière valeur connue par station
  | 'extremes' // température : plus froid et plus doux
  | 'max'; // vent, nuages : maximum + nombre de colonnes au-dessus d'un seuil

export interface InsightSpec<T> {
  unit: string;
  summary: SummaryKind;
  value: (x: T) => number | null;
  /** Seuil signalé (vent fort) : valeur dans l'unité affichée et texte. */
  threshold?: { value: number; text: string };
  /** Nom d'une colonne pour les comptes : ['jour', 'jours'] (par défaut ['colonne', 'colonnes']). */
  columnNoun?: [string, string];
}

interface Cell {
  station: string;
  column: number;
  value: number;
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Toutes les valeurs connues, avec leur station et leur colonne. */
function cells<T>(data: CompareData<T>, spec: InsightSpec<T>): Cell[] {
  return data.series.flatMap((s) =>
    s.points.flatMap((p, column) => {
      const value = p === null ? null : spec.value(p);
      return value === null ? [] : [{ station: s.name, column, value }];
    }),
  );
}

/** Phrases de lecture (au plus 3), à partir des valeurs du graphique. */
export function insights<T>(
  data: CompareData<T>,
  spec: InsightSpec<T>,
  label: (column: number) => string,
): string[] {
  const all = cells(data, spec);
  if (all.length === 0) return ['Pas de données pour cette période.'];
  // « 82/100 » mais « 30 cm » : pas d'espace avant une unité qui commence par « / ».
  const u = spec.unit.startsWith('/') ? spec.unit : ` ${spec.unit}`;
  const at = (c: Cell) => `${c.station}, ${label(c.column)} (${round(c.value)}${u})`;
  const perStation = (fn: (values: number[]) => number) =>
    data.series
      .map((s) => {
        const values = all.filter((c) => c.station === s.name).map((c) => c.value);
        return values.length ? `${s.name} ${round(fn(values))}${u}` : null;
      })
      .filter(Boolean)
      .join(' · ');
  const top = all.reduce((a, b) => (b.value > a.value ? b : a));
  const bottom = all.reduce((a, b) => (b.value < a.value ? b : a));

  switch (spec.summary) {
    case 'best':
      return [
        `Meilleur : ${at(top)}.`,
        `En moyenne : ${perStation((v) => v.reduce((a, b) => a + b, 0) / v.length)}.`,
      ];
    case 'total':
      if (top.value < 1) return ['Pas de chute de neige notable sur la période.'];
      return [
        `Cumul : ${perStation((v) => v.reduce((a, b) => a + b, 0))}.`,
        `Plus grosse chute : ${at(top)}.`,
      ];
    case 'last':
      return [`Dernière valeur : ${perStation((v) => v[v.length - 1])}.`];
    case 'extremes':
      return [`Plus froid : ${at(bottom)}.`, `Plus doux : ${at(top)}.`];
    case 'max': {
      const noun = spec.columnNoun ?? ['colonne', 'colonnes'];
      const lines = [`Maximum : ${at(top)}.`];
      if (spec.threshold) {
        const over = all.filter((c) => c.value >= spec.threshold!.value);
        const columns = new Set(over.map((c) => c.column)).size;
        lines.push(
          columns > 0
            ? `${spec.threshold.text} : ${columns} ${noun[columns > 1 ? 1 : 0]} (${[
                ...new Set(over.map((c) => label(c.column))),
              ]
                .slice(0, 4)
                .join(', ')}).`
            : `${spec.threshold.text} : aucun.`,
        );
      }
      return lines;
    }
  }
}

/** Lignes du tableau : une par station, une valeur arrondie par colonne (null si absente). */
export function tableRows<T>(
  data: CompareData<T>,
  value: (x: T) => number | null,
): { name: string; colorIndex: number; values: (number | null)[] }[] {
  return data.series.map((s) => ({
    name: s.name,
    colorIndex: s.colorIndex,
    values: s.points.map((p) => {
      const v = p === null ? null : value(p);
      return v === null ? null : Math.round(v);
    }),
  }));
}
