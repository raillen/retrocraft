import type {
  AnimationClipId,
  BakedAnimationClip,
  CompiledBone,
  CompiledSkeleton,
  KeyframeTrackData,
  LocomotionCapabilities,
  Quat,
  Vec3,
} from '../domain/types';
import { clamp, quatFromEulerXYZ } from '../geometry/math';

export interface PoseSample {
  boneRotations: Record<string, Quat>;
  pelvisOffset: Vec3;
}

/**
 * Capability-driven procedural animation synthesizer (docs/09-rig-animation.md).
 * Adapts cadence, stride, head bob, and limb counter-phase automatically to height,
 * mass, digitigrade stance, extra arm chains (e.g. 4-arm monk), tail, and auxiliary cape rig.
 */
export function evaluateProceduralPose(
  clipId: AnimationClipId,
  phase01: number,
  skeleton: CompiledSkeleton,
  caps: LocomotionCapabilities,
): PoseSample {
  const boneRotations: Record<string, Quat> = {};
  let pelvisOffset: Vec3 = [0, 0, 0];

  if (clipId === 'rest') {
    for (const b of skeleton.bones) {
      boneRotations[b.id] = [0, 0, 0, 1];
    }
    return { boneRotations, pelvisOffset };
  }

  const theta = phase01 * Math.PI * 2;
  const massDamp = clamp(1.18 - (caps.massIndex - 1) * 0.24, 0.65, 1.25);
  const headDamp = clamp(1.1 - caps.headMassRatio * 0.7, 0.65, 1.1);
  const legFactor = clamp(caps.legLength / 0.85, 0.55, 1.3);

  // Map arm nodes by pair index so extra arms counter-phase naturally!
  const armIndexByNode = new Map<string, number>();
  let leftIdx = 0;
  let rightIdx = 0;
  for (const nodeId of caps.armNodeIds) {
    const isLeft = nodeId.endsWith('_l') || nodeId.includes('left');
    if (isLeft) {
      armIndexByNode.set(nodeId, leftIdx++);
    } else {
      armIndexByNode.set(nodeId, rightIdx++);
    }
  }

  // Pelvis vertical bounce & lateral sway
  if (clipId === 'idle') {
    const breath = Math.sin(theta);
    pelvisOffset = [0, breath * 0.012 * legFactor, 0];
  } else if (clipId === 'walk') {
    const bounce = Math.abs(Math.sin(theta)) * 0.036 * legFactor * massDamp;
    const sway = Math.sin(theta) * 0.018 * massDamp;
    pelvisOffset = [sway, bounce - 0.014 * legFactor, 0];
  } else if (clipId === 'run') {
    const bounce = Math.abs(Math.sin(theta)) * 0.072 * legFactor * massDamp;
    const sway = Math.sin(theta) * 0.024 * massDamp;
    pelvisOffset = [sway, bounce - 0.032 * legFactor, 0];
  } else if (clipId === 'jump') {
    // Anticipation (0..0.22) -> Launch & Apex (0.22..0.72) -> Landing recovery (0.72..1.0)
    let y = 0;
    if (phase01 < 0.22) {
      const k = Math.sin((phase01 / 0.22) * Math.PI);
      y = -0.095 * legFactor * k;
    } else if (phase01 < 0.74) {
      const k = (phase01 - 0.22) / 0.52;
      y = Math.sin(k * Math.PI) * 0.36 * massDamp * Math.sqrt(legFactor);
    } else {
      const k = (phase01 - 0.74) / 0.26;
      y = -0.075 * legFactor * Math.sin(k * Math.PI);
    }
    pelvisOffset = [0, y, 0];
  }

  for (const bone of skeleton.bones) {
    boneRotations[bone.id] = computeBoneQuaternion(
      bone,
      clipId,
      phase01,
      theta,
      massDamp,
      headDamp,
      caps,
      armIndexByNode,
    );
  }

  return { boneRotations, pelvisOffset };
}

