import type {
  ModelingTierDefinition,
  ModelingTierId,
  RenderProfileDefinition,
  RenderProfileId,
} from './types';

/**
 * Three explicit procedural modeling quality tiers with dedicated triangle budgets
 * and tessellation targets:
 * 1. PS1 Autêntico (up to 6,600 tris)
 * 2. N64 / Dreamcast (up to 16,500 tris)
 * 3. Retrô HD — Quake 1–2 / Half-Life 1 (up to 36,000 tris)
 *
 * R16 (07/12/2026): ceilings are 3x the original 2,200 / 5,500 / 12,000 — the user accepts the
 * cost and the models stay light. Practical target is <= 2x; the excess is only for what reads.
 */
export const MODELING_TIERS: Record<ModelingTierId, ModelingTierDefinition> = {
  'ps1-authentic': {
    id: 'ps1-authentic',
    name: 'PS1 Autêntico',
    shortLabel: 'PS1 Autêntico',
    eraTag: 'PlayStation 1 · até 6.600 tris',
    description:
      'Orçamento clássico de PlayStation 1 (até 6.600 tris), facetas econômicas bem definidas e atlas 256².',
    triangleBudgetMax: 6600,
    triangleTargetRange: [600, 6600],
    topologyDetail: 'low',
    defaultAtlasResolution: 256,
  },
  'n64-dreamcast': {
    id: 'n64-dreamcast',
    name: 'N64 / Dreamcast',
    shortLabel: 'N64 / Dreamcast',
    eraTag: 'N64 & Dreamcast · até 16.500 tris',
    description:
      'Silhueta esculpida de geração N64/Dreamcast (até 16.500 tris), contornos mais suaves e atlas nítido 512².',
    triangleBudgetMax: 16500,
    triangleTargetRange: [1800, 16500],
    topologyDetail: 'medium',
    defaultAtlasResolution: 512,
  },
  'retro-hd': {
    id: 'retro-hd',
    name: 'Retrô HD (Quake 1–2 / Half-Life 1)',
    shortLabel: 'Retrô HD (Quake / HL1)',
    eraTag: 'Quake 1–2 / HL1 HD · até 36.000 tris',
    description:
      'Modelagem retrô de alta densidade inspirada em Quake 1–2 e Half-Life 1 HD (até 36.000 tris) com textura 1024².',
    triangleBudgetMax: 36000,
    triangleTargetRange: [4000, 36000],
    topologyDetail: 'high',
    defaultAtlasResolution: 1024,
  },
};

export const MODELING_TIER_LIST: ModelingTierDefinition[] = [
  MODELING_TIERS['ps1-authentic'],
  MODELING_TIERS['n64-dreamcast'],
  MODELING_TIERS['retro-hd'],
];

/**
 * Six render & shader profiles based on docs/02-ps1.md, docs/08-shaders.md, and ADR-03.
 * Each profile pairs with a default ModelingTierId, while users can freely override the
 * Modeling Tier independently (e.g., Retrô HD mesh + PS1 Horror shader or Clean Gate).
 */
