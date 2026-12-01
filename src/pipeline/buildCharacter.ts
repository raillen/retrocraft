import { bakeAllAnimationClips } from '../animation/locomotion';
import { hashFloat32Array, hashUint32Array } from '../domain/prng';
import { MODELING_TIERS, RENDER_PROFILES } from '../domain/profiles';
import type { BuiltCharacterAsset, CharacterDefinition } from '../domain/types';
import { buildBodyGeometry } from '../geometry/body';
import { buildGarmentsAndAccessories } from '../geometry/garments';
import { buildHeadAndHairGeometry } from '../geometry/heads';
import { ProceduralMeshBuilder } from '../geometry/loft';
import { resolveMorphology } from '../morphology/graph';
import { compileSkeleton } from '../rigging/skeleton';
import { generateProceduralAtlas } from '../textures/atlas';
import { validateBuiltAsset } from '../validation/validator';

/**
 * Deterministic single-pass DAG pipeline (docs/10-architecture.md):
 * CharacterDefinition -> Morphology Graph -> Compiled Skeleton -> Parametric Meshes
 * -> Procedural Atlas + Blink Mask -> Baked Animation Clips -> Automated QA Validation.
 */
export function buildCharacter(definition: CharacterDefinition): BuiltCharacterAsset {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const profile = RENDER_PROFILES[definition.profileId] ?? RENDER_PROFILES['ps1-authentic'];
  const modelingTier =
    MODELING_TIERS[definition.visual.modelingTier] ??
    MODELING_TIERS[profile.defaultModelingTier] ??
    MODELING_TIERS['n64-dreamcast'];

  // 1. Resolve typed anatomy graph, sockets, bones, capsules, and occupancy diagnostics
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
  const morphology = resolveMorphology(effectiveDefinition);

  // 2. Compile dynamic skeleton (topologically ordered, zero hardcoded slots)
  const skeleton = compileSkeleton(morphology.bones);

  // 3. Build parametric geometry (body, head/hair, garments/accessories)
  const builder = new ProceduralMeshBuilder();
  buildBodyGeometry(builder, effectiveDefinition, morphology, skeleton);
  buildHeadAndHairGeometry(builder, effectiveDefinition, morphology, skeleton);
  buildGarmentsAndAccessories(builder, effectiveDefinition, morphology, skeleton);
  const mesh = builder.build();

  // 4. Paint deterministic procedural UV texture atlas + animated blink face map
  const atlas = generateProceduralAtlas(effectiveDefinition);

  // 5. Synthesize and bake capability-driven animation clips
  const clips = bakeAllAnimationClips(skeleton, morphology.capabilities);

  // 6. Run automated QA validation against the selected Modeling Tier budget
  const validation = validateBuiltAsset(mesh, skeleton, morphology, profile, modelingTier);

  const partHashes: Record<string, string> = {};
  for (const part of mesh.parts) {
    partHashes[part.id] = part.positionHash;
  }

  const geometryHash = `${hashFloat32Array(mesh.positions)}-${hashUint32Array(mesh.indices)}`;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    definition,
    profile,
    modelingTier,
    morphology,
    skeleton,
    mesh,
    atlas,
    clips,
    validation,
    buildTimeMs: Math.max(0.1, Number((t1 - t0).toFixed(2))),
    geometryHash,
    partHashes,
  };
}
