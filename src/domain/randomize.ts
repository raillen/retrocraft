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
  FaceExpressionId,
  FaceMaskStyle,
  FacePaintStyle,
  FacialHairStyle,
  FootType,
  FootwearStyle,
  GloveStyle,
  HairColorMode,
  HairStyle,
  HeadFamily,
  HelmetStyle,
  LegStyle,
  MouthStyle,
  NeckwearStyle,
  NoseStyle,
  PauldronStyle,
  PupilStyle,
  ScarStyle,
  SleeveStyle,
  TopGarment,
  WalkPaceId,
} from './types';

export interface RandomizeCategoryLocks {
  body?: boolean;
  face?: boolean;
  hair?: boolean;
  wardrobe?: boolean;
  palette?: boolean;
  shader?: boolean;
}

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
const EXPRESSIONS: FaceExpressionId[] = [
  'auto',
  'auto',
  'neutral',
  'happy',
  'angry',
  'surprised',
  'sad',
  'wink',
  'shock',
  'determined',
];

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

const HAIR_COLOR_MODES: HairColorMode[] = ['solid', 'solid', 'ombre', 'split', 'streaks', 'tips'];
const BANGS_STYLES: BangsStyle[] = ['auto', 'auto', 'none', 'full', 'side_left', 'side_right', 'curtain', 'wispy', 'spiky'];
const FACIAL_HAIRS: FacialHairStyle[] = ['none', 'none', 'none', 'stubble', 'mustache', 'goatee', 'short_beard', 'full_beard', 'sideburns'];
const SCARS: ScarStyle[] = ['none', 'none', 'none', 'eye_slash', 'cheek_cross', 'bridge_scar', 'lip_scar'];
const FACE_PAINTS: FacePaintStyle[] = ['none', 'none', 'none', 'tribal_brow', 'war_stripes', 'rune_cheek', 'jester_diamond', 'under_eye_goth'];

const LEG_STYLES: LegStyle[] = ['plantigrade', 'plantigrade', 'plantigrade', 'digitigrade'];
const FOOT_TYPES: FootType[] = [
  'human',
  'human',
  'human',
  'cloven_hoof',
  'horse_hoof',
  'avian',
  'webbed',
  'beast_paw',
];
const WALK_PACES: WalkPaceId[] = ['normal', 'normal', 'brisk', 'slow', 'tired'];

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
 * any parameter path or category group included in lockedKeys (Dossier §07.5, §08.2, §25.4).
 */
