import type { BoneSpec, CompiledBone, CompiledSkeleton, Vec3 } from '../domain/types';
import { dist3, sub3 } from '../geometry/math';

/**
 * Single LBS skin-weight sum tolerance for the whole project (P0-3, docs/12-quality.md).
 *
 * Three values used to disagree about the same invariant: the docs say 1e-5,
 * the asset validator accepted 1e-4 and this module's comment claimed 1e-6.
 * The documented 1e-5 wins. It is safe by construction: packSkinInfluences()
 * corrects the strongest weight so the float64 sum is exactly 1, and float32
 * storage adds at most ~1e-6 of rounding, leaving an order of magnitude of
 * headroom. (The 1e-6 / 1e-8 cutoffs inside packSkinInfluences are zero
 * cutoffs for negligible influences, not this sum tolerance.)
 */
export const LBS_WEIGHT_SUM_TOLERANCE = 1e-5;

/**
 * Compiles dynamic BoneSpecs (ADR-04: nodeId/jointRole) into an indexed hierarchy.
 * Guarantees topological parent-before-child ordering and zero hardcoded bone slots.
 */
export function compileSkeleton(specs: BoneSpec[]): CompiledSkeleton {
  const specMap = new Map<string, BoneSpec>();
  for (const s of specs) {
    specMap.set(s.id, s);
  }

  const ordered: BoneSpec[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const visit = (spec: BoneSpec) => {
    if (visited.has(spec.id)) return;
    if (visiting.has(spec.id)) {
      throw new Error(`Cycle detected in skeleton at bone '${spec.id}'`);
    }
    visiting.add(spec.id);
    if (spec.parentId && specMap.has(spec.parentId)) {
      visit(specMap.get(spec.parentId)!);
    }
    visiting.delete(spec.id);
    visited.add(spec.id);
    ordered.push(spec);
  };

  for (const s of specs) {
    visit(s);
  }

  const idToIndex: Record<string, number> = {};
  ordered.forEach((b, i) => {
    idToIndex[b.id] = i;
  });

  const bones: CompiledBone[] = ordered.map((b, index) => {
    const parentIndex = b.parentId !== null && b.parentId in idToIndex ? idToIndex[b.parentId] : -1;
    const parentHead: Vec3 = parentIndex >= 0 ? ordered[parentIndex].head : [0, 0, 0];
    const localPosition: Vec3 = parentIndex >= 0 ? sub3(b.head, parentHead) : [...b.head];
    const length = Math.max(dist3(b.head, b.tail), 0.01);
    return {
      ...b,
      index,
      parentIndex,
      localPosition,
      length,
    };
  });

  return { bones, idToIndex };
}

export interface SkinInfluence {
  boneIndex: number;
  weight: number;
}

/**
 * Normalizes up to 4 skin influences per vertex (ADR-04: max 4 influences,
 * sum = 1 ± LBS_WEIGHT_SUM_TOLERANCE).
 * Merges duplicate bone indices automatically.
 */
export function packSkinInfluences(
  influences: SkinInfluence[],
  fallbackBoneIndex = 0,
): { indices: [number, number, number, number]; weights: [number, number, number, number] } {
  const merged = new Map<number, number>();
  for (const inf of influences) {
    if (inf.weight <= 1e-6 || inf.boneIndex < 0) continue;
    merged.set(inf.boneIndex, (merged.get(inf.boneIndex) ?? 0) + inf.weight);
  }

  const sorted = Array.from(merged.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  if (sorted.length === 0) {
    return {
      indices: [fallbackBoneIndex, 0, 0, 0],
      weights: [1, 0, 0, 0],
    };
  }

  let total = 0;
  for (const [, w] of sorted) total += w;
  if (total <= 1e-8) {
    return {
      indices: [fallbackBoneIndex, 0, 0, 0],
      weights: [1, 0, 0, 0],
    };
  }

  const indices: [number, number, number, number] = [0, 0, 0, 0];
  const weights: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < sorted.length; i++) {
    indices[i] = sorted[i][0];
    weights[i] = sorted[i][1] / total;
  }

  // Exact normalization correction on strongest weight so sum === 1 within floating precision
  const sum = weights[0] + weights[1] + weights[2] + weights[3];
  weights[0] += 1 - sum;

  return { indices, weights };
}

/**
 * Helper to compute smooth linear-blend weights along a sequential bone chain
 * (e.g., upper_arm -> forearm -> hand or pelvis -> spine -> chest)
 * strictly scoped to the node's own bone chain so adjacent limbs never bleed weights!
 */
export function chainSkinWeights(
  t: number,
  boneIndices: number[],
  jointStops: number[],
  blendWidth = 0.14,
): SkinInfluence[] {
  if (boneIndices.length === 0) return [{ boneIndex: 0, weight: 1 }];
  if (boneIndices.length === 1) return [{ boneIndex: boneIndices[0], weight: 1 }];

  // Find which segment t belongs to
  let seg = boneIndices.length - 1;
  for (let i = 0; i < jointStops.length; i++) {
    if (t < jointStops[i]) {
      seg = i;
      break;
    }
  }

  // Smooth blend near boundaries
  if (seg < jointStops.length) {
    const boundary = jointStops[seg];
    const dist = boundary - t;
    if (dist < blendWidth && seg + 1 < boneIndices.length) {
      const alpha = 0.5 * (1 - dist / blendWidth);
      return [
        { boneIndex: boneIndices[seg], weight: 1 - alpha },
        { boneIndex: boneIndices[seg + 1], weight: alpha },
      ];
    }
  }

  if (seg > 0) {
    const boundary = jointStops[seg - 1];
    const dist = t - boundary;
    if (dist < blendWidth) {
      const alpha = 0.5 * (1 - dist / blendWidth);
      return [
        { boneIndex: boneIndices[seg], weight: 1 - alpha },
        { boneIndex: boneIndices[seg - 1], weight: alpha },
      ];
    }
  }

  return [{ boneIndex: boneIndices[seg], weight: 1 }];
}
