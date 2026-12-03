import type {
  AnatomyNode,
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  Vec3,
} from '../domain/types';
import { chainSkinWeights } from '../rigging/skeleton';
import { ATLAS_REGIONS, SKELETAL_SKIN_SUBREGIONS } from '../textures/atlasLayout';
import type { DetailSegments } from './body';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { add3, clamp, lerp, lerp3, normalize3, scale3, sub3 } from './math';

function boneIdx(skel: CompiledSkeleton, id: string, fallback = 0): number {
  return id in skel.idToIndex ? skel.idToIndex[id] : fallback;
}

/**
 * Builds an authentic PS1 / retro low-poly skeletal body with true hollow ("vazado") architecture:
 * - Continuous 3D cervical + thoracic + lumbar vertebral column visible INSIDE the chest
 * - Open-ended DoubleSide thoracic ribcage shell mapped to alpha-cutout rib UV sub-tile
 * - Sculpted 3D clavicles bridging sternum to shoulder joints
 * - Open-top pelvic bowl with flared ilium wings & alpha-cutout obturator foramina
 * - Slender skeletal limbs with flared epiphysis joints, alpha-cutout dual-bone forearm/shin slits,
 *   sculpted patellae, and fanned alpha-cutout skeletal hands & feet.
 */
export function buildSkeletalBodyGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  seg: DetailSegments,
): void {
  const p = def.proportions;
  const totalH = morph.capabilities.totalHeight;
  const scaleH = totalH / 1.75;

  const pelvisBone = boneIdx(skel, 'torso_main/pelvis');
  const spineBone = boneIdx(skel, 'torso_main/spine', pelvisBone);
  const chestBone = boneIdx(skel, 'torso_main/chest', spineBone);
  const neckBone = boneIdx(skel, 'head_primary/neck', chestBone);

  const pelvisY = morph.metrics.pelvisY;
  const torsoTopY = morph.metrics.torsoTopY;
  const torsoH = torsoTopY - pelvisY;
  const leanZ = p.postureLean * torsoH * 0.38;

  const chestW = clamp(0.158 * scaleH * p.shoulderWidth, 0.09, 0.4);
  const chestD = clamp(0.104 * scaleH * p.chestDepth, 0.068, 0.26);
  const waistW = clamp(0.114 * scaleH * p.waistWidth, 0.072, 0.3);
  const hipW = clamp(0.132 * scaleH * p.hipWidth, 0.08, 0.33);
  const hipD = clamp(0.092 * scaleH * (0.8 + p.chestDepth * 0.2), 0.06, 0.23);

  const isLow = seg.torsoRadial <= 8;
  const torsoChain = [pelvisBone, spineBone, chestBone, neckBone];
  const torsoStops = [0.26, 0.6, 0.9];
  const ribRadial = seg.torsoRadial;
  const spineRadial = isLow ? 4 : Math.max(4, Math.min(7, seg.limbRadial));

  // Keep primary torso part id 'body_torso' for subgraph hash & validation continuity
  builder.beginPart('body_torso', 'Esqueleto (Tronco)', 'torso_main', 'body');

  // --- 1A. CONTINUOUS 3D VERTEBRAL COLUMN (Sacrum -> Lumbar -> Thoracic inside ribcage -> Cervical neck) ---
  const spineR = clamp(0.025 * scaleH * (0.78 + p.neckThickness * 0.22), 0.017, 0.055);
  const neckTopY = morph.metrics.headCenterY - morph.metrics.headRadiusY * 0.46;
  const allSpineStations: Array<{
    y: number;
    z: number;
    rx: number;
    rz: number;
    v: number;
    t: number;
  }> = [
    // Sacrum root inside pelvis
    { y: pelvisY - torsoH * 0.04, z: -chestD * 0.22, rx: spineR * 1.35, rz: spineR * 1.05, v: 0.0, t: 0.04 },
    // Lower lumbar (L5)
    { y: pelvisY + torsoH * 0.14, z: leanZ * 0.12 - chestD * 0.1, rx: spineR * 1.18, rz: spineR * 1.12, v: 0.14, t: 0.18 },
    // Mid lumbar lordosis (L3 — visibly exposed in waist gap!)
    { y: pelvisY + torsoH * 0.28, z: leanZ * 0.28 - chestD * 0.04, rx: spineR * 1.02, rz: spineR * 1.06, v: 0.28, t: 0.32 },
    // Lower thoracic (T12)
    { y: pelvisY + torsoH * 0.44, z: leanZ * 0.45 - chestD * 0.18, rx: spineR * 1.08, rz: spineR * 1.1, v: 0.42, t: 0.48 },
    // Mid thoracic kyphosis (T7 — visible INSIDE the hollow alpha-cutout ribcage!)
    { y: pelvisY + torsoH * 0.64, z: leanZ * 0.66 - chestD * 0.34, rx: spineR * 1.04, rz: spineR * 1.08, v: 0.58, t: 0.68 },
    // Upper thoracic (T2)
    { y: pelvisY + torsoH * 0.84, z: leanZ * 0.86 - chestD * 0.24, rx: spineR * 0.96, rz: spineR * 0.98, v: 0.74, t: 0.84 },
    // Cervical base (C7)
    { y: torsoTopY + 0.005 * scaleH, z: leanZ * 0.98 - chestD * 0.08, rx: spineR * 0.92, rz: spineR * 0.92, v: 0.84, t: 0.92 },
    // Mid cervical neck (C4)
    { y: lerp(torsoTopY, neckTopY, 0.52), z: leanZ * 1.01 - chestD * 0.04, rx: spineR * 0.84, rz: spineR * 0.86, v: 0.92, t: 0.98 },
    // Atlas (C1) entering skull foramen magnum
    { y: neckTopY, z: leanZ * 1.03 - chestD * 0.04, rx: spineR * 0.96, rz: spineR * 0.94, v: 1.0, t: 1.0 },
  ];
  const spineStations = isLow
    ? [allSpineStations[0], allSpineStations[2], allSpineStations[4], allSpineStations[6], allSpineStations[8]]
    : allSpineStations;

  const spineRings: LoftRing[] = spineStations.map((st, idx) => ({
    center: [0, st.y, st.z],
    rx: st.rx,
    rz: st.rz,
    exponent: 0.88,
    twist: Math.PI,
    vCoord: st.v,
    // Subtle posterior spinous process ridge on back of vertebrae
    profileMod: (theta) => {
      const back = Math.pow(Math.max(0, -Math.cos(theta)), 3);
      const discPulse = idx % 2 === 0 ? 1.06 : 0.94;
      return discPulse + back * 0.24;
    },
    influences:
      st.t >= 0.96
        ? [{ boneIndex: neckBone, weight: 1 }]
        : chainSkinWeights(st.t, torsoChain, torsoStops, 0.11),
  }));

  builder.addLoft({
    rings: spineRings,
    radialSegments: spineRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.spine.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: spineBone,
  });

  // --- 1B. HOLLOW SCULPTED RIBCAGE SHELL (DoubleSide + Alpha-Cutout intercostal spaces!) ---
  const ribcageRings: LoftRing[] = [
    // Lower costal margin (open bottom so interior cavity & spine are visible from below)
    {
      center: [0, pelvisY + torsoH * 0.39, leanZ * 0.4 + 0.008 * scaleH],
      rx: lerp(waistW, chestW, 0.34),
      rz: chestD * 0.86,
      exponent: 0.86,
      twist: Math.PI,
      vCoord: 0.0,
      tiltZ: -0.16,
      profileMod: (theta) => {
        const backSpineDip = Math.pow(Math.max(0, -Math.cos(theta)), 4) * 0.14;
        return 1 - backSpineDip;
      },
      influences: chainSkinWeights(0.45, torsoChain, torsoStops, 0.12),
    },
    // Mid-lower false ribs widening out
    {
      center: [0, pelvisY + torsoH * 0.54, leanZ * 0.56 + 0.012 * scaleH],
      rx: lerp(waistW, chestW, 0.72),
      rz: chestD * 0.99,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.28,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const backDip = Math.pow(Math.max(0, -Math.cos(theta)), 4) * 0.14;
        return 1 + front * 0.06 - backDip;
      },
      influences: chainSkinWeights(0.62, torsoChain, torsoStops, 0.12),
    },
    // Broadest mid-thoracic ribcage barrel
    {
      center: [0, pelvisY + torsoH * 0.72, leanZ * 0.74 + 0.01 * scaleH],
      rx: chestW * 0.96,
      rz: chestD * 1.03,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 0.58,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const backDip = Math.pow(Math.max(0, -Math.cos(theta)), 4) * 0.15;
        return 1 + front * 0.05 - backDip;
      },
      influences: chainSkinWeights(0.76, torsoChain, torsoStops, 0.1),
    },
    // Upper thoracic cage tapering under clavicles
    {
      center: [0, pelvisY + torsoH * 0.87, leanZ * 0.88 + 0.002 * scaleH],
      rx: chestW * 0.93,
      rz: chestD * 0.82,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.84,
      tiltZ: 0.12,
      profileMod: (theta) => 1 - Math.pow(Math.max(0, -Math.cos(theta)), 4) * 0.12,
      influences: [{ boneIndex: chestBone, weight: 1 }],
    },
    // Superior thoracic aperture (OPEN top around cervical spine!)
    {
      center: [0, torsoTopY - torsoH * 0.01, leanZ * 0.96 - 0.006 * scaleH],
      rx: chestW * 0.68,
      rz: chestD * 0.54,
      exponent: 0.9,
      twist: Math.PI,
      vCoord: 1.0,
      tiltZ: 0.1,
      influences: [{ boneIndex: chestBone, weight: 1 }],
    },
  ];

  builder.addLoft({
    rings: isLow ? [ribcageRings[0], ribcageRings[2], ribcageRings[3], ribcageRings[4]] : ribcageRings,
    radialSegments: ribRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.ribcage.uv,
    capStart: false,
    capEnd: false,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: chestBone,
  });

  // --- 1C. SCULPTED 3D CLAVICLES (Collarbones bridging manubrium to shoulder joints) ---
  const clavY = torsoTopY - torsoH * 0.04;
  const clavZ = leanZ * 0.94 + chestD * 0.36;
  const clavR = clamp(0.015 * scaleH, 0.01, 0.032);
  for (const sign of [-1, 1] as const) {
    const shSocket = morph.socketMap[`torso_main:shoulder_${sign > 0 ? 'l' : 'r'}`];
    const outerPos: Vec3 = shSocket
      ? [shSocket.position[0] + sign * 0.006 * scaleH, shSocket.position[1] + 0.015 * scaleH, shSocket.position[2]]
      : [sign * chestW * 1.1, clavY + 0.01 * scaleH, leanZ * 0.9];
    const innerPos: Vec3 = [sign * 0.01 * scaleH, clavY - 0.012 * scaleH, clavZ];
    const midPos: Vec3 = [
      lerp(innerPos[0], outerPos[0], 0.5),
      lerp(innerPos[1], outerPos[1], 0.58) + 0.008 * scaleH,
      lerp(innerPos[2], outerPos[2], 0.44) + 0.014 * scaleH,
    ];
    builder.addLoft({
      rings: isLow
        ? [
            { center: innerPos, rx: clavR * 1.15, rz: clavR * 1.0, vCoord: 0.0, influences: [{ boneIndex: chestBone, weight: 1 }] },
            { center: outerPos, rx: clavR * 1.3, rz: clavR * 1.2, vCoord: 1.0, influences: [{ boneIndex: chestBone, weight: 1 }] },
          ]
        : [
            { center: innerPos, rx: clavR * 1.15, rz: clavR * 1.0, vCoord: 0.0, influences: [{ boneIndex: chestBone, weight: 1 }] },
            { center: midPos, rx: clavR * 0.85, rz: clavR * 0.8, vCoord: 0.5, influences: [{ boneIndex: chestBone, weight: 1 }] },
            { center: outerPos, rx: clavR * 1.35, rz: clavR * 1.25, vCoord: 1.0, influences: [{ boneIndex: chestBone, weight: 1 }] },
          ],
      radialSegments: Math.max(4, Math.min(6, seg.limbRadial - 1)),
      uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: chestBone,
    });
  }

  // --- 1D. SCULPTED HOLLOW PELVIC BOWL (Flared ilium wings + obturator foramina cutouts) ---
  const pelvisRings: LoftRing[] = [
    // Narrow pubic symphysis & ischial bottom rim (open underside!)
    {
      center: [0, pelvisY - torsoH * 0.12, -0.008 * scaleH],
      rx: hipW * 0.48,
      rz: hipD * 0.58,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 0.0,
      influences: [{ boneIndex: pelvisBone, weight: 1 }],
    },
    // Acetabulum / hip socket level
    {
      center: [0, pelvisY - torsoH * 0.01, -0.004 * scaleH],
      rx: hipW * 0.82,
      rz: hipD * 0.82,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 0.34,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        return 1 - front * 0.08;
      },
      influences: [{ boneIndex: pelvisBone, weight: 1 }],
    },
    // Flared mid-ilium wings
    {
      center: [0, pelvisY + torsoH * 0.1, 0.002 * scaleH],
      rx: hipW * 1.02,
      rz: hipD * 0.9,
      exponent: 0.8,
      twist: Math.PI,
      vCoord: 0.7,
      tiltZ: -0.14,
      profileMod: (theta) => {
        const side = Math.pow(Math.abs(Math.sin(theta)), 1.6);
        const frontDip = Math.pow(Math.max(0, Math.cos(theta)), 2);
        return 1 + side * 0.09 - frontDip * 0.1;
      },
      influences: [{ boneIndex: pelvisBone, weight: 1 }],
    },
    // Iliac crest upper rim (OPEN bowl top revealing sacrum & lumbar spine!)
    {
      center: [0, pelvisY + torsoH * 0.175, -0.008 * scaleH],
      rx: hipW * 1.04,
      rz: hipD * 0.8,
      exponent: 0.86,
      twist: Math.PI,
      vCoord: 1.0,
      tiltZ: -0.2,
      profileMod: (theta) => {
        const side = Math.pow(Math.abs(Math.sin(theta)), 1.6);
        const frontDip = Math.pow(Math.max(0, Math.cos(theta)), 2);
        return 0.96 + side * 0.14 - frontDip * 0.16;
      },
      influences: [{ boneIndex: pelvisBone, weight: 1 }],
    },
  ];

  builder.addLoft({
    rings: isLow ? [pelvisRings[0], pelvisRings[1], pelvisRings[3]] : pelvisRings,
    radialSegments: ribRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.pelvis.uv,
    capStart: false,
    capEnd: false,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: pelvisBone,
  });

  builder.endPart();

  // --- 2. SKELETAL ARMS (Humerus + Dual-Bone Alpha-Cutout Forearm + Cutout Bony Hand) ---
  const armNodes = morph.nodes.filter((n) => n.family === 'arm');
  for (const armNode of armNodes) {
    buildSkeletalArmLimb(builder, armNode, def, skel, seg.limbRadial, scaleH);
  }

  // --- 3. SKELETAL LEGS (Trochanter Femur + Patella + Dual-Bone Alpha-Cutout Shin + Bony Foot) ---
  const legNodes = morph.nodes.filter((n) => n.family === 'leg');
  for (const legNode of legNodes) {
    buildSkeletalLegLimb(builder, legNode, def, skel, seg.limbRadial, scaleH);
  }
}

