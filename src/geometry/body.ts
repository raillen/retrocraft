import { resolveEffectiveFootType } from '../domain/headgearRules';
import type {
  AnatomyNode,
  CharacterDefinition,
  CompiledSkeleton,
  FootType,
  ResolvedMorphology,
  TopologyDetailLevel,
  Vec3,
} from '../domain/types';
import { resolveAnatomicalSurfaceFromMorphology } from '../morphology/anatomicalSurface';
import { resolveCentaurBody } from '../morphology/proportions';
import { chainSkinWeights } from '../rigging/skeleton';
import { ATLAS_REGIONS, ORGANIC_SKIN_SUBREGIONS } from '../textures/atlasLayout';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { add3, clamp, lerp, lerp3, normalize3, scale3, sub3 } from './math';
import { buildSkeletalBodyGeometry } from './skeletonBody';

export interface DetailSegments {
  torsoRadial: number;
  limbRadial: number;
  headRadial: number;
  hornRadial: number;
  tailRadial: number;
  garmentRadial: number;
}

export function getDetailSegments(detail: TopologyDetailLevel): DetailSegments {
  switch (detail) {
    case 'low':
      // PS1 Autêntico (teto 6.600 tris, ver MODELING_TIERS)
      return {
        torsoRadial: 8,
        limbRadial: 5,
        headRadial: 10,
        hornRadial: 5,
        tailRadial: 5,
        garmentRadial: 8,
      };
    case 'medium':
      // N64 / Dreamcast (teto 16.500 tris, ver MODELING_TIERS)
      return {
        torsoRadial: 14,
        limbRadial: 9,
        headRadial: 18,
        hornRadial: 7,
        tailRadial: 7,
        garmentRadial: 14,
      };
    case 'high':
      // Retrô HD — Quake 1–2 / Half-Life 1 (teto 36.000 tris, ver MODELING_TIERS)
      return {
        torsoRadial: 22,
        limbRadial: 14,
        headRadial: 28,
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
    const surfaceSkel = resolveAnatomicalSurfaceFromMorphology(def, morph);
    if (morph.capabilities.bodyPlan === 'centaur') {
      buildCentaurChassis(builder, def, morph, skel, seg, surfaceSkel, scaleH);
    } else if (morph.capabilities.bodyPlan === 'arachnid') {
      buildArachnidChassis(builder, def, morph, skel, seg, surfaceSkel, scaleH);
    } else if (morph.capabilities.bodyPlan === 'serpentine') {
      buildSerpentineBody(builder, def, morph, skel, seg, surfaceSkel, scaleH);
    }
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
  const chestDef = clamp(def.proportions.chestDefinition ?? 0.25, 0, 1);
  const abDef = clamp(def.proportions.abDefinition ?? 0.2, 0, 1);

  const sec03 = surface.sampleTorsoSection(0.03);
  const sec19 = surface.sampleTorsoSection(0.19);
  const sec36 = surface.sampleTorsoSection(0.36);
  const sec47 = surface.sampleTorsoSection(0.47);
  const sec56 = surface.sampleTorsoSection(0.56);
  const sec74 = surface.sampleTorsoSection(0.74);
  const sec90 = surface.sampleTorsoSection(0.9);

  // Sculpted abdominal 6-pack columns + central linea alba crease helper
  const abRelief = (theta: number, strength: number) => {
    const front = Math.max(0, Math.cos(theta));
    const absSin = Math.abs(Math.sin(theta));
    // Twin rectus abdominis columns sit around ±22° (|sin| ~ 0.36)
    const rectusCols = Math.exp(-Math.pow((absSin - 0.34) / 0.22, 2)) * front;
    // Central recessed linea alba down the front midline
    const lineaAlba = Math.pow(front, 8);
    // Lateral external oblique fullness
    const obliques = Math.exp(-Math.pow((absSin - 0.84) / 0.22, 2));
    return (rectusCols * 0.135 - lineaAlba * 0.075 + obliques * 0.075) * abDef * strength;
  };

  // --- 1. CONTINUOUS SCULPTED TORSO & NECK (11 anatomical stations from shared AnatomicalSurface) ---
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
    // Iliac crest / lower abdomen (lower "gomos" + Apollo's belt V-taper)
    {
      center: [0, sec19.y, sec19.centerZ],
      rx: sec19.rx,
      rz: sec19.rz,
      exponent: 0.92,
      twist: Math.PI,
      vCoord: 0.25,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        return (
          1 +
          front * (0.03 + musc * 0.04) -
          back * 0.04 +
          abRelief(theta, 0.72) +
          surface.abdomenProfileBoost(0.19, theta)
        );
      },
      influences: chainSkinWeights(0.24, torsoChain, torsoStops, 0.14),
    },
    // Anatomical waist / middle 6-pack abdominal blocks
    {
      center: [0, sec36.y, sec36.centerZ],
      rx: sec36.rx * (1 + musc * 0.05 + abDef * 0.03),
      rz: sec36.rz * (1 + musc * 0.03),
      exponent: 0.91,
      twist: Math.PI,
      vCoord: 0.39,
      profileMod: (theta) => {
        const backCenter = Math.pow(Math.max(0, -Math.cos(theta)), 3);
        const abs = Math.pow(Math.max(0, Math.cos(theta)), 2);
        return (
          1 -
          backCenter * (0.08 + musc * 0.04) +
          abs * musc * 0.07 +
          abRelief(theta, 1.0) +
          surface.abdomenProfileBoost(0.36, theta)
        );
      },
      influences: chainSkinWeights(0.39, torsoChain, torsoStops, 0.14),
    },
    // Upper abdominal blocks & serratus ribcage taper
    {
      center: [0, sec47.y, sec47.centerZ],
      rx: sec47.rx * (1 + musc * 0.06 + abDef * 0.02),
      rz: sec47.rz * (1 + musc * 0.04),
      exponent: 0.89,
      twist: Math.PI,
      vCoord: 0.49,
      profileMod: (theta) => {
        const backCenter = Math.pow(Math.max(0, -Math.cos(theta)), 4);
        const lat = Math.pow(Math.abs(Math.sin(theta)), 2);
        return (
          1 -
          backCenter * 0.06 +
          lat * musc * 0.07 +
          abRelief(theta, 0.92) +
          surface.abdomenProfileBoost(0.47, theta)
        );
      },
      influences: chainSkinWeights(0.5, torsoChain, torsoStops, 0.14),
    },
    // Lower pectoral shelf / lats expansion
    {
      center: [0, sec56.y, sec56.centerZ],
      rx: sec56.rx * (1 + musc * 0.05 + chestDef * 0.03),
      rz: sec56.rz * (1 + chestDef * 0.04),
      exponent: 0.88,
      twist: Math.PI,
      vCoord: 0.58,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const pecPair = Math.sin(theta * 2) * Math.sin(theta * 2);
        const lat = Math.pow(Math.abs(Math.sin(theta)), 2);
        const sternumDip = Math.pow(front, 6) * chestDef * 0.07;
        return (
          1 +
          front * (0.04 + (bust * 0.14 + chestDef * 0.1) * pecPair + musc * 0.07) -
          sternumDip +
          lat * (musc * 0.09 + chestDef * 0.04) +
          surface.abdomenProfileBoost(0.56, theta)
        );
      },
      influences: chainSkinWeights(0.6, torsoChain, torsoStops, 0.14),
    },
    // Pectoral / Bust apex & broad muscular scapula fullness
    {
      center: [0, sec74.y, sec74.centerZ],
      rx: sec74.rx * (1 + musc * 0.05 + chestDef * 0.04),
      rz: sec74.rz * (1 + musc * 0.04 + chestDef * 0.07),
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.72,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        const twinLobe = Math.pow(Math.abs(Math.sin(theta)), 0.82) * front;
        const sternumDip = Math.pow(front, 6) * (bust * 0.12 + musc * 0.06 + chestDef * 0.14);
        const spineDip = Math.pow(back, 5) * (0.06 + musc * 0.06);
        return (
          1 +
          twinLobe * (0.08 + bust * 0.28 + musc * 0.15 + chestDef * 0.16) -
          sternumDip +
          back * (0.05 + musc * 0.07) -
          spineDip
        );
      },
      influences: chainSkinWeights(0.74, torsoChain, torsoStops, 0.12),
    },
    // Clavicle & shoulder girdle (broad muscular trapezius/deltoid shelf)
    {
      center: [0, sec90.y, sec90.centerZ],
      rx: sec90.rx * (1 + musc * 0.05),
      rz: sec90.rz * (1 + musc * 0.04),
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.83,
      tiltZ: 0.04,
      profileMod: (theta) => {
        const side = Math.pow(Math.abs(Math.sin(theta)), 2);
        const back = Math.max(0, -Math.cos(theta));
        return 1 + side * (0.04 + musc * 0.06) + back * musc * 0.05;
      },
      influences: chainSkinWeights(0.86, torsoChain, torsoStops, 0.1),
    },
    // Trapezius slope into neck base
    {
      center: [0, torsoTopY + 0.005 * scaleH, leanZ],
      rx: surface.neckBaseRx * (1 + musc * 0.08),
      rz: surface.neckBaseRz * (1 + musc * 0.06),
      exponent: 0.94,
      twist: Math.PI,
      vCoord: 0.9,
      tiltZ: 0.02,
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
    uvRect: ORGANIC_SKIN_SUBREGIONS.torso.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: pelvisBone,
  });
  builder.endPart();

  // --- 1b. NON-BIPED LOWER CHASSIS (R13: Centaur / Arachnid / Serpentine) ---
  const bodyPlan = morph.capabilities.bodyPlan;
  if (bodyPlan === 'centaur') {
    buildCentaurChassis(builder, def, morph, skel, seg, surface, scaleH);
  } else if (bodyPlan === 'arachnid') {
    buildArachnidChassis(builder, def, morph, skel, seg, surface, scaleH);
  } else if (bodyPlan === 'serpentine') {
    buildSerpentineBody(builder, def, morph, skel, seg, surface, scaleH);
  }

  // --- 2. ARMS (every arm node dynamically — deltoid blend + bicep/forearm + sculpted palm & thumb) ---
  const armNodes = morph.nodes.filter((n) => n.family === 'arm');
  for (const armNode of armNodes) {
    buildArmLimb(builder, armNode, def, morph, skel, seg.limbRadial, scaleH);
  }

  // --- 3. LEGS (sculpted quad, patella, calf, ankle, arched contoured foot, cloven hoof, or chitin spider leg) ---
  const legNodes = bodyPlan === 'serpentine' ? [] : morph.nodes.filter((n) => n.family === 'leg');
  for (const legNode of legNodes) {
    if (bodyPlan === 'arachnid' || legNode.parentConnection?.socketId.includes('arachnid_hip')) {
      buildArachnidLegLimb(builder, legNode, def, skel, seg.limbRadial, scaleH);
    } else {
      buildLegLimb(builder, legNode, def, morph, skel, seg.limbRadial, scaleH);
    }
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

  // Root shoulder cap deeply inside the torso clavicle for seamless blend without poking through top garments
  const hasSleeve = def.style.top !== 'none' && def.style.sleeveStyle !== 'sleeveless';
  const shoulderInward: Vec3 = [
    p0[0] - sign * baseR * (hasSleeve ? 0.36 : 0.48),
    p0[1] - baseR * (hasSleeve ? 0.08 : 0.02),
    p0[2],
  ];
  const deltoidPeak = lerp3(p0, pElbow, 0.14);

  const rings: LoftRing[] = [
    // Inner shoulder root inside chest
    {
      center: shoulderInward,
      rx: baseR * (hasSleeve ? 0.92 : 1.04 + musc * 0.12),
      rz: baseR * (hasSleeve ? 0.94 : 1.06 + musc * 0.12),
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
    uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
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
    uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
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
  const isCentaur = morph.capabilities.bodyPlan === 'centaur';
  const effectiveFootType: FootType = isCentaur ? 'horse_hoof' : resolveEffectiveFootType(def);
  const isHoof = effectiveFootType === 'cloven_hoof' || effectiveFootType === 'horse_hoof';

  const chain = [thighBone.index, shinBone.index, footBone.index];
  const stops = [0.46, 0.86];

  const pHip = thighBone.head;
  const pKnee = thighBone.tail;
  const pAnkle = shinBone.tail;
  const pToe = footBone.tail;

  const humanRings: LoftRing[] = [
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

  // Equine limb (R16 B; UMN/Mad Barn conformation): a heavy forearm/gaskin that melts into the barrel, a flat
  // carpus or a hock with a rearward point, a cannon that is deeper than wide with the flexor tendon behind it,
  // then the fetlock with its ergot. Front and hind legs differ the way a horse's do.
  const isHindLeg = node.id.includes('hind');
  const back = (theta: number) => Math.max(0, -Math.cos(theta));
  const front = (theta: number) => Math.max(0, Math.cos(theta));
  const tendon = (theta: number) => 1 + back(theta) ** 2 * 0.18 - front(theta) * 0.06;
  const ring = (center: Vec3, rx: number, rz: number, v: number, profileMod?: (theta: number) => number, exponent = 0.92): LoftRing => ({
    center,
    rx: baseR * rx,
    rz: baseR * rz,
    exponent,
    vCoord: v,
    profileMod,
    influences: chainSkinWeights(v, chain, stops, 0.08),
  });
  const jointInf = [
    { boneIndex: thighBone.index, weight: 0.5 },
    { boneIndex: shinBone.index, weight: 0.5 },
  ];
  const fetlock: LoftRing = {
    ...ring(pAnkle, 0.52, 0.66, 0.86, (theta) => 1 + back(theta) ** 2 * 0.25),
    influences: [
      { boneIndex: shinBone.index, weight: 0.4 },
      { boneIndex: footBone.index, weight: 0.6 },
    ],
  };
  const equineRings: LoftRing[] = isHindLeg
    ? [
        { ...ring([pHip[0], pHip[1] + 0.03 * scaleH, pHip[2]], 1.45, 1.75, 0, undefined, 0.94), influences: [{ boneIndex: thighBone.index, weight: 1 }] },
        ring(lerp3(pHip, pKnee, 0.42), 0.95 + musc * 0.1, 1.4 + musc * 0.1, 0.2, (theta) => 1 + back(theta) * 0.12, 0.94),
        ring(lerp3(pHip, pKnee, 0.8), 0.62, 0.9, 0.37),
        { ...ring(pKnee, 0.56, 0.86, 0.46, (theta) => 1 + back(theta) ** 3 * 0.42, 0.75), influences: jointInf },
        ring(lerp3(pKnee, pAnkle, 0.22), 0.42, 0.6, 0.6, tendon),
        ring(lerp3(pKnee, pAnkle, 0.76), 0.4, 0.55, 0.78, tendon),
        fetlock,
      ]
    : [
        { ...ring([pHip[0], pHip[1] + 0.03 * scaleH, pHip[2]], 1.35, 1.6, 0, undefined, 0.94), influences: [{ boneIndex: thighBone.index, weight: 1 }] },
        ring(lerp3(pHip, pKnee, 0.38), 1.0 + musc * 0.1, 1.35 + musc * 0.1, 0.18, (theta) => 1 + front(theta) * 0.12, 0.94),
        ring(lerp3(pHip, pKnee, 0.78), 0.62, 0.74, 0.36),
        { ...ring(pKnee, 0.6, 0.66, 0.46, (theta) => 1 + front(theta) * 0.06, 0.72), influences: jointInf },
        ring(lerp3(pKnee, pAnkle, 0.22), 0.4, 0.56, 0.6, tendon),
        ring(lerp3(pKnee, pAnkle, 0.76), 0.38, 0.52, 0.78, tendon),
        fetlock,
      ];
  const rings = isCentaur ? equineRings : humanRings;
  // Equine legs are read by profile, not by roundness: fewer sides, the budget goes to the barrel (dossier §3.3).
  const legRadial = isCentaur ? Math.max(5, radialSegments - 2) : radialSegments;

  builder.beginPart(`limb_${node.id}`, node.label, node.id, 'limb');
  builder.addLoft({
    rings,
    radialSegments: legRadial,
    uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
    // The centaur root is buried in the barrel.
    capStart: !isCentaur,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: thighBone.index,
  });

  // Sculpted foot / hoof / avian talon / webbed duck foot / beast paw resting strictly on y = 0
  const footH = Math.max(pAnkle[1] * 0.94, 0.056 * scaleH);
  const footW = baseR * (isHoof ? 0.76 : 0.68) * footScale;
  const footwear = def.style.footwear;
  const clawLength = clamp(def.proportions.clawLength ?? 0.75, 0, 2.0);
  const toeSpread = clamp(def.proportions.toeSpread ?? 1.0, 0.6, 1.5);
  const hoofHeight = clamp(def.proportions.hoofHeight ?? 1.0, 0.7, 1.5);
  const webbingAmount = clamp(def.proportions.webbingAmount ?? 0.9, 0.3, 1.2);
  const footInf = [{ boneIndex: footBone.index, weight: 1 }];
  const toeSeg = Math.max(5, Math.min(7, radialSegments));

  if (effectiveFootType === 'cloven_hoof') {
    // --- COW / BULL CLOVEN SPLIT HOOF (flat-grounded on y=0, sloped front wall, twin split toes + V-cleft + rear dewclaws!) ---
    const hoofTopY = clamp(pAnkle[1] * 0.72 * hoofHeight, 0.044 * scaleH, pAnkle[1] * 1.02);
    const pasternR = footW * 0.84;

    // Twin symmetrical split keratin hooves (bottom-to-top with strictly horizontal rings so sole sits 100% flat on y=0!)
    const cleftHalf = footW * (0.48 + (toeSpread - 1) * 0.14);
    const halfRx = footW * 0.48;
    const halfRz = footW * 0.94;
    for (const sideSign of [-1, 1] as const) {
      const botX = pAnkle[0] + sideSign * cleftHalf * 1.06;
      const midX = pAnkle[0] + sideSign * cleftHalf * 0.94;
      const topX = pAnkle[0] + sideSign * cleftHalf * 0.76;

      // Flatten inner medial cleft face and round outer lateral wall, just like real cow hooves!
      const clawProfile = (theta: number) => {
        const inner = Math.max(0, -sideSign * Math.sin(theta));
        const front = Math.max(0, Math.cos(theta));
        const back = Math.max(0, -Math.cos(theta));
        return 1 - inner * 0.24 + front * 0.1 - back * 0.12;
      };

      builder.addLoft({
        rings: [
          // Bottom sole resting DEAD FLAT on y = 0.002, widest & projecting forward in +Z
          {
            center: [botX, 0.002, pAnkle[2] + footW * 0.56],
            rx: halfRx * 1.08,
            rz: halfRz * 1.14,
            exponent: 0.68,
            vCoord: 0.76,
            color: [0.22, 0.22, 0.24],
            profileMod: clawProfile,
            influences: footInf,
          },
          // Mid keratin wall sloping backward toward the pastern
          {
            center: [midX, hoofTopY * 0.5, pAnkle[2] + footW * 0.36],
            rx: halfRx * 0.98,
            rz: halfRz * 0.98,
            exponent: 0.72,
            vCoord: 0.54,
            color: [0.29, 0.29, 0.31],
            profileMod: clawProfile,
            influences: footInf,
          },
          // Top coronet edge tucking cleanly into the pastern hair band
          {
            center: [topX, hoofTopY, pAnkle[2] + footW * 0.16],
            rx: halfRx * 0.86,
            rz: halfRz * 0.84,
            exponent: 0.78,
            vCoord: 0.32,
            color: [0.38, 0.37, 0.38],
            profileMod: clawProfile,
            influences: footInf,
          },
        ],
        radialSegments: Math.max(6, toeSeg),
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: true,
        capEnd: true,
        horizontalRings: true,
        fallbackBoneIndex: footBone.index,
      });

      // Small rear bovine dewclaw behind fetlock (pointing down-and-back)
      builder.addLoft({
        rings: [
          {
            center: [pAnkle[0] + sideSign * footW * 0.34, hoofTopY * 1.12, pAnkle[2] - footW * 0.42],
            rx: footW * 0.17,
            rz: footW * 0.19,
            exponent: 0.84,
            vCoord: 0.35,
            color: [0.28, 0.28, 0.3],
            influences: footInf,
          },
          {
            center: [pAnkle[0] + sideSign * footW * 0.38, hoofTopY * 0.76, pAnkle[2] - footW * 0.68],
            rx: footW * 0.08,
            rz: footW * 0.09,
            exponent: 0.9,
            vCoord: 0.65,
            color: [0.2, 0.2, 0.22],
            influences: footInf,
          },
        ],
        radialSegments: 4,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: footBone.index,
      });
    }

    // Smooth horizontal coronet & pastern cuff sitting squarely above both split hoof halves
    builder.addLoft({
      rings: [
        {
          center: [pAnkle[0], hoofTopY - 0.004 * scaleH, pAnkle[2] + footW * 0.16],
          rx: pasternR * 1.06,
          rz: pasternR * 1.08,
          exponent: 0.84,
          vCoord: 0.28,
          color: [0.56, 0.54, 0.52],
          influences: footInf,
        },
        {
          center: [pAnkle[0], lerp(hoofTopY, pAnkle[1], 0.52), pAnkle[2] + footW * 0.08],
          rx: pasternR * 0.98,
          rz: pasternR * 1.0,
          exponent: 0.88,
          vCoord: 0.5,
          color: [0.42, 0.4, 0.4],
          influences: [
            { boneIndex: shinBone.index, weight: 0.25 },
            { boneIndex: footBone.index, weight: 0.75 },
          ],
        },
        {
          center: [pAnkle[0], pAnkle[1] + 0.022 * scaleH, pAnkle[2]],
          rx: Math.max(pasternR * 0.92, baseR * 0.56),
          rz: Math.max(pasternR * 0.96, baseR * 0.58),
          exponent: 0.9,
          vCoord: 0.72,
          color: [0.36, 0.34, 0.34],
          influences: [
            { boneIndex: shinBone.index, weight: 0.45 },
            { boneIndex: footBone.index, weight: 0.55 },
          ],
        },
      ],
      radialSegments,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: true,
      capEnd: true,
      horizontalRings: true,
      fallbackBoneIndex: footBone.index,
    });
  } else if (effectiveFootType === 'horse_hoof') {
    // --- EQUINE HOOF + PASTERN (R16 B): one bottom-up loft along the hoof-pastern axis. The axis slopes ~52deg
    // in front and ~56deg behind (front pasterns are shallower; UMN, Mad Barn, U. Arkansas FSA3029), the hoof wall
    // flares to a wide sole, a hair band sits on the coronet and the fetlock carries the ergot.
    const yA = pAnkle[1];
    const slope = isHindLeg ? 0.66 : 0.78; // horizontal run per unit of drop along the axis
    const yC = clamp(yA * 0.4 * hoofHeight, 0.03 * scaleH, yA * 0.7);
    const axisZ = (y: number) => pAnkle[2] + (yA - y) * slope;
    const toeHeel = (theta: number) => 1 + Math.max(0, Math.cos(theta)) * 0.06 - Math.max(0, -Math.cos(theta)) * 0.1;
    const ergot = (theta: number) => 1 + Math.max(0, -Math.cos(theta)) ** 2 * 0.22;
    const horn: [number, number, number] = [0.34, 0.35, 0.39];
    const pasternInf = [
      { boneIndex: shinBone.index, weight: 0.3 },
      { boneIndex: footBone.index, weight: 0.7 },
    ];
    const hoofRing = (y: number, z: number, rx: number, rz: number, v: number, extra: Partial<LoftRing>): LoftRing => ({
      center: [pAnkle[0], y, z],
      rx,
      rz,
      exponent: 0.86,
      vCoord: v,
      influences: footInf,
      ...extra,
    });
    builder.addLoft({
      rings: [
        hoofRing(0.002, axisZ(yC) + yC * 0.35, footW * 1.08, footW * 1.25, 0, { exponent: 0.8, color: horn, profileMod: toeHeel }),
        hoofRing(yC * 0.5, axisZ(yC) + yC * 0.17, footW * 1.0, footW * 1.1, 0.14, { color: horn, profileMod: toeHeel }),
        hoofRing(yC, axisZ(yC), footW * 0.86, footW * 0.92, 0.28, { color: [0.46, 0.43, 0.42] }),
        hoofRing(yC + 0.006 * scaleH, axisZ(yC + 0.006 * scaleH), footW * 0.9, footW * 0.96, 0.34, { color: [0.96, 0.92, 0.86] }),
        hoofRing(lerp(yC, yA, 0.5), axisZ(lerp(yC, yA, 0.5)), baseR * 0.42, baseR * 0.5, 0.56, { influences: pasternInf }),
        hoofRing(yA - 0.018 * scaleH, axisZ(yA - 0.018 * scaleH), baseR * 0.5, baseR * 0.62, 0.78, { influences: pasternInf, profileMod: ergot }),
        hoofRing(yA + 0.015 * scaleH, pAnkle[2], baseR * 0.44, baseR * 0.55, 0.9, {
          influences: [
            { boneIndex: shinBone.index, weight: 0.45 },
            { boneIndex: footBone.index, weight: 0.55 },
          ],
        }),
      ],
      radialSegments: legRadial,
      uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
      capStart: true,
      capEnd: false, // buried inside the fetlock
      horizontalRings: true,
      fallbackBoneIndex: footBone.index,
    });
  } else if (effectiveFootType === 'avian') {
    // --- CHICKEN / BIRD AVIAN FOOT (scaly tarsus + 3 splayed forward toes + 1 rear hallux + adjustable curved talons!) ---
    const tarsusR = footW * 0.46;
    const baseY = Math.max(0.018 * scaleH, footH * 0.22);
    const birdCol: [number, number, number] = [1.05, 0.8, 0.3];
    const birdShadow: [number, number, number] = [0.84, 0.6, 0.22];
    const clawCol: [number, number, number] = [0.88, 0.82, 0.72];

    // Slender scaly avian tarsometatarsus ankle column welded solidly into the lower shin
    builder.addLoft({
      rings: [
        {
          center: [pAnkle[0], pAnkle[1] + 0.024 * scaleH, pAnkle[2]],
          rx: Math.max(tarsusR * 1.18, baseR * 0.52),
          rz: Math.max(tarsusR * 1.2, baseR * 0.54),
          exponent: 0.9,
          vCoord: 0.25,
          color: birdCol,
          influences: [
            { boneIndex: shinBone.index, weight: 0.45 },
            { boneIndex: footBone.index, weight: 0.55 },
          ],
        },
        {
          center: [pAnkle[0], lerp(pAnkle[1], baseY, 0.55), pAnkle[2] + 0.004 * scaleH],
          rx: tarsusR * 0.98,
          rz: tarsusR * 1.0,
          exponent: 0.9,
          vCoord: 0.5,
          color: birdCol,
          influences: footInf,
        },
        {
          center: [pAnkle[0], baseY * 0.72, pAnkle[2] + 0.012 * scaleH],
          rx: tarsusR * 1.32,
          rz: tarsusR * 1.28,
          exponent: 0.86,
          vCoord: 0.74,
          color: birdShadow,
          influences: footInf,
        },
      ],
      radialSegments: toeSeg,
      uvRect: ATLAS_REGIONS.accent.uv,
      capStart: true,
      capEnd: true,
      horizontalRings: true,
      fallbackBoneIndex: footBone.index,
    });

    // 3 forward splayed toes + 1 rear hallux toe, each with adjustable curved talon/claw
    const toeSpecs: Array<{ yaw: number; len: number; r: number; isRear?: boolean }> = [
      { yaw: -0.54 * toeSpread, len: footW * 2.15, r: tarsusR * 0.52 },
      { yaw: 0.0, len: footW * 2.65, r: tarsusR * 0.58 },
      { yaw: 0.54 * toeSpread, len: footW * 2.15, r: tarsusR * 0.52 },
      { yaw: Math.PI, len: footW * 1.32, r: tarsusR * 0.46, isRear: true },
    ];
    for (const toe of toeSpecs) {
      const dx = Math.sin(toe.yaw);
      const dz = Math.cos(toe.yaw);
      const t0: Vec3 = [pAnkle[0] + dx * tarsusR * 0.45, baseY * 0.85, pAnkle[2] + 0.01 * scaleH + dz * tarsusR * 0.45];
      const t1: Vec3 = [t0[0] + dx * toe.len * 0.48, Math.max(0.014 * scaleH, toe.r * 1.05), t0[2] + dz * toe.len * 0.48];
      const t2: Vec3 = [t0[0] + dx * toe.len, Math.max(0.011 * scaleH, toe.r * 0.85), t0[2] + dz * toe.len];

      builder.addLoft({
        rings: [
          { center: t0, rx: toe.r * 1.08, rz: toe.r * 1.14, exponent: 0.88, vCoord: 0.26, color: birdCol, influences: footInf },
          { center: t1, rx: toe.r * 0.94, rz: toe.r * 0.98, exponent: 0.88, vCoord: 0.52, color: birdCol, influences: footInf },
          { center: t2, rx: toe.r * 0.72, rz: toe.r * 0.76, exponent: 0.9, vCoord: 0.76, color: birdShadow, influences: footInf },
        ],
        radialSegments: 5,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: footBone.index,
      });

      // Curved sharp avian claw/talon scaling directly with clawLength (0..2.0)
      if (clawLength > 0.04) {
        const cLen = footW * (0.48 + clawLength * 0.78) * (toe.isRear ? 0.82 : 1.0);
        const cMid: Vec3 = [
          t2[0] + dx * cLen * 0.55,
          Math.max(0.008 * scaleH, t2[1] * 0.86),
          t2[2] + dz * cLen * 0.55,
        ];
        const cTip: Vec3 = [
          t2[0] + dx * cLen,
          0.002,
          t2[2] + dz * cLen,
        ];
        builder.addLoft({
          rings: [
            { center: t2, rx: toe.r * 0.62, rz: toe.r * 0.66, exponent: 0.9, vCoord: 0.3, color: clawCol, influences: footInf },
            { center: cMid, rx: toe.r * 0.38, rz: toe.r * 0.42, exponent: 0.92, vCoord: 0.55, color: clawCol, influences: footInf },
            { center: cTip, rx: toe.r * 0.06, rz: toe.r * 0.06, exponent: 1.0, vCoord: 0.78, color: [0.42, 0.38, 0.34], influences: footInf },
          ],
          radialSegments: 4,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: footBone.index,
        });
      }
    }
  } else if (effectiveFootType === 'webbed') {
    // --- DUCK / WATERFOWL WEBBED FOOT (3 splayed toes + 2 sculpted triangular webbing membranes!) ---
    const tarsusR = footW * 0.48;
    const baseY = Math.max(0.016 * scaleH, footH * 0.2);
    const duckCol: [number, number, number] = [1.06, 0.62, 0.2];
    const webCol: [number, number, number] = [0.94, 0.5, 0.16];

    // Slender waterfowl ankle column welded cleanly into the lower shin
    builder.addLoft({
      rings: [
        {
          center: [pAnkle[0], pAnkle[1] + 0.024 * scaleH, pAnkle[2]],
          rx: Math.max(tarsusR * 1.18, baseR * 0.52),
          rz: Math.max(tarsusR * 1.2, baseR * 0.54),
          exponent: 0.9,
          vCoord: 0.25,
          color: duckCol,
          influences: [
            { boneIndex: shinBone.index, weight: 0.45 },
            { boneIndex: footBone.index, weight: 0.55 },
          ],
        },
        {
          center: [pAnkle[0], lerp(pAnkle[1], baseY, 0.52), pAnkle[2] + 0.006 * scaleH],
          rx: tarsusR * 1.02,
          rz: tarsusR * 1.02,
          exponent: 0.9,
          vCoord: 0.5,
          color: duckCol,
          influences: footInf,
        },
        {
          center: [pAnkle[0], baseY * 0.68, pAnkle[2] + 0.012 * scaleH],
          rx: tarsusR * 1.28,
          rz: tarsusR * 1.22,
          exponent: 0.86,
          vCoord: 0.74,
          color: duckCol,
          influences: footInf,
        },
      ],
      radialSegments: toeSeg,
      uvRect: ATLAS_REGIONS.accent.uv,
      capStart: true,
      capEnd: true,
      horizontalRings: true,
      fallbackBoneIndex: footBone.index,
    });

    const yaws = [-0.58 * toeSpread, 0.0, 0.58 * toeSpread];
    const lens = [footW * 2.35, footW * 2.75, footW * 2.35];
    const heelPt: Vec3 = [pAnkle[0], baseY * 0.75, pAnkle[2] + 0.01 * scaleH];
    const toeTips: Vec3[] = [];

    for (let ti = 0; ti < 3; ti++) {
      const yaw = yaws[ti];
      const tLen = lens[ti];
      const dx = Math.sin(yaw);
      const dz = Math.cos(yaw);
      const tMid: Vec3 = [heelPt[0] + dx * tLen * 0.52, Math.max(0.011 * scaleH, tarsusR * 0.44), heelPt[2] + dz * tLen * 0.52];
      const tEnd: Vec3 = [heelPt[0] + dx * tLen, 0.008 * scaleH, heelPt[2] + dz * tLen];
      toeTips.push(tEnd);

      builder.addLoft({
        rings: [
          { center: heelPt, rx: tarsusR * 0.54, rz: tarsusR * 0.46, exponent: 0.88, vCoord: 0.26, color: duckCol, influences: footInf },
          { center: tMid, rx: tarsusR * 0.46, rz: tarsusR * 0.38, exponent: 0.88, vCoord: 0.52, color: duckCol, influences: footInf },
          { center: tEnd, rx: tarsusR * 0.34, rz: tarsusR * 0.26, exponent: 0.9, vCoord: 0.76, color: duckCol, influences: footInf },
        ],
        radialSegments: 5,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: footBone.index,
      });
    }

    // Two sculpted interdigital webbing fans between Left-Center and Center-Right toes
    const webReach = clamp(0.45 + webbingAmount * 0.48, 0.45, 0.98);
    for (let wi = 0; wi < 2; wi++) {
      const a = toeTips[wi];
      const b = toeTips[wi + 1];
      const midAngle = (yaws[wi] + yaws[wi + 1]) * 0.5;
      const midLen = ((lens[wi] + lens[wi + 1]) * 0.5) * webReach;
      const webEdgeA: Vec3 = lerp3(heelPt, a, webReach);
      const webEdgeB: Vec3 = lerp3(heelPt, b, webReach);
      const halfSpan = Math.hypot(webEdgeB[0] - webEdgeA[0], webEdgeB[2] - webEdgeA[2]) * 0.52;
      const webMid: Vec3 = [
        heelPt[0] + Math.sin(midAngle) * midLen * 0.52,
        0.009 * scaleH,
        heelPt[2] + Math.cos(midAngle) * midLen * 0.52,
      ];
      const webOuter: Vec3 = [
        heelPt[0] + Math.sin(midAngle) * midLen * 0.94,
        0.006 * scaleH,
        heelPt[2] + Math.cos(midAngle) * midLen * 0.94,
      ];
      builder.addLoft({
        rings: [
          { center: [heelPt[0], 0.011 * scaleH, heelPt[2]], rx: tarsusR * 0.42, rz: 0.006 * scaleH, exponent: 0.85, vCoord: 0.28, color: webCol, influences: footInf },
          { center: webMid, rx: halfSpan * 0.62, rz: 0.006 * scaleH, exponent: 0.75, vCoord: 0.52, color: webCol, influences: footInf },
          { center: webOuter, rx: halfSpan * 0.94, rz: 0.004 * scaleH, exponent: 0.7, vCoord: 0.76, color: webCol, influences: footInf },
        ],
        radialSegments: 4,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: footBone.index,
      });
    }
  } else if (effectiveFootType === 'beast_paw') {
    // --- BEAST / WOLF / FELINE PAW (continuous ankle-metatarsus bridge + flat-grounded paw cushion + 4 embedded toes + curved claws!) ---
    const heelZ = pAnkle[2] - footW * 0.56;
    const padFrontZ = pAnkle[2] + footW * 1.06;
    const pawUv = ORGANIC_SKIN_SUBREGIONS.limbs.uv;
    const ankleR = Math.max(footW * 0.74, baseR * 0.54);

    // 1. Continuous vertical ankle / metatarsus bridge welding the shin cleanly into the paw (ZERO floating gap!)
    builder.addLoft({
      rings: [
        {
          center: [pAnkle[0], footH * 0.34, pAnkle[2] + footW * 0.14],
          rx: footW * 0.92,
          rz: footW * 0.88,
          exponent: 0.86,
          vCoord: 0.25,
          influences: footInf,
        },
        {
          center: [pAnkle[0], lerp(footH * 0.34, pAnkle[1], 0.56), pAnkle[2] + footW * 0.05],
          rx: ankleR * 1.04,
          rz: ankleR * 1.06,
          exponent: 0.9,
          vCoord: 0.55,
          influences: [
            { boneIndex: shinBone.index, weight: 0.28 },
            { boneIndex: footBone.index, weight: 0.72 },
          ],
        },
        {
          center: [pAnkle[0], pAnkle[1] + 0.024 * scaleH, pAnkle[2]],
          rx: ankleR,
          rz: ankleR * 1.04,
          exponent: 0.92,
          vCoord: 0.82,
          influences: [
            { boneIndex: shinBone.index, weight: 0.45 },
            { boneIndex: footBone.index, weight: 0.55 },
          ],
        },
      ],
      radialSegments,
      uvRect: pawUv,
      capStart: true,
      capEnd: true,
      horizontalRings: true,
      fallbackBoneIndex: footBone.index,
    });

    // 2. Sculpted flat-grounded paw metatarsal cushion (seamless from heel to front toe knuckles)
    const pawFlatBottom = (theta: number) => {
      const down = Math.max(0, -Math.cos(theta));
      return 1 - down * 0.1;
    };
    builder.addLoft({
      rings: [
        {
          center: [pAnkle[0], footH * 0.44, heelZ],
          rx: footW * 0.86,
          rz: footH * 0.44,
          exponent: 0.86,
          vCoord: 0.1,
          profileMod: pawFlatBottom,
          influences: footInf,
        },
        {
          center: [pAnkle[0], footH * 0.48, pAnkle[2] + footW * 0.26],
          rx: footW * 1.08,
          rz: footH * 0.46,
          exponent: 0.82,
          vCoord: 0.5,
          profileMod: pawFlatBottom,
          influences: footInf,
        },
        {
          center: [pAnkle[0], footH * 0.36, padFrontZ],
          rx: footW * 1.14,
          rz: footH * 0.36,
          exponent: 0.78,
          vCoord: 0.9,
          profileMod: pawFlatBottom,
          influences: footInf,
        },
      ],
      radialSegments,
      uvRect: pawUv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: footBone.index,
    });

    // 3. 4 plump beast toes deeply rooted inside the paw cushion + embedded curved claws (zero detachment!)
    const pawToeSpecs = [
      { yaw: -0.4 * toeSpread, xOff: -footW * 0.68, len: footW * 0.94, r: footW * 0.32 },
      { yaw: -0.13 * toeSpread, xOff: -footW * 0.23, len: footW * 1.16, r: footW * 0.35 },
      { yaw: 0.13 * toeSpread, xOff: footW * 0.23, len: footW * 1.16, r: footW * 0.35 },
      { yaw: 0.4 * toeSpread, xOff: footW * 0.68, len: footW * 0.94, r: footW * 0.32 },
    ];
    for (const pt of pawToeSpecs) {
      const dx = Math.sin(pt.yaw);
      const dz = Math.cos(pt.yaw);
      // Anchor t0 well inside the metatarsal cushion so toes NEVER detach at any toeSpread
      const t0: Vec3 = [pAnkle[0] + pt.xOff * 0.88, footH * 0.3, padFrontZ - footW * 0.36];
      const t1: Vec3 = [t0[0] + dx * pt.len * 0.56, footH * 0.28, t0[2] + dz * pt.len * 0.56];
      const t2: Vec3 = [t0[0] + dx * pt.len, Math.max(0.013 * scaleH, pt.r * 0.76), t0[2] + dz * pt.len];
      builder.addLoft({
        rings: [
          { center: t0, rx: pt.r * 1.0, rz: pt.r * 0.96, exponent: 0.86, vCoord: 0.2, influences: footInf },
          { center: t1, rx: pt.r * 1.08, rz: pt.r * 0.98, exponent: 0.84, vCoord: 0.58, influences: footInf },
          { center: t2, rx: pt.r * 0.84, rz: pt.r * 0.74, exponent: 0.88, vCoord: 0.92, color: [0.86, 0.82, 0.8], influences: footInf },
        ],
        radialSegments: 5,
        uvRect: pawUv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: footBone.index,
      });

      if (clawLength > 0.06) {
        const cLen = footW * (0.28 + clawLength * 0.56);
        const cBase: Vec3 = [t2[0] - dx * pt.r * 0.3, t2[1] * 0.94, t2[2] - dz * pt.r * 0.3];
        const cMid: Vec3 = [t2[0] + dx * cLen * 0.5, Math.max(0.008 * scaleH, t2[1] * 0.78), t2[2] + dz * cLen * 0.5];
        const cTip: Vec3 = [t2[0] + dx * cLen, 0.002, t2[2] + dz * cLen];
        builder.addLoft({
          rings: [
            { center: cBase, rx: pt.r * 0.46, rz: pt.r * 0.48, exponent: 0.9, vCoord: 0.28, color: [0.28, 0.26, 0.28], influences: footInf },
            { center: cMid, rx: pt.r * 0.3, rz: pt.r * 0.32, exponent: 0.92, vCoord: 0.54, color: [0.22, 0.2, 0.22], influences: footInf },
            { center: cTip, rx: pt.r * 0.06, rz: pt.r * 0.06, exponent: 1.0, vCoord: 0.78, color: [0.14, 0.14, 0.16], influences: footInf },
          ],
          radialSegments: 4,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: footBone.index,
        });
      }
    }
  } else {
    // --- HUMAN FOOT / SHOE / BOOT / SNEAKER resting flat on y = 0 ---
    const footUv = footwear === 'none' ? ORGANIC_SKIN_SUBREGIONS.limbs.uv : ATLAS_REGIONS.footwear.uv;
    const heelZ = pAnkle[2] - footW * 0.64;
    const toeZ = Math.max(pToe[2], pAnkle[2] + footW * 1.92);
    const chunky = footwear === 'boots' || footwear === 'tall_boots' || footwear === 'armored_boots' || footwear === 'sneakers';
    const soleBoost = chunky ? 1.08 : 0.94;
    const flatBottomMod = (theta: number) => {
      const down = Math.max(0, -Math.cos(theta));
      return 1 - down * 0.08;
    };

    const footRings: LoftRing[] = [
      {
        center: [pAnkle[0], footH * 0.44, heelZ],
        rx: footW * 0.76 * soleBoost,
        rz: footH * 0.44,
        exponent: 0.84,
        vCoord: 0.0,
        profileMod: flatBottomMod,
        influences: footInf,
      },
      {
        center: [pAnkle[0], footH * 0.56, pAnkle[2] + (toeZ - pAnkle[2]) * 0.14],
        rx: footW * 0.86 * soleBoost,
        rz: footH * 0.54,
        exponent: 0.8,
        vCoord: 0.26,
        profileMod: flatBottomMod,
        influences: footInf,
      },
      {
        center: [pAnkle[0], footH * 0.46, pAnkle[2] + (toeZ - pAnkle[2]) * 0.48],
        rx: footW * 0.94 * soleBoost,
        rz: footH * 0.44,
        exponent: 0.78,
        vCoord: 0.58,
        profileMod: flatBottomMod,
        influences: footInf,
      },
      {
        center: [pAnkle[0], footH * 0.36, pAnkle[2] + (toeZ - pAnkle[2]) * 0.8],
        rx: footW * 0.96 * soleBoost,
        rz: footH * 0.35,
        exponent: 0.76,
        vCoord: 0.84,
        profileMod: flatBottomMod,
        influences: footInf,
      },
      {
        center: [pAnkle[0], footH * 0.26, toeZ],
        rx: footW * 0.66 * soleBoost,
        rz: footH * 0.24,
        exponent: 0.82,
        vCoord: 1.0,
        influences: footInf,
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

  const isBovineHorn = def.facial.headFamily === 'bovine';
  const thick = node.parameters.thicknessScale ?? 1.0;
  const r0 = morph.metrics.headRadiusX * (isBovineHorn ? 0.39 : 0.26) * thick;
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

  let rings: LoftRing[];
  if (isBovineHorn) {
    // 7-station iconic Minoan Knossos lyre horn: thick golden root -> tight outward base -> heroic faceted elbow -> tall inward-arching shaft -> crisp outward S-flick tip
    // vCoord stays strictly inside [0.22, 0.80] so accent region's 0.12/0.88 stitch bands NEVER touch the horns!
    const spanX = Math.abs(p1[0] - p0[0]);
    const spanY = Math.max(0.18, p2[1] - p0[1]);
    const spanZ = p2[2] - p0[2];

    const h0: Vec3 = [p0[0] - sign * r0 * 0.42, p0[1] - r0 * 0.04, p0[2]];
    const h1: Vec3 = [p0[0] + sign * spanX * 0.56, p0[1] - spanY * 0.02, p0[2] + spanZ * 0.12];
    const h2: Vec3 = [p0[0] + sign * spanX * 1.02, p0[1] + spanY * 0.14, p0[2] + spanZ * 0.3];
    const h3: Vec3 = [p0[0] + sign * spanX * 1.04, p0[1] + spanY * 0.44, p0[2] + spanZ * 0.56];
    const h4: Vec3 = [p0[0] + sign * spanX * 0.86, p0[1] + spanY * 0.74, p0[2] + spanZ * 0.78];
    const h5: Vec3 = [p0[0] + sign * spanX * 0.78, p0[1] + spanY * 0.9, p0[2] + spanZ * 0.92];
    const h6: Vec3 = [p0[0] + sign * spanX * 0.9, p0[1] + spanY * 1.05, p0[2] + spanZ * 1.0];

    rings = [
      {
        center: h0,
        rx: r0 * 1.12,
        rz: r0 * 1.16,
        exponent: 0.9,
        vCoord: 0.22,
        color: [0.9, 0.76, 0.42],
        influences: [{ boneIndex: baseBone.index, weight: 1 }],
      },
      {
        center: h1,
        rx: r0 * 0.98,
        rz: r0 * 1.02,
        exponent: 0.9,
        vCoord: 0.32,
        color: [0.96, 0.84, 0.5],
        influences: [
          { boneIndex: baseBone.index, weight: 0.88 },
          { boneIndex: tipBone.index, weight: 0.12 },
        ],
      },
      {
        center: h2,
        rx: r0 * 0.86,
        rz: r0 * 0.88,
        exponent: 0.9,
        vCoord: 0.42,
        color: [1.02, 0.92, 0.58],
        influences: [
          { boneIndex: baseBone.index, weight: 0.52 },
          { boneIndex: tipBone.index, weight: 0.48 },
        ],
      },
      {
        center: h3,
        rx: r0 * 0.68,
        rz: r0 * 0.7,
        exponent: 0.92,
        vCoord: 0.55,
        color: [1.05, 0.96, 0.68],
        influences: [
          { boneIndex: baseBone.index, weight: 0.18 },
          { boneIndex: tipBone.index, weight: 0.82 },
        ],
      },
      {
        center: h4,
        rx: r0 * 0.46,
        rz: r0 * 0.48,
        exponent: 0.95,
        vCoord: 0.66,
        color: [1.08, 1.02, 0.78],
        influences: [{ boneIndex: tipBone.index, weight: 1 }],
      },
      {
        center: h5,
        rx: r0 * 0.24,
        rz: r0 * 0.24,
        exponent: 0.98,
        vCoord: 0.74,
        color: [1.1, 1.06, 0.88],
        influences: [{ boneIndex: tipBone.index, weight: 1 }],
      },
      {
        center: h6,
        rx: r0 * 0.048,
        rz: r0 * 0.048,
        exponent: 1.0,
        vCoord: 0.8,
        color: [1.12, 1.1, 0.94],
        influences: [{ boneIndex: tipBone.index, weight: 1 }],
      },
    ];
  } else {
    rings = [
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
  }

  builder.beginPart(`horn_${node.id}`, node.label, node.id, 'head');
  builder.addLoft({
    rings,
    radialSegments: isBovineHorn ? Math.max(6, Math.min(8, radialSegments)) : radialSegments,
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

  const isCentaurTail = morph.capabilities.bodyPlan === 'centaur';
  const thick = node.parameters.thicknessScale ?? 1.0;
  const r0 = (isCentaurTail ? 0.048 : 0.036) * scaleH * thick;
  const p0 = baseBone.head;
  const p1 = baseBone.tail;
  const p2 = tipBone.tail;

  // R16 B: a horse tail is a short bony dock, then a hair fan that is deep in profile and ends blunt.
  const tailRing = (center: Vec3, rx: number, rz: number, v: number, wTip: number): LoftRing => ({
    center,
    rx: r0 * rx,
    rz: r0 * rz,
    vCoord: v,
    influences: wTip <= 0
      ? [{ boneIndex: baseBone.index, weight: 1 }]
      : wTip >= 1
        ? [{ boneIndex: tipBone.index, weight: 1 }]
        : [
            { boneIndex: baseBone.index, weight: 1 - wTip },
            { boneIndex: tipBone.index, weight: wTip },
          ],
  });
  const rings: LoftRing[] = isCentaurTail
    ? [
        tailRing(p0, 0.8, 0.85, 0, 0),
        tailRing(lerp3(p0, p1, 0.45), 0.75, 0.8, 0.2, 0.1),
        tailRing(lerp3(p0, p1, 0.75), 1.25, 1.7, 0.38, 0.25),
        tailRing(p1, 1.45, 2.3, 0.55, 0.5),
        tailRing(lerp3(p1, p2, 0.5), 1.55, 2.6, 0.75, 1),
        tailRing(lerp3(p1, p2, 0.85), 1.45, 2.5, 0.92, 1),
        tailRing(p2, 1.05, 1.7, 1, 1),
      ]
    : [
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
    uvRect: isCentaurTail ? ATLAS_REGIONS.hair.uv : ORGANIC_SKIN_SUBREGIONS.limbs.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: baseBone.index,
  });
  builder.endPart();
}

/**
 * R13: Sculpted equine barrel, chest prow, withers bridge, and hindquarters for Centaur body plan.
 */
function buildCentaurChassis(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  seg: DetailSegments,
  surface: ReturnType<typeof resolveAnatomicalSurfaceFromMorphology>,
  scaleH: number,
): void {
  const pelvisBone = boneIdx(skel, 'torso_main/pelvis');
  const hindBone = boneIdx(skel, 'torso_main/hind_pelvis', pelvisBone);

  // Same resolver as morphology/graph.ts: skeleton and mesh share one set of equine ratios.
  const body = resolveCentaurBody({
    pelvisY: morph.metrics.pelvisY,
    torsoHeight: morph.metrics.torsoTopY - morph.metrics.pelvisY,
    scaleH,
    hipHalfW: surface.hipW,
    musculature: surface.musculature,
  });

  // Subtle equine coat tone contrast from human upper skin (warm shaded flank & darker underbelly)
  const coatLight: [number, number, number] = [0.95, 0.9, 0.86];
  const coatMid: [number, number, number] = [0.84, 0.77, 0.72];
  const coatRear: [number, number, number] = [0.76, 0.69, 0.65];

  // Barrel stations from chest prow to tail root. `top`/`bottom` are offsets from the withers line in
  // units of barrel depth, so the topline reads withers → dipped back → croup and the belly line reads
  // deep girth → tucked flank. `hind` is the share of skin weight on the hind-pelvis bone.
  const stations: ReadonlyArray<{
    t: number;
    top: number;
    bottom: number;
    width: number;
    exponent: number;
    color: [number, number, number];
    hind: number;
  }> = [
    { t: -0.07, top: -0.42, bottom: -0.7, width: 0.3, exponent: 0.9, color: coatLight, hind: 0 }, // breast tip
    { t: -0.035, top: -0.3, bottom: -0.76, width: 0.5, exponent: 0.88, color: coatLight, hind: 0 }, // breast
    { t: 0.0, top: -0.18, bottom: -0.8, width: 0.66, exponent: 0.86, color: coatLight, hind: 0 }, // point of shoulder
    { t: 0.07, top: -0.06, bottom: -0.9, width: 0.84, exponent: 0.86, color: coatLight, hind: 0 }, // shoulder
    { t: 0.14, top: 0.02, bottom: -0.96, width: 0.92, exponent: 0.86, color: coatLight, hind: 0 }, // withers
    { t: 0.28, top: -0.01, bottom: -1.04, width: 1.0, exponent: 0.9, color: coatMid, hind: 0.12 }, // girth (deepest)
    { t: 0.42, top: -0.05, bottom: -1.0, width: 1.02, exponent: 0.92, color: coatMid, hind: 0.4 }, // ribs
    { t: 0.56, top: -0.07, bottom: -0.92, width: 0.96, exponent: 0.92, color: coatMid, hind: 0.7 }, // back / loin
    { t: 0.68, top: -0.05, bottom: -0.84, width: 0.92, exponent: 0.92, color: coatMid, hind: 0.88 }, // flank tuck
    { t: 0.8, top: -0.01, bottom: -0.86, width: 1.06, exponent: 0.88, color: coatRear, hind: 1 }, // stifle / haunch
    { t: 0.88, top: 0.0, bottom: -0.86, width: 1.06, exponent: 0.88, color: coatRear, hind: 1 }, // croup
    { t: 0.95, top: -0.06, bottom: -0.78, width: 0.86, exponent: 0.88, color: coatRear, hind: 1 }, // point of buttock
    { t: 1.0, top: -0.14, bottom: -0.56, width: 0.42, exponent: 0.92, color: coatRear, hind: 1 }, // tail root
  ];

  const rings: LoftRing[] = stations.map((st) => {
    const topY = body.backTopY + st.top * body.depth;
    const bottomY = body.backTopY + st.bottom * body.depth;
    return {
      center: [0, (topY + bottomY) / 2, body.zFront - st.t * body.length],
      rx: body.rx * st.width,
      rz: (topY - bottomY) / 2,
      exponent: st.exponent,
      vCoord: st.t,
      color: st.color,
      influences:
        st.hind <= 0
          ? [{ boneIndex: pelvisBone, weight: 1 }]
          : st.hind >= 1
            ? [{ boneIndex: hindBone, weight: 1 }]
            : [
                { boneIndex: pelvisBone, weight: 1 - st.hind },
                { boneIndex: hindBone, weight: st.hind },
              ],
    };
  });

  // R16 B: the barrel is the biggest mass of the figure, so it gets every station at every tier and more sides
  // than the human torso (dossier §3.3: barrel + junction >= a pair of legs).
  builder.beginPart('body_centaur_chassis', 'Corpo Equino (Centauro)', 'torso_main', 'body');
  builder.addLoft({
    rings,
    radialSegments: Math.round(seg.torsoRadial * 1.25),
    uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: hindBone,
  });
  builder.endPart();

  // R16 B junction: a sleeve from the human waist (inside the torso skin) that flares over the human hips and
  // dives into the withers, so the torso grows out of the horse instead of being stuck on top of it.
  const upper = surface.sampleTorsoSection(0.24);
  const waist = surface.sampleTorsoSection(0.12);
  const hipLine = surface.sampleTorsoSection(0.03);
  const yHip = body.backTopY - 0.12 * body.depth;
  const yDeep = body.backTopY - 0.32 * body.depth;
  const pelvisInf = [{ boneIndex: pelvisBone, weight: 1 }];
  builder.beginPart('body_centaur_junction', 'Junção Humano-Equino (Centauro)', 'torso_main', 'body');
  builder.addLoft({
    rings: [
      { center: [0, upper.y, upper.centerZ], rx: upper.rx * 0.96, rz: upper.rz * 0.96, exponent: 0.9, vCoord: 0, influences: pelvisInf },
      { center: [0, waist.y, waist.centerZ + 0.01 * scaleH], rx: waist.rx * 1.12, rz: waist.rz * 1.18, exponent: 0.88, vCoord: 0.3, influences: pelvisInf },
      {
        center: [0, yHip, hipLine.centerZ - 0.01 * scaleH],
        rx: Math.max(body.rx * 0.92, hipLine.rx * 1.06),
        rz: Math.min(hipLine.rz * 1.3, body.zFront - hipLine.centerZ - 0.01 * scaleH),
        exponent: 0.86,
        vCoord: 0.65,
        color: coatLight,
        influences: pelvisInf,
      },
      { center: [0, yDeep, hipLine.centerZ - 0.02 * scaleH], rx: body.rx * 0.8, rz: hipLine.rz * 1.15, exponent: 0.9, vCoord: 1, color: coatLight, influences: pelvisInf },
    ],
    radialSegments: seg.torsoRadial,
    uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
    capStart: false,
    capEnd: false,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: pelvisBone,
  });
  builder.endPart();
}

/**
 * R13: Chitinous prosoma carapace + bulbous segmented spider abdomen (opisthosoma) for Arachnid body plan.
 */
function buildArachnidChassis(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  _morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  seg: DetailSegments,
  surface: ReturnType<typeof resolveAnatomicalSurfaceFromMorphology>,
  scaleH: number,
): void {
  const pelvisBone = boneIdx(skel, 'torso_main/pelvis');
  const hindBone = boneIdx(skel, 'torso_main/hind_pelvis', pelvisBone);
  const pelvisY = surface.pelvisY;
  const hipW = surface.hipW;

  const prosomaRx = clamp(Math.max(hipW * 1.28, 0.165 * scaleH), 0.12, 0.32);
  const prosomaRy = clamp(0.118 * scaleH, 0.08, 0.24);
  const abdRx = clamp(Math.max(hipW * 1.72, 0.255 * scaleH), 0.18, 0.48);
  const abdRy = clamp(0.215 * scaleH, 0.14, 0.4);

  const chitinFront: [number, number, number] = [0.68, 0.65, 0.72];
  const chitinMid: [number, number, number] = [0.54, 0.51, 0.59];
  const chitinBulb: [number, number, number] = [0.46, 0.43, 0.52];
  const chitinTip: [number, number, number] = [0.36, 0.34, 0.42];

  const carapaceMod = (theta: number) => {
    const top = Math.max(0, Math.cos(theta));
    const bot = Math.max(0, -Math.cos(theta));
    return 1 + top * 0.1 - bot * 0.16;
  };

  builder.beginPart('body_arachnid_chassis', 'Carapaça e Abdômen Aracnídeo', 'torso_main', 'body');

  // 1. Armored Prosoma / Cephalothorax bridging human waist over all 8 leg sockets
  const prosomaRings: LoftRing[] = [
    {
      center: [0, pelvisY - 0.072 * scaleH, 0.11 * scaleH],
      rx: prosomaRx * 0.64,
      rz: prosomaRy * 0.64,
      exponent: 0.8,
      vCoord: 0.0,
      color: chitinFront,
      profileMod: carapaceMod,
      influences: [{ boneIndex: pelvisBone, weight: 1 }],
    },
    {
      center: [0, pelvisY - 0.045 * scaleH, 0.02 * scaleH],
      rx: prosomaRx * 1.04,
      rz: prosomaRy * 1.02,
      exponent: 0.82,
      vCoord: 0.35,
      color: chitinFront,
      profileMod: carapaceMod,
      influences: [{ boneIndex: pelvisBone, weight: 1 }],
    },
    {
      center: [0, pelvisY - 0.045 * scaleH, -0.14 * scaleH],
      rx: prosomaRx * 1.08,
      rz: prosomaRy * 1.02,
      exponent: 0.82,
      vCoord: 0.72,
      color: chitinMid,
      profileMod: carapaceMod,
      influences: [
        { boneIndex: pelvisBone, weight: 0.5 },
        { boneIndex: hindBone, weight: 0.5 },
      ],
    },
    // Narrow pedicel waist connecting prosoma to spider abdomen
    {
      center: [0, pelvisY - 0.04 * scaleH, -0.32 * scaleH],
      rx: prosomaRx * 0.64,
      rz: prosomaRy * 0.68,
      exponent: 0.9,
      vCoord: 1.0,
      color: chitinMid,
      influences: [{ boneIndex: hindBone, weight: 1 }],
    },
  ];
  builder.addLoft({
    rings: prosomaRings,
    radialSegments: seg.torsoRadial,
    uvRect: ATLAS_REGIONS.accent.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: pelvisBone,
  });

  // 2. Bulbous Spider Abdomen (Opisthosoma) rising behind the waist with spinneret apex
  const abdomenRings: LoftRing[] = [
    {
      center: [0, pelvisY - 0.035 * scaleH, -0.29 * scaleH],
      rx: abdRx * 0.36,
      rz: abdRy * 0.38,
      exponent: 0.92,
      vCoord: 0.0,
      color: chitinMid,
      influences: [{ boneIndex: hindBone, weight: 1 }],
    },
    {
      center: [0, pelvisY + 0.015 * scaleH, -0.43 * scaleH],
      rx: abdRx * 0.88,
      rz: abdRy * 0.86,
      exponent: 0.9,
      vCoord: 0.25,
      color: chitinBulb,
      profileMod: carapaceMod,
      influences: [{ boneIndex: hindBone, weight: 1 }],
    },
    {
      center: [0, pelvisY + 0.055 * scaleH, -0.6 * scaleH],
      rx: abdRx * 1.04,
      rz: abdRy * 1.04,
      exponent: 0.92,
      vCoord: 0.56,
      color: chitinBulb,
      profileMod: carapaceMod,
      influences: [{ boneIndex: hindBone, weight: 1 }],
    },
    {
      center: [0, pelvisY + 0.045 * scaleH, -0.76 * scaleH],
      rx: abdRx * 0.72,
      rz: abdRy * 0.72,
      exponent: 0.92,
      vCoord: 0.82,
      color: chitinTip,
      influences: [{ boneIndex: hindBone, weight: 1 }],
    },
    {
      center: [0, pelvisY + 0.015 * scaleH, -0.88 * scaleH],
      rx: abdRx * 0.22,
      rz: abdRy * 0.22,
      exponent: 0.94,
      vCoord: 1.0,
      color: chitinTip,
      influences: [{ boneIndex: hindBone, weight: 1 }],
    },
  ];
  builder.addLoft({
    rings: def.visual.topologyDetail === 'low'
      ? [abdomenRings[0], abdomenRings[1], abdomenRings[2], abdomenRings[4]]
      : abdomenRings,
    radialSegments: seg.torsoRadial,
    uvRect: ATLAS_REGIONS.accent.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: hindBone,
  });

  builder.endPart();
}

/**
 * R13: Articulated chitinous spider leg (coxa/femur arch -> armored knee -> tapered tibia -> pointed tarsus claw at y=0).
 */
function buildArachnidLegLimb(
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

  const thick = (node.parameters.thicknessScale ?? 1.0) * def.proportions.legThickness;
  const baseR = clamp(0.036 * scaleH * thick, 0.02, 0.072);

  const pHip = thighBone.head;
  const pKnee = thighBone.tail;
  const pAnkle = shinBone.tail;
  const pTip: Vec3 = [footBone.tail[0], Math.max(0.004, footBone.tail[1]), footBone.tail[2]];

  const segDark: [number, number, number] = [0.5, 0.47, 0.56];
  const segJoint: [number, number, number] = [0.76, 0.72, 0.8];
  const segClaw: [number, number, number] = [0.34, 0.32, 0.38];

  const legRadial = Math.max(4, Math.min(8, radialSegments));
  const rings: LoftRing[] = [
    // Coxa anchored inside prosoma
    {
      center: pHip,
      rx: baseR * 1.15,
      rz: baseR * 1.1,
      exponent: 0.82,
      vCoord: 0.0,
      color: segJoint,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Mid-femur carapace swell
    {
      center: lerp3(pHip, pKnee, 0.52),
      rx: baseR * 0.96,
      rz: baseR * 0.92,
      exponent: 0.84,
      vCoord: 0.25,
      color: segDark,
      influences: [{ boneIndex: thighBone.index, weight: 1 }],
    },
    // Spiked patella / high arched spider knee
    {
      center: pKnee,
      rx: baseR * 1.12,
      rz: baseR * 1.06,
      exponent: 0.76,
      vCoord: 0.46,
      color: segJoint,
      influences: [
        { boneIndex: thighBone.index, weight: 0.5 },
        { boneIndex: shinBone.index, weight: 0.5 },
      ],
    },
    // Mid-tibia slender taper
    {
      center: lerp3(pKnee, pAnkle, 0.54),
      rx: baseR * 0.72,
      rz: baseR * 0.7,
      exponent: 0.86,
      vCoord: 0.7,
      color: segDark,
      influences: [{ boneIndex: shinBone.index, weight: 1 }],
    },
    // Metatarsus ankle knuckle
    {
      center: pAnkle,
      rx: baseR * 0.62,
      rz: baseR * 0.6,
      exponent: 0.82,
      vCoord: 0.84,
      color: segJoint,
      influences: [
        { boneIndex: shinBone.index, weight: 0.45 },
        { boneIndex: footBone.index, weight: 0.55 },
      ],
    },
    // Tapered tarsus tip touching ground plane y = 0
    {
      center: pTip,
      rx: baseR * 0.16,
      rz: baseR * 0.16,
      exponent: 0.94,
      vCoord: 1.0,
      color: segClaw,
      influences: [{ boneIndex: footBone.index, weight: 1 }],
    },
  ];

  builder.beginPart(`limb_${node.id}`, node.label, node.id, 'limb');
  builder.addLoft({
    rings,
    radialSegments: legRadial,
    uvRect: ATLAS_REGIONS.accent.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: thighBone.index,
  });
  builder.endPart();
}

/**
 * R13: Continuous 6-segment sinuous serpentine lower body (Naga / Lamia) transitioning smoothly
 * from human waist down to a grounded floor coil resting flush on y = 0.
 */
function buildSerpentineBody(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
  seg: DetailSegments,
  surface: ReturnType<typeof resolveAnatomicalSurfaceFromMorphology>,
  scaleH: number,
): void {
  const pelvisBone = boneIdx(skel, 'torso_main/pelvis');
  const segBoneIds = morph.capabilities.serpentBoneIds;
  if (segBoneIds.length === 0) return;

  const segBones = segBoneIds.map((id) => skel.bones[boneIdx(skel, id, pelvisBone)]).filter(Boolean);
  if (segBones.length === 0) return;

  const chain = [pelvisBone, ...segBones.map((b) => b.index)];
  const stopCount = segBones.length;
  const stops: number[] = [];
  for (let i = 0; i < stopCount; i++) {
    stops.push((i + 1) / (stopCount + 1));
  }

  const hipW = surface.hipW;
  const hipD = surface.hipD;
  const baseR = clamp(Math.max(hipW * 0.96, 0.125 * scaleH), 0.085, 0.25);

  const serpentProfile = (dorsalRidge: number, ventralFlat: number) => (theta: number) => {
    const dorsal = Math.pow(Math.max(0, Math.cos(theta)), 3);
    const ventral = Math.max(0, -Math.cos(theta));
    return 1 + dorsal * dorsalRidge - ventral * ventralFlat;
  };

  // Sample continuous points: waist root -> each bone head & mid -> final tail tip
  const rings: LoftRing[] = [];
  const pPelvis: Vec3 = [0, surface.pelvisY + 0.03 * scaleH, surface.sampleTorsoSection(0.03).centerZ];
  rings.push({
    center: pPelvis,
    rx: hipW * 0.98,
    rz: hipD * 0.98,
    exponent: 0.92,
    vCoord: 0.0,
    color: [0.98, 0.98, 0.98],
    influences: [{ boneIndex: pelvisBone, weight: 1 }],
  });

  const isLow = def.visual.topologyDetail === 'low';
  const totalSegs = segBones.length;
  for (let i = 0; i < totalSegs; i++) {
    const bone = segBones[i];
    const t0 = (i + 0.45) / (totalSegs + 0.6);
    const t1 = (i + 1.0) / (totalSegs + 0.6);

    if (!isLow) {
      const midPos = lerp3(bone.head, bone.tail, 0.5);
      const taperMid = Math.pow(1 - t0 * 0.86, 0.9);
      const desiredMidR = Math.max(0.014 * scaleH, baseR * taperMid);
      const groundedRy = i >= 2 ? Math.min(desiredMidR * 0.88, Math.max(0.012, midPos[1] - 0.002)) : desiredMidR * 0.94;
      const shade = lerp(0.95, 0.72, t0);
      rings.push({
        center: midPos,
        rx: desiredMidR * (i >= 2 ? 1.08 : 1.0),
        rz: groundedRy,
        exponent: i >= 2 ? 0.88 : 0.92,
        vCoord: clamp(t0, 0.05, 0.96),
        color: [shade * 0.94, shade, shade * 0.92],
        profileMod: serpentProfile(i >= 1 ? 0.1 : 0.04, i >= 2 ? 0.14 : 0.02),
        influences: chainSkinWeights(t0, chain, stops, 0.1),
      });
    }

    const endPos = bone.tail;
    const isFinal = i === totalSegs - 1;
    const taperEnd = isFinal ? 0.09 : Math.pow(1 - t1 * 0.86, 0.9);
    const desiredEndR = Math.max(0.01 * scaleH, baseR * taperEnd);
    const groundedEndRy =
      i >= 1
        ? Math.min(desiredEndR * 0.86, Math.max(0.008, endPos[1] - 0.002))
        : desiredEndR * 0.94;
    const shadeEnd = lerp(0.92, 0.66, t1);
    rings.push({
      center: endPos,
      rx: desiredEndR * (i >= 1 && !isFinal ? 1.08 : 1.0),
      rz: groundedEndRy,
      exponent: i >= 1 ? 0.88 : 0.92,
      vCoord: isFinal ? 1.0 : clamp(t1, 0.08, 0.98),
      color: [shadeEnd * 0.92, shadeEnd, shadeEnd * 0.9],
      profileMod: isFinal ? undefined : serpentProfile(0.11, i >= 1 ? 0.14 : 0.04),
      influences: isFinal
        ? [{ boneIndex: bone.index, weight: 1 }]
        : chainSkinWeights(t1, chain, stops, 0.1),
    });
  }

  builder.beginPart('body_serpentine_tail', 'Corpo Serpentino (Naga)', 'torso_main', 'body');
  builder.addLoft({
    rings,
    radialSegments: Math.max(6, seg.torsoRadial - 2),
    uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 1, 0],
    fallbackBoneIndex: segBones[0].index,
  });
  builder.endPart();
}
