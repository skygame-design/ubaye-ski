// Consolidation multi-modèles de la neige fraîche : fourchette, moyenne et accord des modèles.
// Fonction pure, testée dans consensus.test.ts.
import { SNOW_MODELS } from './api';

export type Agreement = 'agree' | 'uncertain';

export interface SnowConsensus {
  /** Valeur de chaque modèle disponible (cm), dans l'ordre de SNOW_MODELS. */
  values: { id: string; label: string; value: number }[];
  min: number;
  max: number;
  mean: number;
  /** « agree » : modèles proches ; « uncertain » : écart important (prévision peu fiable). */
  agreement: Agreement;
}

/** Écart toléré entre modèles : 3 cm, ou 40 % de la moyenne si c'est plus. */
export const AGREEMENT_RULE = { minSpreadCm: 3, relativeSpread: 0.4 };

/** Consensus d'une journée ; null s'il y a moins de 2 modèles disponibles. */
export function snowConsensus(
  models: Record<string, number | null> | undefined,
): SnowConsensus | null {
  if (!models) return null;
  const values = SNOW_MODELS.flatMap((m) => {
    const value = models[m.id];
    return typeof value === 'number' ? [{ id: m.id, label: m.label, value }] : [];
  });
  if (values.length < 2) return null;
  const numbers = values.map((v) => v.value);
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
  const tolerance = Math.max(AGREEMENT_RULE.minSpreadCm, AGREEMENT_RULE.relativeSpread * mean);
  return {
    values,
    min: Math.round(min * 10) / 10,
    max: Math.round(max * 10) / 10,
    mean: Math.round(mean * 10) / 10,
    agreement: max - min <= tolerance ? 'agree' : 'uncertain',
  };
}

/** Texte court : « AROME 22 · ECMWF 30 · ICON 18 cm ». */
export function consensusValuesText(consensus: SnowConsensus): string {
  return `${consensus.values.map((v) => `${v.label} ${Math.round(v.value)}`).join(' · ')} cm`;
}

export function agreementText(agreement: Agreement): string {
  return agreement === 'agree' ? 'modèles d’accord' : 'prévision incertaine';
}
