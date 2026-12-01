import type {
  AnatomyNode,
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  TopologyDetailLevel,
  Vec3,
} from '../domain/types';
import { chainSkinWeights } from '../rigging/skeleton';
import { ATLAS_REGIONS } from '../textures/atlasLayout';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { clamp, lerp, lerp3 } from './math';

export interface DetailSegments {
  torsoRadial: number;
  limbRadial: number;
  headRadial: number;
  headStacks: number;
  hornRadial: number;
  tailRadial: number;
  garmentRadial: number;
}

export function getDetailSegments(detail: TopologyDetailLevel): DetailSegments {
  switch (detail) {
    case 'low':
      return {
        torsoRadial: 6,
        limbRadial: 5,
        headRadial: 8,
        headStacks: 6,
        hornRadial: 5,
        tailRadial: 5,
        garmentRadial: 6,
      };
    case 'medium':
      return {
        torsoRadial: 10,
        limbRadial: 8,
        headRadial: 12,
        headStacks: 7,
        hornRadial: 6,
        tailRadial: 6,
        garmentRadial: 10,
      };
    case 'high':
      return {
        torsoRadial: 14,
        limbRadial: 10,
        headRadial: 16,
        headStacks: 9,
        hornRadial: 8,
        tailRadial: 8,
        garmentRadial: 14,
      };
  }
}

function boneIdx(skel: CompiledSkeleton, id: string, fallback = 0): number {
  return id in skel.idToIndex ? skel.idToIndex[id] : fallback;
}

/**
 * Generates core anatomical body meshes (torso, all arm chains, all leg chains, horns, tail).
 * Strictly respects ADR-02 (superelliptical ring lofting, oblique joint cuts, ring concentration at joints)
 * and ADR-04 (subgraph-scoped bone weights preventing cross-limb bleeding).
 */