export function randomizeCharacter(
  current: CharacterDefinition,
  seedCounter: number,
  lockedKeys: ReadonlySet<string> = new Set(),
  categoryLocks?: RandomizeCategoryLocks,
): CharacterDefinition {
  const next = cloneCharacterDefinition(current);
  const nextSeed = formatSeedToken(seedCounter * 2654435761 + 0x4f1bbcdc);
  next.seed = nextSeed;

  const rng = createSeededStream(nextSeed, 'randomize', 'character', 'params');
  const bodyGroupLocked = Boolean(categoryLocks?.body) || lockedKeys.has('group.body');
  const faceGroupLocked = Boolean(categoryLocks?.face) || lockedKeys.has('group.face');
  const hairGroupLocked = Boolean(categoryLocks?.hair) || lockedKeys.has('group.hair');
  const wardrobeGroupLocked = Boolean(categoryLocks?.wardrobe) || lockedKeys.has('group.wardrobe');
  const paletteGroupLocked = Boolean(categoryLocks?.palette) || lockedKeys.has('group.palette');

  const unlockedBody = (key: string) => !bodyGroupLocked && !lockedKeys.has(key);
  const unlockedFace = (key: string) => !faceGroupLocked && !lockedKeys.has(key);
  const unlockedHair = (key: string) => !hairGroupLocked && !lockedKeys.has(key);
  const unlockedWardrobe = (key: string) => !wardrobeGroupLocked && !lockedKeys.has(key);
  const unlockedPalette = (key: string) => !paletteGroupLocked && !lockedKeys.has(key);

  // 1. Body & Proportions (full schema range [1.05..2.35] for height, plus headsTall, legStyle, footType).
  // Random headsTall stays in the normal range [5.0..8.8]: chibi/big-head proportions are
  // kept only when the user explicitly marks them (headsTall/headScale locked in the UI),
  // never rolled by the randomizer. The derived headScale cap (1.2) also keeps the effective
  // proportion (headsTall / headScale) at >= ~4 heads, so a low roll cannot read as big-head.
  if (unlockedBody('proportions.height')) next.proportions.height = Number(rng.range(1.05, 2.35).toFixed(2));
  if (unlockedBody('proportions.headsTall')) {
    const hTall = Number(rng.range(5.0, 8.8).toFixed(1));
    next.proportions.headsTall = hTall;
    if (unlockedBody('proportions.headScale')) {
      next.proportions.headScale = Number(Math.min(1.2, Math.max(0.7, 7.2 / hTall)).toFixed(2));
    }
  } else if (unlockedBody('proportions.headScale')) {
    next.proportions.headScale = Number(rng.range(0.88, 1.48).toFixed(2));
  }
  if (unlockedBody('proportions.neckLength')) next.proportions.neckLength = Number(rng.range(0.82, 1.24).toFixed(2));
  if (unlockedBody('proportions.neckThickness')) next.proportions.neckThickness = Number(rng.range(0.82, 1.24).toFixed(2));
  if (unlockedBody('proportions.shoulderWidth')) next.proportions.shoulderWidth = Number(rng.range(0.84, 1.42).toFixed(2));
  if (unlockedBody('proportions.chestDepth')) next.proportions.chestDepth = Number(rng.range(0.86, 1.3).toFixed(2));
  if (unlockedBody('proportions.chestBust')) next.proportions.chestBust = Number(rng.range(0.05, 0.72).toFixed(2));
  if (unlockedBody('proportions.waistWidth')) next.proportions.waistWidth = Number(rng.range(0.74, 1.16).toFixed(2));
  if (unlockedBody('proportions.hipWidth')) next.proportions.hipWidth = Number(rng.range(0.84, 1.22).toFixed(2));
  if (unlockedBody('proportions.armLength')) next.proportions.armLength = Number(rng.range(0.84, 1.18).toFixed(2));
  if (unlockedBody('proportions.armThickness')) next.proportions.armThickness = Number(rng.range(0.82, 1.32).toFixed(2));
  if (unlockedBody('proportions.handScale')) next.proportions.handScale = Number(rng.range(0.86, 1.22).toFixed(2));
  if (unlockedBody('proportions.legLength')) next.proportions.legLength = Number(rng.range(0.76, 1.18).toFixed(2));
  if (unlockedBody('proportions.legThickness')) next.proportions.legThickness = Number(rng.range(0.84, 1.28).toFixed(2));
  if (unlockedBody('proportions.footScale')) next.proportions.footScale = Number(rng.range(0.86, 1.22).toFixed(2));
  if (unlockedBody('proportions.musculature')) next.proportions.musculature = Number(rng.range(0.1, 0.85).toFixed(2));
  if (unlockedBody('proportions.chestDefinition')) {
    next.proportions.chestDefinition = Number(
      Math.min(1, Math.max(0, next.proportions.musculature * rng.range(0.55, 1.05))).toFixed(2),
    );
  }
  if (unlockedBody('proportions.abDefinition')) {
    next.proportions.abDefinition = Number(
      Math.min(1, Math.max(0, next.proportions.musculature * rng.range(0.45, 1.0))).toFixed(2),
    );
  }
  if (unlockedBody('proportions.adiposeVolume')) {
    next.proportions.adiposeVolume = Number(rng.range(0.08, 0.48).toFixed(2));
  }
  if (unlockedBody('proportions.abdomenProjection')) {
    next.proportions.abdomenProjection = Number(rng.range(0.06, 0.42).toFixed(2));
  }
  if (unlockedBody('proportions.postureLean')) {
    next.proportions.postureLean = Number(rng.range(-0.1, 0.14).toFixed(2));
  }
  if (unlockedBody('proportions.walkPace')) {
    next.proportions.walkPace = rng.pick(WALK_PACES);
  }

  // 2. Face, Cranium, Nose, Mouth, Brows & OoT Expression
  if (unlockedFace('facial.headFamily')) next.facial.headFamily = rng.pick(HEAD_FAMILIES);
  if (unlockedFace('facial.expression')) next.facial.expression = rng.pick(EXPRESSIONS);
  if (unlockedFace('facial.headWidth')) next.facial.headWidth = Number(rng.range(0.86, 1.18).toFixed(2));
  if (unlockedFace('facial.headLength')) next.facial.headLength = Number(rng.range(0.88, 1.16).toFixed(2));
  if (unlockedFace('facial.chinLength')) next.facial.chinLength = Number(rng.range(0.82, 1.22).toFixed(2));
  if (unlockedFace('facial.cheekboneProminence')) next.facial.cheekboneProminence = Number(rng.range(0.15, 0.85).toFixed(2));
  if (unlockedFace('facial.browRidge')) next.facial.browRidge = Number(rng.range(0.15, 0.85).toFixed(2));
  if (unlockedFace('facial.eyeCount')) next.facial.eyeCount = rng.pick([2, 2, 2, 2, 1, 3, 4]);
  if (unlockedFace('facial.eyeShape')) next.facial.eyeShape = rng.pick(EYE_SHAPES);
  if (unlockedFace('facial.pupilStyle')) next.facial.pupilStyle = rng.pick(PUPIL_STYLES);
  if (unlockedFace('facial.eyeHighlight')) next.facial.eyeHighlight = rng.pick(EYE_HIGHLIGHTS);
  if (unlockedFace('facial.eyeScale')) next.facial.eyeScale = Number(rng.range(0.85, 1.32).toFixed(2));
  if (unlockedFace('facial.irisSize')) next.facial.irisSize = Number(rng.range(0.84, 1.2).toFixed(2));
  if (unlockedFace('facial.eyeSpacing')) next.facial.eyeSpacing = Number(rng.range(0.86, 1.18).toFixed(2));
  if (unlockedFace('facial.eyeHeight')) next.facial.eyeHeight = Number(rng.range(-0.03, 0.03).toFixed(3));
  if (unlockedFace('facial.eyeTilt')) next.facial.eyeTilt = Number(rng.range(-0.18, 0.22).toFixed(2));
  if (unlockedFace('facial.eyelidOpenness')) next.facial.eyelidOpenness = Number(rng.range(0.72, 1.08).toFixed(2));
  if (unlockedFace('facial.eyeshadow')) next.facial.eyeshadow = rng.next() > 0.6 ? Number(rng.range(0.15, 0.55).toFixed(2)) : 0;
  if (unlockedFace('facial.eyeBags')) next.facial.eyeBags = rng.next() > 0.7 ? Number(rng.range(0.15, 0.5).toFixed(2)) : 0;

  if (unlockedFace('facial.browStyle')) next.facial.browStyle = rng.pick(BROW_STYLES);
  if (unlockedFace('facial.browThickness')) next.facial.browThickness = Number(rng.range(0.72, 1.38).toFixed(2));
  if (unlockedFace('facial.browHeight')) next.facial.browHeight = Number(rng.range(-0.025, 0.035).toFixed(3));
  if (unlockedFace('facial.browAngle')) next.facial.browAngle = Number(rng.range(-0.26, 0.26).toFixed(2));

  if (unlockedFace('facial.noseStyle')) {
    next.facial.noseStyle =
      next.facial.headFamily === 'bovine' || next.facial.headFamily === 'reptilian'
        ? 'snout'
        : rng.pick(NOSE_STYLES);
  }
  if (unlockedFace('facial.noseWidth')) next.facial.noseWidth = Number(rng.range(0.76, 1.32).toFixed(2));
  if (unlockedFace('facial.noseLength')) next.facial.noseLength = Number(rng.range(0.78, 1.28).toFixed(2));
  if (unlockedFace('facial.noseProjection')) next.facial.noseProjection = Number(rng.range(0.72, 1.36).toFixed(2));

  if (unlockedFace('facial.mouthStyle')) next.facial.mouthStyle = rng.pick(MOUTH_STYLES);
  if (unlockedFace('facial.mouthWidth')) next.facial.mouthWidth = Number(rng.range(0.78, 1.28).toFixed(2));
  if (unlockedFace('facial.lipThickness')) next.facial.lipThickness = Number(rng.range(0.68, 1.38).toFixed(2));
  if (unlockedFace('facial.mouthHeight')) next.facial.mouthHeight = Number(rng.range(-0.025, 0.025).toFixed(3));

  if (unlockedFace('facial.jawWidth')) next.facial.jawWidth = Number(rng.range(0.8, 1.24).toFixed(2));
  if (unlockedFace('facial.snoutLength')) {
    next.facial.snoutLength =
      next.facial.headFamily === 'bovine' || next.facial.headFamily === 'reptilian'
        ? Number(rng.range(0.75, 1.2).toFixed(2))
        : next.facial.headFamily === 'feline'
          ? Number(rng.range(0.35, 0.65).toFixed(2))
          : 0;
  }
  if (unlockedFace('facial.earStyle')) {
    if (next.facial.headFamily === 'bovine') next.facial.earStyle = 'bovine';
    else if (next.facial.headFamily === 'feline') next.facial.earStyle = 'feline';
    else if (next.facial.headFamily === 'mechanical') next.facial.earStyle = 'mechanical';
    else next.facial.earStyle = rng.pick(EAR_STYLES);
  }
  if (unlockedFace('facial.earScale')) next.facial.earScale = Number(rng.range(0.78, 1.32).toFixed(2));

  // 3. Leg Style & Foot Morphology (coupled sensibly with species unless locked)
  if (unlockedBody('style.legStyle')) {
    next.style.legStyle =
      next.facial.headFamily === 'bovine' || next.facial.headFamily === 'feline' || next.facial.headFamily === 'reptilian'
        ? rng.pick(['digitigrade', 'digitigrade', 'plantigrade'])
        : rng.pick(LEG_STYLES);
  }
  if (unlockedBody('proportions.footType')) {
    if (next.facial.headFamily === 'bovine') next.proportions.footType = 'cloven_hoof';
    else if (next.facial.headFamily === 'feline') next.proportions.footType = 'beast_paw';
    else if (next.facial.headFamily === 'reptilian') next.proportions.footType = rng.pick(['avian', 'beast_paw', 'webbed']);
    else next.proportions.footType = rng.pick(FOOT_TYPES);
  }
  if (unlockedBody('proportions.clawLength')) next.proportions.clawLength = Number(rng.range(0.35, 1.45).toFixed(2));
  if (unlockedBody('proportions.toeSpread')) next.proportions.toeSpread = Number(rng.range(0.78, 1.28).toFixed(2));
  if (unlockedBody('proportions.hoofHeight')) next.proportions.hoofHeight = Number(rng.range(0.82, 1.32).toFixed(2));
  if (unlockedBody('proportions.webbingAmount')) next.proportions.webbingAmount = Number(rng.range(0.45, 1.08).toFixed(2));

  // 4. Hair, Bangs, Multi-Tone Hair Color & Facial Hair
  if (unlockedHair('facial.hairStyle')) next.facial.hairStyle = rng.pick(HAIR_STYLES);
  if (unlockedHair('facial.bangsStyle')) next.facial.bangsStyle = rng.pick(BANGS_STYLES);
  if (unlockedHair('facial.hairLength')) next.facial.hairLength = Number(rng.range(0.8, 1.3).toFixed(2));
  if (unlockedHair('facial.hairVolume')) next.facial.hairVolume = Number(rng.range(0.85, 1.25).toFixed(2));
  if (unlockedHair('facial.facialHair')) next.facial.facialHair = rng.pick(FACIAL_HAIRS);

  if (unlockedFace('facial.scar')) next.facial.scar = rng.pick(SCARS);
  if (unlockedFace('facial.facePaint')) next.facial.facePaint = rng.pick(FACE_PAINTS);
  if (unlockedFace('facial.blush')) next.facial.blush = Number(rng.range(0, 0.45).toFixed(2));
  if (unlockedFace('facial.freckles')) next.facial.freckles = rng.next() > 0.65 ? Number(rng.range(0.2, 0.7).toFixed(2)) : 0;

  // 5. Wardrobe & Accessories
  if (unlockedWardrobe('style.top')) next.style.top = rng.pick(TOPS);
  if (unlockedWardrobe('style.sleeveStyle')) next.style.sleeveStyle = rng.pick(SLEEVES);
  if (unlockedWardrobe('style.bottom')) next.style.bottom = rng.pick(BOTTOMS);
  if (unlockedWardrobe('style.footwear')) next.style.footwear = rng.pick(FOOTWEAR);
  if (unlockedWardrobe('style.gloves')) next.style.gloves = rng.pick(GLOVES);
  if (unlockedWardrobe('style.belt')) next.style.belt = rng.pick(BELTS);
  if (unlockedWardrobe('style.cape')) next.style.cape = rng.pick(CAPES);
  if (unlockedWardrobe('style.neckwear')) next.style.neckwear = rng.pick(NECKWEAR);
  if (unlockedWardrobe('style.helmet')) next.style.helmet = rng.pick(HELMETS);
  if (unlockedWardrobe('style.eyewear')) next.style.eyewear = rng.pick(EYEWEAR);
  if (unlockedWardrobe('style.faceMask')) next.style.faceMask = rng.pick(FACE_MASKS);
  if (unlockedWardrobe('style.earrings')) next.style.earrings = rng.pick(EARRINGS);
  if (unlockedWardrobe('style.pauldrons')) next.style.pauldrons = rng.pick(PAULDRONS);
  if (unlockedWardrobe('style.backpack')) next.style.backpack = rng.pick(BACKPACKS);
  if (unlockedWardrobe('visual.clothPattern')) next.visual.clothPattern = rng.pick(CLOTH_PATTERNS);

  // 6. Palette & Multi-Tone Hair Colors
  if (unlockedPalette('visual.palette')) {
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

  if (unlockedHair('facial.hairColor') && unlockedPalette('visual.palette')) {
    const mode = rng.pick(HAIR_COLOR_MODES);
    const secondary = rng.pick(HAIR_SWATCHES);
    const root = next.visual.palette.hair;
    const tip = rng.pick(TRIM_SWATCHES);
    next.facial.hairColor = {
      mode,
      secondary,
      root,
      tip,
      highlightStrength: Number(rng.range(0.25, 0.78).toFixed(2)),
    };
  }

  enforceHeadgearConstraints(next);
  return next;
}