function buildSkeletalArmLimb(
  builder: ProceduralMeshBuilder,
  node: AnatomyNode,
  def: CharacterDefinition,
  skel: CompiledSkeleton,
  radialSegments: number,
  scaleH: number,
): void {
  const upperBone = skel.bones[boneIdx(skel, `${node.id}/upper_arm`)];
  const foreBone = skel.bones[boneIdx(skel, `${node.id}/forearm`)];
  const handBone = skel.bones[boneIdx(skel, `${node.id}/hand`)];
  if (!upperBone || !foreBone || !handBone) return;

  const sign = node.side === 'left' ? 1 : -1;
  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.armThickness;
  const handScale = clamp(def.proportions.handScale ?? 1.0, 0.75, 1.4);
  const boneR = clamp(0.0175 * scaleH * (0.65 + thick * 0.35), 0.011, 0.042);

  const p0 = upperBone.head;
  const pElbow = upperBone.tail;
  const pWrist = foreBone.tail;
  const pTip = handBone.tail;

  const boneRadial = Math.max(4, Math.min(7, radialSegments - 1));
  const dualRadial = Math.max(6, Math.min(10, radialSegments + 1));

  builder.beginPart(`limb_${node.id}`, node.label, node.id, 'limb');

  // 1. HUMERUS (flared humeral head -> slender tapered bone shaft -> flared distal elbow condyles)
  const humerusRings: LoftRing[] = [
    {
      center: [p0[0] - sign * boneR * 0.42, p0[1] + boneR * 0.46, p0[2]],
      rx: boneR * 1.56,
      rz: boneR * 1.48,
      exponent: 0.92,
      vCoord: 0.0,
      influences: [{ boneIndex: upperBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, pElbow, 0.14),
      rx: boneR * 1.15,
      rz: boneR * 1.1,
      exponent: 0.94,
      vCoord: 0.16,
      influences: [{ boneIndex: upperBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, pElbow, 0.52),
      rx: boneR * 0.84,
      rz: boneR * 0.86,
      exponent: 0.96,
      vCoord: 0.52,
      influences: [{ boneIndex: upperBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, pElbow, 0.86),
      rx: boneR * 1.18,
      rz: boneR * 0.96,
      exponent: 0.88,
      vCoord: 0.86,
      influences: [
        { boneIndex: upperBone.index, weight: 0.78 },
        { boneIndex: foreBone.index, weight: 0.22 },
      ],
    },
    {
      center: pElbow,
      rx: boneR * 1.42,
      rz: boneR * 1.16,
      exponent: 0.84,
      vCoord: 1.0,
      influences: [
        { boneIndex: upperBone.index, weight: 0.5 },
        { boneIndex: foreBone.index, weight: 0.5 },
      ],
    },
  ];
  const isLow = radialSegments <= 5;
  builder.addLoft({
    rings: isLow ? [humerusRings[0], humerusRings[2], humerusRings[4]] : humerusRings,
    radialSegments: boneRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: upperBone.index,
  });

  // 2. FOREARM: RADIUS + ULNA (flattened dual-bone loft with aligned front/back alpha cutout slit!)
  const forearmRings: LoftRing[] = [
    {
      center: pElbow,
      rx: boneR * 1.38,
      rz: boneR * 1.04,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 0.0,
      influences: [
        { boneIndex: upperBone.index, weight: 0.35 },
        { boneIndex: foreBone.index, weight: 0.65 },
      ],
    },
    {
      center: lerp3(pElbow, pWrist, 0.24),
      rx: boneR * 1.36,
      rz: boneR * 0.74,
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.24,
      influences: [{ boneIndex: foreBone.index, weight: 1 }],
    },
    {
      center: lerp3(pElbow, pWrist, 0.76),
      rx: boneR * 1.24,
      rz: boneR * 0.68,
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.76,
      influences: [{ boneIndex: foreBone.index, weight: 1 }],
    },
    {
      center: pWrist,
      rx: boneR * 1.32,
      rz: boneR * 0.84,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 1.0,
      influences: [
        { boneIndex: foreBone.index, weight: 0.35 },
        { boneIndex: handBone.index, weight: 0.65 },
      ],
    },
  ];
  builder.addLoft({
    rings: isLow ? [forearmRings[0], forearmRings[1], forearmRings[3]] : forearmRings,
    radialSegments: dualRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.dualBone.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: foreBone.index,
  });

  // 3. SKELETAL HAND FAN (fanned metacarpals + 4 alpha-cutout phalangeal finger bones)
  const handRings: LoftRing[] = [
    {
      center: pWrist,
      rx: boneR * 1.24 * handScale,
      rz: boneR * 0.68 * handScale,
      exponent: 0.8,
      twist: Math.PI,
      vCoord: 0.0,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
    {
      center: lerp3(pWrist, pTip, 0.36),
      rx: boneR * 1.85 * handScale,
      rz: boneR * 0.56 * handScale,
      exponent: 0.72,
      twist: Math.PI,
      vCoord: 0.36,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
    {
      center: lerp3(pWrist, pTip, 0.72),
      rx: boneR * 2.15 * handScale,
      rz: boneR * 0.44 * handScale,
      exponent: 0.7,
      twist: Math.PI,
      vCoord: 0.74,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
    {
      center: pTip,
      rx: boneR * 1.9 * handScale,
      rz: boneR * 0.24 * handScale,
      exponent: 0.72,
      twist: Math.PI,
      vCoord: 1.0,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
  ];
  builder.addLoft({
    rings: isLow ? [handRings[0], handRings[2], handRings[3]] : handRings,
    radialSegments: dualRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.handFoot.uv,
    capStart: true,
    capEnd: false,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: handBone.index,
  });

  // 4. SKELETAL OPPOSABLE THUMB BONE
  const handDir = normalize3(sub3(pTip, pWrist), [0, -1, 0]);
  const handLen = Math.hypot(pTip[0] - pWrist[0], pTip[1] - pWrist[1], pTip[2] - pWrist[2]);
  const thumbBase = add3(
    lerp3(pWrist, pTip, 0.22),
    [-sign * boneR * 0.85 * handScale, 0, boneR * 0.55 * handScale],
  );
  const thumbMid = add3(
    thumbBase,
    add3(scale3(handDir, handLen * 0.28), [-sign * boneR * 0.72 * handScale, 0, boneR * 0.85 * handScale]),
  );
  const thumbTip = add3(
    thumbMid,
    add3(scale3(handDir, handLen * 0.28), [-sign * boneR * 0.32 * handScale, 0, boneR * 0.5 * handScale]),
  );
  const thumbR = boneR * 0.42 * handScale;
  builder.addLoft({
    rings: isLow
      ? [
          { center: thumbBase, rx: thumbR * 1.25, rz: thumbR * 1.15, vCoord: 0.0, influences: [{ boneIndex: handBone.index, weight: 1 }] },
          { center: thumbTip, rx: thumbR * 0.52, rz: thumbR * 0.48, vCoord: 1.0, influences: [{ boneIndex: handBone.index, weight: 1 }] },
        ]
      : [
          { center: thumbBase, rx: thumbR * 1.25, rz: thumbR * 1.15, vCoord: 0.0, influences: [{ boneIndex: handBone.index, weight: 1 }] },
          { center: thumbMid, rx: thumbR * 0.85, rz: thumbR * 0.8, vCoord: 0.55, influences: [{ boneIndex: handBone.index, weight: 1 }] },
          { center: thumbTip, rx: thumbR * 0.52, rz: thumbR * 0.48, vCoord: 1.0, influences: [{ boneIndex: handBone.index, weight: 1 }] },
        ],
    radialSegments: 4,
    uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: handBone.index,
  });

  builder.endPart();
}

function buildSkeletalLegLimb(
  builder: ProceduralMeshBuilder,
  node: AnatomyNode,
  def: CharacterDefinition,
  skel: CompiledSkeleton,
  radialSegments: number,
  scaleH: number,
): void {
  const thighBone = skel.bones[boneIdx(skel, `${node.id}/thigh`)];
  const shinBone = skel.bones[boneIdx(skel, `${node.id}/shin`)];
  const footBone = skel.bones[boneIdx(skel, `${node.id}/foot`)];
  if (!thighBone || !shinBone || !footBone) return;

  const sign = node.side === 'left' ? 1 : -1;
  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.legThickness;
  const footScale = clamp(def.proportions.footScale ?? 1.0, 0.75, 1.4);
  const boneR = clamp(0.024 * scaleH * (0.65 + thick * 0.35), 0.015, 0.056);

  const pHip = thighBone.head;
  const pKnee = thighBone.tail;
  const pAnkle = shinBone.tail;
  const pToe = footBone.tail;

  const boneRadial = Math.max(4, Math.min(7, radialSegments - 1));
  const dualRadial = Math.max(6, Math.min(10, radialSegments + 1));

  builder.beginPart(`limb_${node.id}`, node.label, node.id, 'limb');

  // 1. FEMUR (greater trochanter lateral flare -> slender femur shaft -> flared femoral condyles)
  const trochanterPos: Vec3 = [pHip[0] + sign * boneR * 1.15, pHip[1] - 0.012 * scaleH, pHip[2]];
  const femurRings: LoftRing[] = [
    // Femoral head inside pelvis acetabulum
    {
      center: [pHip[0] - sign * boneR * 0.45, pHip[1] + 0.015 * scaleH, pHip[2]],
      rx: boneR * 1.35,
      rz: boneR * 1.32,
      exponent: 0.92,
      vCoord: 0.0,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Lateral greater trochanter flare (signature skeleton hip silhouette!)
    {
      center: trochanterPos,
      rx: boneR * 1.52,
      rz: boneR * 1.24,
      exponent: 0.86,
      vCoord: 0.14,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Mid-femur slender bone shaft
    {
      center: lerp3(trochanterPos, pKnee, 0.46),
      rx: boneR * 0.88,
      rz: boneR * 0.92,
      exponent: 0.95,
      vCoord: 0.48,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Distal shaft flaring toward condyles
    {
      center: lerp3(trochanterPos, pKnee, 0.84),
      rx: boneR * 1.18,
      rz: boneR * 1.1,
      exponent: 0.88,
      vCoord: 0.84,
      influences: [
        { boneIndex: thighBone.index, weight: 0.78 },
        { boneIndex: shinBone.index, weight: 0.22 },
      ],
    },
    // Flared femoral condyles at knee
    {
      center: pKnee,
      rx: boneR * 1.48,
      rz: boneR * 1.34,
      exponent: 0.82,
      vCoord: 1.0,
      influences: [
        { boneIndex: thighBone.index, weight: 0.5 },
        { boneIndex: shinBone.index, weight: 0.5 },
      ],
    },
  ];
  const isLow = radialSegments <= 5;
  builder.addLoft({
    rings: isLow ? [femurRings[0], femurRings[1], femurRings[2], femurRings[4]] : femurRings,
    radialSegments: boneRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: thighBone.index,
  });

  // 2. SCULPTED BONY PATELLA (Kneecap — omitted on ultra-low PS1 budget where condyles define knee)
  if (!isLow) {
    const patellaR = boneR * 0.78;
    const patellaInf = [
      { boneIndex: thighBone.index, weight: 0.55 },
      { boneIndex: shinBone.index, weight: 0.45 },
    ];
    builder.addLoft({
      rings: [
        { center: [pKnee[0], pKnee[1] - patellaR * 0.9, pKnee[2] + boneR * 1.24], rx: patellaR * 0.58, rz: patellaR * 0.36, vCoord: 0.0, influences: patellaInf },
        { center: [pKnee[0], pKnee[1] + patellaR * 0.08, pKnee[2] + boneR * 1.48], rx: patellaR * 0.92, rz: patellaR * 0.52, vCoord: 0.55, influences: patellaInf },
        { center: [pKnee[0], pKnee[1] + patellaR * 0.92, pKnee[2] + boneR * 1.22], rx: patellaR * 0.52, rz: patellaR * 0.34, vCoord: 1.0, influences: patellaInf },
      ],
      radialSegments: Math.max(4, Math.min(6, boneRadial)),
      uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: thighBone.index,
    });
  }

  // 3. SHIN: TIBIA + FIBULA (dual-bone loft with aligned front/back alpha-cutout vertical gap!)
  const shinRings: LoftRing[] = [
    {
      center: pKnee,
      rx: boneR * 1.44,
      rz: boneR * 1.2,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 0.0,
      influences: [
        { boneIndex: thighBone.index, weight: 0.35 },
        { boneIndex: shinBone.index, weight: 0.65 },
      ],
    },
    {
      center: lerp3(pKnee, pAnkle, 0.22),
      rx: boneR * 1.38,
      rz: boneR * 0.82,
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.22,
      influences: [{ boneIndex: shinBone.index, weight: 1 }],
    },
    {
      center: lerp3(pKnee, pAnkle, 0.78),
      rx: boneR * 1.18,
      rz: boneR * 0.72,
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.78,
      influences: [{ boneIndex: shinBone.index, weight: 1 }],
    },
    {
      center: pAnkle,
      rx: boneR * 1.26,
      rz: boneR * 0.92,
      exponent: 0.82,
      twist: Math.PI,
      vCoord: 1.0,
      influences: [
        { boneIndex: shinBone.index, weight: 0.4 },
        { boneIndex: footBone.index, weight: 0.6 },
      ],
    },
  ];
  builder.addLoft({
    rings: isLow ? [shinRings[0], shinRings[1], shinRings[3]] : shinRings,
    radialSegments: dualRadial,
    uvRect: SKELETAL_SKIN_SUBREGIONS.dualBone.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: shinBone.index,
  });

  // 4. SKELETAL FOOT (tapered claw for arachnid, bare bony foot, or regular footwear)
  const footwear = def.style.footwear;
  if (def.proportions.bodyPlan === 'arachnid' || node.parentConnection?.socketId.includes('arachnid_hip')) {
    builder.addLoft({
      rings: [
        {
          center: pAnkle,
          rx: boneR * 0.85,
          rz: boneR * 0.8,
          exponent: 0.84,
          vCoord: 0.0,
          influences: [{ boneIndex: footBone.index, weight: 1 }],
        },
        {
          center: [pToe[0], Math.max(0.004, pToe[1]), pToe[2]],
          rx: boneR * 0.18,
          rz: boneR * 0.18,
          exponent: 0.94,
          vCoord: 1.0,
          influences: [{ boneIndex: footBone.index, weight: 1 }],
        },
      ],
      radialSegments: boneRadial,
      uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: footBone.index,
    });
    builder.endPart();
    return;
  }
  const footH = Math.max(pAnkle[1] * 0.88, 0.05 * scaleH);
  const footW = boneR * 1.85 * footScale;
  const heelZ = pAnkle[2] - footW * 0.56;
  const toeZ = Math.max(pToe[2], pAnkle[2] + footW * 2.15);

  if (footwear === 'none') {
    const flatBottom = (theta: number) => 1 - Math.max(0, -Math.cos(theta)) * 0.14;
    const skelFootRings: LoftRing[] = [
      // Calcaneus (heel bone)
      {
        center: [pAnkle[0], footH * 0.42, heelZ],
        rx: footW * 0.62,
        rz: footH * 0.42,
        exponent: 0.8,
        twist: Math.PI,
        vCoord: 0.0,
        profileMod: flatBottom,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Talus / instep arch
      {
        center: [pAnkle[0], footH * 0.5, pAnkle[2] + (toeZ - pAnkle[2]) * 0.18],
        rx: footW * 0.78,
        rz: footH * 0.48,
        exponent: 0.78,
        twist: Math.PI,
        vCoord: 0.28,
        profileMod: flatBottom,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Metatarsal bridge fanning forward
      {
        center: [pAnkle[0], footH * 0.34, pAnkle[2] + (toeZ - pAnkle[2]) * 0.56],
        rx: footW * 0.94,
        rz: footH * 0.32,
        exponent: 0.74,
        twist: Math.PI,
        vCoord: 0.6,
        profileMod: flatBottom,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Phalanges / skeletal toes resting cleanly on floor
      {
        center: [pAnkle[0], footH * 0.2, toeZ],
        rx: footW * 0.88,
        rz: footH * 0.18,
        exponent: 0.72,
        twist: Math.PI,
        vCoord: 1.0,
        profileMod: flatBottom,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
    ];
    builder.addLoft({
      rings: isLow ? [skelFootRings[0], skelFootRings[2], skelFootRings[3]] : skelFootRings,
      radialSegments: dualRadial,
      uvRect: SKELETAL_SKIN_SUBREGIONS.handFoot.uv,
      capStart: true,
      capEnd: false,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: footBone.index,
    });
  } else {
    // Dressed skeleton wearing boots / shoes / greaves
    const footUv = footwear === 'hooves' ? ATLAS_REGIONS.accent.uv : ATLAS_REGIONS.footwear.uv;
    const flatBottomMod = (theta: number) => 1 - Math.max(0, -Math.cos(theta)) * 0.08;
    const shoeW = clamp(0.068 * scaleH * thick, 0.036, 0.14) * 0.68 * footScale;
    builder.addLoft({
      rings: [
        { center: [pAnkle[0], footH * 0.44, heelZ], rx: shoeW * 0.8, rz: footH * 0.44, exponent: 0.84, vCoord: 0.0, profileMod: flatBottomMod, influences: [{ boneIndex: footBone.index, weight: 1 }] },
        { center: [pAnkle[0], footH * 0.56, pAnkle[2] + (toeZ - pAnkle[2]) * 0.16], rx: shoeW * 0.92, rz: footH * 0.54, exponent: 0.8, vCoord: 0.3, profileMod: flatBottomMod, influences: [{ boneIndex: footBone.index, weight: 1 }] },
        { center: [pAnkle[0], footH * 0.44, pAnkle[2] + (toeZ - pAnkle[2]) * 0.58], rx: shoeW * 1.0, rz: footH * 0.42, exponent: 0.78, vCoord: 0.68, profileMod: flatBottomMod, influences: [{ boneIndex: footBone.index, weight: 1 }] },
        { center: [pAnkle[0], footH * 0.26, toeZ], rx: shoeW * 0.7, rz: footH * 0.24, exponent: 0.82, vCoord: 1.0, influences: [{ boneIndex: footBone.index, weight: 1 }] },
      ],
      radialSegments,
      uvRect: footUv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: footBone.index,
    });
  }

  builder.endPart();
}

/**
 * Builds a true 3D anatomical PS1 skull (upper cranium + deeply recessed orbits + zygomatic arches
 * + pinched maxilla) paired with a SEPARATE U-shaped 3D mandible jawbone leaving a genuine hollow
 * space behind the chin and around the cervical spine (just like classic PS1 skeletons!).
 */
export function buildSkeletalSkullGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  headBoneIndex: number,
  center: Vec3,
  radii: Vec3,
  headRadial: number,
): void {
  const [cx, cy, cz] = center;
  const [rx, ry, rz] = radii;
  const f = def.facial;
  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];
  const jawScale = clamp(f.jawWidth, 0.65, 1.4);
  const chinScale = clamp(f.chinLength ?? 1.0, 0.7, 1.35);
  const cheek = clamp(f.cheekboneProminence ?? 0.55, 0, 1);
  const brow = clamp(f.browRidge, 0, 1);

  const makeSkullMod = (
    orbitDepth: number,
    cheekLift: number,
    browBoost: number,
    templePinch: number,
    occipitalFull: number,
  ) => {
    return (theta: number) => {
      const front = Math.max(0, Math.cos(theta));
      const absSin = Math.abs(Math.sin(theta));
      const back = Math.max(0, -Math.cos(theta));
      // Deep orbital hollows around ±26° from front center
      const eyeRegion = Math.exp(-Math.pow((absSin - 0.43) / 0.21, 2)) * front;
      // Zygomatic arches flaring at ±52°
      const cheekRegion = Math.exp(-Math.pow((absSin - 0.74) / 0.2, 2)) * Math.pow(front, 0.55);
      // Temporal fossa pinch at ±78°
      const templeRegion = Math.exp(-Math.pow((absSin - 0.94) / 0.16, 2));
      return (
        1 -
        eyeRegion * orbitDepth +
        cheekRegion * cheekLift +
        Math.pow(front, 2) * browBoost -
        templeRegion * templePinch +
        back * occipitalFull
      );
    };
  };

  // --- 1. UPPER CRANIUM + MAXILLA (clean forward-facing orbital plane so sockets are big & readable!) ---
  const craniumRings: LoftRing[] = [
    // 0: Upper dental arch / maxilla bottom (palate closes cleanly underneath)
    {
      center: [cx, cy - ry * 0.46, cz + rz * 0.24],
      rx: rx * 0.46 * (0.82 + jawScale * 0.18),
      rz: rz * 0.48,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.21,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        return 1 + front * 0.12;
      },
      influences: headInf,
    },
    // 1: Mid-maxilla / nasal sill (pinched inward below cheekbones)
    {
      center: [cx, cy - ry * 0.31, cz + rz * 0.18],
      rx: rx * 0.56,
      rz: rz * 0.62,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.31,
      profileMod: makeSkullMod(0.02, 0.08 + cheek * 0.1, 0.05, 0.06, -0.06),
      influences: headInf,
    },
    // 2: Sculpted zygomatic cheekbones + occipital skull base
    {
      center: [cx, cy - ry * 0.12, cz + rz * 0.04],
      rx: rx * 0.9,
      rz: rz * 0.85,
      exponent: 0.86,
      twist: Math.PI,
      vCoord: 0.42,
      profileMod: makeSkullMod(0.04, 0.11 + cheek * 0.1, 0.02, 0.07, -0.02),
      influences: headInf,
    },
    // 3: Open forward-facing orbital socket plane (gentle sculptural recess, zero overhanging cliff!)
    {
      center: [cx, cy + ry * 0.08, cz + rz * 0.01],
      rx: rx * 0.95,
      rz: rz * 0.93,
      exponent: 0.86,
      twist: Math.PI,
      vCoord: 0.54,
      profileMod: makeSkullMod(0.08, 0.06 + cheek * 0.06, 0.0, 0.09, 0.05),
      influences: headInf,
    },
    // 4: Sculpted supraorbital brow ridge (smoothly framed above orbits)
    {
      center: [cx, cy + ry * 0.3, cz - rz * 0.01],
      rx: rx * 0.99,
      rz: rz * 0.97,
      exponent: 0.88,
      twist: Math.PI,
      vCoord: 0.66,
      profileMod: makeSkullMod(0.01, 0.01, 0.04 + brow * 0.065, 0.07, 0.09),
      influences: headInf,
    },
    // 5: Frontal bone + bulging rear occipital vault
    {
      center: [cx, cy + ry * 0.55, cz - rz * 0.04],
      rx: rx * 0.98,
      rz: rz * 1.01,
      exponent: 0.88,
      twist: Math.PI,
      vCoord: 0.78,
      profileMod: makeSkullMod(0, 0, 0.01, 0.03, 0.12),
      influences: headInf,
    },
    // 6: Parietal cranium dome
    {
      center: [cx, cy + ry * 0.8, cz - rz * 0.06],
      rx: rx * 0.84,
      rz: rz * 0.9,
      exponent: 0.9,
      twist: Math.PI,
      vCoord: 0.9,
      influences: headInf,
    },
    // 7: Crown apex
    {
      center: [cx, cy + ry * 0.99, cz - rz * 0.06],
      rx: rx * 0.42,
      rz: rz * 0.46,
      exponent: 0.92,
      twist: Math.PI,
      vCoord: 0.99,
      influences: headInf,
    },
  ];

  const isLowHead = headRadial <= 10;
  builder.addLoft({
    rings: isLowHead
      ? [craniumRings[0], craniumRings[2], craniumRings[3], craniumRings[4], craniumRings[6], craniumRings[7]]
      : craniumRings,
    radialSegments: headRadial,
    uvRect: ATLAS_REGIONS.face.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: headBoneIndex,
  });

  // --- 2. SEPARATE 3D U-SHAPED MANDIBLE (LOWER JAWBONE) SNUGLY FRAMING THE MAXILLA ---
  // Lofted along a horseshoe path: Left TMJ hinge -> Left jaw corner -> Chin -> Right jaw corner -> Right TMJ hinge
  const jawHalfW = rx * 0.58 * (0.78 + jawScale * 0.22);
  const chinY = cy - ry * (0.64 + (chinScale - 1) * 0.14);
  const jawCornerY = cy - ry * 0.48;
  const tmjY = cy - ry * 0.14;
  const chinZ = cz + rz * 0.65;
  const cornerZ = cz + rz * 0.12;
  const tmjZ = cz - rz * 0.1;
  const jawBoneR = Math.min(rx, ry) * 0.142;

  const mandibleRings: LoftRing[] = [
    // Left condyle / TMJ socket under zygomatic arch
    {
      center: [cx + jawHalfW * 0.94, tmjY, tmjZ],
      rx: jawBoneR * 0.72,
      rz: jawBoneR * 0.56,
      exponent: 0.82,
      vCoord: 0.0,
      color: [0.78, 0.74, 0.68],
      influences: headInf,
    },
    // Left mandibular angle (gonial corner)
    {
      center: [cx + jawHalfW * 0.82, jawCornerY, cornerZ],
      rx: jawBoneR * 1.05,
      rz: jawBoneR * 0.64,
      exponent: 0.8,
      vCoord: 0.2,
      color: [0.85, 0.82, 0.76],
      influences: headInf,
    },
    // Left lower jaw body
    {
      center: [cx + jawHalfW * 0.5, lerp(jawCornerY, chinY, 0.76), lerp(cornerZ, chinZ, 0.74)],
      rx: jawBoneR * 1.15,
      rz: jawBoneR * 0.72,
      exponent: 0.78,
      vCoord: 0.36,
      color: [0.94, 0.92, 0.88],
      influences: headInf,
    },
    // Mental protuberance (sculpted bony chin center)
    {
      center: [cx, chinY, chinZ],
      rx: jawBoneR * 1.32,
      rz: jawBoneR * 0.82,
      exponent: 0.76,
      vCoord: 0.5,
      color: [0.98, 0.97, 0.94],
      influences: headInf,
    },
    // Right lower jaw body
    {
      center: [cx - jawHalfW * 0.5, lerp(jawCornerY, chinY, 0.76), lerp(cornerZ, chinZ, 0.74)],
      rx: jawBoneR * 1.15,
      rz: jawBoneR * 0.72,
      exponent: 0.78,
      vCoord: 0.64,
      color: [0.94, 0.92, 0.88],
      influences: headInf,
    },
    // Right mandibular angle
    {
      center: [cx - jawHalfW * 0.82, jawCornerY, cornerZ],
      rx: jawBoneR * 1.05,
      rz: jawBoneR * 0.64,
      exponent: 0.8,
      vCoord: 0.8,
      color: [0.85, 0.82, 0.76],
      influences: headInf,
    },
    // Right condyle / TMJ socket
    {
      center: [cx - jawHalfW * 0.94, tmjY, tmjZ],
      rx: jawBoneR * 0.72,
      rz: jawBoneR * 0.56,
      exponent: 0.82,
      vCoord: 1.0,
      color: [0.78, 0.74, 0.68],
      influences: headInf,
    },
  ];

  builder.addLoft({
    rings: isLowHead
      ? [mandibleRings[0], mandibleRings[1], mandibleRings[3], mandibleRings[5], mandibleRings[6]]
      : mandibleRings,
    radialSegments: isLowHead ? 4 : 6,
    uvRect: SKELETAL_SKIN_SUBREGIONS.solidBone.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: headBoneIndex,
  });
}
