import type {
  CharacterDefinition,
  ClothPattern,
  EyewearStyle,
  FaceMaskStyle,
  FootType,
  FootwearStyle,
  HairStyle,
  HeadFamily,
  HelmetStyle,
  ItemMaterialConfig,
  MaterialSlotId,
  StyleConfig,
} from './types';

export type HeadgearCoverageMode = 'none' | 'band' | 'crown_cover' | 'full_head';

/**
 * Classifies how each headgear piece interacts with the head, hair, and facial accessories.
 * - 'full_head': encloses the entire head & face (blocks eyewear, face masks, earrings, hair, facial hair).
 * - 'crown_cover': wraps the entire upper cranium/scalp (compresses hair crown & lifts/tucks bangs).
 * - 'band': wraps around the brow/temples (dynamically expands to clear the active hairstyle's brow volume).
 */
export function getHeadgearCoverageMode(helmet: HelmetStyle): HeadgearCoverageMode {
  switch (helmet) {
    case 'none':
      return 'none';
    case 'knight_helm':
    case 'helmet_sci_fi':
      return 'full_head';
    case 'open_helm':
    case 'hood':
    case 'wizard_hat':
    case 'beanie':
    case 'cap':
    case 'beret':
    case 'tophat':
      return 'crown_cover';
    case 'bandana':
    case 'headband':
    case 'crown':
      return 'band';
  }
}

export function isFullHeadCovering(helmet: HelmetStyle): boolean {
  return getHeadgearCoverageMode(helmet) === 'full_head';
}

export function isFaceMaskBlockedByHeadFamily(headFamily?: HeadFamily): boolean {
  return headFamily === 'bovine';
}

/** R16 §2.3: muzzle heads clip scalp hair; automaton hulls and scaled heads carry none. */
export function isHairBlockedByHeadFamily(headFamily?: HeadFamily): boolean {
  return headFamily === 'bovine' || headFamily === 'mechanical' || headFamily === 'reptilian';
}

/** R16 §2.3: hull and scales grow no beard (bovine keeps it: its scalp lock is about clipping, not fur). */
export function isFacialHairBlockedByHeadFamily(headFamily?: HeadFamily): boolean {
  return headFamily === 'mechanical' || headFamily === 'reptilian';
}

const HAIR_BLOCK_REASON: Partial<Record<HeadFamily, string>> = {
  bovine: 'Bloqueado na cabeça bovina / cavalo / minotauro (impede clipping e sobreposição geométrica).',
  mechanical: 'Bloqueado na cabeça mecânica (casco de autômato, sem pelos).',
  reptilian: 'Bloqueado na cabeça reptiliana (escamas, sem pelos).',
};

export interface HeadSlotLocks {
  fullHeadActive: boolean;
  eyewearLocked: boolean;
  faceMaskLocked: boolean;
  earringsLocked: boolean;
  hairLocked: boolean;
  facialHairLocked: boolean;
  reason: string | null;
  faceMaskReason: string | null;
  hairReason: string | null;
}

/**
 * Returns which head-mounted slots are blocked by the currently equipped headgear
 * or head morphology (bovine heads block face masks; bovine, mechanical and reptilian heads block scalp hair).
 */
export function getHeadSlotLocks(
  style: Pick<StyleConfig, 'helmet'>,
  headFamily?: HeadFamily,
): HeadSlotLocks {
  const full = isFullHeadCovering(style.helmet);
  const snoutBlocked = isFaceMaskBlockedByHeadFamily(headFamily);
  const hairBlockedByHead = isHairBlockedByHeadFamily(headFamily);
  const helmetLabel =
    style.helmet === 'helmet_sci_fi' ? 'Capacete Sci-Fi' : 'Elmo fechado';
  const helmetReason = full
    ? `Bloqueado pelo ${helmetLabel} (cobre toda a cabeça).`
    : null;
  const faceMaskReason = full
    ? helmetReason
    : snoutBlocked
      ? 'Bloqueado na cabeça bovina / equina (focinho longo incompatível com máscara).'
      : null;
  const hairReason = full
    ? helmetReason
    : hairBlockedByHead && headFamily
      ? (HAIR_BLOCK_REASON[headFamily] ?? null)
      : null;
  return {
    fullHeadActive: full,
    eyewearLocked: full,
    faceMaskLocked: full || snoutBlocked,
    earringsLocked: full,
    hairLocked: full || hairBlockedByHead,
    facialHairLocked: full || isFacialHairBlockedByHeadFamily(headFamily),
    reason: helmetReason,
    faceMaskReason,
    hairReason,
  };
}

