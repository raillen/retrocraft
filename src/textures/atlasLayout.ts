import type { HeadFamily } from '../domain/types';
import type { UvRect } from '../geometry/loft';
import { clamp } from '../geometry/math';

export interface AtlasRegionSpec {
  id: string;
  label: string;
  rect: UvRect;
  /** Padded inner rect used for UV coordinates to prevent texture bleed */
  uv: UvRect;
}

const PAD = 0.008;

function makeRegion(
  id: string,
  label: string,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  pad = PAD,
): AtlasRegionSpec {
  return {
    id,
    label,
    rect: { u0, v0, u1, v1 },
    uv: {
      u0: u0 + pad,
      v0: v0 + pad,
      u1: u1 - pad,
      v1: v1 - pad,
    },
  };
}

const C6 = 1 / 6;

/**
 * Semantic per-item UV atlas layout with zero overlap and dedicated tiles for EVERY garment & accessory.
 * - Top-left 50%×50% (v: 0.50..1.00): Face & Head (maximum texel density per docs/07-textures.md)
 * - Top-right 2×2 (v: 0.50..1.00): Skin, Hair, Top Garment (primaryCloth), Bottom Garment (secondaryCloth)
 * - Bottom half 6×2 (v: 0.00..0.50): Dedicated tile per accessory slot + shared metal/accent regions
 */
export const ATLAS_REGIONS = {
  // High-density head & primary body/garment tiles (v: 0.50 .. 1.00)
  face: makeRegion('face', 'Rosto & Cabeça', 0.0, 0.5, 0.5, 1.0, 0.012),
  skin: makeRegion('skin', 'Pele & Membros', 0.5, 0.75, 0.75, 1.0),
  hair: makeRegion('hair', 'Cabelo & Crina', 0.75, 0.75, 1.0, 1.0),
  primaryCloth: makeRegion('primaryCloth', 'Peça Superior', 0.5, 0.5, 0.75, 0.75),
  secondaryCloth: makeRegion('secondaryCloth', 'Peça Inferior', 0.75, 0.5, 1.0, 0.75),

  // Dedicated per-accessory tiles — Row 1 (v: 0.25 .. 0.50)
  footwear: makeRegion('footwear', 'Calçados', 0.0, 0.25, C6, 0.5),
  helmet: makeRegion('helmet', 'Chapéu / Elmo', C6, 0.25, C6 * 2, 0.5),
  cape: makeRegion('cape', 'Capa / Manto', C6 * 2, 0.25, C6 * 3, 0.5),
  belt: makeRegion('belt', 'Cinto / Faixa', C6 * 3, 0.25, C6 * 4, 0.5),
  neckwear: makeRegion('neckwear', 'Pescoço', C6 * 4, 0.25, C6 * 5, 0.5),
  gloves: makeRegion('gloves', 'Mãos / Luvas', C6 * 5, 0.25, 1.0, 0.5),

  // Dedicated per-accessory tiles — Row 2 (v: 0.00 .. 0.25)
  pauldrons: makeRegion('pauldrons', 'Ombreiras', 0.0, 0.0, C6, 0.25),
  backpack: makeRegion('backpack', 'Costas / Asas', C6, 0.0, C6 * 2, 0.25),
  eyewear: makeRegion('eyewear', 'Óculos / Visor', C6 * 2, 0.0, C6 * 3, 0.25),
  faceMask: makeRegion('faceMask', 'Máscara Facial', C6 * 3, 0.0, C6 * 4, 0.25),
  earrings: makeRegion('earrings', 'Brincos / Joias', C6 * 4, 0.0, C6 * 4.5, 0.25, 0.004),
  metal: makeRegion('metal', 'Metal & Fivelas', C6 * 4.5, 0.0, C6 * 5.25, 0.25, 0.005),
  accent: makeRegion('accent', 'Couro & Detalhes', C6 * 5.25, 0.0, 1.0, 0.25, 0.005),
} as const;

export const ATLAS_REGION_LIST: AtlasRegionSpec[] = Object.values(ATLAS_REGIONS);

function makeSubRegion(
  parent: UvRect,
  lu0: number,
  lv0: number,
  lu1: number,
  lv1: number,
  localPad = 0.014,
): { rect: UvRect; uv: UvRect } {
  const pw = parent.u1 - parent.u0;
  const ph = parent.v1 - parent.v0;
  const padU = pw * localPad;
  const padV = ph * localPad;
  const rect: UvRect = {
    u0: parent.u0 + pw * lu0,
    v0: parent.v0 + ph * lv0,
    u1: parent.u0 + pw * lu1,
    v1: parent.v0 + ph * lv1,
  };
  return {
    rect,
    uv: {
      u0: rect.u0 + padU,
      v0: rect.v0 + padV,
      u1: rect.u1 - padU,
      v1: rect.v1 - padV,
    },
  };
}

/**
 * Dedicated sub-tiles carved cleanly inside ATLAS_REGIONS.skin.rect exclusively when
 * headFamily === 'skeletal'. Provides crisp alpha-cutout masks for the hollow ribcage,
 * pelvic obturator foramina, forearm/shin dual-bone slits, and metacarpal/metatarsal fans.
 */
