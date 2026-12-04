import { CHARACTER_PRESETS } from './presets';
import { MODELING_TIERS, RENDER_PROFILES } from './profiles';
import type { CharacterDefinition, HeadFamily, ValidationIssue } from './types';

export const MAX_RECIPE_BYTES = 2 * 1024 * 1024; // 2 MiB hard limit (Spec R12)
export const MAX_ANATOMY_NODES = 128;

/**
 * Result of a detailed recipe validation (P0-2).
 *
 * `warnings` are non-fatal findings: numeric values outside the documented
 * ranges in src/domain/types.ts, unknown enum values, unknown keys, and
 * conflicts such as hair on a bovine head. Warning findings keep the
 * supplied value as-is — the validator never silently rewrites a recipe
 * (the old bovine forcing is gone). Per the CraftSuite shared rules, new
 * validator checks are born as warnings, not errors, so existing recipes
 * keep loading. Hard errors (corrupt structure, unknown profile/tier,
 * unknown preset) still throw.
 */
export interface RecipeValidationResult {
  definition: CharacterDefinition;
  warnings: ValidationIssue[];
}

// --- Enum vocabularies (must match the union types in src/domain/types.ts) ---
// Same pattern as VALID_EYEWEAR_STYLES / VALID_FACE_MASK_STYLES in headgearRules.ts.

