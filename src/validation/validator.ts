import { evaluatePoseCollisions } from '../collision/poseCollision';
import { LBS_WEIGHT_SUM_TOLERANCE } from '../rigging/skeleton';
import type {
  AnimationClipId,
  BakedAnimationClip,
  CompiledSkeleton,
  ModelingTierDefinition,
  ProceduralMeshData,
  RenderProfileDefinition,
  ResolvedMorphology,
  ValidationIssue,
  ValidationReport,
} from '../domain/types';

export interface ValidateBuiltAssetOptions {
  /**
   * Justification for exceeding the tier triangle budget, recorded in the
   * report when the mesh is over budget (P0-3, docs/12-quality.md:
   * "respeitar perfil ou justificar excesso"). An over-budget asset without
   * a justification stays a warning — not an error — so existing recipes
   * keep building; the report now says explicitly that no justification was
   * recorded instead of passing silently.
   */
  budgetJustification?: string;
}

/**
 * Automated geometry, rig, skinning, budget, and occupancy validator (docs/12-quality.md).
 */
export function validateBuiltAsset(
  mesh: ProceduralMeshData,
  skeleton: CompiledSkeleton,
  morph: ResolvedMorphology,
  profile: RenderProfileDefinition,
  modelingTier?: ModelingTierDefinition,
  clips?: Partial<Record<AnimationClipId, BakedAnimationClip>>,
  options: ValidateBuiltAssetOptions = {},
): ValidationReport {
  const issues: ValidationIssue[] = [];
  let nonFiniteValues = 0;
  let degenerateTriangles = 0;
  let maxSkinWeightError = 0;
  let maxBoneInfluences = 0;
  let invalidBoneIndexCount = 0;

  // 1. Check buffers for NaN / Infinity
  for (let i = 0; i < mesh.positions.length; i++) {
    if (!Number.isFinite(mesh.positions[i])) nonFiniteValues++;
  }
  for (let i = 0; i < mesh.normals.length; i++) {
    if (!Number.isFinite(mesh.normals[i])) nonFiniteValues++;
  }
  for (let i = 0; i < mesh.uvs.length; i++) {
    if (!Number.isFinite(mesh.uvs[i])) nonFiniteValues++;
  }
  if (nonFiniteValues > 0) {
    issues.push({
      id: 'geom-non-finite',
      severity: 'error',
      category: 'geometry',
      message: `Encontrados ${nonFiniteValues} valores NaN/Infinito nos buffers geométricos.`,
    });
  } else {
    issues.push({
      id: 'geom-finite-ok',
      severity: 'pass',
      category: 'geometry',
      message: 'Buffers geométricos livres de NaN/Infinito.',
    });
  }

  // 2. Check degenerate triangles (zero area or repeated indices)
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i];
    const b = mesh.indices[i + 1];
    const c = mesh.indices[i + 2];
    if (a === b || b === c || a === c) {
      degenerateTriangles++;
      continue;
    }
    const ax = mesh.positions[a * 3], ay = mesh.positions[a * 3 + 1], az = mesh.positions[a * 3 + 2];
    const bx = mesh.positions[b * 3], by = mesh.positions[b * 3 + 1], bz = mesh.positions[b * 3 + 2];
    const cx = mesh.positions[c * 3], cy = mesh.positions[c * 3 + 1], cz = mesh.positions[c * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const area2 = Math.hypot(
      e1y * e2z - e1z * e2y,
      e1z * e2x - e1x * e2z,
      e1x * e2y - e1y * e2x,
    );
    if (area2 < 1e-10) {
      degenerateTriangles++;
    }
  }
  if (degenerateTriangles > 0) {
    issues.push({
      id: 'geom-degenerate',
      severity: 'warning',
      category: 'geometry',
      message: `${degenerateTriangles} triângulos degenerados detectados.`,
    });
  }

  // 3. Check skeleton uniqueness & parent order
  const boneIds = new Set<string>();
  let rigErrors = 0;
  for (const bone of skeleton.bones) {
    if (boneIds.has(bone.id)) rigErrors++;
    boneIds.add(bone.id);
    if (bone.parentIndex >= bone.index) rigErrors++;
  }
  if (rigErrors > 0) {
    issues.push({
      id: 'rig-hierarchy-err',
      severity: 'error',
      category: 'rig',
      message: `Inconsistência na árvore do esqueleto (${rigErrors} falhas de ID/hierarquia).`,
    });
  } else {
    issues.push({
      id: 'rig-hierarchy-ok',
      severity: 'pass',
      category: 'rig',
      message: `Esqueleto acíclico válido com ${skeleton.bones.length} ossos dinâmicos.`,
    });
  }

  // 4. Check LBS skin weights (ADR-04: max 4 influences, sum = 1 ± LBS_WEIGHT_SUM_TOLERANCE)
  const boneCount = skeleton.bones.length;
  for (let v = 0; v < mesh.vertexCount; v++) {
    const base = v * 4;
    let sum = 0;
    let nonZero = 0;
    for (let k = 0; k < 4; k++) {
      const w = mesh.skinWeights[base + k];
      const bi = mesh.skinIndices[base + k];
      if (w > 1e-6) {
        nonZero++;
        if (bi >= boneCount) invalidBoneIndexCount++;
      }
      sum += w;
    }
    const err = Math.abs(sum - 1);
    if (err > maxSkinWeightError) maxSkinWeightError = err;
    if (nonZero > maxBoneInfluences) maxBoneInfluences = nonZero;
  }

  if (maxSkinWeightError > LBS_WEIGHT_SUM_TOLERANCE || invalidBoneIndexCount > 0) {
    issues.push({
      id: 'skin-err',
      severity: 'error',
      category: 'skinning',
      message: `Falha nos pesos LBS (erro máx. ${maxSkinWeightError.toExponential(2)}, índices inválidos: ${invalidBoneIndexCount}).`,
    });
  } else {
    issues.push({
      id: 'skin-ok',
      severity: 'pass',
      category: 'skinning',
      message: `Pesos LBS normalizados (≤${maxBoneInfluences} influências, desvio máx. ${maxSkinWeightError.toExponential(1)}).`,
    });
  }

  // 5. Check triangle budget vs active Modeling Tier (P0-3: an excess must be
  // justified and recorded, per docs/12-quality.md — it no longer passes silently).
  const budgetMax = modelingTier ? modelingTier.triangleBudgetMax : profile.triangleBudgetMax;
  const tierLabel = modelingTier ? modelingTier.shortLabel : profile.shortLabel;
  const tierId = modelingTier ? modelingTier.id : profile.defaultModelingTier;
  if (mesh.triangleCount > budgetMax) {
    if (options.budgetJustification) {
      issues.push({
        id: 'budget-over-justified',
        severity: 'warning',
        category: 'budget',
        message: `Malha com ${mesh.triangleCount} tris excede o teto da categoria ${tierLabel} (${budgetMax} tris). Excesso justificado: ${options.budgetJustification}`,
      });
    } else {
      issues.push({
        id: 'budget-over',
        severity: 'warning',
        category: 'budget',
        message: `Malha com ${mesh.triangleCount} tris excede o teto da categoria ${tierLabel} (${budgetMax} tris). Excesso sem justificativa registrada (docs/12-quality.md: respeitar perfil ou justificar excesso).`,
      });
    }
  } else {
    issues.push({
      id: 'budget-ok',
      severity: 'pass',
      category: 'budget',
      message: `Orçamento respeitado: ${mesh.triangleCount} / ${budgetMax} tris (${tierLabel}).`,
    });
  }

  // 6. Include occupancy diagnostics
  for (const diag of morph.occupancyDiagnostics) {
    issues.push({
      id: diag.id,
      severity: diag.severity,
      category: 'occupancy',
      message: `${diag.message} ${diag.resolution}`,
    });
  }

  // 7. Headless rest & posed garment-vs-body collision check (Spec R1)
  const poseCollision = evaluatePoseCollisions(mesh, morph, skeleton, clips);
  const maxMm = (poseCollision.maxPenetrationMeters * 1000).toFixed(1);
  if (poseCollision.severeConflictCount > 0) {
    issues.push({
      id: 'pose-collision-warn',
      severity: 'warning',
      category: 'collision',
      message: `Colisão em pose (${poseCollision.evaluatedClips.length} clipes): ${poseCollision.severeConflictCount} conflito(s) acima de 28 mm (máx. ${maxMm} mm).`,
    });
  } else if (poseCollision.warningConflictCount > 0) {
    issues.push({
      id: 'pose-collision-info',
      severity: 'info',
      category: 'collision',
      message: `Colisão em pose (${poseCollision.evaluatedClips.length} clipes): folga justa em ${poseCollision.warningConflictCount} zona(s) (máx. ${maxMm} mm).`,
    });
  } else {
    issues.push({
      id: 'pose-collision-ok',
      severity: 'pass',
      category: 'collision',
      message: `Colisão em pose validada (${poseCollision.evaluatedClips.length} clipes, ${poseCollision.sampledFrames} quadros · máx. ${maxMm} mm).`,
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const estimatedMeshBytes =
    mesh.positions.byteLength +
    mesh.normals.byteLength +
    mesh.uvs.byteLength +
    mesh.indices.byteLength +
    mesh.skinIndices.byteLength +
    mesh.skinWeights.byteLength;

  return {
    passed: errorCount === 0,
    errorCount,
    warningCount,
    triangleCount: mesh.triangleCount,
    triangleBudgetMax: budgetMax,
    budgetJustification: options.budgetJustification,
    modelingTierId: tierId,
    modelingTierLabel: tierLabel,
    vertexCount: mesh.vertexCount,
    boneCount: skeleton.bones.length,
    socketCount: morph.sockets.length,
    estimatedMeshBytes,
    maxSkinWeightError,
    maxBoneInfluences,
    degenerateTriangles,
    nonFiniteValues,
    poseCollision,
    issues,
  };
}
