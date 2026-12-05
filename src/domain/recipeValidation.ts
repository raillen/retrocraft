import { MODELING_TIERS, RENDER_PROFILES } from './profiles';
import type {
  BackpackStyle,
  BangsStyle,
  BeltStyle,
  BlinkRate,
  BodyPlanId,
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
  HairStyle,
  HeadFamily,
  HelmetStyle,
  LegStyle,
  MouthStyle,
  NeckwearStyle,
  NodeFamily,
  NodeSide,
  NoseStyle,
  PauldronStyle,
  PupilStyle,
  ScarStyle,
  SleeveStyle,
  TopGarment,
  TopologyDetailLevel,
  WalkPaceId,
} from './types';

export const MAX_RECIPE_BYTES = 2 * 1024 * 1024; // 2 MiB hard limit (Spec R12)
export const MAX_ANATOMY_NODES = 128;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const VALID_NODE_FAMILIES = new Set<NodeFamily>(['torso', 'head', 'arm', 'leg', 'horn', 'tail', 'ear']);
const VALID_NODE_SIDES = new Set<NodeSide>(['center', 'left', 'right']);
const VALID_BODY_PLANS = new Set<BodyPlanId>(['biped', 'centaur', 'arachnid', 'serpentine']);
const VALID_FOOT_TYPES = new Set<FootType>(['human', 'cloven_hoof', 'horse_hoof', 'avian', 'webbed', 'beast_paw']);
const VALID_WALK_PACES = new Set<WalkPaceId>(['brisk', 'normal', 'slow', 'tired']);
const VALID_FACE_EXPRESSIONS = new Set<FaceExpressionId>([
  'auto',
  'neutral',
  'happy',
  'angry',
  'surprised',
  'sad',
  'wink',
  'shock',
  'determined',
]);

const VALID_HEAD_FAMILIES = new Set<HeadFamily>([
  'human',
  'elf',
  'orc',
  'bovine',
  'feline',
  'reptilian',
  'skeletal',
  'mechanical',
]);

const VALID_EYE_SHAPES = new Set<EyeShape>([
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
]);

const VALID_PUPIL_STYLES = new Set<PupilStyle>([
  'round',
  'slit',
  'ring',
  'cross',
  'star',
  'heart',
  'diamond',
  'goat',
  'void',
  'cyber',
]);

const VALID_EYE_HIGHLIGHTS = new Set<EyeHighlightStyle>(['dual', 'anime_sparkle', 'soft', 'ring', 'none']);
const VALID_BLINK_RATES = new Set<BlinkRate>(['calm', 'natural', 'alert']);
const VALID_BROW_STYLES = new Set<BrowStyle>([
  'natural',
  'arched',
  'thick',
  'thin',
  'stern',
  'bushy',
  'scarred',
  'none',
]);
const VALID_NOSE_STYLES = new Set<NoseStyle>([
  'straight',
  'button',
  'aquiline',
  'broad',
  'snub',
  'long',
  'flat',
  'snout',
]);
const VALID_MOUTH_STYLES = new Set<MouthStyle>([
  'neutral',
  'smile',
  'smirk',
  'serious',
  'frown',
  'grin',
  'fangs',
  'stitched',
  'none',
]);
const VALID_EAR_STYLES = new Set<EarStyle>([
  'human',
  'pointed',
  'long_elf',
  'goblin',
  'bovine',
  'feline',
  'fin',
  'mechanical',
  'none',
]);
const VALID_HAIR_STYLES = new Set<HairStyle>([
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
]);
const VALID_BANGS_STYLES = new Set<BangsStyle>([
  'auto',
  'none',
  'full',
  'side_left',
  'side_right',
  'curtain',
  'wispy',
  'spiky',
]);
const VALID_FACIAL_HAIR_STYLES = new Set<FacialHairStyle>([
  'none',
  'stubble',
  'mustache',
  'goatee',
  'short_beard',
  'full_beard',
  'wizard_beard',
  'sideburns',
  'braided_beard',
]);
const VALID_SCAR_STYLES = new Set<ScarStyle>(['none', 'eye_slash', 'cheek_cross', 'bridge_scar', 'lip_scar']);
const VALID_FACE_PAINT_STYLES = new Set<FacePaintStyle>([
  'none',
  'tribal_brow',
  'war_stripes',
  'rune_cheek',
  'jester_diamond',
  'cyber_circuit',
  'under_eye_goth',
]);