function computeBoneQuaternion(
  bone: CompiledBone,
  clipId: AnimationClipId,
  phase01: number,
  theta: number,
  massDamp: number,
  headDamp: number,
  caps: LocomotionCapabilities,
  armIndexByNode: Map<string, number>,
): Quat {
  const sideSign = bone.side === 'left' ? 1 : bone.side === 'right' ? -1 : 0;

  if (clipId === 'idle') {
    const breath = Math.sin(theta);
    const slowLook = Math.sin(theta * 0.5);
    switch (bone.role) {
      case 'spine':
        return quatFromEulerXYZ(breath * 0.025, 0, 0);
      case 'chest':
        return quatFromEulerXYZ(breath * 0.035, slowLook * 0.04, 0);
      case 'head':
        return quatFromEulerXYZ(-breath * 0.025 * headDamp, slowLook * 0.08 * headDamp, 0);
      case 'upper_arm': {
        const pairIdx = armIndexByNode.get(bone.nodeId) ?? 0;
        const offset = pairIdx * 0.55;
        return quatFromEulerXYZ(
          Math.sin(theta + offset) * 0.05,
          0,
          sideSign * (0.04 + breath * 0.025),
        );
      }
      case 'forearm':
        return quatFromEulerXYZ(-0.14 - breath * 0.04, 0, 0);
      case 'tail_base':
        return quatFromEulerXYZ(0.06, Math.sin(theta) * 0.22, 0);
      case 'tail_tip':
        return quatFromEulerXYZ(0.05, Math.sin(theta - 0.8) * 0.3, 0);
      case 'cape_top':
        return quatFromEulerXYZ(0.07 + breath * 0.03, 0, Math.sin(theta) * 0.02);
      case 'cape_hem':
        return quatFromEulerXYZ(0.08 + Math.sin(theta - 0.6) * 0.05, 0, 0);
      case 'skirt_front':
        return quatFromEulerXYZ(-0.02 - breath * 0.015, 0, 0);
      case 'skirt_back':
        return quatFromEulerXYZ(0.02 + breath * 0.015, 0, 0);
      case 'skirt_left':
        return quatFromEulerXYZ(0, 0, 0.015 + breath * 0.01);
      case 'skirt_right':
        return quatFromEulerXYZ(0, 0, -0.015 - breath * 0.01);
      case 'wing_l':
        return quatFromEulerXYZ(0.03 * breath, 0.08 + breath * 0.09, 0.05 + breath * 0.06);
      case 'wing_r':
        return quatFromEulerXYZ(0.03 * breath, -(0.08 + breath * 0.09), -(0.05 + breath * 0.06));
      default:
        return [0, 0, 0, 1];
    }
  }

  if (clipId === 'walk' || clipId === 'run') {
    const isRun = clipId === 'run';
    const stride = (isRun ? 0.82 : 0.46) * massDamp;
    const armSwing = (isRun ? 0.92 : 0.42) * massDamp;
    const leanFwd = isRun ? 0.16 : 0.05;
    const kneeBend = isRun ? 1.15 : 0.68;

    // Left and right legs opposite in phase
    const legPhase = bone.side === 'left' ? theta : theta + Math.PI;
    const legSwing = Math.sin(legPhase);
    const kneeLift = Math.max(0, -Math.cos(legPhase));

    switch (bone.role) {
      case 'pelvis':
        return quatFromEulerXYZ(leanFwd * 0.35, Math.sin(theta) * (isRun ? 0.12 : 0.07), Math.cos(theta) * 0.035);
      case 'spine':
        return quatFromEulerXYZ(leanFwd * 0.5, -Math.sin(theta) * (isRun ? 0.14 : 0.08), 0);
      case 'chest':
        return quatFromEulerXYZ(leanFwd * 0.3, -Math.sin(theta) * (isRun ? 0.16 : 0.09), 0);
      case 'head':
        return quatFromEulerXYZ(-leanFwd * 0.65 * headDamp, Math.sin(theta) * 0.08 * headDamp, 0);
      case 'thigh':
        return quatFromEulerXYZ(-legSwing * stride - (caps.digitigrade ? 0.12 : 0), 0, 0);
      case 'shin':
        return quatFromEulerXYZ(kneeLift * kneeBend + (isRun ? 0.18 : 0.06), 0, 0);
      case 'foot':
        return quatFromEulerXYZ(-kneeLift * 0.32 + legSwing * 0.16, 0, 0);
      case 'upper_arm': {
        // Arms counter-swing against legs; extra lower arm pair adds harmonic phase shift
        const pairIdx = armIndexByNode.get(bone.nodeId) ?? 0;
        const phaseShift = pairIdx % 2 === 0 ? 0 : Math.PI * 0.65;
        const armPhase = (bone.side === 'left' ? theta + Math.PI : theta) + phaseShift;
        const amp = pairIdx === 0 ? armSwing : armSwing * 0.72;
        return quatFromEulerXYZ(-Math.sin(armPhase) * amp, 0, sideSign * (isRun ? 0.14 : 0.06));
      }
      case 'forearm': {
        const pairIdx = armIndexByNode.get(bone.nodeId) ?? 0;
        const phaseShift = pairIdx % 2 === 0 ? 0 : Math.PI * 0.65;
        const armPhase = (bone.side === 'left' ? theta + Math.PI : theta) + phaseShift;
        const bend = isRun ? -0.95 - Math.max(0, Math.sin(armPhase)) * 0.35 : -0.32 - Math.max(0, Math.sin(armPhase)) * 0.25;
        return quatFromEulerXYZ(bend, 0, 0);
      }
      case 'tail_base':
        return quatFromEulerXYZ(isRun ? 0.25 : 0.12, Math.sin(theta) * (isRun ? 0.42 : 0.28), 0);
      case 'tail_tip':
        return quatFromEulerXYZ(0.1, Math.sin(theta - 0.9) * (isRun ? 0.55 : 0.36), 0);
      case 'cape_top':
        return quatFromEulerXYZ((isRun ? 0.48 : 0.2) + Math.sin(theta * 2) * 0.08, 0, 0);
      case 'cape_hem':
        return quatFromEulerXYZ((isRun ? 0.36 : 0.16) + Math.sin(theta * 2 - 0.7) * 0.12, 0, 0);
      case 'skirt_front': {
        // Swing front panel forward (-X) ahead of whichever thigh is striding forward
        const maxFwd = Math.abs(Math.sin(theta));
        const lift = maxFwd * stride * (isRun ? 0.98 : 0.85) + (isRun ? 0.18 : 0.06);
        return quatFromEulerXYZ(-lift, 0, 0);
      }
      case 'skirt_back': {
        // Swing back panel backward (+X) behind trailing leg & bent shin
        const maxBack = Math.abs(Math.sin(theta));
        const lift = maxBack * stride * (isRun ? 0.92 : 0.8) + (isRun ? 0.24 : 0.08);
        return quatFromEulerXYZ(lift, 0, 0);
      }
      case 'skirt_left': {
        const leftSwing = Math.sin(theta);
        const flareOut = Math.abs(leftSwing) * (isRun ? 0.24 : 0.12) + (isRun ? 0.08 : 0.03);
        return quatFromEulerXYZ(-leftSwing * stride * 0.42, 0, flareOut);
      }
      case 'skirt_right': {
        const rightSwing = Math.sin(theta + Math.PI);
        const flareOut = Math.abs(rightSwing) * (isRun ? 0.24 : 0.12) + (isRun ? 0.08 : 0.03);
        return quatFromEulerXYZ(-rightSwing * stride * 0.42, 0, -flareOut);
      }
      case 'wing_l': {
        const beat = Math.sin(theta * 2);
        const foldY = (isRun ? 0.3 : 0.12) + beat * (isRun ? 0.16 : 0.07);
        const liftZ = (isRun ? 0.14 : 0.06) + Math.cos(theta * 2) * (isRun ? 0.12 : 0.05);
        return quatFromEulerXYZ(isRun ? 0.08 : 0.03, foldY, liftZ);
      }
      case 'wing_r': {
        const beat = Math.sin(theta * 2);
        const foldY = (isRun ? 0.3 : 0.12) + beat * (isRun ? 0.16 : 0.07);
        const liftZ = (isRun ? 0.14 : 0.06) + Math.cos(theta * 2) * (isRun ? 0.12 : 0.05);
        return quatFromEulerXYZ(isRun ? 0.08 : 0.03, -foldY, -liftZ);
      }
      default:
        return [0, 0, 0, 1];
    }
  }

  // Jump cycle: crouch -> airborne tuck -> landing absorb
  const crouch =
    phase01 < 0.22
      ? Math.sin((phase01 / 0.22) * Math.PI)
      : phase01 > 0.74
        ? Math.sin(((phase01 - 0.74) / 0.26) * Math.PI) * 0.8
        : 0;
  const air =
    phase01 >= 0.22 && phase01 <= 0.74
      ? Math.sin(((phase01 - 0.22) / 0.52) * Math.PI)
      : 0;

  switch (bone.role) {
    case 'pelvis':
      return quatFromEulerXYZ(crouch * 0.24 - air * 0.08, 0, 0);
    case 'spine':
      return quatFromEulerXYZ(crouch * 0.22 - air * 0.1, 0, 0);
    case 'head':
      return quatFromEulerXYZ(-crouch * 0.24 + air * 0.08, 0, 0);
    case 'thigh':
      return quatFromEulerXYZ(-crouch * 0.65 - air * 0.48, 0, sideSign * air * 0.08);
    case 'shin':
      return quatFromEulerXYZ(crouch * 1.15 + air * 0.78, 0, 0);
    case 'foot':
      return quatFromEulerXYZ(-crouch * 0.45 + air * 0.25, 0, 0);
    case 'upper_arm': {
      const pairIdx = armIndexByNode.get(bone.nodeId) ?? 0;
      const lift = pairIdx === 0 ? 1.15 : 0.78;
      return quatFromEulerXYZ(crouch * 0.55 - air * lift, 0, sideSign * (0.12 + air * 0.45));
    }
    case 'forearm':
      return quatFromEulerXYZ(-0.45 - air * 0.4, 0, 0);
    case 'cape_top':
      return quatFromEulerXYZ(0.15 + air * 0.62, 0, 0);
    case 'cape_hem':
      return quatFromEulerXYZ(0.1 + air * 0.45, 0, 0);
    case 'tail_base':
      return quatFromEulerXYZ(-air * 0.35 + crouch * 0.2, 0, 0);
    case 'skirt_front':
      return quatFromEulerXYZ(-(crouch * 0.76 + air * 0.62), 0, 0);
    case 'skirt_back':
      return quatFromEulerXYZ(crouch * 0.48 + air * 0.56, 0, 0);
    case 'skirt_left':
      return quatFromEulerXYZ(-(crouch * 0.25 + air * 0.2), 0, crouch * 0.18 + air * 0.26);
    case 'skirt_right':
      return quatFromEulerXYZ(-(crouch * 0.25 + air * 0.2), 0, -(crouch * 0.18 + air * 0.26));
    case 'wing_l': {
      // Anticipation raise -> strong airborne downstroke flap -> landing spread
      const flapZ = crouch * 0.42 - air * 0.34;
      const sweepY = -crouch * 0.18 + air * 0.32;
      return quatFromEulerXYZ(air * 0.12, sweepY, flapZ);
    }
    case 'wing_r': {
      const flapZ = crouch * 0.42 - air * 0.34;
      const sweepY = -crouch * 0.18 + air * 0.32;
      return quatFromEulerXYZ(air * 0.12, -sweepY, -flapZ);
    }
    default:
      return [0, 0, 0, 1];
  }
}

