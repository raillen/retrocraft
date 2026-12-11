import {
  createExtraArmPairNodes,
  createHornPairNodes,
  createTailNode,
} from '../domain/presets';
import type {
  AnatomyNode,
  BodyPlanId,
  BoneSpec,
  CapsuleCollider,
  CharacterDefinition,
  LocomotionCapabilities,
  OccupancyDiagnostic,
  ResolvedMorphology,
  SocketDefinition,
  Vec3,
} from '../domain/types';
import { add3, clamp, normalize3, scale3, sub3 } from '../geometry/math';
import { resolveAnatomicalSurface } from './anatomicalSurface';
import {
  CENTAUR_PROPORTIONS,
  centaurPelvisY,
  resolveCentaurBody,
  resolveHeadHeightMeters,
} from './proportions';

/**
 * Resolves the typed anatomy node graph (ADR-01) into:
 * - Explicit named sockets with orthonormal frames
 * - Dynamic bone tree specs (nodeId/jointRole) without hardcoded limb counts
 * - Auxiliary capsule colliders for garment SDF conforming
 * - Occupancy conflict diagnostics (horns vs helmet, backpack vs cape)
 * - LocomotionCapabilities for capability-driven procedural animation
 */
export function resolveMorphology(def: CharacterDefinition): ResolvedMorphology {
  const p = def.proportions;
  const f = def.facial;
  const s = def.style;
  const bodyPlan: BodyPlanId = p.bodyPlan ?? 'biped';

  // Base vertical budget derived from height, parametric headsTall (Dossier §04/§14),
  // and headScale so chibi/bighead/heroic maintain believable center of gravity at y = 0.
  const totalHeight = clamp(p.height, 1.05, 2.35);
  const scaleH = totalHeight / 1.75;
  const { baseHeadH } = resolveHeadHeightMeters(totalHeight, p.headsTall, p.headScale);
  const bodyAvailH = Math.max(totalHeight - baseHeadH, totalHeight * 0.46);

  const legWeight = clamp(0.52 * p.legLength, 0.34, 0.62);
  const torsoWeight = 1 - legWeight;
  // Centaur: the "legs" are the horse body, so the human waist rides on the withers line (Dossier §20.7c).
  const isCentaurPlan = bodyPlan === 'centaur';
  const rawLegH = isCentaurPlan ? centaurPelvisY(totalHeight, scaleH) : bodyAvailH * legWeight;
  const rawTorsoH = isCentaurPlan ? Math.max(bodyAvailH - rawLegH, totalHeight * 0.2) : bodyAvailH * torsoWeight;

  const footH = s.footwear === 'hooves' ? rawLegH * 0.11 : rawLegH * 0.095;
  const pelvisY = rawLegH;
  const torsoHeight = Math.max(rawTorsoH * 0.9, 0.24);
  const neckHeight = Math.max(rawTorsoH * 0.115 * clamp(p.neckLength ?? 1, 0.65, 1.45), 0.042);
  const torsoTopY = pelvisY + torsoHeight;
  const leanZ = p.postureLean * torsoHeight * 0.38;

  const headRadiusY = baseHeadH * 0.5 * clamp(f.headLength ?? 1, 0.8, 1.25) * (f.headFamily === 'bovine' ? 1.02 : 1.0);
  const headRadiusX =
    headRadiusY *
    (f.headFamily === 'bovine'
      ? 0.88
      : f.headFamily === 'mechanical'
        ? 0.82
        : f.headFamily === 'feline'
          ? 0.82
          : f.headFamily === 'orc'
            ? 0.84
            : 0.77) *
    clamp(f.headWidth ?? 1, 0.75, 1.3) *
    (0.92 + (f.jawWidth - 1) * 0.1);
  const headRadiusZ =
    headRadiusY *
    (f.headFamily === 'bovine'
      ? 0.94 + f.snoutLength * 0.14
      : f.headFamily === 'reptilian'
        ? 0.94 + f.snoutLength * 0.18
        : 0.86 + f.snoutLength * 0.08);
  const headCenterY = torsoTopY + neckHeight + headRadiusY * 0.82;

  const surface = resolveAnatomicalSurface(def, {
    totalHeight,
    pelvisY,
    torsoTopY,
    headRadiusX,
  });
  const chestHalfW = surface.chestW;
  const chestHalfD = surface.chestD;
  const waistHalfW = surface.waistW;
  const hipHalfW = surface.hipW;
  const hipHalfD = surface.hipD;
  const centaurBody = isCentaurPlan
    ? resolveCentaurBody({ pelvisY, torsoHeight, scaleH, hipHalfW, musculature: surface.musculature })
    : null;

  const sockets: SocketDefinition[] = [];
  const socketMap: Record<string, SocketDefinition> = {};
  const bones: BoneSpec[] = [];
  const capsules: CapsuleCollider[] = [];
  const occupancyDiagnostics: OccupancyDiagnostic[] = [];

  const registerSocket = (sock: Omit<SocketDefinition, 'occupants'>) => {
    const full: SocketDefinition = { ...sock, occupants: [] };
    sockets.push(full);
    socketMap[full.id] = full;
    return full;
  };

  // --- 1. Root & Torso spine chain ---
  const rootPos: Vec3 = [0, 0, 0];
  const pelvisPos: Vec3 = [0, pelvisY, 0];
  const spinePos: Vec3 = [0, pelvisY + torsoHeight * 0.36, leanZ * 0.35];
  const chestPos: Vec3 = [0, pelvisY + torsoHeight * 0.72, leanZ * 0.75];
  const neckBasePos: Vec3 = [0, torsoTopY, leanZ];
  const neckTopPos: Vec3 = [0, torsoTopY + neckHeight, leanZ * 1.05];

  bones.push(
    {
      id: 'root',
      parentId: null,
      nodeId: 'torso_main',
      role: 'root',
      side: 'center',
      head: rootPos,
      tail: pelvisPos,
      chainIndex: 0,
    },
    {
      id: 'torso_main/pelvis',
      parentId: 'root',
      nodeId: 'torso_main',
      role: 'pelvis',
      side: 'center',
      head: pelvisPos,
      tail: spinePos,
      chainIndex: 0,
    },
    {
      id: 'torso_main/spine',
      parentId: 'torso_main/pelvis',
      nodeId: 'torso_main',
      role: 'spine',
      side: 'center',
      head: spinePos,
      tail: chestPos,
      chainIndex: 1,
    },
    {
      id: 'torso_main/chest',
      parentId: 'torso_main/spine',
      nodeId: 'torso_main',
      role: 'chest',
      side: 'center',
      head: chestPos,
      tail: neckBasePos,
      chainIndex: 2,
    },
  );

  capsules.push(
    {
      id: 'cap_pelvis',
      nodeId: 'torso_main',
      a: [0, pelvisY - 0.02, 0],
      b: spinePos,
      radius: Math.min(Math.max(waistHalfW, hipHalfW) * 0.78, hipHalfD * 0.94),
    },
    {
      id: 'cap_chest',
      nodeId: 'torso_main',
      a: spinePos,
      b: [0, pelvisY + torsoHeight * 0.74, leanZ * 0.74],
      radius: Math.min(chestHalfW * 0.74, chestHalfD * 0.94),
    },
  );

  // Register torso sockets dynamically (ADR-01 + R3 bone-parented sockets)
  registerSocket({
    id: 'torso_main:neck',
    ownerNodeId: 'torso_main',
    boneId: 'torso_main/chest',
    role: 'neck',
    side: 'center',
    position: neckBasePos,
    outward: [0, 1, 0],
    tangent: [1, 0, 0],
    normal: [0, 0, 1],
    handedness: 1,
    allowedFamilies: ['head'],
    capacity: 1,
    connectionMode: 'continuous_bridge',
    radius: Math.min(chestHalfW * 0.4, headRadiusX * 0.56),
  });

  const shoulderY = pelvisY + torsoHeight * 0.87;
  const shoulderAuxY = pelvisY + torsoHeight * 0.56;
  const shoulderZ = leanZ * 0.85;
  const shoulderAuxZ = leanZ * 0.52;

  for (const side of ['left', 'right'] as const) {
    const sign = side === 'left' ? 1 : -1;
    const tag = side === 'left' ? 'l' : 'r';

    registerSocket({
      id: `torso_main:shoulder_${tag}`,
      ownerNodeId: 'torso_main',
      boneId: 'torso_main/chest',
      role: 'shoulder',
      side,
      position: [sign * chestHalfW * 1.02, shoulderY, shoulderZ],
      outward: [sign, -0.16, 0],
      tangent: [0, 0, 1],
      normal: [0, 1, 0],
      handedness: sign,
      allowedFamilies: ['arm'],
      capacity: 1,
      connectionMode: 'continuous_bridge',
      radius: chestHalfD * 0.56 * p.armThickness * surface.armAdiposeMult,
    });

    registerSocket({
      id: `torso_main:shoulder_aux_${tag}`,
      ownerNodeId: 'torso_main',
      boneId: 'torso_main/spine',
      role: 'shoulder_aux',
      side,
      position: [sign * (waistHalfW * 0.55 + chestHalfW * 0.45), shoulderAuxY, shoulderAuxZ + 0.012],
      outward: [sign, -0.22, 0.14],
      tangent: [0, 0, 1],
      normal: [0, 1, 0],
      handedness: sign,
      allowedFamilies: ['arm'],
      capacity: 1,
      connectionMode: 'continuous_bridge',
      radius: chestHalfD * 0.48 * p.armThickness * surface.armAdiposeMult,
    });

    registerSocket({
      id: `torso_main:hip_${tag}`,
      ownerNodeId: 'torso_main',
      boneId: 'torso_main/pelvis',
      role: 'hip',
      side,
      position: centaurBody
        ? [sign * centaurBody.rx * 0.72, centaurBody.frontHip.y, centaurBody.frontHip.z]
        : [sign * hipHalfW * 0.62, pelvisY + 0.01, 0],
      outward: [sign * 0.08, -1, 0],
      tangent: [0, 0, 1],
      normal: [sign, 0, 0],
      handedness: sign,
      allowedFamilies: ['leg'],
      capacity: 1,
      connectionMode: 'continuous_bridge',
      radius: hipHalfW * 0.48 * p.legThickness * surface.legAdiposeMult,
    });

    registerSocket({
      id: `torso_main:pauldron_${tag}`,
      ownerNodeId: 'torso_main',
      boneId: 'torso_main/chest',
      role: 'pauldron_mount',
      side,
      position: [sign * chestHalfW * 1.12, shoulderY + 0.03, shoulderZ],
      outward: [sign * 0.85, 0.52, 0],
      tangent: [0, 0, 1],
      normal: [0, 1, 0],
      handedness: sign,
      allowedFamilies: ['accessory'],
      capacity: 1,
      connectionMode: 'rigid_attach',
      radius: chestHalfD * 0.65,
    });
  }

  // --- 1b. Non-biped Lower Chassis Bones & Sockets (R13: Centaur / Arachnid / Serpentine) ---
  const serpentBoneIds: string[] = [];
  let tailMountPos: Vec3 = [0, pelvisY + torsoHeight * 0.08, -chestHalfD * 0.82];
  let tailMountBoneId = 'torso_main/pelvis';

  if (centaurBody) {
    const hindStart: Vec3 = [0, centaurBody.centerY, centaurBody.hindBoneHeadZ];
    const hindEnd: Vec3 = [0, centaurBody.centerY, centaurBody.hindBoneTailZ];
    bones.push({
      id: 'torso_main/hind_pelvis',
      parentId: 'torso_main/pelvis',
      nodeId: 'torso_main',
      role: 'hind_pelvis',
      side: 'center',
      head: hindStart,
      tail: hindEnd,
      chainIndex: 1,
    });
    capsules.push({
      id: 'cap_hind_pelvis',
      nodeId: 'torso_main',
      a: hindStart,
      b: hindEnd,
      radius: Math.max(hipHalfW * 0.94, centaurBody.ry),
    });
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const tag = side === 'left' ? 'l' : 'r';
      registerSocket({
        id: `torso_main:hind_hip_${tag}`,
        ownerNodeId: 'torso_main',
        boneId: 'torso_main/hind_pelvis',
        role: 'hind_hip',
        side,
        position: [sign * centaurBody.rx * 0.72, centaurBody.hindHip.y, centaurBody.hindHip.z],
        outward: [sign * 0.08, -1, -0.04],
        tangent: [0, 0, 1],
        normal: [sign, 0, 0],
        handedness: sign,
        allowedFamilies: ['leg'],
        capacity: 1,
        connectionMode: 'continuous_bridge',
        radius: hipHalfW * 0.52 * p.legThickness * surface.legAdiposeMult,
      });
    }
    tailMountPos = [0, centaurBody.tailMount.y, centaurBody.tailMount.z];
    tailMountBoneId = 'torso_main/hind_pelvis';
  } else if (bodyPlan === 'arachnid') {
    const abdStart: Vec3 = [0, pelvisY - 0.04 * scaleH, -0.1 * scaleH];
    const abdEnd: Vec3 = [0, pelvisY + 0.05 * scaleH, -0.74 * scaleH];
    bones.push({
      id: 'torso_main/hind_pelvis',
      parentId: 'torso_main/pelvis',
      nodeId: 'torso_main',
      role: 'hind_pelvis',
      side: 'center',
      head: abdStart,
      tail: abdEnd,
      chainIndex: 1,
    });
    capsules.push({
      id: 'cap_hind_pelvis',
      nodeId: 'torso_main',
      a: [0, pelvisY - 0.02 * scaleH, -0.22 * scaleH],
      b: [0, pelvisY + 0.04 * scaleH, -0.66 * scaleH],
      radius: Math.max(hipHalfW * 1.24, 0.19 * scaleH),
    });
    const pairZOffsets = [0.07, -0.05, -0.17, -0.29];
    for (let pairIdx = 0; pairIdx < 4; pairIdx++) {
      const zOff = pairZOffsets[pairIdx] * scaleH;
      const parentBone = pairIdx < 2 ? 'torso_main/pelvis' : 'torso_main/hind_pelvis';
      for (const side of ['left', 'right'] as const) {
        const sign = side === 'left' ? 1 : -1;
        const tag = side === 'left' ? 'l' : 'r';
        registerSocket({
          id: `torso_main:arachnid_hip_${pairIdx}_${tag}`,
          ownerNodeId: 'torso_main',
          boneId: parentBone,
          role: 'arachnid_hip',
          side,
          position: [sign * Math.max(hipHalfW * 1.12, 0.14 * scaleH), pelvisY - 0.06 * scaleH, zOff],
          outward: [sign * 0.92, 0.28, (1.5 - pairIdx) * 0.25],
          tangent: [0, 0, 1],
          normal: [0, 1, 0],
          handedness: sign,
          allowedFamilies: ['leg'],
          capacity: 1,
          connectionMode: 'continuous_bridge',
          radius: 0.036 * scaleH,
        });
      }
    }
    tailMountPos = [0, pelvisY + 0.04 * scaleH, -0.78 * scaleH];
    tailMountBoneId = 'torso_main/hind_pelvis';
  } else if (bodyPlan === 'serpentine') {
    registerSocket({
      id: 'torso_main:serpent_mount',
      ownerNodeId: 'torso_main',
      boneId: 'torso_main/pelvis',
      role: 'serpent_mount',
      side: 'center',
      position: [0, pelvisY - 0.04 * scaleH, 0],
      outward: [0, -1, -0.15],
      tangent: [1, 0, 0],
      normal: [0, 0, 1],
      handedness: 1,
      allowedFamilies: ['tail'],
      capacity: 1,
      connectionMode: 'continuous_bridge',
      radius: hipHalfW * 0.92,
    });
    // 6-segment articulated serpentine lower body sweeping smoothly from waist into a floor S-coil
    const segPts: Vec3[] = [
      [0, pelvisY - 0.02 * scaleH, 0.0],
      [0.025 * scaleH, pelvisY * 0.64, -0.05 * scaleH],
      [0.085 * scaleH, Math.max(0.17 * scaleH, pelvisY * 0.25), -0.24 * scaleH],
      [0.145 * scaleH, 0.092 * scaleH, -0.5 * scaleH],
      [-0.015 * scaleH, 0.072 * scaleH, -0.78 * scaleH],
      [-0.135 * scaleH, 0.05 * scaleH, -1.06 * scaleH],
      [-0.04 * scaleH, 0.024 * scaleH, -1.32 * scaleH],
    ];
    for (let i = 0; i < 6; i++) {
      const id = `serpent_body/seg_${i}`;
      serpentBoneIds.push(id);
      bones.push({
        id,
        parentId: i === 0 ? 'torso_main/pelvis' : `serpent_body/seg_${i - 1}`,
        nodeId: 'torso_main',
        role: 'serpent_seg',
        side: 'center',
        head: segPts[i],
        tail: segPts[i + 1],
        chainIndex: i,
      });
      const rScale = 1 - i * 0.135;
      capsules.push({
        id: `cap_serpent_seg_${i}`,
        nodeId: 'torso_main',
        a: segPts[i],
        b: segPts[i + 1],
        radius: Math.max(0.024 * scaleH, hipHalfW * 0.88 * rScale),
      });
    }
    tailMountPos = segPts[6];
    tailMountBoneId = 'serpent_body/seg_5';
  }

  registerSocket({
    id: 'torso_main:back_mount',
    ownerNodeId: 'torso_main',
    boneId: 'torso_main/chest',
    role: 'back_mount',
    side: 'center',
    position: [0, pelvisY + torsoHeight * 0.72, leanZ * 0.7 - chestHalfD * 1.02],
    outward: [0, 0.1, -1],
    tangent: [1, 0, 0],
    normal: [0, 1, 0],
    handedness: 1,
    allowedFamilies: ['accessory', 'garment'],
    capacity: 1,
    connectionMode: 'rigid_attach',
    radius: chestHalfW * 0.65,
  });

  registerSocket({
    id: 'torso_main:tail_mount',
    ownerNodeId: 'torso_main',
    boneId: tailMountBoneId,
    role: 'tail_mount',
    side: 'center',
    position: tailMountPos,
    outward: [0, -0.25, -1],
    tangent: [1, 0, 0],
    normal: [0, 1, 0],
    handedness: 1,
    allowedFamilies: ['tail'],
    capacity: 1,
    connectionMode: 'continuous_bridge',
    radius: waistHalfW * 0.28,
  });

  // --- 2. Resolve Head node & head sockets ---
  const headNodes = def.nodes.filter((n) => n.family === 'head');
  for (const headNode of headNodes) {
    const parentSock = headNode.parentConnection
      ? socketMap[headNode.parentConnection.socketId]
      : socketMap['torso_main:neck'];
    if (parentSock) parentSock.occupants.push(headNode.id);

    const neckHead: Vec3 = parentSock ? parentSock.position : neckBasePos;
    const headBase: Vec3 = [neckHead[0], neckHead[1] + neckHeight, neckHead[2] + leanZ * 0.08];
    const headTop: Vec3 = [headBase[0], headBase[1] + baseHeadH * 0.94, headBase[2]];

    bones.push(
      {
        id: `${headNode.id}/neck`,
        parentId: 'torso_main/chest',
        nodeId: headNode.id,
        role: 'neck',
        side: 'center',
        head: neckHead,
        tail: headBase,
        chainIndex: 0,
      },
      {
        id: `${headNode.id}/head`,
        parentId: `${headNode.id}/neck`,
        nodeId: headNode.id,
        role: 'head',
        side: 'center',
        head: headBase,
        tail: headTop,
        chainIndex: 1,
      },
    );

    const hCenter: Vec3 = [headBase[0], headCenterY, headBase[2]];
    capsules.push({
      id: `cap_${headNode.id}`,
      nodeId: headNode.id,
      a: [hCenter[0], hCenter[1] - headRadiusY * 0.35, hCenter[2]],
      b: [hCenter[0], hCenter[1] + headRadiusY * 0.4, hCenter[2]],
      radius: Math.max(headRadiusX, headRadiusZ) * 0.94,
    });

    registerSocket({
      id: `${headNode.id}:helmet`,
      ownerNodeId: headNode.id,
      boneId: `${headNode.id}/head`,
      role: 'helmet_mount',
      side: 'center',
      position: [hCenter[0], hCenter[1] + headRadiusY * 0.15, hCenter[2]],
      outward: [0, 1, 0],
      tangent: [1, 0, 0],
      normal: [0, 0, 1],
      handedness: 1,
      allowedFamilies: ['accessory'],
      capacity: 1,
      connectionMode: 'conform_wrap',
      radius: Math.max(headRadiusX, headRadiusZ) * 1.12,
    });

    const isBovineHead = f.headFamily === 'bovine';
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const tag = side === 'left' ? 'l' : 'r';

      registerSocket({
        id: `${headNode.id}:horn_${tag}`,
        ownerNodeId: headNode.id,
        boneId: `${headNode.id}/head`,
        role: 'horn_mount',
        side,
        position: isBovineHead
          ? [
              hCenter[0] + sign * headRadiusX * 0.76,
              hCenter[1] + headRadiusY * 0.62,
              hCenter[2] - headRadiusZ * 0.04,
            ]
          : [
              hCenter[0] + sign * headRadiusX * 0.72,
              hCenter[1] + headRadiusY * 0.56,
              hCenter[2] + headRadiusZ * 0.08,
            ],
        outward: normalize3([sign * 0.88, 0.36, 0.14]),
        tangent: [0, 0, 1],
        normal: [0, 1, 0],
        handedness: sign,
        allowedFamilies: ['horn'],
        capacity: 1,
        connectionMode: 'continuous_bridge',
        radius: headRadiusX * (isBovineHead ? 0.38 : 0.28),
      });

      registerSocket({
        id: `${headNode.id}:ear_${tag}`,
        ownerNodeId: headNode.id,
        boneId: `${headNode.id}/head`,
        role: 'ear_mount',
        side,
        position: isBovineHead
          ? [
              hCenter[0] + sign * headRadiusX * 0.96,
              hCenter[1] + headRadiusY * 0.34,
              hCenter[2] - headRadiusZ * 0.04,
            ]
          : [
              hCenter[0] + sign * headRadiusX * 0.96,
              hCenter[1] + headRadiusY * 0.02,
              hCenter[2] - headRadiusZ * 0.08,
            ],
        outward: [sign, isBovineHead ? -0.06 : 0.08, -0.15],
        tangent: [0, 1, 0],
        normal: [0, 0, 1],
        handedness: sign,
        allowedFamilies: ['ear'],
        capacity: 1,
        connectionMode: 'rigid_attach',
        radius: headRadiusY * 0.24,
      });
    }

    // Dynamic eye sockets (0..6 eyes) for inspection & procedural eye rendering
    const eyeCount = clamp(Math.round(f.eyeCount), 0, 6);
    const eyeY = hCenter[1] + headRadiusY * (isBovineHead ? 0.18 : 0.06);
    const eyeZ = hCenter[2] + headRadiusZ * (isBovineHead ? 0.82 : 0.94);
    const eyePositions = computeEyeSocketOffsets(eyeCount, headRadiusX, headRadiusY, f.headFamily);
    eyePositions.forEach((offset, idx) => {
      registerSocket({
        id: `${headNode.id}:eye_${idx}`,
        ownerNodeId: headNode.id,
        boneId: `${headNode.id}/head`,
        role: 'eye_mount',
        side: offset[0] > 0.005 ? 'left' : offset[0] < -0.005 ? 'right' : 'center',
        position: [hCenter[0] + offset[0], eyeY + offset[1], eyeZ + offset[2]],
        outward: normalize3([offset[0] * 0.5, 0, 1]),
        tangent: [1, 0, 0],
        normal: [0, 1, 0],
        handedness: offset[0] >= 0 ? 1 : -1,
        allowedFamilies: ['eye'],
        capacity: 1,
        connectionMode: 'rigid_attach',
        radius: headRadiusY * 0.16 * f.eyeScale,
      });
    });
  }

  // --- 3. Resolve Arm nodes dynamically (supports 2, 4, or N arms without hardcoding) ---
  const armNodes = def.nodes.filter((n) => n.family === 'arm');
  const armNodeIds: string[] = [];
  const baseArmLen = torsoHeight * 1.18 * p.armLength;

  for (const armNode of armNodes) {
    armNodeIds.push(armNode.id);
    const sock = armNode.parentConnection ? socketMap[armNode.parentConnection.socketId] : undefined;
    if (!sock) continue;
    sock.occupants.push(armNode.id);

    const sign = armNode.side === 'left' ? 1 : -1;
    const lenScale = armNode.parameters.lengthScale ?? 1.0;
    const thickScale = (armNode.parameters.thicknessScale ?? 1.0) * p.armThickness;
    const splay = armNode.parameters.splayAngle ?? 0.14;
    const pitchOffset = armNode.parameters.pitchOffset ?? 0;

    const upperLen = baseArmLen * 0.46 * lenScale;
    const foreLen = baseArmLen * 0.42 * lenScale;
    const handLen = baseArmLen * 0.145 * lenScale * clamp(p.handScale ?? 1, 0.75, 1.4);

    const shoulderPos = sock.position;
    // Slight natural relaxed A-pose so elbows and hands read crisply in T/A-pose & animate cleanly
    const upperDir = normalize3([sign * (0.24 + splay), -0.94, -0.04 + pitchOffset * 0.35]);
    const elbowPos = add3(shoulderPos, scale3(upperDir, upperLen));
    const foreDir = normalize3([sign * (0.12 + splay * 0.45), -0.96, 0.14 + pitchOffset * 0.45]);
    const wristPos = add3(elbowPos, scale3(foreDir, foreLen));
    const handDir = normalize3([sign * 0.06, -0.98, 0.12]);
    const handTipPos = add3(wristPos, scale3(handDir, handLen));

    const parentBoneId = sock.role === 'shoulder_aux' ? 'torso_main/spine' : 'torso_main/chest';

    bones.push(
      {
        id: `${armNode.id}/upper_arm`,
        parentId: parentBoneId,
        nodeId: armNode.id,
        role: 'upper_arm',
        side: armNode.side,
        head: shoulderPos,
        tail: elbowPos,
        chainIndex: 0,
      },
      {
        id: `${armNode.id}/forearm`,
        parentId: `${armNode.id}/upper_arm`,
        nodeId: armNode.id,
        role: 'forearm',
        side: armNode.side,
        head: elbowPos,
        tail: wristPos,
        chainIndex: 1,
      },
      {
        id: `${armNode.id}/hand`,
        parentId: `${armNode.id}/forearm`,
        nodeId: armNode.id,
        role: 'hand',
        side: armNode.side,
        head: wristPos,
        tail: handTipPos,
        chainIndex: 2,
      },
    );

    const armR = clamp(0.044 * (totalHeight / 1.75) * thickScale * surface.armAdiposeMult, 0.025, 0.125);
    capsules.push(
      {
        id: `cap_${armNode.id}_upper`,
        nodeId: armNode.id,
        a: shoulderPos,
        b: elbowPos,
        radius: armR * 1.05,
      },
      {
        id: `cap_${armNode.id}_fore`,
        nodeId: armNode.id,
        a: elbowPos,
        b: wristPos,
        radius: armR * 0.85,
      },
    );

    registerSocket({
      id: `${armNode.id}:hand`,
      ownerNodeId: armNode.id,
      boneId: `${armNode.id}/hand`,
      role: 'hand',
      side: armNode.side,
      position: add3(wristPos, scale3(handDir, handLen * 0.6)),
      outward: handDir,
      tangent: [0, 0, 1],
      normal: [sign, 0, 0],
      handedness: sign,
      allowedFamilies: ['accessory'],
      capacity: 1,
      connectionMode: 'rigid_attach',
      radius: armR * 0.72,
    });
  }

  // --- 4. Resolve Leg nodes (biped plantigrade/digitigrade, centaur 4-leg, or arachnid 8-leg) ---
  const legNodes = bodyPlan === 'serpentine' ? [] : def.nodes.filter((n) => n.family === 'leg');
  const legNodeIds: string[] = [];

  for (const legNode of legNodes) {
    const sock = legNode.parentConnection ? socketMap[legNode.parentConnection.socketId] : undefined;
    if (!sock) continue;
    legNodeIds.push(legNode.id);
    sock.occupants.push(legNode.id);

    const sign = legNode.side === 'left' ? 1 : -1;
    const thickScale = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
    const hipPos = sock.position;
    const parentBoneId = sock.boneId;

    if (sock.role === 'arachnid_hip') {
      // Articulated 3-segment spider leg: coxa-femur arching UP & outward -> tibia steeply down -> tarsus claw at y = 0
      const pairIdx = clamp(Math.round(legNode.parameters.pairIndex ?? 0), 0, 3);
      const zSpread = [0.42, 0.14, -0.16, -0.46][pairIdx] * scaleH;
      const reachX = [0.56, 0.64, 0.64, 0.58][pairIdx] * scaleH;
      const apexLift = [0.16, 0.22, 0.2, 0.15][pairIdx] * scaleH;

      const kneePos: Vec3 = [
        hipPos[0] + sign * reachX * 0.56,
        hipPos[1] + apexLift,
        hipPos[2] + zSpread * 0.55,
      ];
      const anklePos: Vec3 = [
        hipPos[0] + sign * reachX * 0.96,
        Math.max(0.14 * scaleH, pelvisY * 0.24),
        hipPos[2] + zSpread * 0.94,
      ];
      const footTipPos: Vec3 = [
        hipPos[0] + sign * reachX * 1.12,
        0.008 * scaleH,
        hipPos[2] + zSpread * 1.08,
      ];

      bones.push(
        {
          id: `${legNode.id}/thigh`,
          parentId: parentBoneId,
          nodeId: legNode.id,
          role: 'thigh',
          side: legNode.side,
          head: hipPos,
          tail: kneePos,
          chainIndex: 0,
        },
        {
          id: `${legNode.id}/shin`,
          parentId: `${legNode.id}/thigh`,
          nodeId: legNode.id,
          role: 'shin',
          side: legNode.side,
          head: kneePos,
          tail: anklePos,
          chainIndex: 1,
        },
        {
          id: `${legNode.id}/foot`,
          parentId: `${legNode.id}/shin`,
          nodeId: legNode.id,
          role: 'foot',
          side: legNode.side,
          head: anklePos,
          tail: footTipPos,
          chainIndex: 2,
        },
      );

      const spiderR = clamp(0.032 * scaleH * thickScale, 0.018, 0.068);
      capsules.push(
        {
          id: `cap_${legNode.id}_thigh`,
          nodeId: legNode.id,
          a: hipPos,
          b: kneePos,
          radius: spiderR,
        },
        {
          id: `cap_${legNode.id}_shin`,
          nodeId: legNode.id,
          a: kneePos,
          b: anklePos,
          radius: spiderR * 0.72,
        },
      );
      continue;
    }

    const legSpanY = hipPos[1] - footH;
    const isHindLeg = sock.role === 'hind_hip';
    const isDigitigrade = s.legStyle === 'digitigrade' || isHindLeg;

    // Equine limb (centaur): carpus/hock sit low (~40% of the span) and the cannon is long. Forelegs are
    // nearly straight below the carpus; the hock points rearward and the cannon returns forward to the fetlock.
    const equineKneeY = footH + legSpanY * CENTAUR_PROPORTIONS.jointHeightRatio;
    const equineFetlockY = footH * 1.35;

    const kneePos: Vec3 = centaurBody
      ? isHindLeg
        ? [hipPos[0] + sign * 0.01, equineKneeY, hipPos[2] - 0.09 * scaleH]
        : [hipPos[0] + sign * 0.008, equineKneeY, hipPos[2] + 0.012 * scaleH]
      : isHindLeg
        ? [hipPos[0] + sign * 0.012, footH + legSpanY * 0.58, hipPos[2] + 0.095 * scaleH]
        : isDigitigrade
          ? [hipPos[0] + sign * 0.015, footH + legSpanY * 0.56, hipPos[2] + 0.08 * scaleH]
          : [hipPos[0] + sign * 0.008, footH + legSpanY * 0.52, hipPos[2] + 0.024 * scaleH];

    const anklePos: Vec3 = centaurBody
      ? isHindLeg
        ? [kneePos[0], equineFetlockY, kneePos[2] + 0.04 * scaleH]
        : [kneePos[0], equineFetlockY, kneePos[2] - 0.008 * scaleH]
      : isHindLeg
        ? [hipPos[0] + sign * 0.01, footH * 1.18, hipPos[2] - 0.075 * scaleH]
        : isDigitigrade
          ? [hipPos[0] + sign * 0.012, footH * 1.12, hipPos[2] - 0.055 * scaleH]
          : [hipPos[0] + sign * 0.008, footH, hipPos[2] - 0.01 * scaleH];

    const isHoofStyle = s.footwear === 'hooves' || bodyPlan === 'centaur';
    const footTipPos: Vec3 = [
      anklePos[0],
      footH * 0.24,
      anklePos[2] +
        (isHoofStyle ? 0.095 : 0.145) *
          scaleH *
          clamp(p.footScale ?? 1, 0.75, 1.4),
    ];

    bones.push(
      {
        id: `${legNode.id}/thigh`,
        parentId: parentBoneId,
        nodeId: legNode.id,
        role: 'thigh',
        side: legNode.side,
        head: hipPos,
        tail: kneePos,
        chainIndex: 0,
      },
      {
        id: `${legNode.id}/shin`,
        parentId: `${legNode.id}/thigh`,
        nodeId: legNode.id,
        role: 'shin',
        side: legNode.side,
        head: kneePos,
        tail: anklePos,
        chainIndex: 1,
      },
      {
        id: `${legNode.id}/foot`,
        parentId: `${legNode.id}/shin`,
        nodeId: legNode.id,
        role: 'foot',
        side: legNode.side,
        head: anklePos,
        tail: footTipPos,
        chainIndex: 2,
      },
    );

    const legR = clamp(0.068 * scaleH * thickScale * surface.legAdiposeMult, 0.036, 0.165);
    capsules.push(
      {
        id: `cap_${legNode.id}_thigh`,
        nodeId: legNode.id,
        a: hipPos,
        b: kneePos,
        radius: legR,
      },
      {
        id: `cap_${legNode.id}_shin`,
        nodeId: legNode.id,
        a: kneePos,
        b: anklePos,
        radius: legR * 0.72,
      },
    );
  }

  // --- 5. Resolve Horns (attached to head horn sockets) ---
  const hornNodes = def.nodes.filter((n) => n.family === 'horn');
  for (const hornNode of hornNodes) {
    const sock = hornNode.parentConnection ? socketMap[hornNode.parentConnection.socketId] : undefined;
    if (!sock) continue;
    sock.occupants.push(hornNode.id);

    const sign = hornNode.side === 'left' ? 1 : -1;
    const lenScale = hornNode.parameters.lengthScale ?? 1.0;
    const curveUp = hornNode.parameters.curveUp ?? 0.7;
    const sweepFwd = hornNode.parameters.sweepForward ?? 0.4;
    const isBovineHorn = f.headFamily === 'bovine';
    const hornLen = headRadiusY * (isBovineHorn ? 2.08 : 1.45) * lenScale;

    const midPos: Vec3 = isBovineHorn
      ? [
          sock.position[0] + sign * hornLen * 0.44,
          sock.position[1] + hornLen * 0.16,
          sock.position[2] + hornLen * (0.06 + sweepFwd * 0.12),
        ]
      : [
          sock.position[0] + sign * hornLen * 0.52,
          sock.position[1] + hornLen * 0.16,
          sock.position[2] + hornLen * sweepFwd * 0.35,
        ];
    const tipPos: Vec3 = isBovineHorn
      ? [
          sock.position[0] + sign * hornLen * 0.38,
          sock.position[1] + hornLen * (0.86 + curveUp * 0.26),
          sock.position[2] + hornLen * (0.12 + sweepFwd * 0.2),
        ]
      : [
          sock.position[0] + sign * hornLen * 0.74,
          sock.position[1] + hornLen * (0.28 + curveUp * 0.65),
          sock.position[2] + hornLen * sweepFwd * 0.85,
        ];

    bones.push(
      {
        id: `${hornNode.id}/horn_base`,
        parentId: `${sock.ownerNodeId}/head`,
        nodeId: hornNode.id,
        role: 'horn_base',
        side: hornNode.side,
        head: sock.position,
        tail: midPos,
        chainIndex: 0,
      },
      {
        id: `${hornNode.id}/horn_tip`,
        parentId: `${hornNode.id}/horn_base`,
        nodeId: hornNode.id,
        role: 'horn_tip',
        side: hornNode.side,
        head: midPos,
        tail: tipPos,
        chainIndex: 1,
      },
    );
  }

  // --- 6. Resolve Tail (attached to torso tail_mount) ---
  const tailNodes = def.nodes.filter((n) => n.family === 'tail');
  const tailNodeIds: string[] = [];
  for (const tailNode of tailNodes) {
    tailNodeIds.push(tailNode.id);
    const sock = tailNode.parentConnection ? socketMap[tailNode.parentConnection.socketId] : undefined;
    if (!sock) continue;
    sock.occupants.push(tailNode.id);

    const lenScale = tailNode.parameters.lengthScale ?? 1.0;
    const isCentaurTail = bodyPlan === 'centaur';
    const tailLen = totalHeight * (isCentaurTail ? 0.36 : 0.34) * lenScale;
    const midPos: Vec3 = isCentaurTail
      ? [
          sock.position[0],
          Math.max(0.24, sock.position[1] - tailLen * 0.38),
          sock.position[2] - tailLen * 0.24,
        ]
      : [
          sock.position[0],
          sock.position[1] - tailLen * 0.22,
          sock.position[2] - tailLen * 0.46,
        ];
    const tipPos: Vec3 = isCentaurTail
      ? [
          sock.position[0],
          Math.max(0.12, sock.position[1] - tailLen * 0.86),
          sock.position[2] - tailLen * 0.32,
        ]
      : [
          sock.position[0],
          sock.position[1] - tailLen * 0.34,
          sock.position[2] - tailLen * 0.92,
        ];

    bones.push(
      {
        id: `${tailNode.id}/tail_base`,
        parentId: sock.boneId,
        nodeId: tailNode.id,
        role: 'tail_base',
        side: 'center',
        head: sock.position,
        tail: midPos,
        chainIndex: 0,
      },
      {
        id: `${tailNode.id}/tail_tip`,
        parentId: `${tailNode.id}/tail_base`,
        nodeId: tailNode.id,
        role: 'tail_tip',
        side: 'center',
        head: midPos,
        tail: tipPos,
        chainIndex: 1,
      },
    );
  }

  // --- 7. Auxiliary Cape Rig (ADR-05: loose cloth uses auxiliary rig bones) ---
  const hasCape = s.cape !== 'none';
  if (hasCape) {
    const isHorizontalRear = bodyPlan === 'centaur' || bodyPlan === 'arachnid';
    const capeLen = isHorizontalRear
      ? torsoHeight * (s.cape === 'long_cape' ? 0.88 : 0.72)
      : s.cape === 'long_cape'
        ? torsoHeight + rawLegH * 0.62
        : torsoHeight * 0.82;
    const capeTop: Vec3 = [0, pelvisY + torsoHeight * 0.87, leanZ * 0.87 - chestHalfD * 0.90];
    const capeMid: Vec3 = isHorizontalRear
      ? [0, Math.max(pelvisY + 0.16 * scaleH, capeTop[1] - capeLen * 0.46), capeTop[2] - 0.12 * scaleH]
      : [0, capeTop[1] - capeLen * 0.48, capeTop[2] - 0.045];
    const capeHem: Vec3 = isHorizontalRear
      ? [0, Math.max(pelvisY + 0.14 * scaleH, capeTop[1] - capeLen), capeTop[2] - 0.28 * scaleH]
      : [0, Math.max(0.08, capeTop[1] - capeLen), capeTop[2] - 0.085];

    bones.push(
      {
        id: 'garment_cape/cape_top',
        parentId: 'torso_main/chest',
        nodeId: 'torso_main',
        role: 'cape_top',
        side: 'center',
        head: capeTop,
        tail: capeMid,
        chainIndex: 0,
      },
      {
        id: 'garment_cape/cape_hem',
        parentId: 'garment_cape/cape_top',
        nodeId: 'torso_main',
        role: 'cape_hem',
        side: 'center',
        head: capeMid,
        tail: capeHem,
        chainIndex: 1,
      },
    );
  }

  // --- 7b. Auxiliary Skirt / Dress / Robe Drape Bones (R5: eliminates leg-through-skirt clipping in run/jump) ---
  const hasSkirtDrape =
    s.bottom === 'skirt_short' ||
    s.bottom === 'skirt_long' ||
    s.bottom === 'kilt' ||
    s.bottom === 'loincloth' ||
    s.top === 'tunic' ||
    s.top === 'chainmail' ||
    s.top === 'robe' ||
    s.top === 'dress_casual' ||
    s.top === 'dress_long' ||
    s.top === 'trench_coat';

  if (hasSkirtDrape) {
    const skirtLen = rawLegH * 0.72;
    const hemY = Math.max(0.08, pelvisY - skirtLen);
    bones.push(
      {
        id: 'garment_skirt/front',
        parentId: 'torso_main/pelvis',
        nodeId: 'torso_main',
        role: 'skirt_front',
        side: 'center',
        head: [0, pelvisY, hipHalfD * 0.92],
        tail: [0, hemY, hipHalfD * 1.24],
        chainIndex: 0,
      },
      {
        id: 'garment_skirt/back',
        parentId: 'torso_main/pelvis',
        nodeId: 'torso_main',
        role: 'skirt_back',
        side: 'center',
        head: [0, pelvisY, -hipHalfD * 0.92],
        tail: [0, hemY, -hipHalfD * 1.24],
        chainIndex: 0,
      },
      {
        id: 'garment_skirt/left',
        parentId: 'torso_main/pelvis',
        nodeId: 'torso_main',
        role: 'skirt_left',
        side: 'left',
        head: [hipHalfW * 0.96, pelvisY, 0],
        tail: [hipHalfW * 1.26, hemY, 0],
        chainIndex: 0,
      },
      {
        id: 'garment_skirt/right',
        parentId: 'torso_main/pelvis',
        nodeId: 'torso_main',
        role: 'skirt_right',
        side: 'right',
        head: [-hipHalfW * 0.96, pelvisY, 0],
        tail: [-hipHalfW * 1.26, hemY, 0],
        chainIndex: 0,
      },
    );
  }

  // --- 7c. Auxiliary Dorsal Wing Bones (R6: live breathing, stride sweep, and jump flap) ---
  const hasWings = s.backpack === 'wings_angel' || s.backpack === 'wings_bat';
  if (hasWings) {
    const scaleH = totalHeight / 1.75;
    const backSockPos = socketMap['torso_main:back_mount']?.position ?? [0, pelvisY + torsoHeight * 0.65, -chestHalfD];
    const wingSpan = clamp(0.66 * scaleH, 0.42, 0.92);
    const wingY = backSockPos[1] + torsoHeight * 0.2;
    const wingZ = backSockPos[2] - (hasCape ? 0.045 * scaleH : 0) - 0.02 * scaleH;
    bones.push(
      {
        id: 'garment_wings/wing_l',
        parentId: 'torso_main/chest',
        nodeId: 'torso_main',
        role: 'wing_l',
        side: 'left',
        head: [chestHalfW * 0.34, wingY, wingZ],
        tail: [chestHalfW * 0.34 + wingSpan * 0.62, wingY + wingSpan * 0.3, wingZ - wingSpan * 0.28],
        chainIndex: 0,
      },
      {
        id: 'garment_wings/wing_r',
        parentId: 'torso_main/chest',
        nodeId: 'torso_main',
        role: 'wing_r',
        side: 'right',
        head: [-chestHalfW * 0.34, wingY, wingZ],
        tail: [-chestHalfW * 0.34 - wingSpan * 0.62, wingY + wingSpan * 0.3, wingZ - wingSpan * 0.28],
        chainIndex: 0,
      },
    );
  }

  // --- 8. Occupancy Conflict Detection & Resolution (ADR-01 / docs/06-clothing.md) ---
  const backSocket = socketMap['torso_main:back_mount'];
  if (backSocket) {
    if (s.cape !== 'none') backSocket.occupants.push(`garment:${s.cape}`);
    if (s.backpack !== 'none') backSocket.occupants.push(`accessory:${s.backpack}`);
    if (s.cape !== 'none' && s.backpack !== 'none') {
      occupancyDiagnostics.push({
        id: 'occ-back-cape-pack',
        severity: 'warning',
        socketId: backSocket.id,
        code: 'OCCUPANCY_BACK_OVERLAP',
        message: 'Capa e mochila disputam o mesmo socket dorsal (torso_main:back_mount).',
        resolution: 'Mochila recuada em +4.5 cm sobre o drapeado da capa para evitar interpenetração.',
      });
    }
  }

  const helmetSocket = socketMap['head_primary:helmet'];
  if (helmetSocket && s.helmet !== 'none') {
    helmetSocket.occupants.push(`accessory:${s.helmet}`);
    if (
      hornNodes.length > 0 &&
      (s.helmet === 'knight_helm' ||
        s.helmet === 'helmet_sci_fi' ||
        s.helmet === 'open_helm' ||
        s.helmet === 'hood' ||
        s.helmet === 'wizard_hat')
    ) {
      occupancyDiagnostics.push({
        id: 'occ-head-helmet-horns',
        severity: 'warning',
        socketId: helmetSocket.id,
        code: 'OCCUPANCY_HELMET_HORNS',
        message: 'Elmo fechado ou chapéu conflita com os sockets de chifres na cabeça.',
        resolution: 'Aberturas laterais aplicadas no encaixe do elmo e chifres deslocados para fora.',
      });
    }
  }

  if (armNodes.length > 2 && s.top !== 'none') {
    occupancyDiagnostics.push({
      id: 'occ-multiarm-garment',
      severity: 'info',
      socketId: 'torso_main:shoulder_aux_l',
      code: 'GARMENT_AUTO_BRANCHED',
      message: `Vestimenta superior ramificada automaticamente para ${armNodes.length} sockets de braço.`,
      resolution: 'Mangas procedurais geradas por cadeia de braço sem hardcoding de slots.',
    });
  }

  if (bodyPlan !== 'biped') {
    const leggedBottom =
      s.bottom === 'pants' ||
      s.bottom === 'cargo_pants' ||
      s.bottom === 'baggy_pants' ||
      s.bottom === 'shorts' ||
      s.bottom === 'armor_greaves';
    if (leggedBottom || (s.footwear !== 'none' && s.footwear !== 'hooves')) {
      const planLabel =
        bodyPlan === 'centaur'
          ? 'Centauro (quadrúpede)'
          : bodyPlan === 'arachnid'
            ? 'Aracnídeo (8 patas)'
            : 'Serpentino (Naga)';
      occupancyDiagnostics.push({
        id: `occ-bodyplan-${bodyPlan}`,
        severity: 'info',
        socketId: bodyPlan === 'serpentine' ? 'torso_main:serpent_mount' : 'torso_main:hip_l',
        code: 'GARMENT_BODYPLAN_ADAPTED',
        message: `Plano corporal ${planLabel} adaptado para vestuário inferior.`,
        resolution:
          'Calças e calçados bípedes são omitidos automaticamente; saias, kilts, tangas e cintos permanecem ajustados na cintura.',
      });
    }
  }

  const massIndex = clamp(
    (p.shoulderWidth * 0.32 +
      p.chestDepth * 0.22 +
      p.legThickness * 0.18 +
      p.musculature * 0.34 +
      surface.adipose * 0.32) *
      (totalHeight / 1.75),
    0.55,
    2.5,
  );

  const capabilities: LocomotionCapabilities = {
    bodyPlan,
    walkPace: p.walkPace,
    bipedal: bodyPlan === 'biped' && legNodeIds.length >= 2,
    legChainCount: legNodeIds.length,
    armChainCount: armNodeIds.length,
    legLength: rawLegH,
    totalHeight,
    massIndex,
    headMassRatio: clamp(baseHeadH / totalHeight, 0.1, 0.45),
    hasTail: tailNodeIds.length > 0,
    hasSerpentTail: serpentBoneIds.length > 0,
    hasCape,
    hasSkirtDrape,
    hasWings,
    hasHorns: hornNodes.length > 0,
    digitigrade: s.legStyle === 'digitigrade' || bodyPlan === 'centaur',
    armNodeIds,
    legNodeIds,
    tailNodeIds,
    serpentBoneIds,
  };

  return {
    nodes: def.nodes,
    sockets,
    socketMap,
    bones,
    capsules,
    capabilities,
    occupancyDiagnostics,
    metrics: {
      pelvisY,
      torsoTopY,
      headCenterY,
      headRadiusY,
      headRadiusX,
      headRadiusZ,
      totalHeight: headCenterY + headRadiusY,
      effectiveHeadsTall: Number(((headCenterY + headRadiusY) / Math.max(headRadiusY * 2, 0.05)).toFixed(2)),
      groundY: 0,
    },
  };
}

