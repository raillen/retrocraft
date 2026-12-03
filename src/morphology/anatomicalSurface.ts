import type { CharacterDefinition, ProportionsConfig, ResolvedMorphology } from '../domain/types';
import { clamp, lerp } from '../geometry/math';

export interface TorsoSectionSample {
  y: number;
  centerZ: number;
  rx: number;
  rz: number;
  /** Front anterior abdominal/pectoral radial modulation multiplier at theta = 0 */
  abdomenFrontMod: number;
}

export interface AnatomicalSurface {
  totalHeight: number;
  scaleH: number;
  pelvisY: number;
  torsoTopY: number;
  torsoH: number;
  leanZ: number;
  musculature: number;
  adipose: number;
  abdomen: number;
  bust: number;
  chestW: number;
  chestD: number;
  waistW: number;
  waistD: number;
  hipW: number;
  hipD: number;
  neckR: number;
  neckBaseRx: number;
  neckBaseRz: number;
  armAdiposeMult: number;
  legAdiposeMult: number;
  /** Canonical torso cross-section radii & anterior belly projection for body + garments (R2). */
  sampleTorsoSection: (yFrac: number) => TorsoSectionSample;
  /** Regional anterior abdomen bulge factor at a torso yFrac (0..1) and azimuth theta (0 = front +Z). */
  abdomenProfileBoost: (yFrac: number, theta: number) => number;
}

export interface BodyCompositionPreset {
  id: string;
  label: string;
  shortDesc: string;
  patch: Partial<ProportionsConfig>;
}

/**
 * Curated independent body composition presets (Spec Ch. 05 — Slim to Very Corpulent + Heavy Muscular).
 * Musculature, adipose volume, and abdomen projection operate orthogonally so heavy-muscular
 * and slim-athletic builds remain distinct without breaking garment fitting.
 */
export const BODY_COMPOSITION_PRESETS: BodyCompositionPreset[] = [
  {
    id: 'very-slim',
    label: 'Muito Magro',
    shortDesc: 'Silhueta estreita e esguia',
    patch: {
      shoulderWidth: 0.84,
      chestDepth: 0.75,
      waistWidth: 0.72,
      hipWidth: 0.8,
      armThickness: 0.78,
      legThickness: 0.8,
      neckThickness: 0.86,
      musculature: 0.12,
      adiposeVolume: 0.04,
      abdomenProjection: 0.04,
    },
  },
  {
    id: 'slender',
    label: 'Esguio',
    shortDesc: 'Leve e ágil',
    patch: {
      shoulderWidth: 0.94,
      chestDepth: 0.9,
      waistWidth: 0.82,
      hipWidth: 0.9,
      armThickness: 0.88,
      legThickness: 0.9,
      neckThickness: 0.94,
      musculature: 0.22,
      adiposeVolume: 0.1,
      abdomenProjection: 0.08,
    },
  },
  {
    id: 'average',
    label: 'Mediano',
    shortDesc: 'Proporção equilibrada',
    patch: {
      shoulderWidth: 1.02,
      chestDepth: 1.0,
      waistWidth: 0.92,
      hipWidth: 0.98,
      armThickness: 1.0,
      legThickness: 1.0,
      neckThickness: 1.0,
      musculature: 0.32,
      adiposeVolume: 0.22,
      abdomenProjection: 0.16,
    },
  },
  {
    id: 'athletic',
    label: 'Atlético',
    shortDesc: 'Ombros firmes e cintura definida',
    patch: {
      shoulderWidth: 1.12,
      chestDepth: 1.08,
      waistWidth: 0.88,
      hipWidth: 0.98,
      armThickness: 1.08,
      legThickness: 1.08,
      neckThickness: 1.04,
      musculature: 0.62,
      adiposeVolume: 0.14,
      abdomenProjection: 0.08,
    },
  },
  {
    id: 'muscular',
    label: 'Musculoso',
    shortDesc: 'Tórax largo e massa muscular alta',
    patch: {
      shoulderWidth: 1.28,
      chestDepth: 1.22,
      waistWidth: 0.96,
      hipWidth: 1.06,
      armThickness: 1.28,
      legThickness: 1.24,
      neckThickness: 1.18,
      musculature: 0.9,
      adiposeVolume: 0.16,
      abdomenProjection: 0.12,
    },
  },
  {
    id: 'heavy-muscular',
    label: 'Musculoso Pesado',
    shortDesc: 'Força bruta com massa + volume',
    patch: {
      shoulderWidth: 1.38,
      chestDepth: 1.34,
      waistWidth: 1.22,
      hipWidth: 1.2,
      armThickness: 1.38,
      legThickness: 1.34,
      neckThickness: 1.28,
      musculature: 0.88,
      adiposeVolume: 0.68,
      abdomenProjection: 0.62,
    },
  },
  {
    id: 'corpulent',
    label: 'Corpulento',
    shortDesc: 'Tronco cheio e abdômen projetado',
    patch: {
      shoulderWidth: 1.14,
      chestDepth: 1.24,
      waistWidth: 1.28,
      hipWidth: 1.24,
      armThickness: 1.2,
      legThickness: 1.22,
      neckThickness: 1.2,
      musculature: 0.25,
      adiposeVolume: 0.72,
      abdomenProjection: 0.88,
    },
  },
  {
    id: 'very-corpulent',
    label: 'Muito Corpulento',
    shortDesc: 'Volume máximo e barriga acentuada',
    patch: {
      shoulderWidth: 1.22,
      chestDepth: 1.38,
      waistWidth: 1.44,
      hipWidth: 1.36,
      armThickness: 1.34,
      legThickness: 1.36,
      neckThickness: 1.32,
      musculature: 0.2,
      adiposeVolume: 0.96,
      abdomenProjection: 1.32,
    },
  },
];

