import type {
  AnatomyNode,
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  TopologyDetailLevel,
  Vec3,
} from '../domain/types';
import { resolveAnatomicalSurfaceFromMorphology } from '../morphology/anatomicalSurface';
import { chainSkinWeights } from '../rigging/skeleton';
import { ATLAS_REGIONS } from '../textures/atlasLayout';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { add3, clamp, lerp, lerp3, normalize3, scale3, sub3 } from './math';
import { buildSkeletalBodyGeometry } from './skeletonBody';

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
      // PS1 Autêntico (target 600..2,200 tris)
      return {
        torsoRadial: 8,
        limbRadial: 5,
        headRadial: 10,
        headStacks: 8,
        hornRadial: 5,
        tailRadial: 5,
        garmentRadial: 8,
      };
    case 'medium':
      // N64 / Dreamcast (target 1,800..5,500 tris)
      return {
        torsoRadial: 14,
        limbRadial: 9,
        headRadial: 18,
        headStacks: 10,
        hornRadial: 7,
        tailRadial: 7,
        garmentRadial: 14,
      };
    case 'high':
      // Retrô HD — Quake 1–2 / Half-Life 1 (target 4,000..12,000 tris)
      return {
        torsoRadial: 22,
        limbRadial: 14,
        headRadial: 28,
        headStacks: 14,
        hornRadial: 10,
        tailRadial: 10,
        garmentRadial: 22,
      };
  }
}

function boneIdx(skel: CompiledSkeleton, id: string, fallback = 0): number {
  return id in skel.idToIndex ? skel.idToIndex[id] : fallback;
}