/**
 * Resolves the active anatomical foot type, staying backward-compatible with legacy footwear='hooves'.
 */
export function resolveEffectiveFootType(
  def: Pick<CharacterDefinition, 'proportions' | 'style'>,
): FootType {
  if (def.proportions.footType) return def.proportions.footType;
  if (def.style.footwear === 'hooves') return 'cloven_hoof';
  return 'human';
}

/**
 * Returns which FootwearStyle options are physically compatible with each anatomical FootType.
 */
export function getAllowedFootwearForFootType(footType: FootType): readonly FootwearStyle[] {
  switch (footType) {
    case 'human':
      return ['none', 'boots', 'tall_boots', 'sneakers', 'shoes', 'sandals', 'armored_boots', 'hooves'];
    case 'cloven_hoof':
    case 'horse_hoof':
    case 'avian':
    case 'webbed':
      return ['none', 'armored_boots'];
    case 'beast_paw':
      return ['none', 'sandals', 'armored_boots'];
  }
}

export function isFootwearAllowedForFootType(footType: FootType, footwear: FootwearStyle): boolean {
  return getAllowedFootwearForFootType(footType).includes(footwear);
}

export function getFootwearRestrictionNote(footType: FootType): string | null {
  switch (footType) {
    case 'human':
      return null;
    case 'cloven_hoof':
      return 'Patas bovinas aceitam apenas cascos naturais ou grevas/caneleiras metálicas acima do casco.';
    case 'horse_hoof':
      return 'Cascos equinos aceitam apenas cascos naturais ou grevas/caneleiras metálicas acima do casco.';
    case 'avian':
      return 'Patas de ave aceitam apenas garras livres ou grevas/caneleiras na canela.';
    case 'webbed':
      return 'Patas palmípedes (pato) aceitam apenas pés livres ou grevas/caneleiras na canela.';
    case 'beast_paw':
      return 'Patas de fera aceitam apenas patas livres, faixas/sandálias ou grevas/caneleiras.';
  }
}

/**
 * Enforces headgear, bovine snout mask, and foot-type footwear compatibility constraints in-place.
 */
export function enforceHeadgearConstraints(draft: CharacterDefinition): void {
  if (isFullHeadCovering(draft.style.helmet)) {
    draft.style.eyewear = 'none';
    draft.style.faceMask = 'none';
    draft.style.earrings = 'none';
  }
  if (isFaceMaskBlockedByHeadFamily(draft.facial.headFamily)) {
    draft.style.faceMask = 'none';
  }
  if (isHairBlockedByHeadFamily(draft.facial.headFamily)) {
    draft.facial.hairStyle = 'none';
    draft.facial.bangsStyle = 'none';
  }
  if (isFacialHairBlockedByHeadFamily(draft.facial.headFamily)) {
    draft.facial.facialHair = 'none';
  }
  const footType = resolveEffectiveFootType(draft);
  if (!isFootwearAllowedForFootType(footType, draft.style.footwear)) {
    draft.style.footwear = 'none';
  }
}

/**
 * Computes the vertical rim fraction (relative to headCenterY + rimFrac * headRy)
 * where a crown-covering hat grips the skull, used by hair.ts to suppress/tuck hair cleanly underneath.
 */
export function getHeadgearRimFraction(helmet: HelmetStyle): number {
  switch (helmet) {
    case 'open_helm':
      return 0.16;
    case 'hood':
      return 0.18;
    case 'beanie':
      return 0.3;
    case 'cap':
      return 0.38;
    case 'beret':
      return 0.44;
    case 'wizard_hat':
      return 0.46;
    case 'tophat':
      return 0.48;
    default:
      return 0.42;
  }
}

/**
 * Estimates the outward radial scale of the active hairstyle at the brow/temple line (y ≈ headY + 0.35 * headRy)
 * so band-style headgear (bandana, headband, crown) wraps cleanly OUTSIDE the hair instead of sinking inside it.
 */
export function estimateHairBrowScale(hairStyle: HairStyle, hairVolume: number): number {
  if (hairStyle === 'none') return 1.03;
  const vol = Math.max(0.7, Math.min(1.45, hairVolume || 1.0));
  const vFactor = 0.94 + vol * 0.08;
  switch (hairStyle) {
    case 'buzz_cut':
      return 1.05 * vFactor;
    case 'afro_puff':
      return 1.28 * vFactor;
    case 'dreadlocks':
    case 'long_mane':
      return 1.18 * vFactor;
    case 'messy_shag':
    case 'spiky_jrpg':
    case 'pompadour':
    case 'bob_cut':
    case 'layered_shoulder':
    case 'long_wavy':
      return 1.14 * vFactor;
    default:
      return 1.11 * vFactor;
  }
}