const VALID_LEG_STYLES = new Set<LegStyle>(['plantigrade', 'digitigrade']);
const VALID_TOP_GARMENTS = new Set<TopGarment>([
  'none',
  'tshirt',
  'tunic',
  'shirt_collar',
  'vest',
  'jacket',
  'hoodie',
  'sweater',
  'tank_top',
  'trench_coat',
  'armor_cuirass',
  'chainmail',
  'robe',
  'crop_top',
  'dress_casual',
  'dress_long',
]);
const VALID_SLEEVE_STYLES = new Set<SleeveStyle>(['auto', 'sleeveless', 'short', 'three_quarter', 'long', 'flared']);
const VALID_BOTTOM_GARMENTS = new Set<BottomGarment>([
  'none',
  'pants',
  'cargo_pants',
  'baggy_pants',
  'shorts',
  'skirt_short',
  'skirt_long',
  'kilt',
  'armor_greaves',
  'loincloth',
]);
const VALID_FOOTWEAR_STYLES = new Set<FootwearStyle>([
  'none',
  'boots',
  'tall_boots',
  'sneakers',
  'shoes',
  'sandals',
  'armored_boots',
  'hooves',
]);
const VALID_GLOVE_STYLES = new Set<GloveStyle>(['none', 'fingerless', 'leather_gloves', 'bracers', 'gauntlets']);
const VALID_BELT_STYLES = new Set<BeltStyle>(['none', 'leather_belt', 'utility_belt', 'sash', 'armor_tassets']);
const VALID_CAPE_STYLES = new Set<CapeStyle>(['none', 'short_cape', 'long_cape', 'shoulder_mantle', 'tattered_cape']);
const VALID_NECKWEAR_STYLES = new Set<NeckwearStyle>(['none', 'scarf', 'necklace', 'choker', 'collar_fur']);
const VALID_HELMET_STYLES = new Set<HelmetStyle>([
  'none',
  'knight_helm',
  'helmet_sci_fi',
  'open_helm',
  'hood',
  'wizard_hat',
  'beanie',
  'beret',
  'tophat',
  'bandana',
  'headband',
  'cap',
  'crown',
]);
const VALID_EYEWEAR_STYLES = new Set<EyewearStyle>([
  'none',
  'glasses_round',
  'glasses_rect',
  'sunglasses',
  'aviator',
  'visor',
  'eyepatch',
  'monocle',
]);
const VALID_FACE_MASK_STYLES = new Set<FaceMaskStyle>(['none', 'urban_mask', 'bandana_mask', 'tech_mask']);
const VALID_EARRING_STYLES = new Set<EarringStyle>(['none', 'studs', 'hoops', 'drops']);
const VALID_PAULDRON_STYLES = new Set<PauldronStyle>(['none', 'leather', 'plate', 'spiked', 'asymmetric']);
const VALID_BACKPACK_STYLES = new Set<BackpackStyle>([
  'none',
  'adventurer_pack',
  'quiver',
  'shield_back',
  'sword_back',
  'jetpack',
  'wings_bat',
  'wings_angel',
]);

const VALID_TOPOLOGY_DETAILS = new Set<TopologyDetailLevel>(['low', 'medium', 'high']);
const VALID_CLOTH_PATTERNS = new Set<ClothPattern>([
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
]);

const VALID_ATLAS_RES = new Set([64, 128, 256, 512, 1024]);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

const PROPORTION_RANGES: Record<string, [number, number]> = {
  height: [0.5, 4.0],
  headScale: [0.3, 3.0],
  neckLength: [0.2, 3.0],
  neckThickness: [0.2, 3.0],
  shoulderWidth: [0.2, 3.0],
  chestDepth: [0.2, 3.0],
  chestBust: [0, 1.5],
  waistWidth: [0.2, 3.0],
  hipWidth: [0.2, 3.0],
  armLength: [0.2, 3.0],
  armThickness: [0.2, 3.0],
  handScale: [0.2, 3.0],
  legLength: [0.2, 3.0],
  legThickness: [0.2, 3.0],
  footScale: [0.2, 3.0],
  musculature: [0, 1.5],
  postureLean: [-1.0, 1.0],
};

