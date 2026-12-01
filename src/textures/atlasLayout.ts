import type { UvRect } from '../geometry/loft';

export interface AtlasRegionSpec {
  id: string;
  label: string;
  rect: UvRect;
  /** Padded inner rect used for UV coordinates to prevent texture bleed */
  uv: UvRect;
}

const PAD = 0.015;

function makeRegion(
  id: string,
  label: string,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
): AtlasRegionSpec {
  return {
    id,
    label,
    rect: { u0, v0, u1, v1 },
    uv: {
      u0: u0 + PAD,
      v0: v0 + PAD,
      u1: u1 - PAD,
      v1: v1 - PAD,
    },
  };
}

/**
 * Semantic UV atlas layout (4×2 clean grid with generous padding).
 * Head/face receives high texel density (top-left quadrant 50%×50%) per docs/07-textures.md.
 */
export const ATLAS_REGIONS = {
  face: makeRegion('face', 'Rosto & Cabeça', 0.0, 0.5, 0.5, 1.0),
  skin: makeRegion('skin', 'Pele & Membros', 0.5, 0.5, 0.75, 1.0),
  hair: makeRegion('hair', 'Cabelo & Crina', 0.75, 0.5, 1.0, 1.0),
  primaryCloth: makeRegion('primaryCloth', 'Vestimenta Principal', 0.0, 0.0, 0.35, 0.5),
  secondaryCloth: makeRegion('secondaryCloth', 'Calça & Tecido Sec.', 0.35, 0.0, 0.62, 0.5),
  metal: makeRegion('metal', 'Metal & Armadura', 0.62, 0.0, 0.82, 0.5),
  accent: makeRegion('accent', 'Couro, Cinto & Chifres', 0.82, 0.0, 1.0, 0.5),
} as const;

export const ATLAS_REGION_LIST: AtlasRegionSpec[] = Object.values(ATLAS_REGIONS);
