import type {
  CharacterDefinition,
  CompiledSkeleton,
  ProceduralMeshData,
  ResolvedMorphology,
} from '../domain/types';
import { buildBodyGeometry } from './body';
import { buildGarmentsAndAccessories } from './garments';
import { buildHeadAndHairGeometry } from './heads';
import { ProceduralMeshBuilder, type MeshBuilderLodConfig } from './loft';

export interface CharacterGeometryLods {
  lod0: ProceduralMeshData;
  lod1: ProceduralMeshData;
  lod2: ProceduralMeshData;
}

const LOD1_CONFIG: MeshBuilderLodConfig = {
  level: 1,
  radialScale: 0.72,
  minRadialSegments: 3,
  decimateInteriorRings: false,
};

const LOD2_CONFIG: MeshBuilderLodConfig = {
  level: 2,
  radialScale: 0.5,
  minRadialSegments: 3,
  decimateInteriorRings: true,
};

function buildMeshWithLodConfig(
  definition: CharacterDefinition,
  morphology: ResolvedMorphology,
  skeleton: CompiledSkeleton,
  lodConfig: MeshBuilderLodConfig | null,
): ProceduralMeshData {
  const builder = new ProceduralMeshBuilder(lodConfig);
  buildBodyGeometry(builder, definition, morphology, skeleton);
  buildHeadAndHairGeometry(builder, definition, morphology, skeleton);
  buildGarmentsAndAccessories(builder, definition, morphology, skeleton);
  return builder.build();
}

/**
 * Generates the deterministic 3-tier geometric LOD chain (LOD0, LOD1, LOD2) per Spec R15 & Dossier §23.2.
 * All three LOD meshes share the exact same CompiledSkeleton (`JOINTS_0`/`WEIGHTS_0` normalized within 1e-5)
 * and the exact same UV atlas regions, with `lod0.triangleCount > lod1.triangleCount > lod2.triangleCount`.
 */
export function buildCharacterGeometryLods(
  definition: CharacterDefinition,
  morphology: ResolvedMorphology,
  skeleton: CompiledSkeleton,
  existingLod0?: ProceduralMeshData,
): CharacterGeometryLods {
  const lod0 = existingLod0 ?? buildMeshWithLodConfig(definition, morphology, skeleton, null);
  const lod1 = buildMeshWithLodConfig(definition, morphology, skeleton, LOD1_CONFIG);
  const lod2 = buildMeshWithLodConfig(definition, morphology, skeleton, LOD2_CONFIG);
  return { lod0, lod1, lod2 };
}
