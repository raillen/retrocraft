import { enforceHeadgearConstraints } from './headgearRules';
import { createSeededStream, formatSeedToken } from './prng';
import { cloneCharacterDefinition } from './presets';
import type {
  BackpackStyle,
  BangsStyle,
  BeltStyle,
  BottomGarment,
  BrowStyle,
  CapeStyle,
  CharacterDefinition,
  ClothPattern,
  EarringStyle,
  EarStyle,
  EyeHighlightStyle,
  EyeShape,
  EyewearStyle,
  FaceMaskStyle,
  FacePaintStyle,
  FacialHairStyle,
  FootwearStyle,
  GloveStyle,
  HairStyle,
  HeadFamily,
  HelmetStyle,
  MouthStyle,
  NeckwearStyle,
  NoseStyle,
  PauldronStyle,
  PupilStyle,
  ScarStyle,
  SleeveStyle,
  TopGarment,
} from './types';

const HEAD_FAMILIES: HeadFamily[] = [
  'human',
  'human',
  'elf',
  'orc',
  'bovine',
  'feline',
  'reptilian',
  'skeletal',
  'mechanical',
];
const EYE_SHAPES: EyeShape[] = [
  'almond',
  'round',
  'sharp',
  'anime_ps1',
  'heroic',
  'fox',
  'sleepy',
  'doll',
  'droopy',
  'wide',
  'narrow',
  'cat',
];
const PUPIL_STYLES: PupilStyle[] = [
  'round',
  'round',
  'round',
  'slit',
  'ring',
  'cross',
  'star',
  'heart',
  'diamond',
  'goat',
  'cyber',
];
const EYE_HIGHLIGHTS: EyeHighlightStyle[] = ['dual', 'dual', 'anime_sparkle', 'soft', 'ring', 'none'];
const BROW_STYLES: BrowStyle[] = ['natural', 'arched', 'thick', 'thin', 'stern', 'bushy', 'scarred'];
const NOSE_STYLES: NoseStyle[] = ['straight', 'button', 'aquiline', 'broad', 'snub', 'long', 'flat'];
const MOUTH_STYLES: MouthStyle[] = ['neutral', 'smile', 'smirk', 'serious', 'frown', 'grin', 'fangs'];
const EAR_STYLES: EarStyle[] = ['human', 'human', 'pointed', 'long_elf', 'goblin', 'bovine', 'feline', 'fin', 'mechanical'];

const HAIR_STYLES: HairStyle[] = [
  'none',
  'buzz_cut',
  'short_crop',
  'messy_shag',
  'spiky_jrpg',
  'anime_swept',
  'curtain_part',
  'slick_back',
  'pompadour',
  'bob_cut',
  'layered_shoulder',
  'long_straight',
  'long_wavy',
  'ponytail_high',
  'ponytail_low',
  'twin_tails',
  'top_bun',
  'double_buns',
  'braid_back',
  'mohawk',
  'afro_puff',
  'dreadlocks',
  'long_mane',
];

const BANGS_STYLES: BangsStyle[] = ['auto', 'auto', 'none', 'full', 'side_left', 'side_right', 'curtain', 'wispy', 'spiky'];
const FACIAL_HAIRS: FacialHairStyle[] = ['none', 'none', 'none', 'stubble', 'mustache', 'goatee', 'short_beard', 'full_beard', 'sideburns'];
const SCARS: ScarStyle[] = ['none', 'none', 'none', 'eye_slash', 'cheek_cross', 'bridge_scar', 'lip_scar'];
const FACE_PAINTS: FacePaintStyle[] = ['none', 'none', 'none', 'tribal_brow', 'war_stripes', 'rune_cheek', 'jester_diamond', 'under_eye_goth'];

