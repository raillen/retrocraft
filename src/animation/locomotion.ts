import {
  WALK_CYCLE_24FPS,
  type AnimationClipId,
  type BakedAnimationClip,
  type CompiledBone,
  type CompiledSkeleton,
  type KeyframeTrackData,
  type LocomotionCapabilities,
  type Quat,
  type Vec3,
  type WalkPaceId,
} from '../domain/types';
import { clamp, quatFromEulerXYZ } from '../geometry/math';

export interface PoseSample {
  boneRotations: Record<string, Quat>;
  pelvisOffset: Vec3;
}

export interface TwoBoneLegIKSolution {
  thighPitch: number;
  kneeBend: number;
  ankleFlatPitch: number;
  clampedReach: number;
}

/**
 * Analytical 2-bone law-of-cosines limb IK solver in the sagittal (Y-Z) plane (Dossier §05.2, §08.3 R13b, §20.7b).
 * Prevents planted feet from sinking below the ground plane during stance/down phases and keeps the sole/hoof level.
 */
export function solveTwoBoneLegIK(
  thighLen: number,
  shinLen: number,
  targetReach: number,
  baseThighPitch: number,
): TwoBoneLegIKSolution {
  const L1 = Math.max(0.05, thighLen);
  const L2 = Math.max(0.05, shinLen);
  const minR = Math.abs(L1 - L2) + 0.005;
  const maxR = (L1 + L2) * 0.998;
  const r = clamp(targetReach, minR, maxR);

  // Interior knee angle via law of cosines: r^2 = L1^2 + L2^2 - 2*L1*L2*cos(pi - kneeBend)
  const cosInterior = clamp((L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2), -1, 1);
  const kneeBend = clamp(Math.PI - Math.acos(cosInterior), 0, 1.45);

  // Hip lead compensation so the ankle stays on the same sagittal ray while flexing the knee
  const cosAlpha = clamp((L1 * L1 + r * r - L2 * L2) / (2 * L1 * r), -1, 1);
  const hipLead = Math.acos(cosAlpha);
  const thighPitch = baseThighPitch - hipLead;
  const ankleFlatPitch = -(thighPitch + kneeBend);

  return {
    thighPitch,
    kneeBend,
    ankleFlatPitch,
    clampedReach: r,
  };
}

/**
 * Resolves the canonical 24 fps walk cycle timing specification for a given walkPace preset.
 */
