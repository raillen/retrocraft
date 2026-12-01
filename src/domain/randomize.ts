import { createSeededStream, formatSeedToken } from './prng';
import { cloneCharacterDefinition } from './presets';
import type {
  BackpackStyle,
  BottomGarment,
  CapeStyle,
  CharacterDefinition,
  HairStyle,
  HeadFamily,
  HelmetStyle,
  PauldronStyle,
  TopGarment,
} from './types';

const HEAD_FAMILIES: HeadFamily[] = ['human', 'bovine', 'elf_orc', 'skeletal', 'mechanical'];
const HAIR_STYLES: HairStyle[] = ['none', 'short_crop', 'spiky', 'bob', 'mohawk', 'long_mane', 'ponytail'];
const TOPS: TopGarment[] = ['tunic', 'vest', 'armor_cuirass', 'robe', 'none'];
const BOTTOMS: BottomGarment[] = ['pants', 'shorts', 'skirt', 'loincloth'];
const CAPES: CapeStyle[] = ['none', 'short_cape', 'long_cape'];
const HELMETS: HelmetStyle[] = ['none', 'none', 'knight_helm', 'hood', 'crown', 'visor'];
const PAULDRONS: PauldronStyle[] = ['none', 'leather', 'plate'];
const BACKPACKS: BackpackStyle[] = ['none', 'none', 'adventurer_pack', 'quiver'];

const SKIN_SWATCHES: Array<[string, string]> = [
  ['#e6b89c', '#b88369'],
  ['#d9a482', '#a76f52'],
  ['#b77d5c', '#824f38'],
  ['#7d503a', '#4f2f22'],
  ['#94a69b', '#5e7066'],
  ['#b7b09c', '#787161'],
  ['#8796a6', '#536170'],
];

const CLOTH_SWATCHES = [
  '#2c5e63',
  '#7b2f2a',
  '#2f4566',
  '#4b6b43',
  '#b3642d',
  '#563e69',
  '#3c4a57',
  '#8c6a32',
];

const HAIR_SWATCHES = ['#2a1c17', '#3b2820', '#8f5932', '#c98836', '#c2c5cc', '#5c2c2c', '#22262e'];
const EYE_SWATCHES = ['#1c3b4a', '#1c6b5a', '#d98a2b', '#e2b84b', '#d9483b', '#38c7a8', '#4c5fa8'];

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

  if (unlocked('proportions.height')) next.proportions.height = Number(rng.range(1.22, 2.18).toFixed(2));
  if (unlocked('proportions.headScale')) next.proportions.headScale = Number(rng.range(0.88, 1.56).toFixed(2));
  if (unlocked('proportions.shoulderWidth')) next.proportions.shoulderWidth = Number(rng.range(0.84, 1.46).toFixed(2));
  if (unlocked('proportions.chestDepth')) next.proportions.chestDepth = Number(rng.range(0.85, 1.32).toFixed(2));
  if (unlocked('proportions.waistWidth')) next.proportions.waistWidth = Number(rng.range(0.76, 1.18).toFixed(2));
  if (unlocked('proportions.hipWidth')) next.proportions.hipWidth = Number(rng.range(0.84, 1.24).toFixed(2));
  if (unlocked('proportions.armLength')) next.proportions.armLength = Number(rng.range(0.82, 1.22).toFixed(2));
  if (unlocked('proportions.armThickness')) next.proportions.armThickness = Number(rng.range(0.82, 1.38).toFixed(2));
  if (unlocked('proportions.legLength')) next.proportions.legLength = Number(rng.range(0.75, 1.22).toFixed(2));
  if (unlocked('proportions.legThickness')) next.proportions.legThickness = Number(rng.range(0.82, 1.32).toFixed(2));
  if (unlocked('proportions.musculature')) next.proportions.musculature = Number(rng.range(0.1, 0.88).toFixed(2));

  if (unlocked('facial.headFamily')) next.facial.headFamily = rng.pick(HEAD_FAMILIES);
  if (unlocked('facial.eyeCount')) next.facial.eyeCount = rng.pick([1, 2, 2, 2, 3, 4]);
  if (unlocked('facial.eyeScale')) next.facial.eyeScale = Number(rng.range(0.85, 1.4).toFixed(2));
  if (unlocked('facial.jawWidth')) next.facial.jawWidth = Number(rng.range(0.78, 1.28).toFixed(2));
  if (unlocked('facial.snoutLength')) {
    next.facial.snoutLength =
      next.facial.headFamily === 'bovine' ? Number(rng.range(0.75, 1.25).toFixed(2)) : Number(rng.range(0, 0.25).toFixed(2));
  }
  if (unlocked('facial.hairStyle')) next.facial.hairStyle = rng.pick(HAIR_STYLES);

  if (unlocked('style.top')) next.style.top = rng.pick(TOPS);
  if (unlocked('style.bottom')) next.style.bottom = rng.pick(BOTTOMS);
  if (unlocked('style.cape')) next.style.cape = rng.pick(CAPES);
  if (unlocked('style.helmet')) next.style.helmet = rng.pick(HELMETS);
  if (unlocked('style.pauldrons')) next.style.pauldrons = rng.pick(PAULDRONS);
  if (unlocked('style.backpack')) next.style.backpack = rng.pick(BACKPACKS);

  if (unlocked('visual.palette')) {
    const [skin, skinShadow] = rng.pick(SKIN_SWATCHES);
    next.visual.palette.skin = skin;
    next.visual.palette.skinShadow = skinShadow;
    next.visual.palette.primaryCloth = rng.pick(CLOTH_SWATCHES);
    next.visual.palette.secondaryCloth = rng.pick(CLOTH_SWATCHES);
    next.visual.palette.hair = rng.pick(HAIR_SWATCHES);
    next.visual.palette.eye = rng.pick(EYE_SWATCHES);
  }

  return next;
}
