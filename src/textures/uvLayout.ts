import type { UvRect } from '../geometry/loft';

export interface AtlasRegionSpec extends UvRect {
  id: string;
  label: string;
}

/**
 * Semantic UV atlas layout with guaranteed gutter margins (docs/07-textures.md).
 * Face receives the largest texel density (~21% of atlas area) for crisp PS1 eyes & mouth.
 */
export const ATLAS_UV_REGIONS: Record<string, AtlasRegionSpec> = {
  face: {
    id: 'face',
    label: 'Rosto e Olhos',
    u0: 0.02,
    v0: 0.52,
    u1: 0.48,
    v1: 0.98,
  },
  skin: {
    id: 'skin',
    label: 'Pele / Pelagem',
    u0: 0.52,
    v0: 0.52,
    u1: 0.98,
    v1: 0.98,
  },
  clothPrimary: {
    id: 'clothPrimary',
    label: 'Tecido Principal',
    u0: 0.02,
    v0: 0.27,
    u1: 0.48,
    v1: 0.48,
  },
  clothSecondary: {
    id: 'clothSecondary',
    label: 'Tecido Secundário / Couro',
    u0: 0.52,
    v0: 0.27,
    u1: 0.98,
    v1: 0.48,
  },
  hair: {
    id: 'hair',
    label: 'Cabelo / Crina',
    u0: 0.02,
    v0: 0.02,
    u1: 0.48,
    v1: 0.23,
  },
  metal: {
    id: 'metal',
    label: 'Metal / Armadura',
    u0: 0.52,
    v0: 0.02,
    u1: 0.74,
    v1: 0.23,
  },
  horn: {
    id: 'horn',
    label: 'Chifres / Cascos / Osso',
    u0: 0.76,
    v0: 0.02,
    u1: 0.98,
    v1: 0.23,
  },
};

export const ATLAS_REGION_LIST: AtlasRegionSpec[] = Object.values(ATLAS_UV_REGIONS);