export const SKELETAL_SKIN_SUBREGIONS = {
  /** Full-width 360° thoracic ribcage with alpha-cutout intercostal gaps & subcostal arch */
  ribcage: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.0, 0.48, 1.0, 1.0, 0.012),
  /** 360° pelvic bowl with alpha-cutout obturator foramina & anterior iliac notch */
  pelvis: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.0, 0.0, 0.48, 0.45, 0.014),
  /** Twin-bone shafts (radius+ulna, tibia+fibula) with aligned front/back alpha cutout slit */
  dualBone: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.5, 0.0, 0.74, 0.45, 0.014),
  /** Solid long-bone texture (humerus, femur, clavicles, mandible, patella) */
  solidBone: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.76, 0.24, 0.88, 0.45, 0.01),
  /** Stacked cervical/thoracic/lumbar vertebral column with intervertebral disc shading */
  spine: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.89, 0.24, 1.0, 0.45, 0.01),
  /** Fanned metacarpal/metatarsal hand & foot paddle with aligned alpha-cutout finger/toe gaps */
  handFoot: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.76, 0.0, 1.0, 0.22, 0.012),
} as const;

/**
 * Dedicated organic skin sub-tiles inside ATLAS_REGIONS.skin.rect so sculpted
 * anatomical torso definition (pectorals, 6-pack abs, spine, clavicles) never
 * bleeds onto arms, legs, hands, or feet.
 */
export const ORGANIC_SKIN_SUBREGIONS = {
  /** 360° anatomical torso skin (u=0.5 front chest/abs, u=0/1 back lats/spine) */
  torso: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.0, 0.0, 0.62, 1.0, 0.012),
  /** Arms, legs, hands, feet, ears, tails (clean limb musculature shading) */
  limbs: makeSubRegion(ATLAS_REGIONS.skin.rect, 0.64, 0.0, 1.0, 1.0, 0.012),
} as const;

/**
 * Returns [eu, ev, sideSign] for 0..6 eyes, honoring eyeSpacing & eyeHeight.
 * sideSign: -1 (left of UV center), +1 (right of UV center), 0 (centered cyclops/third eye).
 */
export function computeFaceUvEyes(
  eyeCount: number,
  family: HeadFamily,
  eyeSpacing: number,
  eyeHeight: number,
): Array<[number, number, -1 | 0 | 1]> {
  const isBovine = family === 'bovine';
  const baseSpread = isBovine ? 0.102 : family === 'reptilian' ? 0.125 : 0.106;
  const spread = baseSpread * clamp(eyeSpacing, 0.7, 1.35);
  const baseV = (isBovine ? 0.585 : 0.545) + clamp(eyeHeight, -0.08, 0.08);
  const upperLift = isBovine ? 0.072 : 0.095;
  const thirdLift = isBovine ? 0.082 : 0.105;
  switch (eyeCount) {
    case 0:
      return [];
    case 1:
      return [[0.5, baseV + 0.015, 0]];
    case 2:
      return [
        [0.5 - spread, baseV, -1],
        [0.5 + spread, baseV, 1],
      ];
    case 3:
      return [
        [0.5 - spread, baseV - 0.02, -1],
        [0.5 + spread, baseV - 0.02, 1],
        [0.5, baseV + thirdLift, 0],
      ];
    case 4:
      return [
        [0.5 - spread, baseV - 0.03, -1],
        [0.5 + spread, baseV - 0.03, 1],
        [0.5 - spread * 0.72, baseV + upperLift, -1],
        [0.5 + spread * 0.72, baseV + upperLift, 1],
      ];
    case 5:
      return [
        [0.5 - spread, baseV - 0.03, -1],
        [0.5 + spread, baseV - 0.03, 1],
        [0.5 - spread * 0.84, baseV + upperLift * 0.88, -1],
        [0.5 + spread * 0.84, baseV + upperLift * 0.88, 1],
        [0.5, baseV + upperLift * 1.24, 0],
      ];
    default:
      return [
        [0.5 - spread, baseV - 0.04, -1],
        [0.5 + spread, baseV - 0.04, 1],
        [0.5 - spread * 0.88, baseV + upperLift * 0.52, -1],
        [0.5 + spread * 0.88, baseV + upperLift * 0.52, 1],
        [0.5 - spread * 0.52, baseV + upperLift * 1.28, -1],
        [0.5 + spread * 0.52, baseV + upperLift * 1.28, 1],
      ];
  }
}

/**
 * Face-region painter coordinates (lu, lv in 0..1 of the full face rect) map to the head loft's
 * (uFrac around the skull, vCoord along the ring stack) through the 0.012 pad plus the painter's
 * 0.024 inset: lu = 0.024 + 0.952 * uFrac. Single owner of that relation for geometry and tests.
 */
export function faceUvToLoft(lu: number, lv: number): { uFrac: number; vCoord: number } {
  return { uFrac: (lu - 0.024) / 0.952, vCoord: (lv - 0.024) / 0.952 };
}

/** Painter half-width (lu) of the mechanical face plate; the hull maps its plate columns onto it. */
export const MECHANICAL_PLATE_HALF_LU = 0.238;

/**
 * Vertical band [lv0, lv1] of the mechanical visor slot: covers every painted sensor (same centers
 * and radii as the atlas eye painter) plus a margin. Single owner for the carved slot and the dark band.
 */
export function computeMechanicalVisorBand(
  eyeCount: number,
  eyeSpacing: number,
  eyeHeight: number,
  eyeScale: number,
): [number, number] {
  const eyes = computeFaceUvEyes(eyeCount, 'mechanical', eyeSpacing, eyeHeight);
  const half =
    0.058 * clamp(eyeScale, 0.65, 1.6) * (eyeCount > 2 ? 0.78 : 1) * 1.03 + 0.016;
  const lo = eyes.length ? Math.min(...eyes.map((e) => e[1])) : 0.545 + clamp(eyeHeight, -0.08, 0.08);
  const hi = eyes.length ? Math.max(...eyes.map((e) => e[1])) : lo;
  // 0.381/0.758 = lv of hull y −0.25/0.52 (FACE_V_STOPS): the slot geometry stops there too.
  return [clamp(lo - half, 0.381, 0.6), clamp(hi + half, 0.5, 0.758)];
}
