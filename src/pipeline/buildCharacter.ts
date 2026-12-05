import { bakeAllAnimationClips } from '../animation/locomotion';
import { hashFloat32Array, hashUint32Array } from '../domain/prng';
import { MODELING_TIERS, RENDER_PROFILES } from '../domain/profiles';
import type {
  AnimationClipId,
  BakedAnimationClip,
  BuiltCharacterAsset,
  CharacterDefinition,
  CompiledSkeleton,
  ProceduralAtlasData,
  ProceduralMeshData,
  ResolvedMorphology,
  ValidationReport,
} from '../domain/types';
import { buildBodyGeometry } from '../geometry/body';
import { buildGarmentsAndAccessories } from '../geometry/garments';
import { buildHeadAndHairGeometry } from '../geometry/heads';
import { ProceduralMeshBuilder } from '../geometry/loft';
import { buildCharacterGeometryLods, type CharacterGeometryLods } from '../geometry/meshLod';
import { resolveMorphology } from '../morphology/graph';
import { compileSkeleton } from '../rigging/skeleton';
import { generateProceduralAtlas } from '../textures/atlas';
import { validateBuiltAsset } from '../validation/validator';

interface StructuralCacheEntry {
  morphology: ResolvedMorphology;
  skeleton: CompiledSkeleton;
  mesh: ProceduralMeshData;
  geometryLods: CharacterGeometryLods;
  clips: Record<AnimationClipId, BakedAnimationClip>;
  validation: ValidationReport;
  geometryHash: string;
  partHashes: Record<string, string>;
}

const MAX_STRUCTURAL_CACHE = 8;
const MAX_ATLAS_CACHE = 16;

const structuralCache = new Map<string, StructuralCacheEntry>();
const atlasCache = new Map<string, ProceduralAtlasData>();

function lruGet<K, V>(map: Map<K, V>, key: K): V | undefined {
  const val = map.get(key);
  if (val !== undefined) {
    map.delete(key);
    map.set(key, val);
  }
  return val;
}

function lruSet<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
}

/** Clears the incremental pipeline caches (useful for deterministic cold-build benchmarks/tests). */
export function clearBuildCharacterCache(): void {
  structuralCache.clear();
  atlasCache.clear();
}

function computeStructuralKey(def: CharacterDefinition): string {
  const f = def.facial;
  return JSON.stringify({
    seed: def.seed,
    presetId: def.presetId,
    profileId: def.profileId,
    modelingTier: def.visual.modelingTier,
    topologyDetail: def.visual.topologyDetail,
    nodes: def.nodes,
    proportions: def.proportions,
    style: def.style,
    // Geometry-affecting facial parameters only (palette/makeup/eye-art edits reuse structural cache!)
    facialGeom: {
      headFamily: f.headFamily,
      headWidth: f.headWidth,
      headLength: f.headLength,
      jawWidth: f.jawWidth,
      chinLength: f.chinLength,
      cheekboneProminence: f.cheekboneProminence,
      browRidge: f.browRidge,
      snoutLength: f.snoutLength,
      eyeCount: f.eyeCount,
      eyeScale: f.eyeScale,
      eyeSpacing: f.eyeSpacing,
      eyeHeight: f.eyeHeight,
      noseStyle: f.noseStyle,
      noseWidth: f.noseWidth,
      noseLength: f.noseLength,
      noseProjection: f.noseProjection,
      earStyle: f.earStyle,
      earScale: f.earScale,
      hairStyle: f.hairStyle,
      bangsStyle: f.bangsStyle,
      hairLength: f.hairLength,
      hairVolume: f.hairVolume,
      facialHair: f.facialHair,
    },
  });
}

