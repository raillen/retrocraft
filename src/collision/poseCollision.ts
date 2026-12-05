import type {
  AnimationClipId,
  BakedAnimationClip,
  CapsuleCollider,
  CompiledSkeleton,
  KeyframeTrackData,
  PoseCollisionReport,
  PoseCollisionWitness,
  ProceduralMeshData,
  Quat,
  ResolvedMorphology,
  SubmeshPart,
  Vec3,
} from '../domain/types';
import { capsuleSdf, clamp } from '../geometry/math';

export interface BoneWorldTransforms {
  worldPos: Vec3[];
  worldQuat: Quat[];
}

export interface PoseCollisionOptions {
  /** Minimum penetration in meters to record as a witness (default 0.004m = 4mm). */
  witnessThresholdMeters?: number;
  /** Penetration depth counted as warning (default 0.012m = 12mm). */
  warningThresholdMeters?: number;
  /** Penetration depth counted as severe conflict (default 0.028m = 28mm). */
  severeThresholdMeters?: number;
  /** Custom clip sampling phases; defaults to rest(0), walk(0.25,0.75), run(0.25,0.75), jump(0.15,0.45). */
  clipPhases?: Partial<Record<AnimationClipId, number[]>>;
}

const DEFAULT_CLIP_PHASES: Array<{ clipId: AnimationClipId; phases: number[] }> = [
  { clipId: 'rest', phases: [0] },
  { clipId: 'idle', phases: [0.25, 0.75] },
  { clipId: 'walk', phases: [0.25, 0.75] },
  { clipId: 'run', phases: [0.25, 0.75] },
  { clipId: 'jump', phases: [0.15, 0.45] },
];

function quatMul(a: Quat, b: Quat): Quat {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3];
  const bx = b[0], by = b[1], bz = b[2], bw = b[3];
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function quatNormalize(q: Quat): Quat {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len < 1e-8) return [0, 0, 0, 1];
  const inv = 1 / len;
  return [q[0] * inv, q[1] * inv, q[2] * inv, q[3] * inv];
}

function quatRotateVec(q: Quat, v: Vec3): Vec3 {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const vx = v[0], vy = v[1], vz = v[2];
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx),
  ];
}

function samplePositionTrack(track: KeyframeTrackData, timeSec: number): Vec3 {
  const times = track.times;
  const vals = track.values;
  const count = times.length;
  if (count === 0) return [0, 0, 0];
  if (count === 1 || timeSec <= times[0]) {
    return [vals[0], vals[1], vals[2]];
  }
  if (timeSec >= times[count - 1]) {
    const o = (count - 1) * 3;
    return [vals[o], vals[o + 1], vals[o + 2]];
  }
  let idx = 0;
  while (idx < count - 2 && times[idx + 1] < timeSec) idx++;
  const t0 = times[idx];
  const t1 = times[idx + 1];
  const alpha = t1 > t0 ? clamp((timeSec - t0) / (t1 - t0), 0, 1) : 0;
  const a = idx * 3;
  const b = (idx + 1) * 3;
  return [
    vals[a] + (vals[b] - vals[a]) * alpha,
    vals[a + 1] + (vals[b + 1] - vals[a + 1]) * alpha,
    vals[a + 2] + (vals[b + 2] - vals[a + 2]) * alpha,
  ];
}