export function computeEyeSocketOffsets(
  eyeCount: number,
  headRx: number,
  headRy: number,
  headFamily: CharacterDefinition['facial']['headFamily'],
): Vec3[] {
  const spread = headFamily === 'bovine' ? headRx * 0.64 : headRx * 0.36;
  const zBack = headFamily === 'bovine' ? -0.02 : 0.0;
  switch (eyeCount) {
    case 0:
      return [];
    case 1:
      return [[0, headRy * 0.04, 0.01]];
    case 2:
      return [
        [spread, 0, zBack],
        [-spread, 0, zBack],
      ];
    case 3:
      return [
        [spread, -headRy * 0.02, zBack],
        [-spread, -headRy * 0.02, zBack],
        [0, headRy * 0.26, 0.008],
      ];
    case 4:
      return [
        [spread, -headRy * 0.05, zBack],
        [-spread, -headRy * 0.05, zBack],
        [spread * 0.72, headRy * 0.24, zBack - 0.005],
        [-spread * 0.72, headRy * 0.24, zBack - 0.005],
      ];
    case 5:
      return [
        [spread, -headRy * 0.05, zBack],
        [-spread, -headRy * 0.05, zBack],
        [spread * 0.82, headRy * 0.22, zBack - 0.005],
        [-spread * 0.82, headRy * 0.22, zBack - 0.005],
        [0, headRy * 0.32, 0.005],
      ];
    default:
      return [
        [spread, -headRy * 0.07, zBack],
        [-spread, -headRy * 0.07, zBack],
        [spread * 0.88, headRy * 0.14, zBack - 0.004],
        [-spread * 0.88, headRy * 0.14, zBack - 0.004],
        [spread * 0.56, headRy * 0.32, zBack - 0.01],
        [-spread * 0.56, headRy * 0.32, zBack - 0.01],
      ];
  }
}