export const RENDER_PROFILES: Record<RenderProfileId, RenderProfileDefinition> = {
  'ps1-authentic': {
    id: 'ps1-authentic',
    name: 'PS1 Autêntico (1996)',
    shortLabel: 'PS1 Autêntico',
    description:
      'Grade 320×240, UV afim sutil, quantização 15-bit + Bayer 4×4 e filtro nearest sobre malha PS1 (≤ 6.600 tris).',
    defaultModelingTier: 'ps1-authentic',
    triangleBudgetMax: 6600,
    triangleTargetRange: [600, 6600],
    defaultAtlasResolution: 256,
    defaultTopologyDetail: 'low',
    shader: {
      enabled: true,
      vertexSnap: true,
      snapGridX: 320,
      snapGridY: 240,
      affineUv: true,
      affineStrength: 0.35,
      colorQuantize15Bit: true,
      bayerDither: true,
      ditherMode: 'ps1_hw4x4',
      nearestFilter: true,
      mipmaps: false,
      flatShading: false,
      distanceFog: false,
      fogDensity: 0.04,
    },
  },
  'ps1-stylized': {
    id: 'ps1-stylized',
    name: 'N64 / Dreamcast (JRPG Estilizado)',
    shortLabel: 'N64 / Dreamcast',
    description:
      'Silhueta esculpida estilo N64/Dreamcast e PS1 tardio (≤ 16.500 tris), textura 512² nítida, snap discreto e dither suave.',
    defaultModelingTier: 'n64-dreamcast',
    triangleBudgetMax: 16500,
    triangleTargetRange: [1800, 16500],
    defaultAtlasResolution: 512,
    defaultTopologyDetail: 'medium',
    shader: {
      enabled: true,
      vertexSnap: true,
      snapGridX: 540,
      snapGridY: 405,
      affineUv: true,
      affineStrength: 0.12,
      colorQuantize15Bit: true,
      bayerDither: true,
      ditherMode: 'bayer4x4',
      nearestFilter: true,
      mipmaps: true,
      flatShading: false,
      distanceFog: false,
      fogDensity: 0.02,
    },
  },
  'ps1-horror': {
    id: 'ps1-horror',
    name: 'PS1 Horror (Low-Res + Neblina)',
    shortLabel: 'PS1 Horror',
    description:
      'Grade agressiva 240×180, UV afim pronunciada, dither marcante, sombreamento facetado e neblina (≤ 6.600 tris).',
    defaultModelingTier: 'ps1-authentic',
    triangleBudgetMax: 6600,
    triangleTargetRange: [500, 6600],
    defaultAtlasResolution: 128,
    defaultTopologyDetail: 'low',
    shader: {
      enabled: true,
      vertexSnap: true,
      snapGridX: 240,
      snapGridY: 180,
      affineUv: true,
      affineStrength: 0.65,
      colorQuantize15Bit: true,
      bayerDither: true,
      ditherMode: 'ps1_hw4x4',
      nearestFilter: true,
      mipmaps: false,
      flatShading: true,
      distanceFog: true,
      fogDensity: 0.14,
      fogNear: 2.2,
      fogMaxDensity: 0.88,
    },
  },
  'pc-1995': {
    id: 'pc-1995',
    name: 'PC Clássico / Dreamcast Limpo',
    shortLabel: 'PC 1995–99 / DC',
    description:
      'Estética retrô sem jitter de vértices, textura pintada nearest 512² e paleta suave (≤ 16.500 tris).',
    defaultModelingTier: 'n64-dreamcast',
    triangleBudgetMax: 16500,
    triangleTargetRange: [1800, 16500],
    defaultAtlasResolution: 512,
    defaultTopologyDetail: 'medium',
    shader: {
      enabled: true,
      vertexSnap: false,
      snapGridX: 640,
      snapGridY: 480,
      affineUv: false,
      affineStrength: 0,
      colorQuantize15Bit: true,
      bayerDither: true,
      ditherMode: 'bayer4x4',
      nearestFilter: true,
      mipmaps: true,
      flatShading: false,
      distanceFog: false,
      fogDensity: 0.02,
    },
  },
  'retro-enhanced': {
    id: 'retro-enhanced',
    name: 'Retrô HD (Quake 1–2 / Half-Life 1)',
    shortLabel: 'Retrô HD (Quake / HL1)',
    description:
      'Topologia densa esculpida (≤ 36.000 tris) e atlas 1024² nítido estilo Quake 1–2 / Half-Life 1 HD sem artefatos de jitter.',
    defaultModelingTier: 'retro-hd',
    triangleBudgetMax: 36000,
    triangleTargetRange: [4000, 36000],
    defaultAtlasResolution: 1024,
    defaultTopologyDetail: 'high',
    shader: {
      enabled: true,
      vertexSnap: false,
      snapGridX: 640,
      snapGridY: 480,
      affineUv: false,
      affineStrength: 0,
      colorQuantize15Bit: false,
      bayerDither: false,
      nearestFilter: true,
      mipmaps: true,
      flatShading: false,
      distanceFog: false,
      fogDensity: 0,
    },
  },
  'clean-gate': {
    id: 'clean-gate',
    name: 'Sem Efeitos (Gate ADR-03)',
    shortLabel: 'Sem Efeitos (Gate)',
    description:
      'Desativa todos os efeitos retrô para inspecionar forma pura, anatomia esculpida e pintura base em alta nitidez.',
    defaultModelingTier: 'n64-dreamcast',
    triangleBudgetMax: 36000,
    triangleTargetRange: [600, 36000],
    defaultAtlasResolution: 512,
    defaultTopologyDetail: 'medium',
    shader: {
      enabled: false,
      vertexSnap: false,
      snapGridX: 640,
      snapGridY: 480,
      affineUv: false,
      affineStrength: 0,
      colorQuantize15Bit: false,
      bayerDither: false,
      nearestFilter: false,
      mipmaps: true,
      flatShading: false,
      distanceFog: false,
      fogDensity: 0,
    },
  },
};

export const RENDER_PROFILE_LIST: RenderProfileDefinition[] = [
  RENDER_PROFILES['ps1-stylized'],
  RENDER_PROFILES['ps1-authentic'],
  RENDER_PROFILES['ps1-horror'],
  RENDER_PROFILES['pc-1995'],
  RENDER_PROFILES['retro-enhanced'],
  RENDER_PROFILES['clean-gate'],
];