/**
 * Generates anatomically sculpted low/mid-poly body meshes (torso, arms with sculpted palms & thumbs,
 * legs with patella/calf shaping and arched feet or cloven hooves, horns, and tail).
 * Eliminates the "stacked primitives" look via continuous anatomical contour rings (ADR-02 / ADR-04).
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

  // Hollow low-poly PS1 skeleton body (3D spine, alpha-cutout ribcage & pelvis, dual-bone limbs)
  if (def.facial.headFamily === 'skeletal') {
    buildSkeletalBodyGeometry(builder, def, morph, skel, seg);
    const hornNodes = morph.nodes.filter((n) => n.family === 'horn');
    for (const hornNode of hornNodes) {
      buildHornNode(builder, hornNode, def, morph, skel, seg.hornRadial);
    }
    const tailNodes = morph.nodes.filter((n) => n.family === 'tail');
    for (const tailNode of tailNodes) {
      buildTailNode(builder, tailNode, morph, skel, seg.tailRadial, scaleH);
    }
    return;
  }

  const pelvisBone = boneIdx(skel, 'torso_main/pelvis');
  const spineBone = boneIdx(skel, 'torso_main/spine', pelvisBone);
  const chestBone = boneIdx(skel, 'torso_main/chest', spineBone);
  const neckBone = boneIdx(skel, 'head_primary/neck', chestBone);

  const surface = resolveAnatomicalSurfaceFromMorphology(def, morph);
  const pelvisY = surface.pelvisY;
  const torsoTopY = surface.torsoTopY;
  const torsoH = surface.torsoH;
  const leanZ = surface.leanZ;

  const chestW = surface.chestW;
  const chestD = surface.chestD;
  const hipW = surface.hipW;
  const hipD = surface.hipD;
  const neckR = surface.neckR;
  const musc = surface.musculature;
  const bust = surface.bust;

  const sec03 = surface.sampleTorsoSection(0.03);
  const sec19 = surface.sampleTorsoSection(0.19);
  const sec36 = surface.sampleTorsoSection(0.36);
  const sec56 = surface.sampleTorsoSection(0.56);
  const sec74 = surface.sampleTorsoSection(0.74);
  const sec90 = surface.sampleTorsoSection(0.9);

  // --- 1. CONTINUOUS SCULPTED TORSO & NECK (10 anatomical stations from shared AnatomicalSurface) ---
  builder.beginPart('body_torso', 'Tronco', 'torso_main', 'body');
  const torsoChain = [pelvisBone, spineBone, chestBone, neckBone];
  const torsoStops = [0.26, 0.6, 0.9];

  const torsoRings: LoftRing[] = [
    // Pelvic floor / perineum base
    {
      center: [0, pelvisY - torsoH * 0.12, -0.008 * scaleH],
      rx: hipW * 0.62,
      rz: hipD * 0.68,
      exponent: 0.94,
      twist: Math.PI,
      vCoord: 0.0,
      influences: chainSkinWeights(0.0, torsoChain, torsoStops, 0.1),
    },
    // Glute & hip fullness (sculpted rear curve + lateral hip contour)
    {
      center: [0, sec03.y, sec03.centerZ],
      rx: sec03.rx,
      rz: sec03.rz,
      exponent: 0.92,
      twist: Math.PI,
      vCoord: 0.12,
      tiltZ: -0.07,
      profileMod: (theta) => {
        const back = Math.max(0, -Math.cos(theta));
        const gluteSplit = Math.pow(Math.sin(theta), 2);
        return (
          1 +
          back * (0.1 + 0.08 * gluteSplit) -
          (1 - gluteSplit) * back * 0.04 +
          surface.abdomenProfileBoost(0.03, theta)
        );
      },
      influences: chainSkinWeights(0.1, torsoChain, torsoStops, 0.12),
    },
    // Iliac crest / lower abdomen
    {
      center: [0, sec19.y, sec19.centerZ],
      rx: sec19.rx,
      rz: sec19.rz,
      exponent: 0.94,
      twist: Math.PI,
      vCoord: 0.25,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        return 1 + front * 0.03 - back * 0.04 + surface.abdomenProfileBoost(0.19, theta);
      },
      influences: chainSkinWeights(0.24, torsoChain, torsoStops, 0.14),
    },
    // Anatomical waist with lumbar inward dip + independent anterior belly projection
    {
      center: [0, sec36.y, sec36.centerZ],
      rx: sec36.rx,
      rz: sec36.rz,
      exponent: 0.94,
      twist: Math.PI,
      vCoord: 0.4,
      profileMod: (theta) => {
        const backCenter = Math.pow(Math.max(0, -Math.cos(theta)), 3);
        const abs = Math.pow(Math.max(0, Math.cos(theta)), 2);
        return 1 - backCenter * 0.08 + abs * musc * 0.06 + surface.abdomenProfileBoost(0.36, theta);
      },
      influences: chainSkinWeights(0.4, torsoChain, torsoStops, 0.14),
    },
    // Lower ribcage / lats expansion
    {
      center: [0, sec56.y, sec56.centerZ],
      rx: sec56.rx,
      rz: sec56.rz,
      exponent: 0.9,
      twist: Math.PI,
      vCoord: 0.56,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const pecPair = Math.sin(theta * 2) * Math.sin(theta * 2);
        const lat = Math.pow(Math.abs(Math.sin(theta)), 2);
        return (
          1 +
          front * (0.04 + bust * 0.12 * pecPair + musc * 0.06) +
          lat * musc * 0.06 +
          surface.abdomenProfileBoost(0.56, theta)
        );
      },
      influences: chainSkinWeights(0.58, torsoChain, torsoStops, 0.14),
    },
    // Pectoral / Bust apex & scapula fullness
    {
      center: [0, sec74.y, sec74.centerZ],
      rx: sec74.rx,
      rz: sec74.rz,
      exponent: 0.86,
      twist: Math.PI,
      vCoord: 0.71,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        const twinLobe = Math.pow(Math.abs(Math.sin(theta)), 0.85) * front;
        const sternumDip = Math.pow(front, 6) * (bust * 0.12 + musc * 0.05);
        const spineDip = Math.pow(back, 5) * 0.06;
        return 1 + twinLobe * (0.08 + bust * 0.28 + musc * 0.12) - sternumDip + back * 0.05 - spineDip;
      },
      influences: chainSkinWeights(0.74, torsoChain, torsoStops, 0.12),
    },
    // Clavicle & shoulder girdle (broad upper plane tapering cleanly into deltoids)
    {
      center: [0, sec90.y, sec90.centerZ],
      rx: sec90.rx,
      rz: sec90.rz,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.82,
      tiltZ: 0.14,
      profileMod: (theta) => {
        const side = Math.pow(Math.abs(Math.sin(theta)), 2);
        return 1 + side * 0.04;
      },
      influences: chainSkinWeights(0.86, torsoChain, torsoStops, 0.1),
    },
    // Trapezius slope into neck base
    {
      center: [0, torsoTopY + 0.005 * scaleH, leanZ],
      rx: surface.neckBaseRx,
      rz: surface.neckBaseRz,
      exponent: 0.94,
      twist: Math.PI,
      vCoord: 0.9,
      tiltZ: 0.08,
      influences: chainSkinWeights(0.92, torsoChain, torsoStops, 0.08),
    },
    // Mid-neck column (sculpted slender cylinder)
    {
      center: [
        0,
        lerp(torsoTopY, morph.metrics.headCenterY - morph.metrics.headRadiusY * 0.56, 0.52),
        leanZ * 1.03,
      ],
      rx: neckR * 0.94,
      rz: neckR * 0.96,
      exponent: 0.98,
      twist: Math.PI,
      vCoord: 0.96,
      influences: [{ boneIndex: neckBone, weight: 1 }],
    },
    // Upper neck root embedded cleanly inside skull base
    {
      center: [0, morph.metrics.headCenterY - morph.metrics.headRadiusY * 0.48, leanZ * 1.04],
      rx: neckR * 1.02,
      rz: neckR * 1.04,
      exponent: 0.98,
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

  // --- 2. ARMS (every arm node dynamically — deltoid blend + bicep/forearm + sculpted palm & thumb) ---
  const armNodes = morph.nodes.filter((n) => n.family === 'arm');
  for (const armNode of armNodes) {
    buildArmLimb(builder, armNode, def, morph, skel, seg.limbRadial, scaleH);
  }

  // --- 3. LEGS (sculpted quad, patella, calf, ankle, arched contoured foot or cloven hoof) ---
  const legNodes = morph.nodes.filter((n) => n.family === 'leg');
  for (const legNode of legNodes) {
    buildLegLimb(builder, legNode, def, morph, skel, seg.limbRadial, scaleH);
  }

  // --- 4. HORNS ---
  const hornNodes = morph.nodes.filter((n) => n.family === 'horn');
  for (const hornNode of hornNodes) {
    buildHornNode(builder, hornNode, def, morph, skel, seg.hornRadial);
  }

  // --- 5. TAIL ---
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

  const surface = resolveAnatomicalSurfaceFromMorphology(def, morph);
  const sign = node.side === 'left' ? 1 : -1;
  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.armThickness * surface.armAdiposeMult;
  const handScale = clamp(def.proportions.handScale ?? 1.0, 0.75, 1.4);
  const musc = def.proportions.musculature;
  const baseR = clamp(0.044 * scaleH * thick, 0.024, 0.125);

  // Subgraph-scoped bone chain ONLY for this arm node (ADR-04: zero cross-arm weight bleed!)
  const chain = [upperBone.index, foreBone.index, handBone.index];
  const stops = [0.48, 0.85];

  const p0 = upperBone.head;
  const pElbow = upperBone.tail;
  const pWrist = foreBone.tail;
  const pTip = handBone.tail;

  // Root shoulder cap deeply inside the torso clavicle for seamless blend
  const shoulderInward: Vec3 = [p0[0] - sign * baseR * 0.55, p0[1] + baseR * 0.12, p0[2]];
  const deltoidPeak = lerp3(p0, pElbow, 0.14);

  const rings: LoftRing[] = [
    // Inner shoulder root inside chest
    {
      center: shoulderInward,
      rx: baseR * (1.12 + musc * 0.16),
      rz: baseR * (1.16 + musc * 0.16),
      exponent: 0.94,
      vCoord: 0.0,
      influences: [{ boneIndex: upperBone.index, weight: 1 }],
    },
    // Rounded deltoid cap
    {
      center: deltoidPeak,
      rx: baseR * (1.18 + musc * 0.24),
      rz: baseR * (1.14 + musc * 0.2),
      exponent: 0.94,
      vCoord: 0.11,
      profileMod: (theta) => 1 + Math.max(0, Math.sin(theta) * sign) * (0.08 + musc * 0.1),
      influences: [{ boneIndex: upperBone.index, weight: 1 }],
    },
    // Bicep / tricep belly
    {
      center: lerp3(p0, pElbow, 0.48),
      rx: baseR * (0.98 + musc * 0.22),
      rz: baseR * (1.02 + musc * 0.22),
      exponent: 0.94,
      vCoord: 0.28,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        return 1 + front * musc * 0.12 + back * musc * 0.08;
      },
      influences: chainSkinWeights(0.28, chain, stops, 0.1),
    },
    // Sculpted elbow joint (olecranon subtle back point)
    {
      center: pElbow,
      rx: baseR * 0.8,
      rz: baseR * 0.84,
      exponent: 0.94,
      vCoord: 0.48,
      profileMod: (theta) => 1 + Math.max(0, -Math.cos(theta)) * 0.08,
      influences: [
        { boneIndex: upperBone.index, weight: 0.5 },
        { boneIndex: foreBone.index, weight: 0.5 },
      ],
    },
    // Forearm brachioradialis fullness
    {
      center: lerp3(pElbow, pWrist, 0.3),
      rx: baseR * (0.86 + musc * 0.18),
      rz: baseR * (0.84 + musc * 0.14),
      exponent: 0.94,
      vCoord: 0.62,
      influences: chainSkinWeights(0.62, chain, stops, 0.1),
    },
    // Lower forearm taper
    {
      center: lerp3(pElbow, pWrist, 0.72),
      rx: baseR * 0.68,
      rz: baseR * 0.62,
      exponent: 0.92,
      vCoord: 0.78,
      influences: chainSkinWeights(0.78, chain, stops, 0.08),
    },
    // Sculpted oval wrist
    {
      center: pWrist,
      rx: baseR * 0.56,
      rz: baseR * 0.48,
      exponent: 0.9,
      vCoord: 0.85,
      influences: [
        { boneIndex: foreBone.index, weight: 0.35 },
        { boneIndex: handBone.index, weight: 0.65 },
      ],
    },
    // Palm heel / metacarpal widening
    {
      center: lerp3(pWrist, pTip, 0.36),
      rx: baseR * 0.68 * handScale,
      rz: baseR * 0.46 * handScale,
      exponent: 0.82,
      vCoord: 0.9,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
    // Knuckle ridge (slightly curved cupped fingers)
    {
      center: lerp3(pWrist, pTip, 0.66),
      rx: baseR * 0.76 * handScale,
      rz: baseR * 0.38 * handScale,
      exponent: 0.76,
      vCoord: 0.95,
      influences: [{ boneIndex: handBone.index, weight: 1 }],
    },
    // Tapered fingertips
    {
      center: pTip,
      rx: baseR * 0.48 * handScale,
      rz: baseR * 0.22 * handScale,
      exponent: 0.84,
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

  // Opposable sculpted thumb lofted cleanly from palm base (instantly breaks the "tube arm" look!)
  const handDir = normalize3(sub3(pTip, pWrist), [0, -1, 0]);
  const handLen = Math.hypot(pTip[0] - pWrist[0], pTip[1] - pWrist[1], pTip[2] - pWrist[2]);
  const thumbBase = add3(
    lerp3(pWrist, pTip, 0.24),
    [-sign * baseR * 0.28 * handScale, 0, baseR * 0.36 * handScale],
  );
  const thumbMid = add3(
    thumbBase,
    add3(scale3(handDir, handLen * 0.28), [-sign * baseR * 0.24 * handScale, 0, baseR * 0.42 * handScale]),
  );
  const thumbTip = add3(
    thumbMid,
    add3(scale3(handDir, handLen * 0.26), [-sign * baseR * 0.1 * handScale, 0, baseR * 0.24 * handScale]),
  );
  const thumbR = baseR * 0.26 * handScale;

  builder.addLoft({
    rings: [
      {
        center: thumbBase,
        rx: thumbR * 1.15,
        rz: thumbR * 1.1,
        vCoord: 0.88,
        influences: [{ boneIndex: handBone.index, weight: 1 }],
      },
      {
        center: thumbMid,
        rx: thumbR * 0.92,
        rz: thumbR * 0.88,
        vCoord: 0.94,
        influences: [{ boneIndex: handBone.index, weight: 1 }],
      },
      {
        center: thumbTip,
        rx: thumbR * 0.54,
        rz: thumbR * 0.5,
        vCoord: 1.0,
        influences: [{ boneIndex: handBone.index, weight: 1 }],
      },
    ],
    radialSegments: Math.max(4, Math.floor(radialSegments * 0.65)),
    uvRect: ATLAS_REGIONS.skin.uv,
    capStart: false,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: handBone.index,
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

  const surface = resolveAnatomicalSurfaceFromMorphology(def, morph);
  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.legThickness * surface.legAdiposeMult;
  const footScale = clamp(def.proportions.footScale ?? 1.0, 0.75, 1.4);
  const musc = def.proportions.musculature;
  const baseR = clamp(0.068 * scaleH * thick, 0.036, 0.165);
  const isHoof = def.style.footwear === 'hooves';

  const chain = [thighBone.index, shinBone.index, footBone.index];
  const stops = [0.46, 0.86];

  const pHip = thighBone.head;
  const pKnee = thighBone.tail;
  const pAnkle = shinBone.tail;
  const pToe = footBone.tail;

  const rings: LoftRing[] = [
    // Upper thigh embedded deeply in hip socket
    {
      center: [pHip[0], pHip[1] + 0.032 * scaleH, pHip[2]],
      rx: baseR * (1.12 + musc * 0.18),
      rz: baseR * (1.16 + musc * 0.16),
      exponent: 0.94,
      vCoord: 0.0,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Mid-thigh quadriceps sweep + hamstring back curve
    {
      center: lerp3(pHip, pKnee, 0.42),
      rx: baseR * (0.96 + musc * 0.18),
      rz: baseR * (1.02 + musc * 0.16),
      exponent: 0.94,
      vCoord: 0.24,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        return 1 + front * (0.05 + musc * 0.08);
      },
      influences: chainSkinWeights(0.24, chain, stops, 0.1),
    },
    // Distal thigh narrowing above knee
    {
      center: lerp3(pHip, pKnee, 0.82),
      rx: baseR * 0.8,
      rz: baseR * 0.82,
      exponent: 0.93,
      vCoord: 0.39,
      influences: chainSkinWeights(0.39, chain, stops, 0.08),
    },
    // Sculpted knee joint (subtle patella front ridge)
    {
      center: pKnee,
      rx: baseR * 0.74,
      rz: baseR * 0.78,
      exponent: 0.9,
      vCoord: 0.47,
      profileMod: (theta) => 1 + Math.pow(Math.max(0, Math.cos(theta)), 3) * 0.09,
      influences: [
        { boneIndex: thighBone.index, weight: 0.5 },
        { boneIndex: shinBone.index, weight: 0.5 },
      ],
    },
    // Gastrocnemius calf muscle bulge (fuller in back!)
    {
      center: lerp3(pKnee, pAnkle, 0.32),
      rx: baseR * (0.76 + musc * 0.16),
      rz: baseR * (0.84 + musc * 0.18),
      exponent: 0.94,
      vCoord: 0.63,
      profileMod: (theta) => {
        const back = Math.max(0, -Math.cos(theta));
        return 1 + back * (0.1 + musc * 0.12);
      },
      influences: chainSkinWeights(0.63, chain, stops, 0.1),
    },
    // Lower Achilles taper
    {
      center: lerp3(pKnee, pAnkle, 0.74),
      rx: baseR * 0.58,
      rz: baseR * 0.62,
      exponent: 0.94,
      vCoord: 0.79,
      influences: chainSkinWeights(0.79, chain, stops, 0.08),
    },
    // Sculpted ankle
    {
      center: pAnkle,
      rx: baseR * (isHoof ? 0.56 : 0.52),
      rz: baseR * (isHoof ? 0.58 : 0.56),
      exponent: 0.92,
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

  // Sculpted foot / shoe / hoof resting strictly on y = 0
  const footH = Math.max(pAnkle[1] * 0.94, 0.056 * scaleH);
  const footW = baseR * (isHoof ? 0.74 : 0.68) * footScale;
  const footwear = def.style.footwear;
  const footUv =
    footwear === 'none'
      ? ATLAS_REGIONS.skin.uv
      : footwear === 'hooves'
        ? ATLAS_REGIONS.accent.uv
        : ATLAS_REGIONS.footwear.uv;

  if (isHoof) {
    // Cloven bovine hoof with subtle front cleft
    const hoofRings: LoftRing[] = [
      {
        center: [pAnkle[0], pAnkle[1], pAnkle[2]],
        rx: footW * 0.84,
        rz: footW * 0.9,
        exponent: 0.84,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      {
        center: [pAnkle[0], pAnkle[1] * 0.45, pAnkle[2] + 0.02 * scaleH],
        rx: footW * 1.0,
        rz: footW * 1.14,
        exponent: 0.74,
        twist: Math.PI,
        vCoord: 0.55,
        profileMod: (theta) => 1 - Math.pow(Math.max(0, Math.cos(theta)), 8) * 0.14,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      {
        center: [pAnkle[0], 0.002, pAnkle[2] + 0.034 * scaleH],
        rx: footW * 1.08,
        rz: footW * 1.26,
        exponent: 0.66,
        twist: Math.PI,
        vCoord: 1.0,
        profileMod: (theta) => 1 - Math.pow(Math.max(0, Math.cos(theta)), 8) * 0.22,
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
    // Sculpted 5-station arched foot/boot/sneaker resting flat on y = 0
    const heelZ = pAnkle[2] - footW * 0.64;
    const toeZ = Math.max(pToe[2], pAnkle[2] + footW * 1.92);
    const chunky = footwear === 'boots' || footwear === 'tall_boots' || footwear === 'armored_boots' || footwear === 'sneakers';
    const soleBoost = chunky ? 1.08 : 0.94;
    const flatBottomMod = (theta: number) => {
      // Flatten underside slightly so sole sits solidly on the floor
      const down = Math.max(0, -Math.cos(theta));
      return 1 - down * 0.08;
    };

    const footRings: LoftRing[] = [
      // Rounded heel back
      {
        center: [pAnkle[0], footH * 0.44, heelZ],
        rx: footW * 0.76 * soleBoost,
        rz: footH * 0.44,
        exponent: 0.84,
        vCoord: 0.0,
        profileMod: flatBottomMod,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Ankle instep crest
      {
        center: [pAnkle[0], footH * 0.56, pAnkle[2] + (toeZ - pAnkle[2]) * 0.14],
        rx: footW * 0.86 * soleBoost,
        rz: footH * 0.54,
        exponent: 0.8,
        vCoord: 0.26,
        profileMod: flatBottomMod,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Midfoot arch taper
      {
        center: [pAnkle[0], footH * 0.46, pAnkle[2] + (toeZ - pAnkle[2]) * 0.48],
        rx: footW * 0.94 * soleBoost,
        rz: footH * 0.44,
        exponent: 0.78,
        vCoord: 0.58,
        profileMod: flatBottomMod,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Forefoot ball widening
      {
        center: [pAnkle[0], footH * 0.36, pAnkle[2] + (toeZ - pAnkle[2]) * 0.8],
        rx: footW * 0.96 * soleBoost,
        rz: footH * 0.35,
        exponent: 0.76,
        vCoord: 0.84,
        profileMod: flatBottomMod,
        influences: [{ boneIndex: footBone.index, weight: 1 }],
      },
      // Contoured rounded toe box
      {
        center: [pAnkle[0], footH * 0.26, toeZ],
        rx: footW * 0.66 * soleBoost,
        rz: footH * 0.24,
        exponent: 0.82,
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
    def.style.helmet === 'knight_helm' ||
    def.style.helmet === 'open_helm' ||
    def.style.helmet === 'hood' ||
    def.style.helmet === 'wizard_hat'
      ? 0.025
      : 0;
  const sign = node.side === 'left' ? 1 : -1;

  const p0: Vec3 = [baseBone.head[0] + sign * helmetPush, baseBone.head[1], baseBone.head[2]];
  const p1 = baseBone.tail;
  const p2 = tipBone.tail;

  const rings: LoftRing[] = [
    {
      center: p0,
      rx: r0,
      rz: r0 * 1.08,
      exponent: 0.9,
      vCoord: 0.0,
      influences: [{ boneIndex: baseBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, p1, 0.5),
      rx: r0 * 0.82,
      rz: r0 * 0.86,
      exponent: 0.92,
      vCoord: 0.28,
      influences: [
        { boneIndex: baseBone.index, weight: 0.78 },
        { boneIndex: tipBone.index, weight: 0.22 },
      ],
    },
    {
      center: p1,
      rx: r0 * 0.6,
      rz: r0 * 0.62,
      exponent: 0.95,
      vCoord: 0.56,
      influences: [
        { boneIndex: baseBone.index, weight: 0.35 },
        { boneIndex: tipBone.index, weight: 0.65 },
      ],
    },
    {
      center: lerp3(p1, p2, 0.58),
      rx: r0 * 0.34,
      rz: r0 * 0.34,
      exponent: 0.98,
      vCoord: 0.84,
      influences: [{ boneIndex: tipBone.index, weight: 1 }],
    },
    {
      center: p2,
      rx: r0 * 0.07,
      rz: r0 * 0.07,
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
      rx: r0 * 1.1,
      rz: r0 * 1.1,
      vCoord: 0.0,
      influences: [{ boneIndex: baseBone.index, weight: 1 }],
    },
    {
      center: lerp3(p0, p1, 0.55),
      rx: r0 * 0.8,
      rz: r0 * 0.8,
      vCoord: 0.32,
      influences: [
        { boneIndex: baseBone.index, weight: 0.72 },
        { boneIndex: tipBone.index, weight: 0.28 },
      ],
    },
    {
      center: p1,
      rx: r0 * 0.6,
      rz: r0 * 0.6,
      vCoord: 0.62,
      influences: [
        { boneIndex: baseBone.index, weight: 0.28 },
        { boneIndex: tipBone.index, weight: 0.72 },
      ],
    },
    {
      center: lerp3(p1, p2, 0.7),
      rx: r0 * 0.42,
      rz: r0 * 0.42,
      vCoord: 0.85,
      influences: [{ boneIndex: tipBone.index, weight: 1 }],
    },
    {
      center: p2,
      rx: r0 * 0.2,
      rz: r0 * 0.2,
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