const VALID_NODE_FAMILIES: readonly string[] = ['torso', 'head', 'arm', 'leg', 'horn', 'tail', 'ear'];
const VALID_NODE_SIDES: readonly string[] = ['center', 'left', 'right'];
const VALID_FOOT_TYPES: readonly string[] = [
  'human',
  'cloven_hoof',
  'horse_hoof',
  'avian',
  'webbed',
  'beast_paw',
];
const VALID_EYE_SHAPES: readonly string[] = [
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
const VALID_PUPIL_STYLES: readonly string[] = [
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
];
const VALID_EYE_HIGHLIGHTS: readonly string[] = ['dual', 'anime_sparkle', 'soft', 'ring', 'none'];
const VALID_BLINK_RATES: readonly string[] = ['calm', 'natural', 'alert'];
const VALID_BROW_STYLES: readonly string[] = [
  'natural',
  'arched',
  'thick',
  'thin',
  'stern',
  'bushy',
  'scarred',
  'none',
];
const VALID_NOSE_STYLES: readonly string[] = [
  'straight',
  'button',
  'aquiline',
  'broad',
  'snub',
  'long',
  'flat',
  'snout',
];
const VALID_MOUTH_STYLES: readonly string[] = [
  'neutral',
  'smile',
  'smirk',
  'serious',
  'frown',
  'grin',
  'fangs',
  'stitched',
  'none',
];
const VALID_EAR_STYLES: readonly string[] = [
  'human',
  'pointed',
  'long_elf',
  'goblin',
  'bovine',
  'feline',
  'fin',
  'mechanical',
  'none',
];
const VALID_HAIR_STYLES: readonly string[] = [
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
const VALID_BANGS_STYLES: readonly string[] = [
  'auto',
  'none',
  'full',
  'side_left',
  'side_right',
  'curtain',
  'wispy',
  'spiky',
];
const VALID_FACIAL_HAIR_STYLES: readonly string[] = [
  'none',
  'stubble',
  'mustache',
  'goatee',
  'short_beard',
  'full_beard',
  'wizard_beard',
  'sideburns',
  'braided_beard',
];
const VALID_SCAR_STYLES: readonly string[] = ['none', 'eye_slash', 'cheek_cross', 'bridge_scar', 'lip_scar'];
const VALID_FACE_PAINT_STYLES: readonly string[] = [
  'none',
  'tribal_brow',
  'war_stripes',
  'rune_cheek',
  'jester_diamond',
  'cyber_circuit',
  'under_eye_goth',
];
const VALID_LEG_STYLES: readonly string[] = ['plantigrade', 'digitigrade'];
const VALID_TOP_GARMENTS: readonly string[] = [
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
];
const VALID_SLEEVE_STYLES: readonly string[] = [
  'auto',
  'sleeveless',
  'short',
  'three_quarter',
  'long',
  'flared',
];
const VALID_BOTTOM_GARMENTS: readonly string[] = [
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
];
const VALID_FOOTWEAR_STYLES: readonly string[] = [
  'none',
  'boots',
  'tall_boots',
  'sneakers',
  'shoes',
  'sandals',
  'armored_boots',
  'hooves',
];
const VALID_GLOVE_STYLES: readonly string[] = ['none', 'fingerless', 'leather_gloves', 'bracers', 'gauntlets'];
const VALID_BELT_STYLES: readonly string[] = ['none', 'leather_belt', 'utility_belt', 'sash', 'armor_tassets'];
const VALID_CAPE_STYLES: readonly string[] = ['none', 'short_cape', 'long_cape', 'shoulder_mantle', 'tattered_cape'];
const VALID_NECKWEAR_STYLES: readonly string[] = ['none', 'scarf', 'necklace', 'choker', 'collar_fur'];
const VALID_HELMET_STYLES: readonly string[] = [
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
];
const VALID_EYEWEAR_STYLES: readonly string[] = [
  'none',
  'glasses_round',
  'glasses_rect',
  'sunglasses',
  'aviator',
  'visor',
  'eyepatch',
  'monocle',
];
const VALID_FACE_MASK_STYLES: readonly string[] = ['none', 'urban_mask', 'bandana_mask', 'tech_mask'];
const VALID_EARRING_STYLES: readonly string[] = ['none', 'studs', 'hoops', 'drops'];
const VALID_PAULDRON_STYLES: readonly string[] = ['none', 'leather', 'plate', 'spiked', 'asymmetric'];
const VALID_BACKPACK_STYLES: readonly string[] = [
  'none',
  'adventurer_pack',
  'quiver',
  'shield_back',
  'sword_back',
  'jetpack',
  'wings_bat',
  'wings_angel',
];
const VALID_CLOTH_PATTERNS: readonly string[] = [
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
const VALID_HAIR_COLOR_MODES: readonly string[] = ['solid', 'ombre', 'split', 'streaks', 'tips'];
const VALID_TOPOLOGY_DETAILS: readonly string[] = ['low', 'medium', 'high'];
const VALID_MATERIAL_SLOTS: readonly string[] = [
  'top',
  'bottom',
  'footwear',
  'gloves',
  'belt',
  'cape',
  'neckwear',
  'helmet',
  'eyewear',
  'faceMask',
  'earrings',
  'pauldrons',
  'backpack',
];
const VALID_PALETTE_KEYS: readonly string[] = [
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
];

// --- Documented numeric ranges (comments in src/domain/types.ts) ---

const PROPORTION_RANGES: Readonly<Record<string, readonly [number, number]>> = {
  height: [1.05, 2.35],
  headScale: [0.7, 2.0],
  neckLength: [0.65, 1.45],
  neckThickness: [0.7, 1.45],
  shoulderWidth: [0.65, 1.65],
  chestDepth: [0.7, 1.55],
  chestBust: [0, 1],
  waistWidth: [0.6, 1.5],
  hipWidth: [0.7, 1.45],
  armLength: [0.65, 1.45],
  armThickness: [0.65, 1.65],
  handScale: [0.75, 1.4],
  legLength: [0.55, 1.35],
  legThickness: [0.65, 1.6],
  footScale: [0.75, 1.4],
  clawLength: [0, 2.0],
  toeSpread: [0.6, 1.5],
  hoofHeight: [0.7, 1.5],
  webbingAmount: [0.3, 1.2],
  musculature: [0, 1],
  chestDefinition: [0, 1],
  abDefinition: [0, 1],
  adiposeVolume: [0, 1],
  abdomenProjection: [0, 1.5],
  postureLean: [-0.25, 0.35],
};

const FACIAL_RANGES: Readonly<Record<string, readonly [number, number]>> = {
  headWidth: [0.75, 1.3],
  headLength: [0.8, 1.25],
  jawWidth: [0.6, 1.45],
  chinLength: [0.65, 1.4],
  cheekboneProminence: [0, 1],
  browRidge: [0, 1],
  snoutLength: [0, 1.4],
  eyeScale: [0.65, 1.6],
  irisSize: [0.7, 1.35],
  eyeSpacing: [0.7, 1.35],
  eyeHeight: [-0.08, 0.08],
  eyeTilt: [-0.4, 0.4],
  eyelidOpenness: [0.25, 1.15],
  eyeshadow: [0, 1],
  eyeBags: [0, 1],
  eyeGlow: [0, 1],
  browThickness: [0.5, 1.6],
  browHeight: [-0.05, 0.06],
  browAngle: [-0.4, 0.4],
  noseWidth: [0.6, 1.5],
  noseLength: [0.65, 1.45],
  noseProjection: [0.5, 1.6],
  mouthWidth: [0.65, 1.45],
  lipThickness: [0.5, 1.6],
  mouthHeight: [-0.05, 0.05],
  earScale: [0.6, 1.5],
  hairLength: [0.6, 1.5],
  hairVolume: [0.7, 1.45],
  blush: [0, 1],
  freckles: [0, 1],
  eyeliner: [0, 1],
  wrinkles: [0, 1],
};

const VISUAL_RANGES: Readonly<Record<string, readonly [number, number]>> = {
  fabricDetail: [0, 1],
  weathering: [0, 1],
  skinDetail: [0, 1],
};

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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

const VALID_ATLAS_RES = new Set([64, 128, 256, 512, 1024]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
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
 * Validates an untrusted CharacterDefinition payload (Spec R12) and reports
 * non-fatal findings as warnings instead of silently rewriting the recipe.
 * Rejects oversized inputs, prototype pollution, non-finite numbers, invalid
 * enums (closed sets), >128 anatomy nodes, duplicate node IDs, orphan parent
 * sockets, and cycles. Unknown preset ids are rejected: getPresetById throws
 * on a miss (P0-1), so a recipe naming a preset that does not exist must fail
 * at import, not later in the UI reset path.
 *
 * Out-of-range numerics, unknown enum values, unknown keys and conflicts are
 * warnings (values kept as-is); see RecipeValidationResult.
 */
export function validateCharacterRecipeDetailed(raw: unknown): RecipeValidationResult {
  const warnings: ValidationIssue[] = [];
  const warn = (id: string, message: string): void => {
    warnings.push({ id, severity: 'warning', category: 'recipe', message });
  };
  const checkRange = (
    section: string,
    obj: Record<string, unknown>,
    key: string,
    [min, max]: readonly [number, number],
  ): void => {
    const value = obj[key];
    if (value === undefined) return;
    if (typeof value !== 'number') {
      warn(`${section}.${key}-type`, `"${section}.${key}" deve ser um número, recebido ${JSON.stringify(value)}; valor mantido.`);
      return;
    }
    if (value < min || value > max) {
      warn(
        `${section}.${key}-range`,
        `"${section}.${key}" = ${value} está fora do intervalo documentado [${min}, ${max}]; valor mantido.`,
      );
    }
  };
  const checkEnum = (
    section: string,
    obj: Record<string, unknown>,
    key: string,
    valid: readonly string[],
  ): void => {
    const value = obj[key];
    if (value === undefined) return;
    if (typeof value !== 'string' || !valid.includes(value)) {
      warn(
        `${section}.${key}-enum`,
        `"${section}.${key}" = ${JSON.stringify(value)} não é um valor válido (${valid.join(', ')}); valor mantido.`,
      );
    }
  };
  const checkBoolean = (section: string, obj: Record<string, unknown>, key: string): void => {
    const value = obj[key];
    if (value !== undefined && typeof value !== 'boolean') {
      warn(`${section}.${key}-type`, `"${section}.${key}" deve ser booleano, recebido ${JSON.stringify(value)}; valor mantido.`);
    }
  };
  const checkUnknownKeys = (section: string, obj: Record<string, unknown>, known: readonly string[]): void => {
    for (const key of Object.keys(obj)) {
      if (!known.includes(key)) {
        warn(`${section}.${key}-unknown`, `Chave desconhecida "${section}.${key}" ignorada pelo gerador; valor mantido na receita.`);
      }
    }
  };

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
  if (!CHARACTER_PRESETS.some((p) => p.id === raw.presetId)) {
    throw new Error(
      `Preset desconhecido: "${String(raw.presetId)}". Presets válidos: ${CHARACTER_PRESETS.map((p) => p.id).join(', ')}.`,
    );
  }

  if (typeof raw.generatorVersion !== 'string') {
    warn('generatorVersion-type', '"generatorVersion" deve ser uma string; valor mantido.');
  }
  checkUnknownKeys('recipe', raw, [
    'schemaVersion',
    'generatorVersion',
    'presetId',
    'name',
    'seed',
    'profileId',
    'nodes',
    'proportions',
    'facial',
    'style',
    'visual',
  ]);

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

    checkEnum('nodes', item, 'family', VALID_NODE_FAMILIES);
    checkEnum('nodes', item, 'side', VALID_NODE_SIDES);
    checkUnknownKeys(`nodes.${id}`, item, [
      'id',
      'family',
      'label',
      'side',
      'parentConnection',
      'mirrorPartnerId',
      'seedNamespace',
      'parameters',
    ]);
    if (item.label !== undefined && typeof item.label !== 'string') {
      warn('nodes.label-type', `Rótulo do nó "${id}" deve ser uma string; valor mantido.`);
    }
    if (item.seedNamespace !== undefined && typeof item.seedNamespace !== 'string') {
      warn('nodes.seedNamespace-type', `seedNamespace do nó "${id}" deve ser uma string; valor mantido.`);
    }
    if (item.parameters !== undefined) {
      if (!isPlainObject(item.parameters)) {
        warn('nodes.parameters-type', `Parâmetros do nó "${id}" devem ser um objeto; valor mantido.`);
      } else {
        for (const [paramKey, paramValue] of Object.entries(item.parameters)) {
          if (typeof paramValue !== 'number') {
            warn(
              `nodes.${id}.parameters.${paramKey}-type`,
              `Parâmetro "${paramKey}" do nó "${id}" deve ser numérico (Record<string, number>); valor mantido.`,
            );
          }
        }
      }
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

  if (!isPlainObject(raw.proportions)) {
    throw new Error('Seção "proportions" ausente ou inválida na receita.');
  }
  const reqProps = [
    'height',
    'headScale',
    'shoulderWidth',
    'chestDepth',
    'waistWidth',
    'hipWidth',
    'armLength',
    'armThickness',
    'legLength',
    'legThickness',
    'musculature',
  ];
  for (const key of reqProps) {
    if (typeof raw.proportions[key] !== 'number' || !Number.isFinite(raw.proportions[key])) {
      throw new Error(`Proporção numérica obrigatória "${key}" ausente ou inválida.`);
    }
  }
  if (
    raw.proportions.bodyPlan !== undefined &&
    !['biped', 'centaur', 'arachnid', 'serpentine'].includes(String(raw.proportions.bodyPlan))
  ) {
    throw new Error(`Plano corporal inválido: "${String(raw.proportions.bodyPlan)}".`);
  }
  checkEnum('proportions', raw.proportions, 'footType', VALID_FOOT_TYPES);
  for (const [key, range] of Object.entries(PROPORTION_RANGES)) {
    checkRange('proportions', raw.proportions, key, range);
  }
  checkUnknownKeys('proportions', raw.proportions, [
    ...Object.keys(PROPORTION_RANGES),
    'footType',
    'bodyPlan',
  ]);

  if (!isPlainObject(raw.facial)) {
    throw new Error('Seção "facial" ausente ou inválida na receita.');
  }
  if (
    typeof raw.facial.headFamily !== 'string' ||
    !VALID_HEAD_FAMILIES.has(raw.facial.headFamily as HeadFamily)
  ) {
    throw new Error(`Família de cabeça inválida: "${String(raw.facial.headFamily)}".`);
  }
  checkEnum('facial', raw.facial, 'eyeShape', VALID_EYE_SHAPES);
  checkEnum('facial', raw.facial, 'pupilStyle', VALID_PUPIL_STYLES);
  checkEnum('facial', raw.facial, 'eyeHighlight', VALID_EYE_HIGHLIGHTS);
  checkEnum('facial', raw.facial, 'blinkRate', VALID_BLINK_RATES);
  checkEnum('facial', raw.facial, 'browStyle', VALID_BROW_STYLES);
  checkEnum('facial', raw.facial, 'noseStyle', VALID_NOSE_STYLES);
  checkEnum('facial', raw.facial, 'mouthStyle', VALID_MOUTH_STYLES);
  checkEnum('facial', raw.facial, 'earStyle', VALID_EAR_STYLES);
  checkEnum('facial', raw.facial, 'hairStyle', VALID_HAIR_STYLES);
  checkEnum('facial', raw.facial, 'bangsStyle', VALID_BANGS_STYLES);
  checkEnum('facial', raw.facial, 'facialHair', VALID_FACIAL_HAIR_STYLES);
  checkEnum('facial', raw.facial, 'scar', VALID_SCAR_STYLES);
  checkEnum('facial', raw.facial, 'facePaint', VALID_FACE_PAINT_STYLES);
  for (const [key, range] of Object.entries(FACIAL_RANGES)) {
    checkRange('facial', raw.facial, key, range);
  }
  if (raw.facial.eyeCount !== undefined) {
    const eyeCount = raw.facial.eyeCount;
    if (typeof eyeCount !== 'number' || !Number.isInteger(eyeCount) || eyeCount < 0 || eyeCount > 6) {
      warn(
        'facial.eyeCount-range',
        `"facial.eyeCount" = ${JSON.stringify(eyeCount)} deve ser um inteiro entre 0 e 6; valor mantido.`,
      );
    }
  }
  checkBoolean('facial', raw.facial, 'blinkEnabled');
  if (raw.facial.hairColor !== undefined) {
    if (!isPlainObject(raw.facial.hairColor)) {
      warn('facial.hairColor-type', '"facial.hairColor" deve ser um objeto; valor mantido.');
    } else {
      checkEnum('facial.hairColor', raw.facial.hairColor, 'mode', VALID_HAIR_COLOR_MODES);
      checkRange('facial.hairColor', raw.facial.hairColor, 'highlightStrength', [0, 1]);
      for (const colorKey of ['secondary', 'root', 'tip']) {
        const colorValue = raw.facial.hairColor[colorKey];
        if (colorValue !== undefined && !isHexColor(colorValue)) {
          warn(
            `facial.hairColor.${colorKey}-color`,
            `Cor "facial.hairColor.${colorKey}" = ${JSON.stringify(colorValue)} não é hexadecimal #RRGGBB; valor mantido.`,
          );
        }
      }
      checkUnknownKeys('facial.hairColor', raw.facial.hairColor, [
        'mode',
        'secondary',
        'root',
        'tip',
        'highlightStrength',
      ]);
    }
  }
  checkUnknownKeys('facial', raw.facial, [
    'headFamily',
    'headWidth',
    'headLength',
    'jawWidth',
    'chinLength',
    'cheekboneProminence',
    'browRidge',
    'snoutLength',
    'eyeCount',
    'eyeShape',
    'pupilStyle',
    'eyeHighlight',
    'eyeScale',
    'irisSize',
    'eyeSpacing',
    'eyeHeight',
    'eyeTilt',
    'eyelidOpenness',
    'eyeshadow',
    'eyeBags',
    'eyeGlow',
    'blinkEnabled',
    'blinkRate',
    'browStyle',
    'browThickness',
    'browHeight',
    'browAngle',
    'noseStyle',
    'noseWidth',
    'noseLength',
    'noseProjection',
    'mouthStyle',
    'mouthWidth',
    'lipThickness',
    'mouthHeight',
    'earStyle',
    'earScale',
    'hairStyle',
    'bangsStyle',
    'hairLength',
    'hairVolume',
    'hairColor',
    'facialHair',
    'scar',
    'facePaint',
    'blush',
    'freckles',
    'eyeliner',
    'wrinkles',
  ]);

  if (!isPlainObject(raw.style)) {
    throw new Error('Seção "style" ausente ou inválida na receita.');
  }
  checkEnum('style', raw.style, 'legStyle', VALID_LEG_STYLES);
  checkEnum('style', raw.style, 'top', VALID_TOP_GARMENTS);
  checkEnum('style', raw.style, 'sleeveStyle', VALID_SLEEVE_STYLES);
  checkEnum('style', raw.style, 'bottom', VALID_BOTTOM_GARMENTS);
  checkEnum('style', raw.style, 'footwear', VALID_FOOTWEAR_STYLES);
  checkEnum('style', raw.style, 'gloves', VALID_GLOVE_STYLES);
  checkEnum('style', raw.style, 'belt', VALID_BELT_STYLES);
  checkEnum('style', raw.style, 'cape', VALID_CAPE_STYLES);
  checkEnum('style', raw.style, 'neckwear', VALID_NECKWEAR_STYLES);
  checkEnum('style', raw.style, 'helmet', VALID_HELMET_STYLES);
  checkEnum('style', raw.style, 'eyewear', VALID_EYEWEAR_STYLES);
  checkEnum('style', raw.style, 'faceMask', VALID_FACE_MASK_STYLES);
  checkEnum('style', raw.style, 'earrings', VALID_EARRING_STYLES);
  checkEnum('style', raw.style, 'pauldrons', VALID_PAULDRON_STYLES);
  checkEnum('style', raw.style, 'backpack', VALID_BACKPACK_STYLES);
  checkBoolean('style', raw.style, 'topTucked');
  checkBoolean('style', raw.style, 'topPocket');
  checkUnknownKeys('style', raw.style, [
    'legStyle',
    'top',
    'sleeveStyle',
    'topTucked',
    'topPocket',
    'bottom',
    'footwear',
    'gloves',
    'belt',
    'cape',
    'neckwear',
    'helmet',
    'eyewear',
    'faceMask',
    'earrings',
    'pauldrons',
    'backpack',
  ]);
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
  checkEnum('visual', raw.visual, 'topologyDetail', VALID_TOPOLOGY_DETAILS);
  checkEnum('visual', raw.visual, 'clothPattern', VALID_CLOTH_PATTERNS);
  for (const [key, range] of Object.entries(VISUAL_RANGES)) {
    checkRange('visual', raw.visual, key, range);
  }
  for (const paletteKey of VALID_PALETTE_KEYS) {
    const paletteValue = raw.visual.palette[paletteKey];
    if (paletteValue === undefined) {
      warn('visual.palette-missing', `Cor "visual.palette.${paletteKey}" ausente na receita; valor mantido (ausente).`);
    } else if (!isHexColor(paletteValue)) {
      warn(
        `visual.palette.${paletteKey}-color`,
        `Cor "visual.palette.${paletteKey}" = ${JSON.stringify(paletteValue)} não é hexadecimal #RRGGBB; valor mantido.`,
      );
    }
  }
  checkUnknownKeys('visual.palette', raw.visual.palette, VALID_PALETTE_KEYS);
  if (raw.visual.materials !== undefined) {
    if (!isPlainObject(raw.visual.materials)) {
      warn('visual.materials-type', '"visual.materials" deve ser um objeto; valor mantido.');
    } else {
      for (const [slot, slotConfig] of Object.entries(raw.visual.materials)) {
        if (!VALID_MATERIAL_SLOTS.includes(slot)) {
          warn('visual.materials-slot', `Slot de material desconhecido "visual.materials.${slot}"; valor mantido.`);
          continue;
        }
        if (!isPlainObject(slotConfig)) {
          warn(`visual.materials.${slot}-type`, `Material do slot "${slot}" deve ser um objeto; valor mantido.`);
          continue;
        }
        if (slotConfig.color === undefined) {
          warn(`visual.materials.${slot}.color-missing`, `Material do slot "${slot}" sem "color" obrigatória; valor mantido.`);
        }
        for (const colorKey of ['color', 'secondaryColor', 'trimColor']) {
          const colorValue = slotConfig[colorKey];
          if (colorValue !== undefined && !isHexColor(colorValue)) {
            warn(
              `visual.materials.${slot}.${colorKey}-color`,
              `Cor "visual.materials.${slot}.${colorKey}" = ${JSON.stringify(colorValue)} não é hexadecimal #RRGGBB; valor mantido.`,
            );
          }
        }
        checkEnum(`visual.materials.${slot}`, slotConfig, 'pattern', VALID_CLOTH_PATTERNS);
        checkRange(`visual.materials.${slot}`, slotConfig, 'patternScale', [0.5, 2.0]);
        checkRange(`visual.materials.${slot}`, slotConfig, 'metallic', [0, 1]);
        checkRange(`visual.materials.${slot}`, slotConfig, 'roughness', [0, 1]);
        checkUnknownKeys(`visual.materials.${slot}`, slotConfig, [
          'color',
          'secondaryColor',
          'trimColor',
          'pattern',
          'patternScale',
          'metallic',
          'roughness',
        ]);
      }
    }
  }
  for (const shaderFlag of [
    'enabled',
    'vertexSnap',
    'affineUv',
    'colorQuantize15Bit',
    'bayerDither',
    'nearestFilter',
    'flatShading',
    'distanceFog',
  ]) {
    checkBoolean('visual.shader', raw.visual.shader, shaderFlag);
  }
  checkUnknownKeys('visual.shader', raw.visual.shader, [
    'enabled',
    'vertexSnap',
    'snapGridX',
    'snapGridY',
    'affineUv',
    'affineStrength',
    'colorQuantize15Bit',
    'bayerDither',
    'nearestFilter',
    'flatShading',
    'distanceFog',
    'fogDensity',
  ]);
  checkUnknownKeys('visual', raw.visual, [
    'modelingTier',
    'atlasResolution',
    'topologyDetail',
    'clothPattern',
    'fabricDetail',
    'weathering',
    'skinDetail',
    'palette',
    'materials',
    'shader',
  ]);

  // Clone cleanly via JSON round-trip with normalized optional fields so no prototype quirks survive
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
  // P0-2: a bovine head no longer has its mask/hair/bangs silently forced to
  // 'none' here. The geometry layer already suppresses mask and hair geometry
  // on bovine heads, and enforceHeadgearConstraints() (headgearRules.ts) is
  // the explicit sanitizer at edit time. The recipe keeps its values and the
  // conflict is reported so the user can fix it deliberately.
  if (cloned.facial.headFamily === 'bovine') {
    if (cloned.style.faceMask !== 'none') {
      warn(
        'facial.bovine-faceMask',
        'Cabeça bovina não usa máscara facial ("style.faceMask" deve ser "none"); valor mantido e geometria suprimida na geração.',
      );
    }
    if (cloned.facial.hairStyle !== undefined && cloned.facial.hairStyle !== 'none') {
      warn(
        'facial.bovine-hairStyle',
        'Cabeça bovina não usa cabelo ("facial.hairStyle" deve ser "none"); valor mantido e geometria suprimida na geração.',
      );
    }
    if (cloned.facial.bangsStyle !== undefined && cloned.facial.bangsStyle !== 'none') {
      warn(
        'facial.bovine-bangsStyle',
        'Cabeça bovina não usa franja ("facial.bangsStyle" deve ser "none"); valor mantido e geometria suprimida na geração.',
      );
    }
  }
  return { definition: cloned, warnings };
}

/**
 * Validates a recipe, returning only the definition (warnings discarded).
 * Prefer validateCharacterRecipeDetailed() when the caller can surface the
 * warnings to the user (e.g. the import dialog).
 */
export function validateCharacterRecipe(raw: unknown): CharacterDefinition {
  return validateCharacterRecipeDetailed(raw).definition;
}

/**
 * Parses raw JSON text enforcing byte limit, prototype-pollution protection, and full schema validation.
 * Returns the definition plus the non-fatal validation warnings (P0-2).
 */
export function parseAndValidateRecipeJsonDetailed(rawText: string): RecipeValidationResult {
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
  return validateCharacterRecipeDetailed(parsed);
}

/**
 * Parses raw JSON text enforcing byte limit, prototype-pollution protection, and full schema validation.
 */
export function parseAndValidateRecipeJson(rawText: string): CharacterDefinition {
  return parseAndValidateRecipeJsonDetailed(rawText).definition;
}