/**
 * Resolves the effective material (primary color, secondary color, trim color, pattern, scale)
 * for any garment or accessory slot, seamlessly falling back to the global character palette
 * when no per-item override is set.
 */
export function resolveItemMaterial(
  def: CharacterDefinition,
  slot: MaterialSlotId,
): Required<ItemMaterialConfig> {
  const pal = def.visual.palette;
  const globalPat = def.visual.clothPattern;
  const override = def.visual.materials?.[slot];

  const defaults: Record<MaterialSlotId, Required<ItemMaterialConfig>> = {
    top: {
      color: pal.primaryCloth,
      secondaryColor: pal.secondaryCloth,
      trimColor: pal.clothTrim,
      pattern: globalPat,
      patternScale: 1.0,
      metallic:
        def.style.top === 'armor_cuirass' || def.style.top === 'chainmail' ? 0.65 : 0.04,
      roughness:
        def.style.top === 'armor_cuirass' || def.style.top === 'chainmail' ? 0.35 : 0.85,
    },
    bottom: {
      color: pal.secondaryCloth,
      secondaryColor: pal.primaryCloth,
      trimColor: pal.clothTrim,
      pattern:
        globalPat === 'plaid' ||
        globalPat === 'camo' ||
        globalPat === 'striped' ||
        globalPat === 'vertical_stripes' ||
        globalPat === 'denim' ||
        globalPat === 'houndstooth' ||
        globalPat === 'gingham'
          ? globalPat
          : globalPat === 'chainmail'
            ? 'quilted'
            : 'woven_linen',
      patternScale: 1.0,
      metallic: def.style.bottom === 'armor_greaves' ? 0.65 : 0.04,
      roughness: def.style.bottom === 'armor_greaves' ? 0.35 : 0.86,
    },
    footwear: {
      color: def.style.footwear === 'armored_boots' ? pal.metal : pal.accent,
      secondaryColor: pal.secondaryCloth,
      trimColor: pal.clothTrim,
      pattern: def.style.footwear === 'armored_boots' ? 'solid_shaded' : 'worn_leather',
      patternScale: 1.0,
      metallic: def.style.footwear === 'armored_boots' ? 0.65 : 0.06,
      roughness: def.style.footwear === 'armored_boots' ? 0.32 : 0.78,
    },
    gloves: {
      color: def.style.gloves === 'gauntlets' ? pal.metal : pal.accent,
      secondaryColor: pal.secondaryCloth,
      trimColor: pal.clothTrim,
      pattern: def.style.gloves === 'gauntlets' ? 'solid_shaded' : 'worn_leather',
      patternScale: 1.0,
      metallic: def.style.gloves === 'gauntlets' ? 0.65 : 0.05,
      roughness: def.style.gloves === 'gauntlets' ? 0.32 : 0.8,
    },
    belt: {
      color:
        def.style.belt === 'armor_tassets'
          ? pal.metal
          : def.style.belt === 'sash'
            ? pal.secondaryCloth
            : pal.accent,
      secondaryColor: pal.metal,
      trimColor: pal.clothTrim,
      pattern: def.style.belt === 'sash' ? 'woven_linen' : 'worn_leather',
      patternScale: 1.0,
      metallic: def.style.belt === 'armor_tassets' ? 0.55 : 0.12,
      roughness: 0.72,
    },
    cape: {
      color: pal.primaryCloth,
      secondaryColor: pal.clothTrim,
      trimColor: pal.clothTrim,
      pattern: globalPat,
      patternScale: 1.0,
      metallic: 0.04,
      roughness: 0.88,
    },
    neckwear: {
      color: def.style.neckwear === 'collar_fur' ? pal.hair : pal.accent,
      secondaryColor: pal.clothTrim,
      trimColor: pal.metal,
      pattern: def.style.neckwear === 'scarf' ? 'knit' : 'solid_shaded',
      patternScale: 1.0,
      metallic: def.style.neckwear === 'necklace' ? 0.7 : 0.04,
      roughness: 0.8,
    },
    helmet: {
      color:
        def.style.helmet === 'knight_helm' ||
        def.style.helmet === 'open_helm' ||
        def.style.helmet === 'crown' ||
        def.style.helmet === 'helmet_sci_fi'
          ? pal.metal
          : def.style.helmet === 'beanie'
            ? pal.secondaryCloth
            : def.style.helmet === 'bandana' || def.style.helmet === 'headband'
              ? pal.accent
              : pal.primaryCloth,
      secondaryColor: pal.clothTrim,
      trimColor: pal.accent,
      pattern:
        def.style.helmet === 'knight_helm' ||
        def.style.helmet === 'open_helm' ||
        def.style.helmet === 'crown' ||
        def.style.helmet === 'helmet_sci_fi'
          ? 'solid_shaded'
          : def.style.helmet === 'beanie'
            ? 'knit'
            : globalPat,
      patternScale: 1.0,
      metallic:
        def.style.helmet === 'knight_helm' ||
        def.style.helmet === 'open_helm' ||
        def.style.helmet === 'crown' ||
        def.style.helmet === 'helmet_sci_fi'
          ? 0.72
          : 0.05,
      roughness: 0.55,
    },
    eyewear: {
      color: def.style.eyewear === 'eyepatch' ? pal.accent : pal.metal,
      secondaryColor:
        def.style.eyewear === 'visor'
          ? pal.eye
          : def.style.eyewear === 'sunglasses' || def.style.eyewear === 'aviator'
            ? '#1d2430'
            : '#8ec5e8',
      trimColor: pal.clothTrim,
      pattern: 'solid_shaded',
      patternScale: 1.0,
      metallic: 0.65,
      roughness: 0.25,
    },
    faceMask: {
      color: pal.secondaryCloth,
      secondaryColor: pal.clothTrim,
      trimColor: pal.accent,
      pattern: def.style.faceMask === 'tech_mask' ? 'circuit' : 'woven_linen',
      patternScale: 1.0,
      metallic: def.style.faceMask === 'tech_mask' ? 0.35 : 0.04,
      roughness: 0.8,
    },
    earrings: {
      color: pal.clothTrim,
      secondaryColor: pal.eye,
      trimColor: pal.metal,
      pattern: 'solid_shaded',
      patternScale: 1.0,
      metallic: 0.85,
      roughness: 0.22,
    },
    pauldrons: {
      color:
        def.style.pauldrons === 'leather' ? pal.accent : pal.metal,
      secondaryColor: pal.clothTrim,
      trimColor: pal.accent,
      pattern: def.style.pauldrons === 'leather' ? 'worn_leather' : 'solid_shaded',
      patternScale: 1.0,
      metallic: def.style.pauldrons === 'leather' ? 0.1 : 0.72,
      roughness: def.style.pauldrons === 'leather' ? 0.75 : 0.32,
    },
    backpack: {
      color:
        def.style.backpack === 'shield_back' || def.style.backpack === 'sword_back'
          ? pal.metal
          : def.style.backpack === 'wings_angel'
            ? pal.secondaryCloth
            : pal.accent,
      secondaryColor: pal.secondaryCloth,
      trimColor: pal.clothTrim,
      pattern:
        def.style.backpack === 'adventurer_pack' || def.style.backpack === 'quiver'
          ? 'worn_leather'
          : 'solid_shaded',
      patternScale: 1.0,
      metallic:
        def.style.backpack === 'shield_back' || def.style.backpack === 'sword_back' ? 0.65 : 0.08,
      roughness: 0.7,
    },
  };

  const base = defaults[slot];
  if (!override) return base;
  return {
    color: override.color ?? base.color,
    secondaryColor: override.secondaryColor ?? base.secondaryColor,
    trimColor: override.trimColor ?? base.trimColor,
    pattern: (override.pattern ?? base.pattern) as ClothPattern,
    patternScale: override.patternScale ?? base.patternScale,
    metallic: override.metallic ?? base.metallic,
    roughness: override.roughness ?? base.roughness,
  };
}

/**
 * Helper to check if an eyewear style is valid in the eyewear category (including visor).
 */
export const VALID_EYEWEAR_STYLES: readonly EyewearStyle[] = [
  'none',
  'glasses_round',
  'glasses_rect',
  'sunglasses',
  'aviator',
  'visor',
  'eyepatch',
  'monocle',
];

export const VALID_FACE_MASK_STYLES: readonly FaceMaskStyle[] = [
  'none',
  'urban_mask',
  'bandana_mask',
  'tech_mask',
];