export function buildBodyGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
): void {
  const seg = getDetailSegments(def.visual.topologyDetail);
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

  const chestW = clamp(0.165 * scaleH * p.shoulderWidth, 0.09, 0.42);
  const chestD = clamp(0.108 * scaleH * p.chestDepth, 0.07, 0.28);
  const waistW = clamp(0.122 * scaleH * p.waistWidth, 0.075, 0.32);
  const waistD = clamp(0.088 * scaleH * (0.75 + p.chestDepth * 0.25), 0.06, 0.24);
  const hipW = clamp(0.135 * scaleH * p.hipWidth, 0.08, 0.34);
  const hipD = clamp(0.098 * scaleH * (0.8 + p.chestDepth * 0.2), 0.065, 0.25);
  const neckR = clamp(Math.min(chestW * 0.36, morph.metrics.headRadiusX * 0.52), 0.036, 0.13);
  const musc = p.musculature;

  // --- 1. TORSO & NECK (with oblique anatomical cuts & pectoral/back profile) ---
  builder.beginPart('body_torso', 'Tronco', 'torso_main', 'body');
  const torsoChain = [pelvisBone, spineBone, chestBone, neckBone];
  const torsoStops = [0.28, 0.62, 0.92];

  const torsoRings: LoftRing[] = [
    // Pelvis base (crotch / glute floor)
    {
      center: [0, pelvisY - torsoH * 0.1, -0.005 * scaleH],
      rx: hipW * 0.72,
      rz: hipD * 0.78,
      exponent: 0.95,
      twist: Math.PI,
      vCoord: 0.0,
      influences: chainSkinWeights(0.0, torsoChain, torsoStops, 0.12),
    },
    // Hip crest
    {
      center: [0, pelvisY + torsoH * 0.05, 0.002 * scaleH],
      rx: hipW * 1.0,
      rz: hipD * 1.02,
      exponent: 0.92,
      twist: Math.PI,
      vCoord: 0.16,
      tiltZ: -0.08,
      influences: chainSkinWeights(0.12, torsoChain, torsoStops, 0.14),
    },
    // Narrowed waist
    {
      center: [0, pelvisY + torsoH * 0.34, leanZ * 0.32],
      rx: waistW * (1.0 - musc * 0.06),
      rz: waistD * 0.96,
      exponent: 0.96,
      twist: Math.PI,
      vCoord: 0.42,
      influences: chainSkinWeights(0.4, torsoChain, torsoStops, 0.16),
    },
    // Lower ribcage / lats
    {
      center: [0, pelvisY + torsoH * 0.62, leanZ * 0.66 + 0.008 * scaleH],
      rx: lerp(waistW, chestW, 0.68) * (1 + musc * 0.07),
      rz: lerp(waistD, chestD, 0.72),
      exponent: 0.88,
      twist: Math.PI,
      vCoord: 0.64,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        return 1 + front * (0.06 + musc * 0.1);
      },
      influences: chainSkinWeights(0.68, torsoChain, torsoStops, 0.15),
    },
    // Upper chest / shoulder girdle (broad oblique anatomical plane)
    {
      center: [0, pelvisY + torsoH * 0.88, leanZ * 0.88 + 0.006 * scaleH],
      rx: chestW * (1.02 + musc * 0.08),
      rz: chestD * (0.98 + musc * 0.08),
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.82,
      tiltZ: 0.12,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        return 1 + front * (0.04 + musc * 0.09) + back * (0.03 + musc * 0.06);
      },
      influences: chainSkinWeights(0.84, torsoChain, torsoStops, 0.12),
    },
    // Trapezius / collar slope
    {
      center: [0, torsoTopY, leanZ],
      rx: lerp(chestW * 0.48, neckR * 1.15, 0.55),
      rz: lerp(chestD * 0.48, neckR * 1.1, 0.55),
      exponent: 0.96,
      twist: Math.PI,
      vCoord: 0.92,
      influences: chainSkinWeights(0.92, torsoChain, torsoStops, 0.08),
    },
    // Neck cylinder top (enters head base seamlessly)
    {
      center: [0, morph.metrics.headCenterY - morph.metrics.headRadiusY * 0.62, leanZ * 1.05],
      rx: neckR,
      rz: neckR * 0.96,
      exponent: 1.0,
      twist: Math.PI,
      vCoord: 1.0,
      influences: [{ boneIndex: neckBone, weight: 1 }],
    },
  ];

  builder.addLoft({
    rings: torsoRings,
    radialSegments: seg.torsoRadial,
    uvRect: ATLAS_REGIONS.skin.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: pelvisBone,
  });
  builder.endPart();

  // --- 2. ARMS (dynamic for EVERY arm node: 2, 4, or N arms — zero cross-arm weight bleed) ---
  const armNodes = morph.nodes.filter((n) => n.family === 'arm');
  for (const armNode of armNodes) {
    buildArmLimb(builder, armNode, def, morph, skel, seg.limbRadial, scaleH);
  }

  // --- 3. LEGS (plantigrade or digitigrade, hooves or feet) ---
  const legNodes = morph.nodes.filter((n) => n.family === 'leg');
  for (const legNode of legNodes) {
    buildLegLimb(builder, legNode, def, morph, skel, seg.limbRadial, scaleH);
  }

  // --- 4. HORNS (optional cranial nodes) ---
  const hornNodes = morph.nodes.filter((n) => n.family === 'horn');
  for (const hornNode of hornNodes) {
    buildHornNode(builder, hornNode, def, morph, skel, seg.hornRadial);
  }

  // --- 5. TAIL (optional pelvic node) ---
  const tailNodes = morph.nodes.filter((n) => n.family === 'tail');
  for (const tailNode of tailNodes) {
    buildTailNode(builder, tailNode, morph, skel, seg.tailRadial, scaleH);
  }
}