function computeAtlasKey(def: CharacterDefinition): string {
  return JSON.stringify({
    seed: def.seed,
    presetId: def.presetId,
    atlasResolution: def.visual.atlasResolution,
    palette: def.visual.palette,
    materials: def.visual.materials,
    clothPattern: def.visual.clothPattern,
    fabricDetail: def.visual.fabricDetail,
    weathering: def.visual.weathering,
    skinDetail: def.visual.skinDetail,
    style: def.style,
    facial: def.facial,
    bodyAtlas: {
      musculature: def.proportions.musculature,
      chestDefinition: def.proportions.chestDefinition,
      abDefinition: def.proportions.abDefinition,
      adiposeVolume: def.proportions.adiposeVolume,
      footType: def.proportions.footType,
    },
  });
}

/**
 * Deterministic incremental DAG pipeline (docs/10-architecture.md & Spec R9):
 * CharacterDefinition -> Morphology Graph -> Compiled Skeleton -> Parametric Meshes (LOD0/1/2)
 * -> Procedural Atlas + Blink Mask -> Baked Animation Clips -> Automated QA & Pose Collision Validation.
 * Pure palette/pattern/material edits reuse cached structural geometry/skeleton/clips;
 * pure shader edits reuse both structural and atlas caches.
 */
export function buildCharacter(definition: CharacterDefinition): BuiltCharacterAsset {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const profile = RENDER_PROFILES[definition.profileId] ?? RENDER_PROFILES['ps1-authentic'];
  const modelingTier =
    MODELING_TIERS[definition.visual.modelingTier] ??
    MODELING_TIERS[profile.defaultModelingTier] ??
    MODELING_TIERS['n64-dreamcast'];

  const effectiveDefinition: CharacterDefinition =
    definition.visual.topologyDetail === modelingTier.topologyDetail
      ? definition
      : {
          ...definition,
          visual: {
            ...definition.visual,
            topologyDetail: modelingTier.topologyDetail,
          },
        };

  // 1-3 & 5-6. Structural stage (cached independently of palette/material/shader edits)
  const sKey = computeStructuralKey(effectiveDefinition);
  let structural = lruGet(structuralCache, sKey);

  if (!structural) {
    const morphology = resolveMorphology(effectiveDefinition);
    const skeleton = compileSkeleton(morphology.bones);

    const builder = new ProceduralMeshBuilder();
    buildBodyGeometry(builder, effectiveDefinition, morphology, skeleton);
    buildHeadAndHairGeometry(builder, effectiveDefinition, morphology, skeleton);
    buildGarmentsAndAccessories(builder, effectiveDefinition, morphology, skeleton);
    const mesh = builder.build();
    const geometryLods = buildCharacterGeometryLods(
      effectiveDefinition,
      morphology,
      skeleton,
      mesh,
    );

    const clips = bakeAllAnimationClips(skeleton, morphology.capabilities);
    const validation = validateBuiltAsset(
      mesh,
      skeleton,
      morphology,
      profile,
      modelingTier,
      clips,
    );

    const partHashes: Record<string, string> = {};
    for (const part of mesh.parts) {
      partHashes[part.id] = part.positionHash;
    }
    const geometryHash = `${hashFloat32Array(mesh.positions)}-${hashUint32Array(mesh.indices)}`;

    structural = {
      morphology,
      skeleton,
      mesh,
      geometryLods,
      clips,
      validation,
      geometryHash,
      partHashes,
    };
    lruSet(structuralCache, sKey, structural, MAX_STRUCTURAL_CACHE);
  }

  // 4. Procedural UV texture atlas stage (cached independently of shader-only toggles)
  const aKey = computeAtlasKey(effectiveDefinition);
  let atlas = lruGet(atlasCache, aKey);
  if (!atlas) {
    atlas = generateProceduralAtlas(effectiveDefinition);
    lruSet(atlasCache, aKey, atlas, MAX_ATLAS_CACHE);
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    definition: effectiveDefinition,
    profile,
    modelingTier,
    morphology: structural.morphology,
    skeleton: structural.skeleton,
    mesh: structural.mesh,
    geometryLods: structural.geometryLods,
    atlas,
    clips: structural.clips,
    validation: structural.validation,
    buildTimeMs: Math.max(0.1, Number((t1 - t0).toFixed(2))),
    geometryHash: structural.geometryHash,
    partHashes: structural.partHashes,
  };
}
