import {
  createExtraArmPairNodes,
  createHornPairNodes,
  createTailNode,
} from '../domain/presets';
import type {
  AnatomyNode,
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

  // Base vertical budget derived from height & headScale so chibi/bighead/heroic
  // maintain believable center of gravity and ground contact at y = 0.
  const totalHeight = clamp(p.height, 0.95, 2.55);
  const baseHeadH = clamp((totalHeight / 7.2) * p.headScale, 0.16, totalHeight * 0.44);
  const bodyAvailH = Math.max(totalHeight - baseHeadH, totalHeight * 0.5);

  const legWeight = clamp(0.52 * p.legLength, 0.34, 0.62);
  const torsoWeight = 1 - legWeight;
  const rawLegH = bodyAvailH * legWeight;
  const rawTorsoH = bodyAvailH * torsoWeight;

  const footH = s.footwear === 'hooves' ? rawLegH * 0.11 : rawLegH * 0.095;
  const pelvisY = rawLegH;
  const torsoHeight = Math.max(rawTorsoH * 0.9, 0.24);
  const neckHeight = Math.max(rawTorsoH * 0.115 * clamp(p.neckLength ?? 1, 0.65, 1.45), 0.042);
  const torsoTopY = pelvisY + torsoHeight;
  const leanZ = p.postureLean * torsoHeight * 0.38;

  const chestHalfW = clamp(0.165 * (totalHeight / 1.75) * p.shoulderWidth, 0.09, 0.42);
  const chestHalfD = clamp(0.108 * (totalHeight / 1.75) * p.chestDepth, 0.07, 0.28);
  const waistHalfW = clamp(0.122 * (totalHeight / 1.75) * p.waistWidth, 0.075, 0.32);
  const hipHalfW = clamp(0.135 * (totalHeight / 1.75) * p.hipWidth, 0.08, 0.34);

  const headRadiusY = baseHeadH * 0.5 * clamp(f.headLength ?? 1, 0.8, 1.25);
  const headRadiusX =
    headRadiusY *
    (f.headFamily === 'bovine'
      ? 0.85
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
    (f.headFamily === 'bovine' || f.headFamily === 'reptilian'
      ? 0.94 + f.snoutLength * 0.18
      : 0.86 + f.snoutLength * 0.08);
  const headCenterY = torsoTopY + neckHeight + headRadiusY * 0.82;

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

  const hipHalfD = clamp(0.098 * (totalHeight / 1.75) * (0.8 + p.chestDepth * 0.2), 0.065, 0.25);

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

  // Register torso sockets dynamically (ADR-01: explicit typed sockets)
  registerSocket({
    id: 'torso_main:neck',
    ownerNodeId: 'torso_main',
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
      radius: chestHalfD * 0.56 * p.armThickness,
    });

    registerSocket({
      id: `torso_main:shoulder_aux_${tag}`,
      ownerNodeId: 'torso_main',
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
      radius: chestHalfD * 0.48 * p.armThickness,
    });

    registerSocket({
      id: `torso_main:hip_${tag}`,
      ownerNodeId: 'torso_main',
      role: 'hip',
      side,
      position: [sign * hipHalfW * 0.62, pelvisY + 0.01, 0],
      outward: [sign * 0.08, -1, 0],
      tangent: [0, 0, 1],
      normal: [sign, 0, 0],
      handedness: sign,
      allowedFamilies: ['leg'],
      capacity: 1,
      connectionMode: 'continuous_bridge',
      radius: hipHalfW * 0.48 * p.legThickness,
    });

    registerSocket({
      id: `torso_main:pauldron_${tag}`,
      ownerNodeId: 'torso_main',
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

  registerSocket({
    id: 'torso_main:back_mount',
    ownerNodeId: 'torso_main',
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
    role: 'tail_mount',
    side: 'center',
    position: [0, pelvisY + torsoHeight * 0.08, -chestHalfD * 0.82],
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

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const tag = side === 'left' ? 'l' : 'r';

      registerSocket({
        id: `${headNode.id}:horn_${tag}`,
        ownerNodeId: headNode.id,
        role: 'horn_mount',
        side,
        position: [
          hCenter[0] + sign * headRadiusX * 0.72,
          hCenter[1] + headRadiusY * 0.56,
          hCenter[2] + headRadiusZ * 0.08,
        ],
        outward: normalize3([sign * 0.85, 0.42, 0.15]),
        tangent: [0, 0, 1],
        normal: [0, 1, 0],
        handedness: sign,
        allowedFamilies: ['horn'],
        capacity: 1,
        connectionMode: 'continuous_bridge',
        radius: headRadiusX * 0.28,
      });

      registerSocket({
        id: `${headNode.id}:ear_${tag}`,
        ownerNodeId: headNode.id,
        role: 'ear_mount',
        side,
        position: [
          hCenter[0] + sign * headRadiusX * 0.96,
          hCenter[1] + headRadiusY * 0.02,
          hCenter[2] - headRadiusZ * 0.08,
        ],
        outward: [sign, 0.08, -0.15],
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
    const eyeY = hCenter[1] + headRadiusY * (f.headFamily === 'bovine' ? 0.18 : 0.06);
    const eyeZ = hCenter[2] + headRadiusZ * (f.headFamily === 'bovine' ? 0.72 : 0.94);
    const eyePositions = computeEyeSocketOffsets(eyeCount, headRadiusX, headRadiusY, f.headFamily);
    eyePositions.forEach((offset, idx) => {
      registerSocket({
        id: `${headNode.id}:eye_${idx}`,
        ownerNodeId: headNode.id,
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

    const armR = clamp(0.044 * (totalHeight / 1.75) * thickScale, 0.025, 0.11);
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

  // --- 4. Resolve Leg nodes (plantigrade or digitigrade) ---
  const legNodes = def.nodes.filter((n) => n.family === 'leg');
  const legNodeIds: string[] = [];

  for (const legNode of legNodes) {
    legNodeIds.push(legNode.id);
    const sock = legNode.parentConnection ? socketMap[legNode.parentConnection.socketId] : undefined;
    if (!sock) continue;
    sock.occupants.push(legNode.id);

    const sign = legNode.side === 'left' ? 1 : -1;
    const thickScale = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
    const hipPos = sock.position;
    const legSpanY = hipPos[1] - footH;
    const isDigitigrade = s.legStyle === 'digitigrade';

    const kneePos: Vec3 = isDigitigrade
      ? [hipPos[0] + sign * 0.015, footH + legSpanY * 0.56, 0.08 * (totalHeight / 1.75)]
      : [hipPos[0] + sign * 0.008, footH + legSpanY * 0.52, 0.024 * (totalHeight / 1.75)];

    const anklePos: Vec3 = isDigitigrade
      ? [hipPos[0] + sign * 0.012, footH * 1.12, -0.055 * (totalHeight / 1.75)]
      : [hipPos[0] + sign * 0.008, footH, -0.01 * (totalHeight / 1.75)];

    const footTipPos: Vec3 = [
      anklePos[0],
      footH * 0.25,
      anklePos[2] +
        (s.footwear === 'hooves' ? 0.095 : 0.145) *
          (totalHeight / 1.75) *
          clamp(p.footScale ?? 1, 0.75, 1.4),
    ];

    bones.push(
      {
        id: `${legNode.id}/thigh`,
        parentId: 'torso_main/pelvis',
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

    const legR = clamp(0.068 * (totalHeight / 1.75) * thickScale, 0.038, 0.15);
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
    const hornLen = headRadiusY * 1.45 * lenScale;

    const midPos: Vec3 = [
      sock.position[0] + sign * hornLen * 0.52,
      sock.position[1] + hornLen * 0.16,
      sock.position[2] + hornLen * sweepFwd * 0.35,
    ];
    const tipPos: Vec3 = [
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
    const tailLen = totalHeight * 0.34 * lenScale;
    const midPos: Vec3 = [
      sock.position[0],
      sock.position[1] - tailLen * 0.22,
      sock.position[2] - tailLen * 0.46,
    ];
    const tipPos: Vec3 = [
      sock.position[0],
      sock.position[1] - tailLen * 0.34,
      sock.position[2] - tailLen * 0.92,
    ];

    bones.push(
      {
        id: `${tailNode.id}/tail_base`,
        parentId: 'torso_main/pelvis',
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
    const capeLen = s.cape === 'long_cape' ? torsoHeight + rawLegH * 0.62 : torsoHeight * 0.82;
    const capeTop: Vec3 = [0, pelvisY + torsoHeight * 0.87, leanZ * 0.87 - chestHalfD * 0.90];
    const capeMid: Vec3 = [0, capeTop[1] - capeLen * 0.48, capeTop[2] - 0.045];
    const capeHem: Vec3 = [0, Math.max(0.08, capeTop[1] - capeLen), capeTop[2] - 0.085];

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

  const massIndex = clamp(
    (p.shoulderWidth * 0.35 + p.chestDepth * 0.25 + p.legThickness * 0.2 + p.musculature * 0.4) *
      (totalHeight / 1.75),
    0.55,
    2.4,
  );

  const capabilities: LocomotionCapabilities = {
    bipedal: legNodeIds.length >= 2,
    legChainCount: legNodeIds.length,
    armChainCount: armNodeIds.length,
    legLength: rawLegH,
    totalHeight,
    massIndex,
    headMassRatio: clamp(baseHeadH / totalHeight, 0.1, 0.45),
    hasTail: tailNodeIds.length > 0,
    hasCape,
    hasHorns: hornNodes.length > 0,
    digitigrade: s.legStyle === 'digitigrade',
    armNodeIds,
    legNodeIds,
    tailNodeIds,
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

export function getArmChainNodes(nodes: AnatomyNode[]): AnatomyNode[] {
  return nodes.filter((n) => n.family === 'arm');
}

export function getSocketBoneDirection(a: Vec3, b: Vec3): Vec3 {
  return normalize3(sub3(b, a));
}
