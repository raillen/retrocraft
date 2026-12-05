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
  /** Exact outer body_torso envelope (radii, exponent, centerZ, and directional profileMod) so garments never clip clavicles, shoulders, pecs, or abs. */
  sampleBodyEnvelope: (yFrac: number) => {
    y: number;
    centerZ: number;
    rx: number;
    rz: number;
    exponent: number;
    profileMod: (theta: number) => number;
  };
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
    const rx19 = lerp(hipW, waistW, 0.72) * (1 + bell * adipExcess * 0.08);
    const rz19 = lerp(hipD, waistD, 0.68) * (1 + bell * (abdomenExcess * 0.12 + adipExcess * 0.08));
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

  const chestDef = clamp(p.chestDefinition ?? 0.3 + musculature * 0.45, 0, 1);
  const abDef = clamp(p.abDefinition ?? 0.25 + musculature * 0.5, 0, 1);

  const abRelief = (theta: number, strength: number): number => {
    if (abDef <= 0.01) return 0;
    const front = Math.max(0, Math.cos(theta));
    if (front <= 0.05) return 0;
    const absSin = Math.abs(Math.sin(theta));
    const rectusCols = Math.exp(-Math.pow((absSin - 0.34) / 0.22, 2)) * front;
    const lineaAlba = Math.pow(front, 8);
    const obliques = Math.exp(-Math.pow((absSin - 0.84) / 0.22, 2));
    return (rectusCols * 0.135 - lineaAlba * 0.075 + obliques * 0.075) * abDef * strength;
  };

  interface EnvelopeStation {
    yFrac: number;
    rxMult: number;
    rzMult: number;
    exponent: number;
    profileMod: (theta: number) => number;
  }

  const envelopeStations: EnvelopeStation[] = [
    {
      yFrac: -0.12,
      rxMult: 0.62,
      rzMult: 0.68,
      exponent: 0.94,
      profileMod: () => 1,
    },
    {
      yFrac: 0.03,
      rxMult: 1.0,
      rzMult: 1.0,
      exponent: 0.92,
      profileMod: (theta) => {
        const back = Math.max(0, -Math.cos(theta));
        const gluteSplit = Math.pow(Math.sin(theta), 2);
        return (
          1 +
          back * (0.1 + 0.08 * gluteSplit) -
          (1 - gluteSplit) * back * 0.04 +
          abdomenProfileBoost(0.03, theta)
        );
      },
    },
    {
      yFrac: 0.19,
      rxMult: 1.0,
      rzMult: 1.0,
      exponent: 0.92,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        return (
          1 +
          front * (0.03 + musculature * 0.04) -
          back * 0.04 +
          abRelief(theta, 0.72) +
          abdomenProfileBoost(0.19, theta)
        );
      },
    },
    {
      yFrac: 0.36,
      rxMult: 1 + musculature * 0.05 + abDef * 0.03,
      rzMult: 1 + musculature * 0.03,
      exponent: 0.91,
      profileMod: (theta) => {
        const backCenter = Math.pow(Math.max(0, -Math.cos(theta)), 3);
        const abs = Math.pow(Math.max(0, Math.cos(theta)), 2);
        return (
          1 -
          backCenter * (0.08 + musculature * 0.04) +
          abs * musculature * 0.07 +
          abRelief(theta, 1.0) +
          abdomenProfileBoost(0.36, theta)
        );
      },
    },
    {
      yFrac: 0.47,
      rxMult: 1 + musculature * 0.06 + abDef * 0.02,
      rzMult: 1 + musculature * 0.04,
      exponent: 0.89,
      profileMod: (theta) => {
        const backCenter = Math.pow(Math.max(0, -Math.cos(theta)), 4);
        const lat = Math.pow(Math.abs(Math.sin(theta)), 2);
        return (
          1 -
          backCenter * 0.06 +
          lat * musculature * 0.07 +
          abRelief(theta, 0.92) +
          abdomenProfileBoost(0.47, theta)
        );
      },
    },
    {
      yFrac: 0.56,
      rxMult: 1 + musculature * 0.05 + chestDef * 0.03,
      rzMult: 1 + chestDef * 0.04,
      exponent: 0.88,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const pecPair = Math.sin(theta * 2) * Math.sin(theta * 2);
        const lat = Math.pow(Math.abs(Math.sin(theta)), 2);
        const sternumDip = Math.pow(front, 6) * chestDef * 0.07;
        return (
          1 +
          front * (0.04 + (bust * 0.14 + chestDef * 0.1) * pecPair + musculature * 0.07) -
          sternumDip +
          lat * (musculature * 0.09 + chestDef * 0.04) +
          abdomenProfileBoost(0.56, theta)
        );
      },
    },
    {
      yFrac: 0.74,
      rxMult: 1 + musculature * 0.05 + chestDef * 0.04,
      rzMult: 1 + musculature * 0.04 + chestDef * 0.07,
      exponent: 0.84,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        const twinLobe = Math.pow(Math.abs(Math.sin(theta)), 0.82) * front;
        const sternumDip = Math.pow(front, 6) * (bust * 0.12 + musculature * 0.06 + chestDef * 0.14);
        const spineDip = Math.pow(back, 5) * (0.06 + musculature * 0.06);
        return (
          1 +
          twinLobe * (0.08 + bust * 0.28 + musculature * 0.15 + chestDef * 0.16) -
          sternumDip +
          back * (0.05 + musculature * 0.07) -
          spineDip
        );
      },
    },
    {
      yFrac: 0.9,
      rxMult: 1 + musculature * 0.05,
      rzMult: 1 + musculature * 0.04,
      exponent: 0.84,
      profileMod: (theta) => {
        const side = Math.pow(Math.abs(Math.sin(theta)), 2);
        const back = Math.max(0, -Math.cos(theta));
        return 1 + side * (0.04 + musculature * 0.06) + back * musculature * 0.05;
      },
    },
    {
      yFrac: 1.005,
      rxMult: 1 + musculature * 0.08,
      rzMult: 1 + musculature * 0.06,
      exponent: 0.94,
      profileMod: () => 1,
    },
  ];

  const sampleBodyEnvelope = (yFracRaw: number) => {
    const yFrac = clamp(yFracRaw, -0.12, 1.005);
    // In the upper shoulder/clavicle slope (0.86..1.0), bias the radius lookup slightly downward
    // so garments always clear the tilted clavicle/trapezius transition of body_torso.
    const lookupFrac =
      yFrac > 0.86 && yFrac < 1.0
        ? lerp(0.86, 1.005, Math.pow((yFrac - 0.86) / 0.145, 1.28))
        : yFrac;
    const baseSec = sampleTorsoSection(lookupFrac);
    const actualSec = sampleTorsoSection(yFrac);

    let i = 0;
    while (i < envelopeStations.length - 2 && lookupFrac > envelopeStations[i + 1].yFrac) {
      i++;
    }
    const s0 = envelopeStations[i];
    const s1 = envelopeStations[i + 1];
    const span = Math.max(1e-5, s1.yFrac - s0.yFrac);
    const t = clamp((lookupFrac - s0.yFrac) / span, 0, 1);

    const rxMult = lerp(s0.rxMult, s1.rxMult, t);
    const rzMult = lerp(s0.rzMult, s1.rzMult, t);
    const exponent = lerp(s0.exponent, s1.exponent, t);

    return {
      y: actualSec.y,
      centerZ: actualSec.centerZ,
      rx: baseSec.rx * rxMult,
      rz: baseSec.rz * rzMult,
      exponent,
      profileMod: (theta: number) => {
        const m0 = s0.profileMod(theta);
        const m1 = s1.profileMod(theta);
        // Never allow recessed sternum/spine dips to pull a garment inward inside the body chord
        return Math.max(1.0, lerp(m0, m1, t));
      },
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
    sampleBodyEnvelope,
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