export function hasExtraArmPair(nodes: AnatomyNode[]): boolean {
  return nodes.some((n) => n.id === 'arm_lower_l' || n.id === 'arm_lower_r');
}

export function hasHornPair(nodes: AnatomyNode[]): boolean {
  return nodes.some((n) => n.family === 'horn');
}

export function hasTailNode(nodes: AnatomyNode[]): boolean {
  return nodes.some((n) => n.family === 'tail');
}

export function toggleExtraArmPair(nodes: AnatomyNode[], enable: boolean): AnatomyNode[] {
  const without = nodes.filter((n) => n.id !== 'arm_lower_l' && n.id !== 'arm_lower_r');
  return enable ? [...without, ...createExtraArmPairNodes()] : without;
}

export function toggleHornPair(nodes: AnatomyNode[], enable: boolean): AnatomyNode[] {
  const without = nodes.filter((n) => n.family !== 'horn');
  return enable ? [...without, ...createHornPairNodes()] : without;
}

export function toggleTailNode(nodes: AnatomyNode[], enable: boolean): AnatomyNode[] {
  const without = nodes.filter((n) => n.family !== 'tail');
  return enable ? [...without, createTailNode()] : without;
}

export function createBodyPlanLegNodes(plan: BodyPlanId): AnatomyNode[] {
  if (plan === 'serpentine') return [];
  if (plan === 'biped') {
    return [
      {
        id: 'leg_l',
        family: 'leg',
        label: 'Perna Esquerda',
        side: 'left',
        parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:hip_l' },
        mirrorPartnerId: 'leg_r',
        seedNamespace: 'leg_l',
        parameters: { lengthScale: 1.0, thicknessScale: 1.0 },
      },
      {
        id: 'leg_r',
        family: 'leg',
        label: 'Perna Direita',
        side: 'right',
        parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:hip_r' },
        mirrorPartnerId: 'leg_l',
        seedNamespace: 'leg_r',
        parameters: { lengthScale: 1.0, thicknessScale: 1.0 },
      },
    ];
  }
  if (plan === 'centaur') {
    return [
      {
        id: 'leg_l',
        family: 'leg',
        label: 'Pata Dianteira Esq.',
        side: 'left',
        parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:hip_l' },
        mirrorPartnerId: 'leg_r',
        seedNamespace: 'leg_l',
        parameters: { lengthScale: 1.0, thicknessScale: 0.92, pairIndex: 0 },
      },
      {
        id: 'leg_r',
        family: 'leg',
        label: 'Pata Dianteira Dir.',
        side: 'right',
        parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:hip_r' },
        mirrorPartnerId: 'leg_l',
        seedNamespace: 'leg_r',
        parameters: { lengthScale: 1.0, thicknessScale: 0.92, pairIndex: 0 },
      },
      {
        id: 'leg_hind_l',
        family: 'leg',
        label: 'Pata Traseira Esq.',
        side: 'left',
        parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:hind_hip_l' },
        mirrorPartnerId: 'leg_hind_r',
        seedNamespace: 'leg_hind_l',
        parameters: { lengthScale: 1.0, thicknessScale: 1.02, pairIndex: 1 },
      },
      {
        id: 'leg_hind_r',
        family: 'leg',
        label: 'Pata Traseira Dir.',
        side: 'right',
        parentConnection: { nodeId: 'torso_main', socketId: 'torso_main:hind_hip_r' },
        mirrorPartnerId: 'leg_hind_l',
        seedNamespace: 'leg_hind_r',
        parameters: { lengthScale: 1.0, thicknessScale: 1.02, pairIndex: 1 },
      },
    ];
  }
  // Arachnid (8 articulated chitinous legs across 4 mirrored pairs)
  const nodes: AnatomyNode[] = [];
  for (let i = 0; i < 4; i++) {
    nodes.push(
      {
        id: `leg_s${i}_l`,
        family: 'leg',
        label: `Pata Aracnídea ${i + 1} Esq.`,
        side: 'left',
        parentConnection: { nodeId: 'torso_main', socketId: `torso_main:arachnid_hip_${i}_l` },
        mirrorPartnerId: `leg_s${i}_r`,
        seedNamespace: `leg_s${i}_l`,
        parameters: { lengthScale: 1.0, thicknessScale: 0.86, pairIndex: i },
      },
      {
        id: `leg_s${i}_r`,
        family: 'leg',
        label: `Pata Aracnídea ${i + 1} Dir.`,
        side: 'right',
        parentConnection: { nodeId: 'torso_main', socketId: `torso_main:arachnid_hip_${i}_r` },
        mirrorPartnerId: `leg_s${i}_l`,
        seedNamespace: `leg_s${i}_r`,
        parameters: { lengthScale: 1.0, thicknessScale: 0.86, pairIndex: i },
      },
    );
  }
  return nodes;
}

export function applyBodyPlan(def: CharacterDefinition, plan: BodyPlanId): void {
  def.proportions.bodyPlan = plan;
  const nonLegs = def.nodes.filter((n) => n.family !== 'leg');
  def.nodes = [...nonLegs, ...createBodyPlanLegNodes(plan)];
  if (plan === 'centaur' && !hasTailNode(def.nodes)) {
    def.nodes = toggleTailNode(def.nodes, true);
  }
  if (plan === 'serpentine' && hasTailNode(def.nodes)) {
    def.nodes = toggleTailNode(def.nodes, false);
  }
}

export function getArmChainNodes(nodes: AnatomyNode[]): AnatomyNode[] {
  return nodes.filter((n) => n.family === 'arm');
}

export function getSocketBoneDirection(a: Vec3, b: Vec3): Vec3 {
  return normalize3(sub3(b, a));
}
