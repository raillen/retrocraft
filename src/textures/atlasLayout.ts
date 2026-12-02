import type { UvRect } from '../geometry/loft';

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