export function getClipDuration(clipId: AnimationClipId, caps: LocomotionCapabilities): number {
  const tempoScale = clamp(Math.sqrt(caps.legLength / 0.82) * Math.sqrt(caps.massIndex), 0.72, 1.45);
  switch (clipId) {
    case 'rest':
      return 1.0;
    case 'idle':
      return Number((2.4 * tempoScale).toFixed(2));
    case 'walk':
      return Number((1.05 * tempoScale).toFixed(2));
    case 'run':
      return Number((0.68 * tempoScale).toFixed(2));
    case 'jump':
      return Number((1.05 * tempoScale).toFixed(2));
  }
}

/**
 * Bakes all 5 animation clips into clean keyframe tracks for both live playback
 * and game-ready GLB export (ADR-07).
 */
export function bakeAllAnimationClips(
  skeleton: CompiledSkeleton,
  caps: LocomotionCapabilities,
): Record<AnimationClipId, BakedAnimationClip> {
  const clips: AnimationClipId[] = ['rest', 'idle', 'walk', 'run', 'jump'];
  const labels: Record<AnimationClipId, string> = {
    rest: 'Repouso (Bind)',
    idle: 'Parado (Idle)',
    walk: 'Caminhada (Walk)',
    run: 'Corrida (Run)',
    jump: 'Salto (Jump)',
  };

  const out = {} as Record<AnimationClipId, BakedAnimationClip>;

  for (const clipId of clips) {
    const duration = getClipDuration(clipId, caps);
    const fps = clipId === 'rest' ? 2 : 24;
    const frameCount = clipId === 'rest' ? 2 : Math.max(12, Math.round(duration * fps));
    const times = new Float32Array(frameCount + 1);

    const rotBuffers = new Map<string, Float32Array>();
    for (const bone of skeleton.bones) {
      rotBuffers.set(bone.id, new Float32Array((frameCount + 1) * 4));
    }
    const pelvisBone = skeleton.bones.find((b) => b.role === 'pelvis');
    const pelvisPosBuf = pelvisBone ? new Float32Array((frameCount + 1) * 3) : null;

    for (let f = 0; f <= frameCount; f++) {
      const phase01 = f === frameCount ? 0 : f / frameCount;
      times[f] = (f / frameCount) * duration;
      const pose = evaluateProceduralPose(clipId, phase01, skeleton, caps);

      for (const bone of skeleton.bones) {
        const q = pose.boneRotations[bone.id] ?? [0, 0, 0, 1];
        const buf = rotBuffers.get(bone.id)!;
        buf[f * 4] = q[0];
        buf[f * 4 + 1] = q[1];
        buf[f * 4 + 2] = q[2];
        buf[f * 4 + 3] = q[3];
      }

      if (pelvisBone && pelvisPosBuf) {
        pelvisPosBuf[f * 3] = pelvisBone.localPosition[0] + pose.pelvisOffset[0];
        pelvisPosBuf[f * 3 + 1] = pelvisBone.localPosition[1] + pose.pelvisOffset[1];
        pelvisPosBuf[f * 3 + 2] = pelvisBone.localPosition[2] + pose.pelvisOffset[2];
      }
    }

    const tracks: KeyframeTrackData[] = [];
    for (const bone of skeleton.bones) {
      tracks.push({
        boneId: bone.id,
        type: 'quaternion',
        times,
        values: rotBuffers.get(bone.id)!,
      });
    }
    if (pelvisBone && pelvisPosBuf) {
      tracks.push({
        boneId: pelvisBone.id,
        type: 'position',
        times,
        values: pelvisPosBuf,
      });
    }

    out[clipId] = {
      id: clipId,
      name: labels[clipId],
      duration,
      fps,
      loop: true,
      tracks,
    };
  }

  return out;
}