const OPTIONAL_PROPORTION_RANGES: Record<string, [number, number]> = {
  headsTall: [2.0, 9.5],
  clawLength: [0, 3.0],
  toeSpread: [0.2, 2.5],
  hoofHeight: [0.3, 2.5],
  webbingAmount: [0, 2.0],
  chestDefinition: [0, 1.5],
  abDefinition: [0, 1.5],
  adiposeVolume: [0, 1.5],
  abdomenProjection: [0, 2.5],
};

const REQUIRED_PALETTE_KEYS = [
  'skin',
  'skinShadow',
  'primaryCloth',
  'secondaryCloth',
  'clothTrim',
  'hair',
  'eyebrow',
  'eye',
  'eyeSecondary',
  'sclera',
  'lip',
  'makeup',
  'metal',
  'accent',
] as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function assertEnum<T extends string>(value: unknown, valid: Set<T>, fieldLabel: string): void {
  if (typeof value !== 'string' || !valid.has(value as T)) {
    throw new Error(`Valor inválido para "${fieldLabel}": "${String(value)}".`);
  }
}

function assertNumberInRange(value: unknown, min: number, max: number, fieldLabel: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`Valor fora do intervalo permitido para "${fieldLabel}" ([${min}, ${max}]): ${String(value)}.`);
  }
}

/**
 * Recursively rejects prototype-pollution keys and non-finite numeric values (NaN / Infinity).
 */
function assertSafeJsonValue(value: unknown, depth = 0): void {
  if (depth > 32) {
    throw new Error('Receita JSON excede a profundidade máxima permitida.');
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Receita JSON contém valores numéricos inválidos (NaN ou Infinito).');
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertSafeJsonValue(value[i], depth + 1);
    }
    return;
  }
  if (isPlainObject(value)) {
    for (const key of Object.keys(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error(`Chave insegura "${key}" rejeitada na receita JSON.`);
      }
      assertSafeJsonValue(value[key], depth + 1);
    }
  }
}

/**
 * Validates and sanitizes an untrusted CharacterDefinition payload (Spec R12).
 * Rejects oversized inputs, prototype pollution, non-finite numbers, invalid enums,
 * out-of-range numeric proportions, >128 anatomy nodes, duplicate node IDs,
 * orphan parent sockets, and cycles — without silently mutating explicit recipe fields.
 */