export function resolveWalkCycleSpec(pace: WalkPaceId = 'normal') {
  return WALK_CYCLE_24FPS[pace];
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

  const bodyPlan = caps.bodyPlan ?? 'biped';

  // Pelvis vertical bounce & lateral sway adapted per body plan (R13)
  if (clipId === 'idle') {
    const breath = Math.sin(theta);
    const amp = bodyPlan === 'serpentine' ? 0.006 : bodyPlan === 'arachnid' ? 0.008 : 0.012;
    pelvisOffset = [0, breath * amp * legFactor, 0];
  } else if (clipId === 'walk') {
    if (bodyPlan === 'serpentine') {
      // Ground-hugging lateral slither glide (zero bounce off floor)
      const sway = Math.sin(theta) * 0.055 * massDamp;
      pelvisOffset = [sway, 0, 0];
    } else if (bodyPlan === 'arachnid') {
      // Low, hovering predatory scuttle with gentle vertical pulse
      const bounce = Math.abs(Math.sin(theta * 2)) * 0.014 * legFactor * massDamp;
      const sway = Math.sin(theta) * 0.014 * massDamp;
      pelvisOffset = [sway, bounce - 0.004 * legFactor, 0];
    } else if (bodyPlan === 'centaur') {
      // Quadruped trot bounce
      const bounce = Math.abs(Math.cos(theta)) * 0.026 * legFactor * massDamp;
      const sway = Math.sin(theta) * 0.01 * massDamp;
      pelvisOffset = [sway, bounce - 0.008 * legFactor, 0];
    } else {
      const bounce = Math.abs(Math.cos(theta)) * 0.036 * legFactor * massDamp;
      const sway = Math.sin(theta) * 0.018 * massDamp;
      pelvisOffset = [sway, bounce - 0.014 * legFactor, 0];
    }
  } else if (clipId === 'run') {
    if (bodyPlan === 'serpentine') {
      const sway = Math.sin(theta) * 0.095 * massDamp;
      pelvisOffset = [sway, 0, 0];
    } else if (bodyPlan === 'arachnid') {
      const bounce = Math.abs(Math.sin(theta * 2)) * 0.024 * legFactor * massDamp;
      const sway = Math.sin(theta) * 0.022 * massDamp;
      pelvisOffset = [sway, bounce - 0.008 * legFactor, 0];
    } else if (bodyPlan === 'centaur') {
      // Dynamic gallop suspension arc
      const bounce = (Math.sin(theta) * 0.5 + 0.5) * 0.068 * legFactor * massDamp;
      const sway = Math.sin(theta) * 0.012 * massDamp;
      pelvisOffset = [sway, bounce - 0.018 * legFactor, 0];
    } else {
      const bounce = Math.abs(Math.sin(theta)) * 0.072 * legFactor * massDamp;
      const sway = Math.sin(theta) * 0.024 * massDamp;
      pelvisOffset = [sway, bounce - 0.032 * legFactor, 0];
    }
  } else if (clipId === 'jump') {
    // Anticipation (0..0.22) -> Launch & Apex (0.22..0.74) -> Landing recovery (0.74..1.0)
    const jumpScale = bodyPlan === 'arachnid' ? 0.85 : bodyPlan === 'serpentine' ? 0.72 : 1.0;
    let y = 0;
    if (phase01 < 0.22) {
      const k = Math.sin((phase01 / 0.22) * Math.PI);
      y = -0.09 * legFactor * k * jumpScale;
    } else if (phase01 < 0.74) {
      const k = (phase01 - 0.22) / 0.52;
      y = Math.sin(k * Math.PI) * 0.36 * massDamp * Math.sqrt(legFactor) * jumpScale;
    } else {
      const k = (phase01 - 0.74) / 0.26;
      y = -0.07 * legFactor * Math.sin(k * Math.PI) * jumpScale;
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

  // Analytical 2-Bone Ground-Plane Contact IK clamping for biped/centaur stance legs (Dossier §05.2, §08.3 R13b)
  if ((clipId === 'walk' || clipId === 'run' || clipId === 'idle') && (bodyPlan === 'biped' || bodyPlan === 'centaur')) {
    const isRun = clipId === 'run';
    const stride = (isRun ? 0.82 : 0.46) * massDamp;
    for (const nodeId of caps.legNodeIds) {
      if (nodeId.startsWith('leg_s')) continue;
      const thigh = skeleton.bones.find((b) => b.nodeId === nodeId && b.role === 'thigh');
      const shin = skeleton.bones.find((b) => b.nodeId === nodeId && b.role === 'shin');
      const foot = skeleton.bones.find((b) => b.nodeId === nodeId && b.role === 'foot');
      if (!thigh || !shin || !foot) continue;

      if (clipId === 'idle' && pelvisOffset[1] < 0) {
        const restSpan = Math.max(0.1, thigh.head[1] - foot.head[1]);
        const targetSpan = Math.max(0.08, restSpan + pelvisOffset[1]);
        const ik = solveTwoBoneLegIK(thigh.length, shin.length, targetSpan, 0);
        boneRotations[thigh.id] = quatFromEulerXYZ(ik.thighPitch, 0, 0);
        boneRotations[shin.id] = quatFromEulerXYZ(ik.kneeBend, 0, 0);
        boneRotations[foot.id] = quatFromEulerXYZ(ik.ankleFlatPitch, 0, 0);
        continue;
      }

      if (clipId === 'walk' || clipId === 'run') {
        const isCentaurHindLeg = bodyPlan === 'centaur' && nodeId.includes('hind');
        let legPhase = thigh.side === 'left' ? theta : theta + Math.PI;
        if (bodyPlan === 'centaur') {
          if (isRun) {
            legPhase = !isCentaurHindLeg
              ? thigh.side === 'left'
                ? theta
                : theta + 0.55
              : thigh.side === 'left'
                ? theta + Math.PI
                : theta + Math.PI + 0.55;
          } else if (isCentaurHindLeg) {
            legPhase = thigh.side === 'left' ? theta + Math.PI : theta;
          }
        }
        const stanceWeight = clamp(-Math.cos(legPhase), 0, 1);
        if (stanceWeight > 0.05 && pelvisOffset[1] < 0) {
          const legSwing = Math.sin(legPhase);
          const effStride =
            bodyPlan === 'centaur' ? stride * (isCentaurHindLeg ? 0.86 : 0.78) : stride;
          const baseThighPitch =
            -legSwing * effStride -
            (bodyPlan === 'centaur'
              ? isCentaurHindLeg
                ? 0.08
                : 0.03
              : caps.digitigrade
                ? 0.12
                : 0);
          const restSpan = Math.max(0.1, thigh.head[1] - foot.head[1]);
          const sinkDepth = -pelvisOffset[1] * stanceWeight;
          const targetReach = Math.max(0.08, (restSpan - sinkDepth) / Math.max(0.75, Math.cos(baseThighPitch)));
          const ik = solveTwoBoneLegIK(thigh.length, shin.length, targetReach, baseThighPitch);
          boneRotations[thigh.id] = quatFromEulerXYZ(ik.thighPitch, 0, 0);
          boneRotations[shin.id] = quatFromEulerXYZ(
            Math.max(ik.kneeBend, isRun ? 0.14 : 0.05),
            0,
            0,
          );
          boneRotations[foot.id] = quatFromEulerXYZ(
            ik.ankleFlatPitch * stanceWeight + legSwing * (isRun ? 0.22 : 0.18) * (1 - stanceWeight),
            0,
            0,
          );
        }
      }
    }
  }

  return { boneRotations, pelvisOffset };
}

function parseArachnidPairIndex(nodeId: string): number {
  const m = /leg_s(\d+)_/.exec(nodeId);
  return m ? clamp(Number(m[1]), 0, 3) : 0;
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
  const bodyPlan = caps.bodyPlan ?? 'biped';
  const isArachnidLeg = bodyPlan === 'arachnid' && bone.nodeId.startsWith('leg_s');
  const isCentaurHindLeg = bodyPlan === 'centaur' && bone.nodeId.includes('hind');

  if (clipId === 'idle') {
    const breath = Math.sin(theta);
    const slowLook = Math.sin(theta * 0.5);
    switch (bone.role) {
      case 'hind_pelvis':
        return bodyPlan === 'arachnid'
          ? quatFromEulerXYZ(breath * 0.045, Math.sin(theta * 0.5) * 0.03, 0)
          : quatFromEulerXYZ(-breath * 0.02, Math.sin(theta * 0.5) * 0.02, 0);
      case 'serpent_seg': {
        const idx = bone.chainIndex;
        const yaw = Math.sin(theta - idx * 0.72) * (0.06 + idx * 0.042);
        const pitch = idx <= 1 ? breath * 0.025 : 0;
        return quatFromEulerXYZ(pitch, yaw, 0);
      }
      case 'thigh':
        if (isArachnidLeg) {
          const pairIdx = parseArachnidPairIndex(bone.nodeId);
          const pulse = Math.sin(theta + pairIdx * 0.65);
          return quatFromEulerXYZ(0, sideSign * pulse * 0.02, sideSign * pulse * 0.035);
        }
        return [0, 0, 0, 1];
      case 'shin':
        if (isArachnidLeg) {
          const pairIdx = parseArachnidPairIndex(bone.nodeId);
          const pulse = Math.sin(theta + pairIdx * 0.65);
          return quatFromEulerXYZ(0, 0, -sideSign * pulse * 0.03);
        }
        return [0, 0, 0, 1];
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

    // Resolve body-plan leg phase:
    // - Biped: left vs right opposite phase
    // - Centaur walk (diagonal trot): FL + HR in phase, FR + HL opposite phase
    // - Centaur run (rotary gallop): front pair offset vs hind pair offset
    let legPhase = bone.side === 'left' ? theta : theta + Math.PI;
    if (bodyPlan === 'centaur') {
      if (isRun) {
        if (!isCentaurHindLeg) {
          legPhase = bone.side === 'left' ? theta : theta + 0.55;
        } else {
          legPhase = bone.side === 'left' ? theta + Math.PI : theta + Math.PI + 0.55;
        }
      } else if (isCentaurHindLeg) {
        legPhase = bone.side === 'left' ? theta + Math.PI : theta;
      }
    }
    // Forward locomotion phase:
    // - legSwing = sin(legPhase) -> thigh.rotX = -legSwing * stride (+legSwing swings leg FORWARD in +Z)
    // - d(legSwing)/d(phase) = +cos(legPhase):
    //   * cos > 0 -> leg advancing FORWARD (-Z -> +Z) = SWING phase (knee lifts & bends!)
    //   * cos < 0 -> leg pushing BACKWARD (+Z -> -Z) = STANCE phase (leg straight & planted!)
    const legSwing = Math.sin(legPhase);
    const kneeLift = Math.max(0, Math.cos(legPhase));

    switch (bone.role) {
      case 'pelvis':
        if (bodyPlan === 'serpentine') {
          return quatFromEulerXYZ(
            leanFwd * 0.25,
            Math.cos(theta) * (isRun ? 0.18 : 0.11),
            -Math.sin(theta) * (isRun ? 0.06 : 0.035),
          );
        }
        if (bodyPlan === 'centaur') {
          const gallopPitch = isRun ? Math.cos(theta) * 0.09 : Math.sin(theta * 2) * 0.02;
          return quatFromEulerXYZ(leanFwd * 0.25 + gallopPitch, -Math.sin(theta) * 0.04, Math.cos(theta) * 0.02);
        }
        if (bodyPlan === 'arachnid') {
          return quatFromEulerXYZ(leanFwd * 0.22, -Math.sin(theta) * 0.05, Math.cos(theta) * 0.025);
        }
        return quatFromEulerXYZ(leanFwd * 0.35, -Math.sin(theta) * (isRun ? 0.12 : 0.07), Math.cos(theta) * 0.035);
      case 'hind_pelvis':
        if (bodyPlan === 'centaur') {
          const lumbarFlex = isRun ? Math.cos(theta - 0.7) * 0.14 : Math.sin(theta * 2) * 0.03;
          return quatFromEulerXYZ(lumbarFlex, Math.sin(theta) * (isRun ? 0.06 : 0.04), 0);
        }
        // Arachnid abdomen bob & predatory counter-sway
        return quatFromEulerXYZ(
          (isRun ? 0.09 : 0.04) + Math.sin(theta * 2) * (isRun ? 0.07 : 0.035),
          Math.sin(theta) * (isRun ? 0.1 : 0.055),
          0,
        );
      case 'serpent_seg': {
        // Travelling sinusoidal S-wave along the 6-segment Naga body (grounded yaw undulation)
        const idx = bone.chainIndex;
        const wave = Math.sin(theta - idx * 0.92);
        const amp = (isRun ? 0.24 : 0.15) + idx * (isRun ? 0.085 : 0.058);
        if (idx === 0) {
          // Vertical transition below waist counter-steers to keep upper torso facing forward
          return quatFromEulerXYZ(-leanFwd * 0.15, wave * amp * 0.65, -wave * 0.05);
        }
        if (idx === 1) {
          return quatFromEulerXYZ(0, wave * amp * 0.85, -wave * 0.04);
        }
        return quatFromEulerXYZ(0, wave * amp, 0);
      }
      case 'spine':
        return quatFromEulerXYZ(
          leanFwd * 0.5,
          Math.sin(theta) * (bodyPlan === 'serpentine' ? (isRun ? 0.16 : 0.1) : isRun ? 0.14 : 0.08),
          0,
        );
      case 'chest':
        return quatFromEulerXYZ(leanFwd * 0.3, Math.sin(theta) * (isRun ? 0.16 : 0.09), 0);
      case 'head':
        return quatFromEulerXYZ(-leanFwd * 0.65 * headDamp, -Math.sin(theta) * 0.08 * headDamp, 0);
      case 'thigh':
        if (isArachnidLeg) {
          // Alternating tetrapod spider gait:
          // On left leg (+X), rotY < 0 moves leg FORWARD (+Z) and rotZ > 0 lifts UP (+Y).
          // When lift = cos(spPhase) > 0, sweep = sin(spPhase) increases, so rotY = -sideSign * sweep advances lifted leg FORWARD!
          const pairIdx = parseArachnidPairIndex(bone.nodeId);
          const groupOffset = (pairIdx + (bone.side === 'left' ? 0 : 1)) % 2 === 0 ? 0 : Math.PI;
          const spPhase = theta + groupOffset + pairIdx * 0.18;
          const sweep = Math.sin(spPhase) * (isRun ? 0.3 : 0.2);
          const lift = Math.max(0, Math.cos(spPhase)) * (isRun ? 0.32 : 0.2);
          return quatFromEulerXYZ(0, -sideSign * sweep, sideSign * lift);
        }
        if (bodyPlan === 'centaur') {
          const qStride = stride * (isCentaurHindLeg ? 0.86 : 0.78);
          return quatFromEulerXYZ(-legSwing * qStride - (isCentaurHindLeg ? 0.08 : 0.03), 0, 0);
        }
        return quatFromEulerXYZ(-legSwing * stride - (caps.digitigrade ? 0.12 : 0), 0, 0);
      case 'shin':
        if (isArachnidLeg) {
          const pairIdx = parseArachnidPairIndex(bone.nodeId);
          const groupOffset = (pairIdx + (bone.side === 'left' ? 0 : 1)) % 2 === 0 ? 0 : Math.PI;
          const spPhase = theta + groupOffset + pairIdx * 0.18;
          const lift = Math.max(0, Math.cos(spPhase)) * (isRun ? 0.24 : 0.15);
          return quatFromEulerXYZ(0, 0, -sideSign * lift);
        }
        if (bodyPlan === 'centaur') {
          const qKnee = (isRun ? 0.92 : 0.56) * kneeLift + (isRun ? 0.12 : 0.04);
          return quatFromEulerXYZ(qKnee, 0, 0);
        }
        return quatFromEulerXYZ(kneeLift * kneeBend + (isRun ? 0.18 : 0.06), 0, 0);
      case 'foot':
        if (isArachnidLeg) {
          const pairIdx = parseArachnidPairIndex(bone.nodeId);
          const groupOffset = (pairIdx + (bone.side === 'left' ? 0 : 1)) % 2 === 0 ? 0 : Math.PI;
          const spPhase = theta + groupOffset + pairIdx * 0.18;
          const lift = Math.max(0, Math.cos(spPhase)) * (isRun ? 0.16 : 0.1);
          return quatFromEulerXYZ(0, 0, -sideSign * lift * 0.5);
        }
        return quatFromEulerXYZ(
          -kneeLift * (isRun ? 0.62 : 0.44) + legSwing * (isRun ? 0.28 : 0.24),
          0,
          0,
        );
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
        const lift = maxFwd * stride * (isRun ? 1.34 : 1.22) + (isRun ? 0.28 : 0.14);
        return quatFromEulerXYZ(-lift, 0, 0);
      }
      case 'skirt_back': {
        // Swing back panel backward (+X) behind trailing leg & bent shin
        const maxBack = Math.abs(Math.sin(theta));
        const lift = maxBack * stride * (isRun ? 1.24 : 1.12) + (isRun ? 0.3 : 0.14);
        return quatFromEulerXYZ(lift, 0, 0);
      }
      case 'skirt_left': {
        const leftSwing = Math.sin(theta);
        const fwdOnly = Math.max(0, leftSwing);
        const flareOut = Math.abs(leftSwing) * (isRun ? 0.34 : 0.22) + (isRun ? 0.14 : 0.08);
        return quatFromEulerXYZ(-fwdOnly * stride * 0.65, 0, flareOut);
      }
      case 'skirt_right': {
        const rightSwing = Math.sin(theta + Math.PI);
        const fwdOnly = Math.max(0, rightSwing);
        const flareOut = Math.abs(rightSwing) * (isRun ? 0.34 : 0.22) + (isRun ? 0.14 : 0.08);
        return quatFromEulerXYZ(-fwdOnly * stride * 0.65, 0, -flareOut);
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
    case 'hind_pelvis':
      return quatFromEulerXYZ(crouch * 0.12 - air * 0.16, 0, 0);
    case 'serpent_seg': {
      const idx = bone.chainIndex;
      const coilYaw = Math.sin(idx * 1.15) * (crouch * 0.42 + air * 0.18);
      const coilPitch = crouch * 0.16 - air * 0.12;
      return quatFromEulerXYZ(coilPitch, coilYaw, 0);
    }
    case 'spine':
      return quatFromEulerXYZ(crouch * 0.22 - air * 0.1, 0, 0);
    case 'head':
      return quatFromEulerXYZ(-crouch * 0.24 + air * 0.08, 0, 0);
    case 'thigh':
      if (isArachnidLeg) {
        return quatFromEulerXYZ(0, 0, sideSign * (crouch * 0.24 - air * 0.3));
      }
      if (isCentaurHindLeg) {
        return quatFromEulerXYZ(-crouch * 0.48 + air * 0.42, 0, 0);
      }
      return quatFromEulerXYZ(-crouch * 0.65 - air * 0.48, 0, sideSign * air * 0.08);
    case 'shin':
      if (isArachnidLeg) {
        return quatFromEulerXYZ(0, 0, -sideSign * (crouch * 0.2 - air * 0.22));
      }
      return quatFromEulerXYZ(crouch * 1.15 + air * 0.78, 0, 0);
    case 'foot':
      if (isArachnidLeg) {
        return quatFromEulerXYZ(0, 0, sideSign * air * 0.14);
      }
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
  const planPace =
    caps.bodyPlan === 'arachnid'
      ? 0.78
      : caps.bodyPlan === 'centaur'
        ? 1.13
        : caps.bodyPlan === 'serpentine'
          ? 1.15
          : 1.0;
  // Reference = default biped leg (R16 E canon legs, 0.90 m); centaur pace re-pinned so its cadence is unchanged.
  const tempoScale = clamp(Math.sqrt(caps.legLength / 0.9) * Math.sqrt(caps.massIndex) * planPace, 0.65, 1.55);
  const paceMult = caps.walkPace ? WALK_CYCLE_24FPS[caps.walkPace].durationSec : 1.0;
  switch (clipId) {
    case 'rest':
      return 1.0;
    case 'idle':
      return Number((2.4 * tempoScale).toFixed(2));
    case 'walk':
      return Number((1.05 * tempoScale * paceMult).toFixed(2));
    case 'run':
      return Number((0.68 * tempoScale * Math.sqrt(paceMult)).toFixed(2));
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
