import type { AtlasResolution, RetroDitherMode, RetroShaderSettings } from './types';

/**
 * Standard 4x4 ordered Bayer threshold matrix (values 0..15 / 16).
 */
export const BAYER_4X4_MATRIX: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Authentic PlayStation 1 GPU 4x4 signed dithering offset table (psx-spx / Dossier §13).
 * Offsets in [-4..+3] added in 8-bit space (/ 255) before 5-bit RGB555 quantization.
 */
export const PS1_HW_DITHER_4X4_MATRIX: readonly (readonly number[])[] = [
  [-4, 0, -3, 1],
  [2, -2, 3, -1],
  [-3, 1, -4, 0],
  [3, -1, 2, -2],
];

/**
 * Evaluates normalized additive dither offset for a screen pixel (x, y) prior to 5-bit quantization.
 * Mirrors the exact GLSL math in `src/adapters/three/ps1Material.ts`.
 */
export function evaluateDitherOffset(x: number, y: number, mode: RetroDitherMode): number {
  const gx = ((Math.floor(x) % 4) + 4) % 4;
  const gy = ((Math.floor(y) % 4) + 4) % 4;
  if (mode === 'ps1_hw4x4') {
    return PS1_HW_DITHER_4X4_MATRIX[gy][gx] / 255.0;
  }
  return (BAYER_4X4_MATRIX[gy][gx] / 16.0 - 0.5) / 31.0;
}

/**
 * Quantizes a [0..1] color channel to 5-bit RGB555 (32 levels: 0..31 / 31) with optional dithering.
 */
export function quantizeRgb555Channel(
  channel01: number,
  x: number,
  y: number,
  mode: RetroDitherMode | null,
): number {
  const offset = mode ? evaluateDitherOffset(x, y, mode) : 0;
  const dithered = Math.min(1, Math.max(0, channel01 + offset));
  return Math.floor(dithered * 31 + 0.5) / 31;
}

export type AtlasFilterMode = 'nearest' | 'linear';
export type AtlasMinFilterMode =
  | 'nearest'
  | 'linear'
  | 'nearest_mipmap_linear'
  | 'linear_mipmap_linear';

export interface ResolvedAtlasFilterConfig {
  magFilter: AtlasFilterMode;
  minFilter: AtlasMinFilterMode;
  generateMipmaps: boolean;
  anisotropy: 1;
}

/**
 * Resolves console-authentic texture filtering & mipmap rules per Dossier §23.1 & §23.2:
 * - Alpha-cutout (1-bit mask) atlases ALWAYS keep mipmaps OFF to prevent cutout bleed (§23.2 #5).
 * - PS1 / Saturn / Horror keep mipmaps OFF + Nearest/Nearest.
 * - N64 / Dreamcast / Retrô Moderno support mipmaps ON (trilinear when linear, or NearestMipmapLinear
 *   when Nearest mag is combined with mipmaps for crisp close-up + shimmer-free distance).
 */
export function resolveAtlasFilterConfig(
  settings: RetroShaderSettings,
  hasAlphaCutout: boolean,
): ResolvedAtlasFilterConfig {
  const nearest = settings.enabled && settings.nearestFilter;
  const requestedMips = settings.enabled ? (settings.mipmaps ?? !nearest) : true;
  const generateMipmaps = hasAlphaCutout ? false : requestedMips;
  const magFilter: AtlasFilterMode = nearest ? 'nearest' : 'linear';
  let minFilter: AtlasMinFilterMode;
  if (!generateMipmaps) {
    minFilter = nearest ? 'nearest' : 'linear';
  } else {
    minFilter = nearest ? 'nearest_mipmap_linear' : 'linear_mipmap_linear';
  }
  return {
    magFilter,
    minFilter,
    generateMipmaps,
    anisotropy: 1,
  };
}

export interface AtlasLodTierSpec {
  level: 0 | 1 | 2;
  resolution: number;
  maxDistanceMeters: number | null;
}

export interface AtlasLodManifestSpec {
  baseResolution: AtlasResolution;
  recommendedPaddingPx: number;
  estimatedTexelsPerMeter: number;
  tiers: readonly AtlasLodTierSpec[];
}

/**
 * Computes Dossier §22.3 / §23.2 3-tier atlas LOD chain and derived texel density estimate (px/m).
 */
export function computeAtlasLodSpec(
  baseResolution: AtlasResolution,
  characterHeightMeters: number,
  generateMipmaps: boolean,
): AtlasLodManifestSpec {
  const lod1 = Math.max(32, Math.floor(baseResolution / 2));
  const lod2 = Math.max(32, Math.floor(baseResolution / 4));
  const safeHeight = Math.max(0.5, characterHeightMeters);
  return {
    baseResolution,
    recommendedPaddingPx: generateMipmaps ? 8 : 2,
    estimatedTexelsPerMeter: Math.round(baseResolution / safeHeight),
    tiers: [
      { level: 0, resolution: baseResolution, maxDistanceMeters: 5 },
      { level: 1, resolution: lod1, maxDistanceMeters: 15 },
      { level: 2, resolution: lod2, maxDistanceMeters: null },
    ],
  };
}