function sampleQuaternionTrack(track: KeyframeTrackData, timeSec: number): Quat {
  const times = track.times;
  const vals = track.values;
  const count = times.length;
  if (count === 0) return [0, 0, 0, 1];
  if (count === 1 || timeSec <= times[0]) {
    return quatNormalize([vals[0], vals[1], vals[2], vals[3]]);
  }
  if (timeSec >= times[count - 1]) {
    const o = (count - 1) * 4;
    return quatNormalize([vals[o], vals[o + 1], vals[o + 2], vals[o + 3]]);
  }
  let idx = 0;
  while (idx < count - 2 && times[idx + 1] < timeSec) idx++;
  const t0 = times[idx];
  const t1 = times[idx + 1];
  const alpha = t1 > t0 ? clamp((timeSec - t0) / (t1 - t0), 0, 1) : 0;
  const a = idx * 4;
  const b = (idx + 1) * 4;
  let bx = vals[b], by = vals[b + 1], bz = vals[b + 2], bw = vals[b + 3];
  const dot = vals[a] * bx + vals[a + 1] * by + vals[a + 2] * bz + vals[a + 3] * bw;
  if (dot < 0) {
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  return quatNormalize([
    vals[a] + (bx - vals[a]) * alpha,
    vals[a + 1] + (by - vals[a + 1]) * alpha,
    vals[a + 2] + (bz - vals[a + 2]) * alpha,
    vals[a + 3] + (bw - vals[a + 3]) * alpha,
  ]);
}

/**
 * Pure headless Forward Kinematics evaluator for CompiledSkeleton + optional BakedAnimationClip.
 */
export function evaluateBoneWorldTransforms(
  skeleton: CompiledSkeleton,
  clip?: BakedAnimationClip,
  timeSec = 0,
): BoneWorldTransforms {
  const boneCount = skeleton.bones.length;
  const posTrackByBone = new Map<number, KeyframeTrackData>();
  const rotTrackByBone = new Map<number, KeyframeTrackData>();

  if (clip) {
    for (const track of clip.tracks) {
      const idx = skeleton.idToIndex[track.boneId];
      if (idx === undefined) continue;
      if (track.type === 'position') posTrackByBone.set(idx, track);
      else rotTrackByBone.set(idx, track);
    }
  }

  const worldPos: Vec3[] = new Array(boneCount);
  const worldQuat: Quat[] = new Array(boneCount);

  for (let i = 0; i < boneCount; i++) {
    const bone = skeleton.bones[i];
    const pTrack = posTrackByBone.get(i);
    const rTrack = rotTrackByBone.get(i);
    const localPos: Vec3 = pTrack ? samplePositionTrack(pTrack, timeSec) : bone.localPosition;
    const localQuat: Quat = rTrack ? sampleQuaternionTrack(rTrack, timeSec) : [0, 0, 0, 1];

    if (bone.parentIndex < 0) {
      worldPos[i] = localPos;
      worldQuat[i] = localQuat;
    } else {
      const pPos = worldPos[bone.parentIndex];
      const pQuat = worldQuat[bone.parentIndex];
      const rotLocal = quatRotateVec(pQuat, localPos);
      worldPos[i] = [pPos[0] + rotLocal[0], pPos[1] + rotLocal[1], pPos[2] + rotLocal[2]];
      worldQuat[i] = quatNormalize(quatMul(pQuat, localQuat));
    }
  }

  return { worldPos, worldQuat };
}

/**
 * Pure CPU Linear Blend Skinning (LBS) for a single mesh vertex at any animated pose.
 */
export function evaluateSkinnedVertex(
  mesh: ProceduralMeshData,
  skeleton: CompiledSkeleton,
  transforms: BoneWorldTransforms,
  vertexIndex: number,
): Vec3 {
  const pBase = vertexIndex * 3;
  const px = mesh.positions[pBase];
  const py = mesh.positions[pBase + 1];
  const pz = mesh.positions[pBase + 2];

  const sBase = vertexIndex * 4;
  let ox = 0;
  let oy = 0;
  let oz = 0;
  let totalW = 0;

  for (let k = 0; k < 4; k++) {
    const w = mesh.skinWeights[sBase + k];
    if (w <= 1e-6) continue;
    const bi = mesh.skinIndices[sBase + k];
    const bone = skeleton.bones[bi];
    if (!bone) continue;
    const rel: Vec3 = [px - bone.head[0], py - bone.head[1], pz - bone.head[2]];
    const rotated = quatRotateVec(transforms.worldQuat[bi], rel);
    const wp = transforms.worldPos[bi];
    ox += (wp[0] + rotated[0]) * w;
    oy += (wp[1] + rotated[1]) * w;
    oz += (wp[2] + rotated[2]) * w;
    totalW += w;
  }

  if (totalW <= 1e-6) return [px, py, pz];
  return [ox, oy, oz];
}

export function resolveCapsuleBoneIndex(cap: CapsuleCollider, skeleton: CompiledSkeleton): number {
  const id = cap.id;
  const lookup = (boneId: string): number | undefined => skeleton.idToIndex[boneId];
  if (id === 'cap_pelvis') return lookup('torso_main/pelvis') ?? 0;
  if (id === 'cap_hind_pelvis') return lookup('torso_main/hind_pelvis') ?? lookup('torso_main/pelvis') ?? 0;
  if (id === 'cap_chest') return lookup('torso_main/chest') ?? lookup('torso_main/spine') ?? 0;
  if (id.startsWith('cap_serpent_seg_')) {
    const idxStr = id.slice('cap_serpent_seg_'.length);
    return lookup(`serpent_body/seg_${idxStr}`) ?? lookup('torso_main/pelvis') ?? 0;
  }
  if (id.endsWith('_upper')) return lookup(`${cap.nodeId}/upper_arm`) ?? 0;
  if (id.endsWith('_fore')) return lookup(`${cap.nodeId}/forearm`) ?? 0;
  if (id.endsWith('_thigh')) return lookup(`${cap.nodeId}/thigh`) ?? 0;
  if (id.endsWith('_shin')) return lookup(`${cap.nodeId}/shin`) ?? 0;
  const headIdx = lookup(`${cap.nodeId}/head`);
  if (headIdx !== undefined) return headIdx;
  const fallback = skeleton.bones.find((b) => b.nodeId === cap.nodeId);
  return fallback ? fallback.index : 0;
}

function transformCapsuleToPose(
  cap: CapsuleCollider,
  boneIndex: number,
  skeleton: CompiledSkeleton,
  transforms: BoneWorldTransforms,
): CapsuleCollider {
  const bone = skeleton.bones[boneIndex];
  if (!bone) return cap;
  const wp = transforms.worldPos[boneIndex];
  const wq = transforms.worldQuat[boneIndex];
  const ra = quatRotateVec(wq, [
    cap.a[0] - bone.head[0],
    cap.a[1] - bone.head[1],
    cap.a[2] - bone.head[2],
  ]);
  const rb = quatRotateVec(wq, [
    cap.b[0] - bone.head[0],
    cap.b[1] - bone.head[1],
    cap.b[2] - bone.head[2],
  ]);
  return {
    id: cap.id,
    nodeId: cap.nodeId,
    radius: cap.radius,
    a: [wp[0] + ra[0], wp[1] + ra[1], wp[2] + ra[2]],
    b: [wp[0] + rb[0], wp[1] + rb[1], wp[2] + rb[2]],
  };
}

interface BoundCapsule {
  base: CapsuleCollider;
  boneIndex: number;
  kind: 'pelvis' | 'chest' | 'arm' | 'leg' | 'head' | 'other';
  side: 'left' | 'right' | 'center';
}

function classifyCapsule(cap: CapsuleCollider, skeleton: CompiledSkeleton): BoundCapsule {
  const boneIndex = resolveCapsuleBoneIndex(cap, skeleton);
  const bone = skeleton.bones[boneIndex];
  let kind: BoundCapsule['kind'] = 'other';
  if (cap.id === 'cap_pelvis') kind = 'pelvis';
  else if (cap.id === 'cap_chest') kind = 'chest';
  else if (cap.id.endsWith('_upper') || cap.id.endsWith('_fore')) kind = 'arm';
  else if (cap.id.endsWith('_thigh') || cap.id.endsWith('_shin')) kind = 'leg';
  else if (bone?.role === 'head') kind = 'head';
  return {
    base: cap,
    boneIndex,
    kind,
    side: bone?.side ?? 'center',
  };
}

function isArmBone(skeleton: CompiledSkeleton, boneIdx: number): boolean {
  const role = skeleton.bones[boneIdx]?.role;
  return role === 'upper_arm' || role === 'forearm' || role === 'hand';
}

function hasArmInfluence(
  mesh: ProceduralMeshData,
  skeleton: CompiledSkeleton,
  vertexIndex: number,
): boolean {
  const base = vertexIndex * 4;
  for (let k = 0; k < 4; k++) {
    if (mesh.skinWeights[base + k] > 0.08 && isArmBone(skeleton, mesh.skinIndices[base + k])) {
      return true;
    }
  }
  return false;
}

function getPrimaryLegSide(
  mesh: ProceduralMeshData,
  skeleton: CompiledSkeleton,
  vertexIndex: number,
): 'left' | 'right' | 'center' {
  const base = vertexIndex * 4;
  let bestW = 0;
  let bestSide: 'left' | 'right' | 'center' = 'center';
  for (let k = 0; k < 4; k++) {
    const w = mesh.skinWeights[base + k];
    if (w <= bestW) continue;
    const bone = skeleton.bones[mesh.skinIndices[base + k]];
    if (bone && (bone.role === 'thigh' || bone.role === 'shin' || bone.role === 'foot')) {
      bestW = w;
      bestSide = bone.side;
    }
  }
  return bestSide;
}

function isSkirtOrDrapePart(part: SubmeshPart): boolean {
  return (
    part.id.includes('skirt') ||
    part.id.includes('kilt') ||
    part.id.includes('loincloth') ||
    part.id.includes('tunic') ||
    part.id.includes('chainmail') ||
    part.id.includes('dress') ||
    part.id.includes('robe') ||
    part.id.includes('trench_coat')
  );
}

/**
 * Headless Rest & Posed Garment-vs-Body Collision Validator (Spec R1).
 * Evaluates LBS-deformed garment vertices against posed anatomical capsules across
 * rest, walk, run, and jump frames to catch real dynamic clipping without requiring WebGL.
 */
export function evaluatePoseCollisions(
  mesh: ProceduralMeshData,
  morph: ResolvedMorphology,
  skeleton: CompiledSkeleton,
  clips?: Partial<Record<AnimationClipId, BakedAnimationClip>>,
  options: PoseCollisionOptions = {},
): PoseCollisionReport {
  const witnessThreshold = options.witnessThresholdMeters ?? 0.004;
  const warningThreshold = options.warningThresholdMeters ?? 0.012;
  const severeThreshold = options.severeThresholdMeters ?? 0.028;

  const boundCapsules = morph.capsules.map((c) => classifyCapsule(c, skeleton));
  const targetParts = mesh.parts.filter(
    (p) =>
      p.id.startsWith('garment_top_') ||
      p.id.startsWith('garment_bottom_') ||
      p.id.startsWith('garment_cape_'),
  );

  const schedule: Array<{ clipId: AnimationClipId; clip?: BakedAnimationClip; phase01: number }> = [];
  for (const entry of DEFAULT_CLIP_PHASES) {
    const customPhases = options.clipPhases?.[entry.clipId];
    const phases = customPhases ?? entry.phases;
    if (entry.clipId === 'rest') {
      for (const phase01 of phases) {
        schedule.push({ clipId: 'rest', clip: clips?.rest, phase01 });
      }
    } else if (clips && clips[entry.clipId]) {
      for (const phase01 of phases) {
        schedule.push({ clipId: entry.clipId, clip: clips[entry.clipId], phase01 });
      }
    }
  }

  const evaluatedClipSet = new Set<AnimationClipId>();
  let maxPenetrationMeters = 0;
  let severeConflictCount = 0;
  let warningConflictCount = 0;
  const bestByPair = new Map<string, PoseCollisionWitness>();

  const pelvisY = morph.metrics.pelvisY;
  const torsoTopY = morph.metrics.torsoTopY;
  const scaleH = morph.capabilities.totalHeight / 1.75;

  for (const sample of schedule) {
    evaluatedClipSet.add(sample.clipId);
    const timeSec = sample.clip ? sample.clip.duration * sample.phase01 : 0;
    const transforms = evaluateBoneWorldTransforms(skeleton, sample.clip, timeSec);
    const posedCaps = boundCapsules.map((bc) => ({
      meta: bc,
      cap: transformCapsuleToPose(bc.base, bc.boneIndex, skeleton, transforms),
    }));

    for (const part of targetParts) {
      const isTop = part.id.startsWith('garment_top_');
      const isBottom = part.id.startsWith('garment_bottom_');
      const isCape = part.id.startsWith('garment_cape_');
      const isDrape = isSkirtOrDrapePart(part);

      const vEnd = part.vertexStart + part.vertexCount;
      for (let v = part.vertexStart; v < vEnd; v++) {
        const bindY = mesh.positions[v * 3 + 1];

        // Skip intentional folded-inward collar/neckline/clasp attachment seams
        if (isTop && bindY > torsoTopY - 0.025 * scaleH) continue;
        if (isCape && bindY > torsoTopY - 0.055 * scaleH) continue;

        const armWeighted = isTop && hasArmInfluence(mesh, skeleton, v);
        const legSide = isBottom && !isDrape ? getPrimaryLegSide(mesh, skeleton, v) : 'center';
        const posedPos = evaluateSkinnedVertex(mesh, skeleton, transforms, v);

        for (const pc of posedCaps) {
          const kind = pc.meta.kind;
          if (kind === 'head' || kind === 'other') continue;

          if (isTop) {
            if (armWeighted) {
              // Sleeves are tested against limbs only, skipping shoulder-deltoid insertion into chest
              if (kind !== 'arm') continue;
              // Skip proximal shoulder yoke tucked inside chest/deltoid for zero-gap join
              if (bindY > torsoTopY - 0.14 * scaleH) continue;
            } else if (isDrape && bindY < pelvisY - 0.045 * scaleH) {
              // Lower drape of dresses / robes / trench coats tested against thighs & shins
              if (kind !== 'leg') continue;
            } else {
              // Torso shell tested against chest & pelvis capsules (above groin)
              if (kind !== 'chest' && kind !== 'pelvis') continue;
              if (kind === 'pelvis' && bindY < pelvisY - 0.03 * scaleH) continue;
            }
          } else if (isBottom) {
            if (isDrape) {
              // Skirts / kilts / loincloths tested below hip against thighs & shins
              if (kind !== 'leg') continue;
              if (bindY > pelvisY - 0.045 * scaleH) continue;
            } else {
              // Pants / shorts / greaves tested against same-side leg capsules below groin
              if (kind !== 'leg') continue;
              if (bindY > pelvisY - 0.06 * scaleH) continue;
              if (legSide !== 'center' && pc.meta.side !== legSide) continue;
            }
          } else if (isCape) {
            if (kind !== 'chest' && kind !== 'pelvis' && kind !== 'leg') continue;
          }

          // Use slightly conservative collider radius (0.94x) to avoid false positives from coarse PS1 chord flats
          const effCap: CapsuleCollider = {
            ...pc.cap,
            radius: pc.cap.radius * 0.94,
          };
          const sdf = capsuleSdf(posedPos, effCap);
          if (sdf.dist >= -witnessThreshold) continue;

          const pen = -sdf.dist;
          if (pen > maxPenetrationMeters) maxPenetrationMeters = pen;

          const pairKey = `${sample.clipId}|${part.id}|${pc.meta.base.id}`;
          const prev = bestByPair.get(pairKey);
          if (!prev || pen > prev.penetrationMeters) {
            bestByPair.set(pairKey, {
              clipId: sample.clipId,
              phase01: sample.phase01,
              partId: part.id,
              colliderId: pc.meta.base.id,
              penetrationMeters: Number(pen.toFixed(4)),
              vertexIndex: v,
            });
          }
        }
      }
    }
  }

  const allWitnesses = Array.from(bestByPair.values()).sort(
    (a, b) => b.penetrationMeters - a.penetrationMeters,
  );
  for (const w of allWitnesses) {
    if (w.penetrationMeters >= severeThreshold) severeConflictCount++;
    else if (w.penetrationMeters >= warningThreshold) warningConflictCount++;
  }

  return {
    evaluatedClips: Array.from(evaluatedClipSet),
    sampledFrames: schedule.length,
    maxPenetrationMeters: Number(maxPenetrationMeters.toFixed(4)),
    severeConflictCount,
    warningConflictCount,
    passed: severeConflictCount === 0,
    witnesses: allWitnesses.slice(0, 6),
  };
}