export interface SurfaceMetricsInput {
  totalHeight: number;
  pelvisY: number;
  torsoTopY: number;
  headRadiusX: number;
}

/**
 * Resolves the canonical AnatomicalSurface shared across morphology, body geometry,
 * and garments/accessories (R2 — Single Source of Truth).
 */
export function resolveAnatomicalSurface(
  def: CharacterDefinition,
  input: SurfaceMetricsInput,
): AnatomicalSurface {
  const p = def.proportions;
  const totalHeight = clamp(input.totalHeight, 0.95, 2.55);
  const scaleH = totalHeight / 1.75;
  const pelvisY = input.pelvisY;
  const torsoTopY = input.torsoTopY;
  const torsoH = Math.max(torsoTopY - pelvisY, 0.24);
  const leanZ = p.postureLean * torsoH * 0.38;

  const musculature = clamp(p.musculature ?? 0.3, 0, 1);
  const adipose = clamp(p.adiposeVolume ?? 0.2, 0, 1);
  const abdomen = clamp(p.abdomenProjection ?? 0.15, 0, 1.5);
  const bust = clamp(p.chestBust ?? 0.15, 0, 1);

  // Adipose volume & abdomen projection relative to baseline (0.20 / 0.15) so existing presets stay calibrated
  const adipExcess = Math.max(0, adipose - 0.2);
  const slimDeficit = Math.max(0, 0.2 - adipose);
  const abdomenExcess = Math.max(0, abdomen - 0.15);
  const abdomenSlim = Math.max(0, 0.15 - abdomen);

  const chestW = clamp(
    0.165 * scaleH * p.shoulderWidth * (1 + adipExcess * 0.11 - slimDeficit * 0.08),
    0.085,
    0.46,
  );
  const chestD = clamp(
    0.108 * scaleH * p.chestDepth * (1 + adipExcess * 0.18 - slimDeficit * 0.1),
    0.065,
    0.34,
  );
  const waistW = clamp(
    0.122 * scaleH * p.waistWidth * (1 + adipExcess * 0.34 - slimDeficit * 0.14),
    0.068,
    0.42,
  );
  const waistD = clamp(
    0.088 *
      scaleH *
      (0.75 + p.chestDepth * 0.25) *
      (1 + adipExcess * 0.42 + abdomenExcess * 0.2 - slimDeficit * 0.28 - abdomenSlim * 0.24),
    0.048,
    0.38,
  );
  const hipW = clamp(
    0.135 * scaleH * p.hipWidth * (1 + adipExcess * 0.22 - slimDeficit * 0.1),
    0.075,
    0.4,
  );
  const hipD = clamp(
    0.098 *
      scaleH *
      (0.8 + p.chestDepth * 0.2) *
      (1 + adipExcess * 0.28 + abdomenExcess * 0.08 - slimDeficit * 0.1),
    0.06,
    0.34,
  );

  const neckThick = clamp(p.neckThickness ?? 1.0, 0.7, 1.45);
  const neckR = clamp(
    Math.min(chestW * 0.35, input.headRadiusX * 0.5) * neckThick * (1 + adipExcess * 0.1),
    0.032,
    0.14,
  );
  const neckBaseRx = lerp(chestW * 0.42, neckR * 1.24, 0.65);
  const neckBaseRz = neckR * 1.18;

  // Regional anterior abdomen envelope (peaks around lower/mid belly yFrac ~ 0.28)
  const abdomenBellAt = (yFrac: number): number => {
    const d = (yFrac - 0.28) / 0.19;
    return Math.exp(-d * d);
  };

  const abdomenProfileBoost = (yFrac: number, theta: number): number => {
    const front = Math.max(0, Math.cos(theta));
    if (front <= 1e-4) return 0;
    const bell = abdomenBellAt(yFrac);
    const frontCurve = Math.pow(front, 1.35);
    return bell * frontCurve * (abdomenExcess * 0.46 + adipExcess * 0.18 - abdomenSlim * 0.26);
  };

  const sampleTorsoSection = (yFracRaw: number): TorsoSectionSample => {
    const yFrac = clamp(yFracRaw, -0.12, 1.0);
    const y = pelvisY + torsoH * yFrac;
    const bell = abdomenBellAt(yFrac);
    const bellyShiftZ = bell * (abdomenExcess * 0.012 + adipExcess * 0.005 - abdomenSlim * 0.004) * scaleH;

    let baseCenterZ: number;
    if (yFrac <= 0.03) {
      baseCenterZ = -0.004 * scaleH;
    } else if (yFrac <= 0.19) {
      const t = clamp((yFrac - 0.03) / 0.16, 0, 1);
      baseCenterZ = lerp(-0.004 * scaleH, leanZ * 0.16 + 0.004 * scaleH, t);
    } else if (yFrac <= 0.36) {
      const t = clamp((yFrac - 0.19) / 0.17, 0, 1);
      baseCenterZ = lerp(leanZ * 0.16 + 0.004 * scaleH, leanZ * 0.36 + 0.006 * scaleH, t);
    } else if (yFrac <= 0.74) {
      const t = clamp((yFrac - 0.36) / 0.38, 0, 1);
      baseCenterZ = lerp(leanZ * 0.36 + 0.006 * scaleH, leanZ * 0.76 + 0.01 * scaleH, t);
    } else {
      const t = clamp((yFrac - 0.74) / 0.26, 0, 1);
      baseCenterZ = lerp(leanZ * 0.76 + 0.01 * scaleH, leanZ, t);
    }

    const rx03 = hipW * 1.02;
    const rz03 = hipD * 1.04;
    const rx19 = lerp(hipW, waistW, 0.62) * (1 + bell * adipExcess * 0.08);
    const rz19 = lerp(hipD, waistD, 0.6) * (1 + bell * (abdomenExcess * 0.12 + adipExcess * 0.08));
    const rx36 = waistW * (1.0 - musculature * 0.05 + adipExcess * 0.06);
    const rz36 = waistD * (0.94 + bell * (abdomenExcess * 0.16 + adipExcess * 0.1));
    const rx56 = lerp(waistW, chestW, 0.62) * (1 + musculature * 0.08);
    const rz56 = lerp(waistD, chestD, 0.68) * (1 + bell * abdomenExcess * 0.09);
    const rx74 = chestW * (0.96 + musculature * 0.07);
    const rz74 = chestD * (1.0 + bust * 0.14 + musculature * 0.08);
    const rx90 = chestW * (1.03 + musculature * 0.06);
    const rz90 = chestD * 0.84;

    let rx: number;
    let rz: number;
    if (yFrac <= 0.03) {
      rx = rx03;
      rz = rz03;
    } else if (yFrac <= 0.19) {
      const t = (yFrac - 0.03) / 0.16;
      rx = lerp(rx03, rx19, t);
      rz = lerp(rz03, rz19, t);
    } else if (yFrac <= 0.36) {
      const t = (yFrac - 0.19) / 0.17;
      rx = lerp(rx19, rx36, t);
      rz = lerp(rz19, rz36, t);
    } else if (yFrac <= 0.56) {
      const t = (yFrac - 0.36) / 0.2;
      rx = lerp(rx36, rx56, t);
      rz = lerp(rz36, rz56, t);
    } else if (yFrac <= 0.74) {
      const t = (yFrac - 0.56) / 0.18;
      rx = lerp(rx56, rx74, t);
      rz = lerp(rz56, rz74, t);
    } else if (yFrac <= 0.9) {
      const t = (yFrac - 0.74) / 0.16;
      rx = lerp(rx74, rx90, t);
      rz = lerp(rz74, rz90, t);
    } else {
      const t = clamp((yFrac - 0.9) / 0.1, 0, 1);
      rx = lerp(rx90, neckBaseRx, t);
      rz = lerp(rz90, neckBaseRz, t);
    }

    return {
      y,
      centerZ: baseCenterZ + bellyShiftZ,
      rx,
      rz,
      abdomenFrontMod: abdomenProfileBoost(yFrac, 0),
    };
  };

  return {
    totalHeight,
    scaleH,
    pelvisY,
    torsoTopY,
    torsoH,
    leanZ,
    musculature,
    adipose,
    abdomen,
    bust,
    chestW,
    chestD,
    waistW,
    waistD,
    hipW,
    hipD,
    neckR,
    neckBaseRx,
    neckBaseRz,
    armAdiposeMult: 1 + adipExcess * 0.2 - slimDeficit * 0.1,
    legAdiposeMult: 1 + adipExcess * 0.22 - slimDeficit * 0.1,
    sampleTorsoSection,
    abdomenProfileBoost,
  };
}

/**
 * Convenience helper when ResolvedMorphology is already built.
 */
export function resolveAnatomicalSurfaceFromMorphology(
  def: CharacterDefinition,
  morph: ResolvedMorphology,
): AnatomicalSurface {
  return resolveAnatomicalSurface(def, {
    totalHeight: morph.capabilities.totalHeight,
    pelvisY: morph.metrics.pelvisY,
    torsoTopY: morph.metrics.torsoTopY,
    headRadiusX: morph.metrics.headRadiusX,
  });
}
