import { MODELING_TIERS, RENDER_PROFILES } from './profiles';
import type { CharacterDefinition, HeadFamily } from './types';

export const MAX_RECIPE_BYTES = 2 * 1024 * 1024; // 2 MiB hard limit (Spec R12)
export const MAX_ANATOMY_NODES = 128;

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
 * Validates and sanitizes an untrusted CharacterDefinition payload (Spec R12).
 * Rejects oversized inputs, prototype pollution, non-finite numbers, invalid enums,
 * >128 anatomy nodes, duplicate node IDs, orphan parent sockets, and cycles.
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

  if (!isPlainObject(raw.facial)) {
    throw new Error('Seção "facial" ausente ou inválida na receita.');
  }
  if (
    typeof raw.facial.headFamily !== 'string' ||
    !VALID_HEAD_FAMILIES.has(raw.facial.headFamily as HeadFamily)
  ) {
    throw new Error(`Família de cabeça inválida: "${String(raw.facial.headFamily)}".`);
  }

  if (!isPlainObject(raw.style)) {
    throw new Error('Seção "style" ausente ou inválida na receita.');
  }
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
  if (cloned.facial.headFamily === 'bovine') {
    cloned.style.faceMask = 'none';
    cloned.facial.hairStyle = 'none';
    cloned.facial.bangsStyle = 'none';
  }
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