const TOPS: TopGarment[] = [
  'tshirt',
  'tunic',
  'shirt_collar',
  'sweater',
  'tank_top',
  'vest',
  'jacket',
  'hoodie',
  'trench_coat',
  'armor_cuirass',
  'chainmail',
  'robe',
  'crop_top',
  'dress_casual',
  'dress_long',
];
const SLEEVES: SleeveStyle[] = ['auto', 'auto', 'sleeveless', 'short', 'three_quarter', 'long', 'flared'];
const BOTTOMS: BottomGarment[] = [
  'pants',
  'cargo_pants',
  'baggy_pants',
  'shorts',
  'skirt_short',
  'skirt_long',
  'kilt',
  'armor_greaves',
  'loincloth',
];
const FOOTWEAR: FootwearStyle[] = ['boots', 'tall_boots', 'sneakers', 'shoes', 'sandals', 'armored_boots'];
const GLOVES: GloveStyle[] = ['none', 'fingerless', 'leather_gloves', 'bracers', 'gauntlets'];
const BELTS: BeltStyle[] = ['none', 'leather_belt', 'utility_belt', 'sash', 'armor_tassets'];
const CAPES: CapeStyle[] = ['none', 'none', 'short_cape', 'long_cape', 'shoulder_mantle', 'tattered_cape'];
const NECKWEAR: NeckwearStyle[] = ['none', 'none', 'scarf', 'necklace', 'choker', 'collar_fur'];
const HELMETS: HelmetStyle[] = [
  'none',
  'none',
  'none',
  'knight_helm',
  'helmet_sci_fi',
  'open_helm',
  'hood',
  'wizard_hat',
  'beanie',
  'bandana',
  'headband',
  'cap',
  'beret',
  'tophat',
  'crown',
];
const EYEWEAR: EyewearStyle[] = [
  'none',
  'none',
  'none',
  'glasses_round',
  'glasses_rect',
  'sunglasses',
  'aviator',
  'visor',
  'eyepatch',
  'monocle',
];
const FACE_MASKS: FaceMaskStyle[] = ['none', 'none', 'none', 'none', 'urban_mask', 'bandana_mask', 'tech_mask'];
const EARRINGS: EarringStyle[] = ['none', 'none', 'none', 'studs', 'hoops', 'drops'];
const PAULDRONS: PauldronStyle[] = ['none', 'none', 'leather', 'plate', 'spiked', 'asymmetric'];
const BACKPACKS: BackpackStyle[] = [
  'none',
  'none',
  'adventurer_pack',
  'quiver',
  'shield_back',
  'sword_back',
  'wings_bat',
  'wings_angel',
  'jetpack',
];
const CLOTH_PATTERNS: ClothPattern[] = [
  'solid_shaded',
  'woven_linen',
  'quilted',
  'striped',
  'vertical_stripes',
  'plaid',
  'polka',
  'denim',
  'knit',
  'worn_leather',
  'camo',
  'center_emblem',
  'ornate_trim',
  'herringbone',
  'houndstooth',
  'gingham',
  'chevron',
  'argyle',
  'floral',
  'stars',
  'marble',
  'tie_dye',
  'circuit',
  'pinstripe',
  'terrazzo',
  'chainmail',
  'scales',
];

const SKIN_SWATCHES: Array<[string, string, string]> = [
  ['#f0cbb2', '#c28d70', '#c77970'],
  ['#e3ae8c', '#ac7153', '#b86c5e'],
  ['#c98c66', '#91593c', '#9e584a'],
  ['#9c6446', '#6b3e28', '#7d4437'],
  ['#6e4736', '#45291e', '#593327'],
  ['#8ea697', '#587061', '#5c7364'],
  ['#b7b09c', '#7a7261', '#6e635a'],
  ['#8796a6', '#536170', '#586775'],
];

const CLOTH_SWATCHES = [
  '#285e64',
  '#7b2f2a',
  '#2f4566',
  '#436641',
  '#b3642d',
  '#513a69',
  '#384654',
  '#8c6a32',
  '#323942',
  '#8f3a4e',
];

const TRIM_SWATCHES = ['#d6a449', '#c9543e', '#cfd8e3', '#52a896', '#b8763c', '#8c569c'];
const HAIR_SWATCHES = [
  '#1f191a',
  '#3b271e',
  '#6e3f24',
  '#a86732',
  '#d9b15b',
  '#c7ced6',
  '#7d2828',
  '#2c4669',
  '#4d3263',
  '#2f6356',
];
const EYE_SWATCHES = ['#1f5e70', '#1c785c', '#d98a2b', '#e2b84b', '#d9483b', '#38c7a8', '#5262b8', '#9948b8'];

/**
 * Deterministically derives a new CharacterDefinition from a new seed while preserving
 * any parameter path included in lockedKeys (PropCraft/PolyCraft lock-aware randomization).
 */
