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

/**
 * Equine lower body of the centaur body plan (Dossier §20.7c, §24.1).
 *
 * Evidence: D&D Monster Manual 3.5 / GGR give ~4 ft at the withers on a ~7 ft creature (≈0.57),
 * and the barrel is ≈1.5× (§24.1) to ≈2× (§20.7c) the human torso length. The values below are
 * design choices inside those source ranges (faixa de projeto), not measurements.
 */
export const CENTAUR_PROPORTIONS = {
  // Design values inside the source ranges below (R16: kept at 0.56 and 1.75).
  /** Withers (barrel top) as a fraction of total height. Source range ≈ 0.52–0.60. */
  backHeightRatio: 0.56,
  /** Barrel length ÷ human torso length. Sources disagree: ≈1.5 (§24.1) vs ≈2 (§20.7c). */
  barrelToTorsoRatio: 1.75,
  /** Full barrel depth (withers → girth) ÷ withers height. */
  barrelDepthOverBack: 0.44,
  /** Full barrel width ÷ withers height. */
  barrelWidthOverBack: 0.34,
  /** Human waist sits this far (× scaleH) below the withers line, so the torso emerges from the back. */
  waistSink: 0.06,
  /** Carpus/hock height as a fraction of the leg span (hip → ground). Real horses: ≈0.35–0.45. */
  jointHeightRatio: 0.4,
} as const;

/** Human waist height (pelvis bone) for a centaur of the given total height. */
export function centaurPelvisY(totalHeight: number, scaleH: number): number {
  return CENTAUR_PROPORTIONS.backHeightRatio * totalHeight - CENTAUR_PROPORTIONS.waistSink * scaleH;
}

export interface CentaurBody {
  /** Top of the barrel at the withers (world Y). */
  backTopY: number;
  /** Full barrel depth, withers → girth. */
  depth: number;
  /** Half-width / half-depth used to scale loft rings. */
  rx: number;
  ry: number;
  /** Barrel mid-height. */
  centerY: number;
  /** Z of the chest prow and of the rump (negative = rearward). */
  zFront: number;
  zRear: number;
  length: number;
  /** Leg root sockets: front shoulder and hind hip. */
  frontHip: { y: number; z: number };
  hindHip: { y: number; z: number };
  tailMount: { y: number; z: number };
  /** Hind-bone span along Z. */
  hindBoneHeadZ: number;
  hindBoneTailZ: number;
}

/**
 * Single source of truth for the centaur's equine chassis. Both `morphology/graph.ts` (bones, sockets)
 * and `geometry/body.ts` (loft rings) read it, so skeleton and mesh can never drift apart.
 */
export function resolveCentaurBody(input: {
  pelvisY: number;
  torsoHeight: number;
  scaleH: number;
  hipHalfW: number;
  musculature: number;
}): CentaurBody {
  const { pelvisY, torsoHeight, scaleH, hipHalfW, musculature } = input;
  const P = CENTAUR_PROPORTIONS;
  const backTopY = pelvisY + P.waistSink * scaleH;
  const depth = P.barrelDepthOverBack * backTopY;
  const ry = clamp((depth / 2) * (1 + musculature * 0.08), 0.11, 0.4);
  const rx = clamp(Math.max((P.barrelWidthOverBack * backTopY) / 2, hipHalfW * 1.05) * (1 + musculature * 0.1), 0.12, 0.4);
  const length = P.barrelToTorsoRatio * torsoHeight;
  const zFront = 0.13 * scaleH;
  const zRear = zFront - length;
  const centerY = backTopY - depth / 2;
  return {
    backTopY,
    depth,
    rx,
    ry,
    centerY,
    zFront,
    zRear,
    length,
    frontHip: { y: backTopY - 0.62 * depth, z: zFront - 0.16 * length },
    hindHip: { y: backTopY - 0.45 * depth, z: zRear + 0.2 * length },
    tailMount: { y: backTopY - 0.2 * depth, z: zRear + 0.03 * length },
    hindBoneHeadZ: zFront - 0.3 * length,
    hindBoneTailZ: zRear + 0.05 * length,
  };
}