export function validateCharacterRecipe(raw: unknown): CharacterDefinition {
  assertSafeJsonValue(raw);

  if (!isPlainObject(raw)) {
    throw new Error('Receita JSON deve ser um objeto válido.');
  }

  if (raw.schemaVersion !== '1.0.0') {
    throw new Error('Versão de esquema incompatível: esperado RetroCraft v1.0.0.');
  }

  if (typeof raw.seed !== 'string' || raw.seed.trim().length === 0 || raw.seed.length > 64) {
    throw new Error('Semente determinística inválida ou ausente na receita.');
  }

  if (typeof raw.name !== 'string' || raw.name.trim().length === 0 || raw.name.length > 120) {
    throw new Error('Nome do personagem inválido na receita.');
  }

  if (typeof raw.presetId !== 'string' || raw.presetId.trim().length === 0 || raw.presetId.length > 80) {
    throw new Error('Identificador de preset inválido na receita.');
  }

  if (
    typeof raw.profileId !== 'string' ||
    !Object.prototype.hasOwnProperty.call(RENDER_PROFILES, raw.profileId)
  ) {
    throw new Error(`Perfil de renderização inválido: "${String(raw.profileId)}".`);
  }

  if (!Array.isArray(raw.nodes) || raw.nodes.length === 0) {
    throw new Error('A receita precisa conter ao menos um nó anatômico.');
  }
  if (raw.nodes.length > MAX_ANATOMY_NODES) {
    throw new Error(`Número de nós anatômicos excede o limite máximo (${MAX_ANATOMY_NODES}).`);
  }

  const nodeIds = new Set<string>();
  const parentMap = new Map<string, string | null>();
  for (const item of raw.nodes) {
    if (!isPlainObject(item)) {
      throw new Error('Nó anatômico malformado na receita.');
    }
    const id = item.id;
    if (typeof id !== 'string' || id.trim().length === 0 || id.length > 64) {
      throw new Error('ID de nó anatômico inválido.');
    }
    if (nodeIds.has(id)) {
      throw new Error(`ID de nó anatômico duplicado: "${id}".`);
    }
    nodeIds.add(id);

    assertEnum(item.family, VALID_NODE_FAMILIES, `nodes.${id}.family`);
    assertEnum(item.side, VALID_NODE_SIDES, `nodes.${id}.side`);

    if (item.parentConnection === null) {
      parentMap.set(id, null);
    } else if (isPlainObject(item.parentConnection)) {
      if (
        typeof item.parentConnection.nodeId !== 'string' ||
        typeof item.parentConnection.socketId !== 'string'
      ) {
        throw new Error(`Conexão parental inválida no nó "${id}".`);
      }
      parentMap.set(id, item.parentConnection.nodeId);
    } else {
      throw new Error(`Conexão parental malformada no nó "${id}".`);
    }
  }

  if (!nodeIds.has('torso_main')) {
    throw new Error('A receita precisa incluir o nó raiz obrigatório "torso_main".');
  }

  // Check orphan parent references and DAG acyclicity
  for (const [id, parentId] of parentMap.entries()) {
    if (parentId !== null && !nodeIds.has(parentId)) {
      throw new Error(`Nó "${id}" referencia um nó pai inexistente ("${parentId}").`);
    }
    const visited = new Set<string>([id]);
    let cursor = parentId;
    while (cursor !== null) {
      if (visited.has(cursor)) {
        throw new Error(`Ciclo detectado no grafo anatômico envolvendo o nó "${cursor}".`);
      }
      visited.add(cursor);
      cursor = parentMap.get(cursor) ?? null;
    }
  }

  // Proportions validation (required & optional numeric ranges + enums)
  if (!isPlainObject(raw.proportions)) {
    throw new Error('Seção "proportions" ausente ou inválida na receita.');
  }
  for (const [key, [min, max]] of Object.entries(PROPORTION_RANGES)) {
    assertNumberInRange(raw.proportions[key], min, max, `proportions.${key}`);
  }
  for (const [key, [min, max]] of Object.entries(OPTIONAL_PROPORTION_RANGES)) {
    if (raw.proportions[key] !== undefined) {
      assertNumberInRange(raw.proportions[key], min, max, `proportions.${key}`);
    }
  }
  if (raw.proportions.bodyPlan !== undefined) {
    assertEnum(raw.proportions.bodyPlan, VALID_BODY_PLANS, 'proportions.bodyPlan');
  }
  if (raw.proportions.footType !== undefined) {
    assertEnum(raw.proportions.footType, VALID_FOOT_TYPES, 'proportions.footType');
  }
  if (raw.proportions.walkPace !== undefined) {
    assertEnum(raw.proportions.walkPace, VALID_WALK_PACES, 'proportions.walkPace');
  }

  // Facial validation
  if (!isPlainObject(raw.facial)) {
    throw new Error('Seção "facial" ausente ou inválida na receita.');
  }
  if (raw.facial.expression !== undefined) {
    assertEnum(raw.facial.expression, VALID_FACE_EXPRESSIONS, 'facial.expression');
  }
  assertEnum(raw.facial.headFamily, VALID_HEAD_FAMILIES, 'facial.headFamily');
  assertEnum(raw.facial.eyeShape, VALID_EYE_SHAPES, 'facial.eyeShape');
  assertEnum(raw.facial.pupilStyle, VALID_PUPIL_STYLES, 'facial.pupilStyle');
  assertEnum(raw.facial.eyeHighlight, VALID_EYE_HIGHLIGHTS, 'facial.eyeHighlight');
  assertEnum(raw.facial.blinkRate, VALID_BLINK_RATES, 'facial.blinkRate');
  assertEnum(raw.facial.browStyle, VALID_BROW_STYLES, 'facial.browStyle');
  assertEnum(raw.facial.noseStyle, VALID_NOSE_STYLES, 'facial.noseStyle');
  assertEnum(raw.facial.mouthStyle, VALID_MOUTH_STYLES, 'facial.mouthStyle');
  assertEnum(raw.facial.earStyle, VALID_EAR_STYLES, 'facial.earStyle');
  assertEnum(raw.facial.hairStyle, VALID_HAIR_STYLES, 'facial.hairStyle');
  assertEnum(raw.facial.bangsStyle, VALID_BANGS_STYLES, 'facial.bangsStyle');
  assertEnum(raw.facial.facialHair, VALID_FACIAL_HAIR_STYLES, 'facial.facialHair');
  assertEnum(raw.facial.scar, VALID_SCAR_STYLES, 'facial.scar');
  assertEnum(raw.facial.facePaint, VALID_FACE_PAINT_STYLES, 'facial.facePaint');
  if (
    typeof raw.facial.eyeCount !== 'number' ||
    !Number.isInteger(raw.facial.eyeCount) ||
    raw.facial.eyeCount < 0 ||
    raw.facial.eyeCount > 6
  ) {
    throw new Error(`Número de olhos inválido em "facial.eyeCount": ${String(raw.facial.eyeCount)}.`);
  }

  // Style validation
  if (!isPlainObject(raw.style)) {
    throw new Error('Seção "style" ausente ou inválida na receita.');
  }
  assertEnum(raw.style.legStyle, VALID_LEG_STYLES, 'style.legStyle');
  assertEnum(raw.style.top, VALID_TOP_GARMENTS, 'style.top');
  assertEnum(raw.style.sleeveStyle, VALID_SLEEVE_STYLES, 'style.sleeveStyle');
  assertEnum(raw.style.bottom, VALID_BOTTOM_GARMENTS, 'style.bottom');
  assertEnum(raw.style.footwear, VALID_FOOTWEAR_STYLES, 'style.footwear');
  assertEnum(raw.style.gloves, VALID_GLOVE_STYLES, 'style.gloves');
  assertEnum(raw.style.belt, VALID_BELT_STYLES, 'style.belt');
  assertEnum(raw.style.cape, VALID_CAPE_STYLES, 'style.cape');
  assertEnum(raw.style.neckwear, VALID_NECKWEAR_STYLES, 'style.neckwear');
  assertEnum(raw.style.helmet, VALID_HELMET_STYLES, 'style.helmet');
  assertEnum(raw.style.eyewear, VALID_EYEWEAR_STYLES, 'style.eyewear');
  if (raw.style.faceMask !== undefined) {
    assertEnum(raw.style.faceMask, VALID_FACE_MASK_STYLES, 'style.faceMask');
  }
  if (raw.style.earrings !== undefined) {
    assertEnum(raw.style.earrings, VALID_EARRING_STYLES, 'style.earrings');
  }
  assertEnum(raw.style.pauldrons, VALID_PAULDRON_STYLES, 'style.pauldrons');
  assertEnum(raw.style.backpack, VALID_BACKPACK_STYLES, 'style.backpack');

  // Visual validation
  if (!isPlainObject(raw.visual) || !isPlainObject(raw.visual.palette) || !isPlainObject(raw.visual.shader)) {
    throw new Error('Seção "visual" incompleta ou inválida na receita.');
  }
  if (
    typeof raw.visual.modelingTier !== 'string' ||
    !Object.prototype.hasOwnProperty.call(MODELING_TIERS, raw.visual.modelingTier)
  ) {
    throw new Error(`Categoria de modelagem inválida: "${String(raw.visual.modelingTier)}".`);
  }
  if (typeof raw.visual.atlasResolution !== 'number' || !VALID_ATLAS_RES.has(raw.visual.atlasResolution)) {
    throw new Error(`Resolução de atlas inválida: "${String(raw.visual.atlasResolution)}".`);
  }
  assertEnum(raw.visual.topologyDetail, VALID_TOPOLOGY_DETAILS, 'visual.topologyDetail');
  assertEnum(raw.visual.clothPattern, VALID_CLOTH_PATTERNS, 'visual.clothPattern');
  assertNumberInRange(raw.visual.fabricDetail, 0, 1, 'visual.fabricDetail');
  assertNumberInRange(raw.visual.weathering, 0, 1, 'visual.weathering');
  assertNumberInRange(raw.visual.skinDetail, 0, 1, 'visual.skinDetail');

  for (const key of REQUIRED_PALETTE_KEYS) {
    const color = raw.visual.palette[key];
    if (typeof color !== 'string' || !HEX_COLOR_RE.test(color)) {
      throw new Error(`Cor inválida em "visual.palette.${key}": "${String(color)}".`);
    }
  }
  assertNumberInRange(raw.visual.shader.snapGridX, 16, 4096, 'visual.shader.snapGridX');
  assertNumberInRange(raw.visual.shader.snapGridY, 16, 4096, 'visual.shader.snapGridY');
  assertNumberInRange(raw.visual.shader.affineStrength, 0, 2, 'visual.shader.affineStrength');
  assertNumberInRange(raw.visual.shader.fogDensity, 0, 2, 'visual.shader.fogDensity');
  if (
    raw.visual.shader.ditherMode !== undefined &&
    raw.visual.shader.ditherMode !== 'bayer4x4' &&
    raw.visual.shader.ditherMode !== 'ps1_hw4x4'
  ) {
    throw new Error(`Modo de dithering inválido em "visual.shader.ditherMode": "${String(raw.visual.shader.ditherMode)}".`);
  }
  if (raw.visual.shader.mipmaps !== undefined && typeof raw.visual.shader.mipmaps !== 'boolean') {
    throw new Error(`Valor booleano inválido em "visual.shader.mipmaps": "${String(raw.visual.shader.mipmaps)}".`);
  }
  if (raw.visual.shader.affineClamp !== undefined) {
    assertNumberInRange(raw.visual.shader.affineClamp, 0.002, 0.05, 'visual.shader.affineClamp');
  }
  if (raw.visual.shader.fogNear !== undefined) {
    assertNumberInRange(raw.visual.shader.fogNear, 0.5, 12.0, 'visual.shader.fogNear');
  }
  if (raw.visual.shader.fogMaxDensity !== undefined) {
    assertNumberInRange(raw.visual.shader.fogMaxDensity, 0.1, 1.0, 'visual.shader.fogMaxDensity');
  }
  if (raw.visual.shader.celShading !== undefined && typeof raw.visual.shader.celShading !== 'boolean') {
    throw new Error(`Valor booleano inválido em "visual.shader.celShading": "${String(raw.visual.shader.celShading)}".`);
  }
  if (raw.visual.shader.celOutlineWidth !== undefined) {
    assertNumberInRange(raw.visual.shader.celOutlineWidth, 0.0, 0.05, 'visual.shader.celOutlineWidth');
  }

  // Clone cleanly via JSON round-trip and fill only missing optional v1 fields (no silent override of explicit values)
  const cloned = JSON.parse(JSON.stringify(raw)) as CharacterDefinition;
  if (cloned.proportions.adiposeVolume === undefined) cloned.proportions.adiposeVolume = 0.2;
  if (cloned.proportions.abdomenProjection === undefined) cloned.proportions.abdomenProjection = 0.15;
  if (cloned.proportions.chestDefinition === undefined) cloned.proportions.chestDefinition = 0.25;
  if (cloned.proportions.abDefinition === undefined) cloned.proportions.abDefinition = 0.2;
  if (cloned.proportions.footType === undefined) {
    cloned.proportions.footType = cloned.style.footwear === 'hooves' ? 'cloven_hoof' : 'human';
  }
  if (cloned.proportions.clawLength === undefined) cloned.proportions.clawLength = 0.75;
  if (cloned.proportions.toeSpread === undefined) cloned.proportions.toeSpread = 1.0;
  if (cloned.proportions.hoofHeight === undefined) cloned.proportions.hoofHeight = 1.0;
  if (cloned.proportions.webbingAmount === undefined) cloned.proportions.webbingAmount = 0.9;
  if (cloned.style.faceMask === undefined) cloned.style.faceMask = 'none';
  if (cloned.style.earrings === undefined) cloned.style.earrings = 'none';
  return cloned;
}

/**
 * Parses raw JSON text enforcing byte limit, prototype-pollution protection, and full schema validation.
 */
export function parseAndValidateRecipeJson(rawText: string): CharacterDefinition {
  if (typeof rawText !== 'string' || rawText.length === 0) {
    throw new Error('Arquivo JSON vazio.');
  }
  const byteLength =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(rawText).byteLength
      : rawText.length * 2;
  if (byteLength > MAX_RECIPE_BYTES) {
    throw new Error('Arquivo JSON excede o limite de segurança de 2 MiB.');
  }
  if (rawText.trim().length === 0) {
    throw new Error('Arquivo JSON vazio.');
  }
  // Pre-scan for raw "__proto__" property keys before JSON.parse attaches or strips them
  if (/"__proto__"\s*:|"constructor"\s*:|"prototype"\s*:/.test(rawText)) {
    throw new Error('Chave insegura detectada no arquivo JSON (__proto__/constructor/prototype).');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('JSON malformado: erro de sintaxe ao ler a receita.');
  }
  return validateCharacterRecipe(parsed);
}
