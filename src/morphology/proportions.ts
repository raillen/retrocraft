import type { ProportionsConfig } from '../domain/types';
import { clamp } from '../geometry/math';

export type HeadProportionArchetypeId =
  | 'chibi'
  | 'child'
  | 'anime_teen'
  | 'realistic'
  | 'loomis'
  | 'heroic'
  | 'superhero';

export interface HeadProportionArchetype {
  id: HeadProportionArchetypeId;
  label: string;
  shortLabel: string;
  headsTall: number;
  description: string;
  patch: Partial<ProportionsConfig>;
}

/**
 * Canonical head-to-body proportion scales from RetroCraft Dossier (§04 & §14).
 * Default legacy baseline remains 7.2 heads when `proportions.headsTall` is omitted.
 */
export const DEFAULT_HEADS_TALL = 7.2;
export const MIN_HEADS_TALL = 2.0;
export const MAX_HEADS_TALL = 9.5;

export const HEAD_PROPORTION_ARCHETYPES: readonly HeadProportionArchetype[] = [
  {
    id: 'chibi',
    label: 'Chibi / Mascote',
    shortLabel: 'Chibi 2.5×',
    headsTall: 2.8,
    description: 'Cabeça expressiva estilo mascote PS1 / JRPG SD (~2,5–3 cabeças).',
    patch: { headsTall: 2.8, headScale: 1.0, height: 1.18, legLength: 0.72, armLength: 0.8 },
  },
  {
    id: 'child',
    label: 'Infantil / Jovem',
    shortLabel: 'Jovem 5.5×',
    headsTall: 5.5,
    description: 'Proporção juvenil compacta (~5–6 cabeças).',
    patch: { headsTall: 5.5, headScale: 1.0, height: 1.44, legLength: 0.9, armLength: 0.92 },
  },
  {
    id: 'anime_teen',
    label: 'Anime / JRPG 90s',
    shortLabel: 'Anime 6.5×',
    headsTall: 6.5,
    description: 'Silhueta estilizada de JRPG clássico (~6–7 cabeças).',
    patch: { headsTall: 6.5, headScale: 1.0, height: 1.66, legLength: 1.02, armLength: 0.98 },
  },
  {
    id: 'realistic',
    label: 'Adulto Realista',
    shortLabel: 'Realista 7.5×',
    headsTall: 7.5,
    description: 'Proporção anatômica humana padrão (~7,5 cabeças).',
    patch: { headsTall: 7.5, headScale: 1.0, height: 1.76, legLength: 1.0, armLength: 1.0 },
  },
  {
    id: 'loomis',
    label: 'Loomis Ideal',
    shortLabel: 'Loomis 8×',
    headsTall: 8.0,
    description: 'Cânone clássico de figura idealizada (8 cabeças).',
    patch: { headsTall: 8.0, headScale: 1.0, height: 1.84, legLength: 1.04, armLength: 1.02 },
  },
  {
    id: 'heroic',
    label: 'Heroico',
    shortLabel: 'Heroico 8.5×',
    headsTall: 8.5,
    description: 'Silhueta imponente de protagonista/guerreiro (8,5 cabeças).',
    patch: { headsTall: 8.5, headScale: 1.0, height: 1.94, legLength: 1.08, armLength: 1.06 },
  },
  {
    id: 'superhero',
    label: 'Super-Herói / Boss',
    shortLabel: 'Boss 9×',
    headsTall: 9.0,
    description: 'Proporção monumental para chefes e titãs (9 cabeças).',
    patch: { headsTall: 9.0, headScale: 1.0, height: 2.08, legLength: 1.12, armLength: 1.08 },
  },
];

/**
 * Resolves the head height in meters from total character height, target head count (`headsTall`),
 * and fine multiplier (`headScale`). Preserves exact legacy behavior when `headsTall` is undefined (7.2).
 */
export function resolveHeadHeightMeters(
  totalHeight: number,
  headsTall?: number,
  headScale = 1.0,
): { baseHeadH: number; targetHeadsTall: number } {
  const targetHeadsTall = clamp(headsTall ?? DEFAULT_HEADS_TALL, MIN_HEADS_TALL, MAX_HEADS_TALL);
  const clampedScale = clamp(headScale, 0.5, 2.2);
  // Allow chibi heads up to 48% of total height while protecting neck/torso budget
  const maxHeadFraction = targetHeadsTall <= 3.5 ? 0.48 : 0.44;
  const baseHeadH = clamp(
    (totalHeight / targetHeadsTall) * clampedScale,
    0.14,
    totalHeight * maxHeadFraction,
  );
  return { baseHeadH, targetHeadsTall };
}