export function randomizeCharacter(
  current: CharacterDefinition,
  seedCounter: number,
  lockedKeys: ReadonlySet<string>,
): CharacterDefinition {
  const next = cloneCharacterDefinition(current);
  const nextSeed = formatSeedToken(seedCounter * 2654435761 + 0x4f1bbcdc);
  next.seed = nextSeed;

  const rng = createSeededStream(nextSeed, 'randomize', 'character', 'params');
  const unlocked = (key: string) => !lockedKeys.has(key);

  if (unlocked('proportions.height')) next.proportions.height = Number(rng.range(1.24, 2.12).toFixed(2));
  if (unlocked('proportions.headScale')) next.proportions.headScale = Number(rng.range(0.88, 1.48).toFixed(2));
  if (unlocked('proportions.shoulderWidth')) next.proportions.shoulderWidth = Number(rng.range(0.84, 1.42).toFixed(2));
  if (unlocked('proportions.chestDepth')) next.proportions.chestDepth = Number(rng.range(0.86, 1.3).toFixed(2));
  if (unlocked('proportions.chestBust')) next.proportions.chestBust = Number(rng.range(0.05, 0.72).toFixed(2));
  if (unlocked('proportions.waistWidth')) next.proportions.waistWidth = Number(rng.range(0.74, 1.16).toFixed(2));
  if (unlocked('proportions.hipWidth')) next.proportions.hipWidth = Number(rng.range(0.84, 1.22).toFixed(2));
  if (unlocked('proportions.armLength')) next.proportions.armLength = Number(rng.range(0.84, 1.18).toFixed(2));
  if (unlocked('proportions.armThickness')) next.proportions.armThickness = Number(rng.range(0.82, 1.32).toFixed(2));
  if (unlocked('proportions.legLength')) next.proportions.legLength = Number(rng.range(0.76, 1.18).toFixed(2));
  if (unlocked('proportions.legThickness')) next.proportions.legThickness = Number(rng.range(0.84, 1.28).toFixed(2));
  if (unlocked('proportions.musculature')) next.proportions.musculature = Number(rng.range(0.1, 0.85).toFixed(2));
  if (unlocked('proportions.chestDefinition')) {
    next.proportions.chestDefinition = Number(
      Math.min(1, Math.max(0, next.proportions.musculature * rng.range(0.55, 1.05))).toFixed(2),
    );
  }
  if (unlocked('proportions.abDefinition')) {
    next.proportions.abDefinition = Number(
      Math.min(1, Math.max(0, next.proportions.musculature * rng.range(0.45, 1.0))).toFixed(2),
    );
  }

  if (unlocked('facial.headFamily')) next.facial.headFamily = rng.pick(HEAD_FAMILIES);
  if (unlocked('facial.eyeCount')) next.facial.eyeCount = rng.pick([2, 2, 2, 2, 1, 3, 4]);
  if (unlocked('facial.eyeShape')) next.facial.eyeShape = rng.pick(EYE_SHAPES);
  if (unlocked('facial.pupilStyle')) next.facial.pupilStyle = rng.pick(PUPIL_STYLES);
  if (unlocked('facial.eyeHighlight')) next.facial.eyeHighlight = rng.pick(EYE_HIGHLIGHTS);
  if (unlocked('facial.eyeScale')) next.facial.eyeScale = Number(rng.range(0.85, 1.32).toFixed(2));
  if (unlocked('facial.irisSize')) next.facial.irisSize = Number(rng.range(0.84, 1.2).toFixed(2));
  if (unlocked('facial.eyeTilt')) next.facial.eyeTilt = Number(rng.range(-0.18, 0.22).toFixed(2));
  if (unlocked('facial.eyelidOpenness')) next.facial.eyelidOpenness = Number(rng.range(0.72, 1.08).toFixed(2));
  if (unlocked('facial.eyeshadow')) next.facial.eyeshadow = rng.next() > 0.6 ? Number(rng.range(0.15, 0.55).toFixed(2)) : 0;
  if (unlocked('facial.eyeBags')) next.facial.eyeBags = rng.next() > 0.7 ? Number(rng.range(0.15, 0.5).toFixed(2)) : 0;
  if (unlocked('facial.browStyle')) next.facial.browStyle = rng.pick(BROW_STYLES);
  if (unlocked('facial.noseStyle')) {
    next.facial.noseStyle =
      next.facial.headFamily === 'bovine' || next.facial.headFamily === 'reptilian'
        ? 'snout'
        : rng.pick(NOSE_STYLES);
  }
  if (unlocked('facial.mouthStyle')) next.facial.mouthStyle = rng.pick(MOUTH_STYLES);
  if (unlocked('facial.jawWidth')) next.facial.jawWidth = Number(rng.range(0.8, 1.24).toFixed(2));
  if (unlocked('facial.snoutLength')) {
    next.facial.snoutLength =
      next.facial.headFamily === 'bovine' || next.facial.headFamily === 'reptilian'
        ? Number(rng.range(0.75, 1.2).toFixed(2))
        : next.facial.headFamily === 'feline'
          ? Number(rng.range(0.35, 0.65).toFixed(2))
          : 0;
  }
  if (unlocked('facial.earStyle')) {
    if (next.facial.headFamily === 'bovine') next.facial.earStyle = 'bovine';
    else if (next.facial.headFamily === 'feline') next.facial.earStyle = 'feline';
    else if (next.facial.headFamily === 'mechanical') next.facial.earStyle = 'mechanical';
    else next.facial.earStyle = rng.pick(EAR_STYLES);
  }
  if (unlocked('facial.hairStyle')) next.facial.hairStyle = rng.pick(HAIR_STYLES);
  if (unlocked('facial.bangsStyle')) next.facial.bangsStyle = rng.pick(BANGS_STYLES);
  if (unlocked('facial.hairLength')) next.facial.hairLength = Number(rng.range(0.8, 1.3).toFixed(2));
  if (unlocked('facial.hairVolume')) next.facial.hairVolume = Number(rng.range(0.85, 1.25).toFixed(2));
  if (unlocked('facial.facialHair')) next.facial.facialHair = rng.pick(FACIAL_HAIRS);
  if (unlocked('facial.scar')) next.facial.scar = rng.pick(SCARS);
  if (unlocked('facial.facePaint')) next.facial.facePaint = rng.pick(FACE_PAINTS);
  if (unlocked('facial.blush')) next.facial.blush = Number(rng.range(0, 0.45).toFixed(2));
  if (unlocked('facial.freckles')) next.facial.freckles = rng.next() > 0.65 ? Number(rng.range(0.2, 0.7).toFixed(2)) : 0;

  if (unlocked('style.top')) next.style.top = rng.pick(TOPS);
  if (unlocked('style.sleeveStyle')) next.style.sleeveStyle = rng.pick(SLEEVES);
  if (unlocked('style.bottom')) next.style.bottom = rng.pick(BOTTOMS);
  if (unlocked('style.footwear')) next.style.footwear = rng.pick(FOOTWEAR);
  if (unlocked('style.gloves')) next.style.gloves = rng.pick(GLOVES);
  if (unlocked('style.belt')) next.style.belt = rng.pick(BELTS);
  if (unlocked('style.cape')) next.style.cape = rng.pick(CAPES);
  if (unlocked('style.neckwear')) next.style.neckwear = rng.pick(NECKWEAR);
  if (unlocked('style.helmet')) next.style.helmet = rng.pick(HELMETS);
  if (unlocked('style.eyewear')) next.style.eyewear = rng.pick(EYEWEAR);
  if (unlocked('style.faceMask')) next.style.faceMask = rng.pick(FACE_MASKS);
  if (unlocked('style.earrings')) next.style.earrings = rng.pick(EARRINGS);
  if (unlocked('style.pauldrons')) next.style.pauldrons = rng.pick(PAULDRONS);
  if (unlocked('style.backpack')) next.style.backpack = rng.pick(BACKPACKS);
  if (unlocked('visual.clothPattern')) next.visual.clothPattern = rng.pick(CLOTH_PATTERNS);

  if (unlocked('visual.palette')) {
    const [skin, skinShadow, lip] = rng.pick(SKIN_SWATCHES);
    const hair = rng.pick(HAIR_SWATCHES);
    const eye = rng.pick(EYE_SWATCHES);
    next.visual.palette.skin = skin;
    next.visual.palette.skinShadow = skinShadow;
    next.visual.palette.lip = lip;
    next.visual.palette.primaryCloth = rng.pick(CLOTH_SWATCHES);
    next.visual.palette.secondaryCloth = rng.pick(CLOTH_SWATCHES);
    next.visual.palette.clothTrim = rng.pick(TRIM_SWATCHES);
    next.visual.palette.hair = hair;
    next.visual.palette.eyebrow = hair;
    next.visual.palette.eye = eye;
    next.visual.palette.eyeSecondary = rng.next() > 0.85 ? rng.pick(EYE_SWATCHES) : eye;
    next.visual.palette.accent = rng.pick(TRIM_SWATCHES);
    // Clear per-slot material overrides when palette is unlocked so random looks stay cohesive
    next.visual.materials = {};
  }

  enforceHeadgearConstraints(next);
  return next;
}