function buildArmLimb(
  builder: ProceduralMeshBuilder,
  node: AnatomyNode,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  radialSegments: number,
  scaleH: number,
): void {
  const upperBone = skel.bones[boneIdx(skel, `${node.id}/upper_arm`)];
  const foreBone = skel.bones[boneIdx(skel, `${node.id}/forearm`)];
  const handBone = skel.bones[boneIdx(skel, `${node.id}/hand`)];
  if (!upperBone || !foreBone || !handBone) return;

  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.armThickness;
  const musc = def.proportions.musculature;
  const baseR = clamp(0.044 * scaleH * thick, 0.024, 0.11);

  // Subgraph-scoped bone chain ONLY for this arm node (ADR-04)
  const chain = [upperBone.index, foreBone.index, handBone.index];
  const stops = [0.48, 0.86];

  const p0 = upperBone.head;
  const pElbow = upperBone.tail;
  const pWrist = foreBone.tail;
  const pTip = handBone.tail;

  const rings: LoftRing[] = [
    // Shoulder deltoid cap (slightly inside torso for clean continuous blend)
    {
      center: lerp3(p0, pElbow, -0.05),
      rx: baseR * (1.16 + musc * 0.22),
      rz: baseR * (1.12 + musc * 0.18),
      exponent: 0.95,
      vCoord: 0.0,
      influences: [{ boneIndex: upperBone.index, weight: 1 }],
    },
    // Bicep fullness
    {
      center: lerp3(p0, pElbow, 0.42),
      rx: baseR * (1.02 + musc * 0.24),
      rz: baseR * (1.0 + musc * 0.18),
      exponent: 0.96,
      vCoord: 0.24,
      influences: chainSkinWeights(0.24, chain, stops, 0.1),
    },
    // Elbow crease (concentrated joint loop per docs/04-geometry.md)
    {
      center: pElbow,
      rx: baseR * 0.84,
      rz: baseR * 0.82,
      exponent: 0.98,
      vCoord: 0.48,
      influences: [
        { boneIndex: upperBone.index, weight: 0.5 },
        { boneIndex: foreBone.index, weight: 0.5 },
      ],
    },
    // Forearm brachioradialis bulge
    {
      center: lerp3(pElbow, pWrist, 0.32),
      rx: baseR * (0.88 + musc * 0.16),
      rz: baseR * (0.84 + musc * 0.12),
      exponent: 0.94,
      vCoord: 0.64,
      influences: chainSkinWeights(0.64, chain, stops, 0.1),
    },
    // Narrowed wrist
    {
      center: pWrist,
      rx: baseR * 0.62,
      rz: baseR * 0.54,
      exponent: 0.92,
      vCoord: 0.84,
      influences: [
        { boneIndex: foreBone.index, weight: 0.35 },
        { boneIndex: handBone.index, weight: 0.65 },
      ],
    },
    // Palm / mitten hand
    {
      center: lerp3(pWrist, pTip, 0.55),
      rx: baseR * 0.78,
      rz: baseR * 0.48,
      exponent: 0.78,
      vCoord: 0.93,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
    // Fingertip edge
    {
      center: pTip,
      rx: baseR * 0.56,
      rz: baseR * 0.3,
      exponent: 0.8,
      vCoord: 1.0,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
  ];

  builder.beginPart(`limb_${node.id}`, node.label, node.id, 'limb');
  builder.addLoft({
    rings,
    radialSegments,
    uvRect: ATLAS_REGIONS.skin.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: upperBone.index,
  });
  builder.endPart();
}

function buildLegLimb(
  builder: ProceduralMeshBuilder,
  node: AnatomyNode,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  radialSegments: number,
  scaleH: number,
): void {
  const thighBone = skel.bones[boneIdx(skel, `${node.id}/thigh`)];
  const shinBone = skel.bones[boneIdx(skel, `${node.id}/shin`)];
  const footBone = skel.bones[boneIdx(skel, `${node.id}/foot`)];
  if (!thighBone || !shinBone || !footBone) return;

  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.legThickness;
  const musc = def.proportions.musculature;
  const baseR = clamp(0.068 * scaleH * thick, 0.036, 0.15);
  const isHoof = def.style.footwear === 'hooves';

  const chain = [thighBone.index, shinBone.index, footBone.index];
  const stops = [0.46, 0.86];

  const pHip = thighBone.head;
  const pKnee = thighBone.tail;
  const pAnkle = shinBone.tail;
  const pToe = footBone.tail;

  const rings: LoftRing[] = [
    // Upper thigh rooted in hip socket
    {
      center: [pHip[0], pHip[1] + 0.015 * scaleH, pHip[2]],
      rx: baseR * (1.08 + musc * 0.18),
      rz: baseR * (1.12 + musc * 0.16),
      exponent: 0.94,
      vCoord: 0.0,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Mid-thigh quad volume
    {
      center: lerp3(pHip, pKnee, 0.48),
      rx: baseR * (0.94 + musc * 0.16),
      rz: baseR * (0.98 + musc * 0.15),
      exponent: 0.94,
      vCoord: 0.25,
      influences: chainSkinWeights(0.25, chain, stops, 0.1),
    },
    // Knee joint loop
    {
      center: pKnee,
      rx: baseR * 0.74,
      rz: baseR * 0.78,
      exponent: 0.92,
      vCoord: 0.46,
      influences: [
        { boneIndex: thighBone.index, weight: 0.5 },
        { boneIndex: shinBone.index, weight: 0.5 },
      ],
    },
    // Calf muscle taper
    {
      center: lerp3(pKnee, pAnkle, 0.34),
      rx: baseR * (0.76 + musc * 0.15),
      rz: baseR * (0.82 + musc * 0.14),
      exponent: 0.95,
      vCoord: 0.64,
      influences: chainSkinWeights(0.64, chain, stops, 0.1),
    },
    // Narrow ankle
    {
      center: pAnkle,
      rx: baseR * (isHoof ? 0.56 : 0.52),
      rz: baseR * (isHoof ? 0.58 : 0.54),
      exponent: 0.94,
      vCoord: 0.86,
      influences: [
        { boneIndex: shinBone.index, weight: 0.4 },
        { boneIndex: footBone.index, weight: 0.6 },
      ],
    },
  ];

  builder.beginPart(`limb_${node.id}`, node.label, node.id, 'limb');
  builder.addLoft({
    rings,
    radialSegments,
    uvRect: ATLAS_REGIONS.skin.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: thighBone.index,
  });

  // Sculpted foot or bovine hoof resting strictly at y >= 0
  const footH = Math.max(pAnkle[1] * 0.92, 0.055 * scaleH);
  const footW = baseR * (isHoof ? 0.72 : 0.68);
  const footUv =
    def.style.footwear === 'none'
      ? ATLAS_REGIONS.skin.uv
      : isHoof
        ? ATLAS_REGIONS.accent.uv
        : ATLAS_REGIONS.accent.uv;

  if (isHoof) {
    // Hoof block tapering slightly downward to y = 0
    const hoofRings: LoftRing[] = [
      {
        center: [pAnkle[0], pAnkle[1], pAnkle[2]],
        rx: footW * 0.82,
        rz: footW * 0.88,
        exponent: 0.82,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      {
        center: [pAnkle[0], pAnkle[1] * 0.45, pAnkle[2] + 0.02 * scaleH],
        rx: footW * 0.98,
        rz: footW * 1.12,
        exponent: 0.74,
        twist: Math.PI,
        vCoord: 0.6,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      {
        center: [pAnkle[0], 0.002, pAnkle[2] + 0.032 * scaleH],
        rx: footW * 1.05,
        rz: footW * 1.24,
        exponent: 0.68,
        twist: Math.PI,
        vCoord: 1.0,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
    ];
    builder.addLoft({
      rings: hoofRings,
      radialSegments,
      uvRect: footUv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: footBone.index,
    });
  } else {
    // Plantigrade foot/boot block extending forward from heel to toe at y = 0
    const heelZ = pAnkle[2] - footW * 0.62;
    const toeZ = Math.max(pToe[2], pAnkle[2] + footW * 1.85);
    const footRings: LoftRing[] = [
      {
        center: [pAnkle[0], footH * 0.44, heelZ],
        rx: footW * 0.78,
        rz: footH * 0.44,
        exponent: 0.8,
        vCoord: 0.0,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      {
        center: [pAnkle[0], footH * 0.5, pAnkle[2] + (toeZ - pAnkle[2]) * 0.25],
        rx: footW * 0.92,
        rz: footH * 0.5,
        exponent: 0.78,
        vCoord: 0.45,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      {
        center: [pAnkle[0], footH * 0.34, toeZ],
        rx: footW * 0.82,
        rz: footH * 0.34,
        exponent: 0.75,
        vCoord: 1.0,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
    ];
    builder.addLoft({
      rings: footRings,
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

function buildHornNode(
  builder: ProceduralMeshBuilder,
  node: AnatomyNode,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  radialSegments: number,
): void {
  const baseBone = skel.bones[boneIdx(skel, `${node.id}/horn_base`)];
  const tipBone = skel.bones[boneIdx(skel, `${node.id}/horn_tip`)];
  if (!baseBone || !tipBone) return;

  const thick = node.parameters.thicknessScale ?? 1.0;
  const r0 = morph.metrics.headRadiusX * 0.26 * thick;
  const helmetPush =
    def.style.helmet === 'knight_helm' || def.style.helmet === 'hood' ? 0.025 : 0;
  const sign = node.side === 'left' ? 1 : -1;

  const p0: Vec3 = [baseBone.head[0] + sign * helmetPush, baseBone.head[1], baseBone.head[2]];
  const p1 = baseBone.tail;
  const p2 = tipBone.tail;

  const rings: LoftRing[] = [
    {
      center: p0,
      rx: r0,
      rz: r0 * 1.05,
      exponent: 0.92,
      vCoord: 0.0,
      influences: [{ boneIndex: baseBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, p1, 0.55),
      rx: r0 * 0.8,
      rz: r0 * 0.84,
      exponent: 0.94,
      vCoord: 0.32,
      influences: [
        { boneIndex: baseBone.index, weight: 0.75 },
        { boneIndex: tipBone.index, weight: 0.25 },
      ],
    },
    {
      center: p1,
      rx: r0 * 0.58,
      rz: r0 * 0.6,
      exponent: 0.96,
      vCoord: 0.62,
      influences: [
        { boneIndex: baseBone.index, weight: 0.3 },
        { boneIndex: tipBone.index, weight: 0.7 },
      ],
    },
    {
      center: lerp3(p1, p2, 0.62),
      rx: r0 * 0.32,
      rz: r0 * 0.32,
      exponent: 1.0,
      vCoord: 0.86,
      influences: [{ boneIndex: tipBone.index, weight: 1 }],
    },
    {
      center: p2,
      rx: r0 * 0.08,
      rz: r0 * 0.08,
      exponent: 1.0,
      vCoord: 1.0,
      influences: [{ boneIndex: tipBone.index, weight: 1 }],
    },
  ];

  builder.beginPart(`horn_${node.id}`, node.label, node.id, 'head');
  builder.addLoft({
    rings,
    radialSegments,
    uvRect: ATLAS_REGIONS.accent.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: baseBone.index,
  });
  builder.endPart();
}

function buildTailNode(
  builder: ProceduralMeshBuilder,
  node: AnatomyNode,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  radialSegments: number,
  scaleH: number,
): void {
  const baseBone = skel.bones[boneIdx(skel, `${node.id}/tail_base`)];
  const tipBone = skel.bones[boneIdx(skel, `${node.id}/tail_tip`)];
  if (!baseBone || !tipBone) return;

  const thick = node.parameters.thicknessScale ?? 1.0;
  const r0 = 0.036 * scaleH * thick;
  const p0 = baseBone.head;
  const p1 = baseBone.tail;
  const p2 = tipBone.tail;

  const rings: LoftRing[] = [
    {
      center: p0,
      rx: r0,
      rz: r0,
      vCoord: 0.0,
      influences: [{ boneIndex: baseBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, p1, 0.55),
      rx: r0 * 0.78,
      rz: r0 * 0.78,
      vCoord: 0.35,
      influences: [
        { boneIndex: baseBone.index, weight: 0.7 },
        { boneIndex: tipBone.index, weight: 0.3 },
      ],
    },
    {
      center: p1,
      rx: r0 * 0.58,
      rz: r0 * 0.58,
      vCoord: 0.65,
      influences: [
        { boneIndex: baseBone.index, weight: 0.25 },
        { boneIndex: tipBone.index, weight: 0.75 },
      ],
    },
    {
      center: p2,
      rx: r0 * 0.24,
      rz: r0 * 0.24,
      vCoord: 1.0,
      influences: [{ boneIndex: tipBone.index, weight: 1 }],
    },
  ];

  builder.beginPart(`tail_${node.id}`, node.label, node.id, 'limb');
  builder.addLoft({
    rings,
    radialSegments,
    uvRect: ATLAS_REGIONS.skin.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: baseBone.index,
  });
  builder.endPart();
}
