import type {
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  Vec3,
} from '../domain/types';
import { chainSkinWeights } from '../rigging/skeleton';
import { ATLAS_REGIONS } from '../textures/atlasLayout';
import { getDetailSegments } from './body';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { clamp, lerp, lerp3 } from './math';

function boneIdx(skel: CompiledSkeleton, id: string, fallback = 0): number {
  return id in skel.idToIndex ? skel.idToIndex[id] : fallback;
}

/**
 * Generates garments & accessories (ADR-05 & docs/06-clothing.md):
 * - Top garments conform to torso capsules via SDF projection + Taubin relaxation
 *   AND dynamically branch sleeves for EVERY arm node in the graph (2, 4, or N arms!).
 * - Bottom garments conform to pelvis/leg chains.
 * - Capes use auxiliary rig bones (garment_cape/cape_top -> cape_hem).
 * - Accessories honor occupancy diagnostics (e.g. backpack offset when cape is active).
 */
export function buildGarmentsAndAccessories(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
): void {
  const seg = getDetailSegments(def.visual.topologyDetail);
  const s = def.style;
  const p = def.proportions;
  const scaleH = morph.capabilities.totalHeight / 1.75;

  const pelvisBone = boneIdx(skel, 'torso_main/pelvis');
  const spineBone = boneIdx(skel, 'torso_main/spine', pelvisBone);
  const chestBone = boneIdx(skel, 'torso_main/chest', spineBone);
  const headBone = boneIdx(skel, 'head_primary/head', chestBone);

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

  const torsoCapsules = morph.capsules.filter((c) => c.nodeId === 'torso_main');

  // --- 1. TOP GARMENT (tunic, vest, armor_cuirass, robe) ---
  if (s.top !== 'none') {
    const isArmor = s.top === 'armor_cuirass';
    const isRobe = s.top === 'robe';
    const isTunic = s.top === 'tunic';
    const uvRect = isArmor ? ATLAS_REGIONS.metal.uv : ATLAS_REGIONS.primaryCloth.uv;
    const ease = isArmor ? 0.028 * scaleH : 0.022 * scaleH;
    const exp = isArmor ? 0.76 : 0.88;

    const torsoChain = [pelvisBone, spineBone, chestBone];
    const torsoStops = [0.34, 0.68];

    const hemY = isRobe
      ? pelvisY - morph.capabilities.legLength * 0.54
      : isTunic
        ? pelvisY - torsoH * 0.22
        : pelvisY + torsoH * 0.06;

    const hemFlare = isRobe ? 1.54 : isTunic ? 1.36 : 1.1;

    const topRings: LoftRing[] = [
      {
        center: [0, hemY, -0.004 * scaleH],
        rx: hipW * hemFlare + ease,
        rz: hipD * hemFlare + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: pelvisBone, weight: 1 }],
      },
      {
        center: [0, pelvisY + torsoH * 0.06, 0.002 * scaleH],
        rx: hipW * 1.12 + ease,
        rz: hipD * 1.14 + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.24,
        influences: chainSkinWeights(0.2, torsoChain, torsoStops, 0.14),
      },
      {
        center: [0, pelvisY + torsoH * 0.36, leanZ * 0.34],
        rx: waistW * (isArmor ? 1.16 : 1.12) + ease,
        rz: waistD * (isArmor ? 1.18 : 1.14) + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.5,
        influences: chainSkinWeights(0.48, torsoChain, torsoStops, 0.16),
      },
      {
        center: [0, pelvisY + torsoH * 0.84, leanZ * 0.84 + 0.008 * scaleH],
        rx: chestW * (1.1 + p.musculature * 0.09) + ease,
        rz: chestD * (1.14 + p.musculature * 0.1) + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.86,
        profileMod: (theta) => {
          const front = Math.max(0, Math.cos(theta));
          const back = Math.max(0, -Math.cos(theta));
          return 1 + front * (0.06 + p.musculature * 0.1) + back * (0.04 + p.musculature * 0.06);
        },
        influences: chainSkinWeights(0.84, torsoChain, torsoStops, 0.14),
      },
      {
        center: [0, torsoTopY - 0.004 * scaleH, leanZ],
        rx: chestW * 0.58 + ease * 0.7,
        rz: chestD * 0.6 + ease * 0.7,
        exponent: 0.92,
        twist: Math.PI,
        vCoord: 1.0,
        influences: [{ boneIndex: chestBone, weight: 1 }],
      },
    ];

    builder.beginPart(`garment_top_${s.top}`, 'Vestimenta Superior', 'torso_main', 'garment');
    builder.addLoft({
      rings: topRings,
      radialSegments: seg.torsoRadial,
      uvRect,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: spineBone,
      conformCapsules: torsoCapsules,
      conformOffset: ease * 0.85,
      taubinIterations: 1,
    });

    // Dynamic sleeve branching for EVERY arm chain (tunic & robe get sleeves on all 2, 4, or N arms!)
    if (isTunic || isRobe) {
      const armNodes = morph.nodes.filter((n) => n.family === 'arm');
      for (const armNode of armNodes) {
        const upperBone = skel.bones[boneIdx(skel, `${armNode.id}/upper_arm`)];
        const foreBone = skel.bones[boneIdx(skel, `${armNode.id}/forearm`)];
        if (!upperBone || !foreBone) continue;

        const thick = (armNode.parameters.thicknessScale ?? 1.0) * p.armThickness;
        const armR = clamp(0.044 * scaleH * thick, 0.024, 0.11);
        const sleeveEnd = isRobe
          ? lerp3(foreBone.head, foreBone.tail, 0.72)
          : lerp3(upperBone.head, upperBone.tail, 0.85);
        const sleeveMid = lerp3(upperBone.head, sleeveEnd, 0.5);

        const sleeveRings: LoftRing[] = [
          {
            center: upperBone.head,
            rx: armR * 1.24 + ease * 0.7,
            rz: armR * 1.2 + ease * 0.7,
            exponent: 0.94,
            vCoord: 0.0,
            influences: [{ boneIndex: upperBone.index, weight: 1 }],
          },
          {
            center: sleeveMid,
            rx: armR * 1.12 + ease * 0.8,
            rz: armR * 1.1 + ease * 0.8,
            exponent: 0.94,
            vCoord: 0.55,
            influences: isRobe
              ? [
                  { boneIndex: upperBone.index, weight: 0.6 },
                  { boneIndex: foreBone.index, weight: 0.4 },
                ]
              : [{ boneIndex: upperBone.index, weight: 1 }],
          },
          {
            center: sleeveEnd,
            rx: armR * (isRobe ? 1.26 : 1.02) + ease * 0.8,
            rz: armR * (isRobe ? 1.22 : 1.0) + ease * 0.8,
            exponent: 0.94,
            vCoord: 1.0,
            influences: isRobe
              ? [{ boneIndex: foreBone.index, weight: 1 }]
              : [
                  { boneIndex: upperBone.index, weight: 0.8 },
                  { boneIndex: foreBone.index, weight: 0.2 },
                ],
          },
        ];

        builder.addLoft({
          rings: sleeveRings,
          radialSegments: seg.limbRadial,
          uvRect,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: upperBone.index,
        });
      }
    }
    builder.endPart();
  }

  // --- 2. BOTTOM GARMENT (pants, shorts, skirt, loincloth) ---
  if (s.bottom !== 'none') {
    builder.beginPart(`garment_bottom_${s.bottom}`, 'Vestimenta Inferior', 'torso_main', 'garment');
    const ease = 0.014 * scaleH;

    if (s.bottom === 'pants' || s.bottom === 'shorts') {
      const legNodes = morph.nodes.filter((n) => n.family === 'leg');
      const isShorts = s.bottom === 'shorts';
      for (const legNode of legNodes) {
        const thighBone = skel.bones[boneIdx(skel, `${legNode.id}/thigh`)];
        const shinBone = skel.bones[boneIdx(skel, `${legNode.id}/shin`)];
        if (!thighBone || !shinBone) continue;

        const thick = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
        const legR = clamp(0.068 * scaleH * thick, 0.036, 0.15);
        const legCaps = morph.capsules.filter((c) => c.nodeId === legNode.id);

        const rings: LoftRing[] = [
          {
            center: [thighBone.head[0], thighBone.head[1] + 0.02 * scaleH, thighBone.head[2]],
            rx: legR * 1.12 + ease,
            rz: legR * 1.15 + ease,
            exponent: 0.92,
            vCoord: 0.0,
            influences: [{ boneIndex: thighBone.index, weight: 1 }],
          },
          {
            center: lerp3(thighBone.head, thighBone.tail, 0.55),
            rx: legR * 0.98 + ease,
            rz: legR * 1.02 + ease,
            exponent: 0.92,
            vCoord: isShorts ? 0.65 : 0.35,
            influences: [{ boneIndex: thighBone.index, weight: 1 }],
          },
        ];

        if (isShorts) {
          rings.push({
            center: lerp3(thighBone.head, thighBone.tail, 0.84),
            rx: legR * 0.92 + ease,
            rz: legR * 0.94 + ease,
            exponent: 0.92,
            vCoord: 1.0,
            influences: [
              { boneIndex: thighBone.index, weight: 0.85 },
              { boneIndex: shinBone.index, weight: 0.15 },
            ],
          });
        } else {
          rings.push(
            {
              center: thighBone.tail,
              rx: legR * 0.82 + ease,
              rz: legR * 0.84 + ease,
              exponent: 0.92,
              vCoord: 0.58,
              influences: [
                { boneIndex: thighBone.index, weight: 0.5 },
                { boneIndex: shinBone.index, weight: 0.5 },
              ],
            },
            {
              center: lerp3(shinBone.head, shinBone.tail, 0.82),
              rx: legR * 0.68 + ease,
              rz: legR * 0.7 + ease,
              exponent: 0.92,
              vCoord: 1.0,
              influences: [{ boneIndex: shinBone.index, weight: 1 }],
            },
          );
        }

        builder.addLoft({
          rings,
          radialSegments: seg.limbRadial,
          uvRect: ATLAS_REGIONS.secondaryCloth.uv,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: thighBone.index,
          conformCapsules: legCaps,
          conformOffset: ease * 0.85,
        });
      }
    } else {
      // Skirt or Loincloth anchored to pelvis
      const isSkirt = s.bottom === 'skirt';
      const drop = morph.capabilities.legLength * (isSkirt ? 0.48 : 0.36);
      const skirtRings: LoftRing[] = [
        {
          center: [0, pelvisY + torsoH * 0.14, 0.003 * scaleH],
          rx: hipW * 1.08 + ease,
          rz: hipD * 1.1 + ease,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY - drop * 0.45, 0],
          rx: hipW * (isSkirt ? 1.32 : 1.12) + ease,
          rz: hipD * (isSkirt ? 1.32 : 1.14) + ease,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.5,
          profileMod: isSkirt
            ? undefined
            : (theta) => 0.58 + 0.52 * Math.abs(Math.cos(theta)),
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY - drop, 0],
          rx: hipW * (isSkirt ? 1.54 : 1.05) + ease,
          rz: hipD * (isSkirt ? 1.52 : 1.12) + ease,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 1.0,
          profileMod: isSkirt
            ? undefined
            : (theta) => 0.42 + 0.68 * Math.abs(Math.cos(theta)),
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
      ];
      builder.addLoft({
        rings: skirtRings,
        radialSegments: seg.garmentRadial,
        uvRect: ATLAS_REGIONS.secondaryCloth.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });
    }
    builder.endPart();
  }

  // --- 3. BOOT CUFFS (when boots are selected) ---
  if (s.footwear === 'boots') {
    builder.beginPart('garment_boots', 'Botas', 'torso_main', 'garment');
    const legNodes = morph.nodes.filter((n) => n.family === 'leg');
    for (const legNode of legNodes) {
      const shinBone = skel.bones[boneIdx(skel, `${legNode.id}/shin`)];
      const footBone = skel.bones[boneIdx(skel, `${legNode.id}/foot`)];
      if (!shinBone || !footBone) continue;
      const thick = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
      const legR = clamp(0.068 * scaleH * thick, 0.036, 0.15);
      const cuffTop = lerp3(shinBone.head, shinBone.tail, 0.48);
      const cuffRings: LoftRing[] = [
        {
          center: cuffTop,
          rx: legR * 0.84,
          rz: legR * 0.86,
          exponent: 0.9,
          vCoord: 0.0,
          influences: [{ boneIndex: shinBone.index, weight: 1 }],
        },
        {
          center: shinBone.tail,
          rx: legR * 0.66,
          rz: legR * 0.7,
          exponent: 0.88,
          vCoord: 1.0,
          influences: [
            { boneIndex: shinBone.index, weight: 0.45 },
            { boneIndex: footBone.index, weight: 0.55 },
          ],
        },
      ];
      builder.addLoft({
        rings: cuffRings,
        radialSegments: seg.limbRadial,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: shinBone.index,
      });
    }
    builder.endPart();
  }

  // --- 4. BELT ---
  if (s.belt) {
    builder.beginPart('accessory_belt', 'Cinto', 'torso_main', 'accessory');
    const beltY = pelvisY + torsoH * 0.2;
    const beltH = 0.03 * scaleH;
    const ease = 0.042 * scaleH;
    const beltRings: LoftRing[] = [
      {
        center: [0, beltY - beltH, leanZ * 0.16],
        rx: waistW * 1.16 + ease,
        rz: waistD * 1.18 + ease,
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: pelvisBone, weight: 1 }],
      },
      {
        center: [0, beltY + beltH, leanZ * 0.2],
        rx: waistW * 1.16 + ease,
        rz: waistD * 1.18 + ease,
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 1.0,
        influences: [
          { boneIndex: pelvisBone, weight: 0.7 },
          { boneIndex: spineBone, weight: 0.3 },
        ],
      },
    ];
    builder.addLoft({
      rings: beltRings,
      radialSegments: seg.torsoRadial,
      uvRect: ATLAS_REGIONS.accent.uv,
      capStart: false,
      capEnd: false,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: pelvisBone,
    });
    // Belt buckle cleanly in front of belt strap
    builder.addBox(
      [0, beltY, leanZ * 0.18 + waistD * 1.18 + ease + 0.012 * scaleH],
      [0.034 * scaleH, beltH * 1.15, 0.014 * scaleH],
      ATLAS_REGIONS.metal.uv,
      [{ boneIndex: pelvisBone, weight: 1 }],
      pelvisBone,
    );
    builder.endPart();
  }

  // --- 5. CAPE (auxiliary rig bones: garment_cape/cape_top -> cape_hem) ---
  if (s.cape !== 'none') {
    const capeTopBone = skel.bones[boneIdx(skel, 'garment_cape/cape_top', chestBone)];
    const capeHemBone = skel.bones[boneIdx(skel, 'garment_cape/cape_hem', capeTopBone.index)];
    const pTop = capeTopBone.head;
    const pMid = capeTopBone.tail;
    const pHem = capeHemBone.tail;
    const topW = chestW * 0.96;
    const hemW = chestW * (s.cape === 'long_cape' ? 1.48 : 1.24);
    const thick = 0.012 * scaleH;

    builder.beginPart(`garment_cape_${s.cape}`, 'Capa', 'torso_main', 'garment');
    const capeRings: LoftRing[] = [
      {
        center: pTop,
        rx: topW,
        rz: thick,
        exponent: 0.55,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: chestBone, weight: 1 }],
      },
      {
        center: pMid,
        rx: lerp(topW, hemW, 0.52),
        rz: thick * 1.2,
        exponent: 0.55,
        twist: Math.PI,
        vCoord: 0.5,
        influences: [
          { boneIndex: capeTopBone.index, weight: 0.65 },
          { boneIndex: capeHemBone.index, weight: 0.35 },
        ],
      },
      {
        center: pHem,
        rx: hemW,
        rz: thick * 1.1,
        exponent: 0.55,
        twist: Math.PI,
        vCoord: 1.0,
        influences: [{ boneIndex: capeHemBone.index, weight: 1 }],
      },
    ];
    builder.addLoft({
      rings: capeRings,
      radialSegments: 6,
      uvRect: ATLAS_REGIONS.primaryCloth.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, -1],
      fallbackBoneIndex: capeTopBone.index,
    });
    builder.endPart();
  }

  // --- 6. PAULDRONS (mounted on torso pauldron sockets) ---
  if (s.pauldrons !== 'none') {
    const isPlate = s.pauldrons === 'plate';
    const uv = isPlate ? ATLAS_REGIONS.metal.uv : ATLAS_REGIONS.accent.uv;
    builder.beginPart(`accessory_pauldrons_${s.pauldrons}`, 'Ombreiras', 'torso_main', 'accessory');

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const tag = side === 'left' ? 'l' : 'r';
      const sock = morph.socketMap[`torso_main:pauldron_${tag}`];
      const upperArmIdx = boneIdx(skel, `arm_upper_${tag}/upper_arm`, chestBone);
      if (!sock) continue;

      const r = sock.radius * (isPlate ? 1.16 : 0.96);
      const pInf = [
        { boneIndex: chestBone, weight: 0.55 },
        { boneIndex: upperArmIdx, weight: 0.45 },
      ];
      const rings: LoftRing[] = [
        {
          center: [sock.position[0] - sign * r * 0.28, sock.position[1] + r * 0.32, sock.position[2]],
          rx: r * 0.48,
          rz: r * 0.85,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 0.0,
          influences: pInf,
        },
        {
          center: [sock.position[0] + sign * r * 0.14, sock.position[1] + r * 0.12, sock.position[2]],
          rx: r * 0.82,
          rz: r * 1.1,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 0.5,
          influences: pInf,
        },
        {
          center: [sock.position[0] + sign * r * 0.44, sock.position[1] - r * 0.34, sock.position[2]],
          rx: r * 0.72,
          rz: r * 0.98,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 1.0,
          influences: pInf,
        },
      ];
      builder.addLoft({
        rings,
        radialSegments: 6,
        uvRect: uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: chestBone,
      });
    }
    builder.endPart();
  }

  // --- 7. HELMET / HEADGEAR ---
  if (s.helmet !== 'none') {
    const hY = morph.metrics.headCenterY;
    const hRx = morph.metrics.headRadiusX;
    const hRy = morph.metrics.headRadiusY;
    const hRz = morph.metrics.headRadiusZ;
    const hBone = skel.bones[headBone];
    const hx = hBone ? hBone.head[0] : 0;
    const hz = hBone ? hBone.head[2] : 0;
    const hInf = [{ boneIndex: headBone, weight: 1 }];

    builder.beginPart(`accessory_helmet_${s.helmet}`, 'Elmo / Cabeça', 'head_primary', 'accessory');

    if (s.helmet === 'knight_helm' || s.helmet === 'hood') {
      const isHelm = s.helmet === 'knight_helm';
      const helmRings: LoftRing[] = [
        {
          center: [hx, hY - hRy * (isHelm ? 0.48 : 0.85), hz - hRz * 0.04],
          rx: hRx * (isHelm ? 1.18 : 1.24),
          rz: hRz * (isHelm ? 1.16 : 1.22),
          exponent: isHelm ? 0.72 : 0.88,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: isHelm
            ? undefined
            : (theta) => 1 - Math.max(0, Math.cos(theta)) * 0.16,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.25, hz],
          rx: hRx * (isHelm ? 1.22 : 1.26),
          rz: hRz * (isHelm ? 1.22 : 1.24),
          exponent: isHelm ? 0.72 : 0.88,
          twist: Math.PI,
          vCoord: 0.48,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.86, hz - hRz * 0.06],
          rx: hRx * 1.04,
          rz: hRz * 1.06,
          exponent: isHelm ? 0.76 : 0.9,
          twist: Math.PI,
          vCoord: 0.82,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 1.18, hz - hRz * (isHelm ? 0.06 : 0.34)],
          rx: hRx * 0.38,
          rz: hRz * 0.42,
          exponent: 0.85,
          twist: Math.PI,
          vCoord: 1.0,
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: helmRings,
        radialSegments: Math.max(8, seg.limbRadial),
        uvRect: isHelm ? ATLAS_REGIONS.metal.uv : ATLAS_REGIONS.primaryCloth.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });

      if (isHelm) {
        // Knight visor crest
        builder.addBox(
          [hx, hY + hRy * 0.14, hz + hRz * 1.16],
          [hRx * 0.88, hRy * 0.16, hRz * 0.14],
          ATLAS_REGIONS.accent.uv,
          hInf,
          headBone,
        );
      }
    } else if (s.helmet === 'crown') {
      const crownRings: LoftRing[] = [
        {
          center: [hx, hY + hRy * 0.62, hz],
          rx: hRx * 1.02,
          rz: hRz * 1.02,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.0,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 1.05, hz],
          rx: hRx * 1.12,
          rz: hRz * 1.12,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 1.0,
          profileMod: (theta) => 1 + 0.12 * Math.cos(theta * 5),
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: crownRings,
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'visor') {
      // Tactical scout visor / goggles across brow
      builder.addBox(
        [hx, hY + hRy * 0.14, hz + hRz * 0.98],
        [hRx * 0.96, hRy * 0.19, hRz * 0.24],
        ATLAS_REGIONS.metal.uv,
        hInf,
        headBone,
      );
    }
    builder.endPart();
  }

  // --- 8. BACKPACK / QUIVER (honors occupancy offset when cape is present) ---
  if (s.backpack !== 'none') {
    const backSock = morph.socketMap['torso_main:back_mount'];
    if (backSock) {
      const capeOffset = s.cape !== 'none' ? 0.045 * scaleH : 0;
      const basePos: Vec3 = [
        backSock.position[0],
        backSock.position[1] - 0.02 * scaleH,
        backSock.position[2] - capeOffset,
      ];
      const packInf = [{ boneIndex: chestBone, weight: 1 }];

      builder.beginPart(`accessory_back_${s.backpack}`, 'Mochila / Aljava', 'torso_main', 'accessory');
      if (s.backpack === 'adventurer_pack') {
        builder.addBox(
          [basePos[0], basePos[1], basePos[2] - 0.08 * scaleH],
          [chestW * 0.64, torsoH * 0.34, 0.078 * scaleH],
          ATLAS_REGIONS.accent.uv,
          packInf,
          chestBone,
        );
        // Bedroll on top of pack
        builder.addBox(
          [basePos[0], basePos[1] + torsoH * 0.38, basePos[2] - 0.075 * scaleH],
          [chestW * 0.72, 0.045 * scaleH, 0.05 * scaleH],
          ATLAS_REGIONS.secondaryCloth.uv,
          packInf,
          chestBone,
        );
      } else {
        // Quiver angled on back
        const qRings: LoftRing[] = [
          {
            center: [basePos[0] - chestW * 0.25, basePos[1] - torsoH * 0.3, basePos[2] - 0.05 * scaleH],
            rx: 0.042 * scaleH,
            rz: 0.042 * scaleH,
            vCoord: 0.0,
            influences: packInf,
          },
          {
            center: [basePos[0] + chestW * 0.38, basePos[1] + torsoH * 0.38, basePos[2] - 0.065 * scaleH],
            rx: 0.056 * scaleH,
            rz: 0.056 * scaleH,
            vCoord: 1.0,
            influences: packInf,
          },
        ];
        builder.addLoft({
          rings: qRings,
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
      }
      builder.endPart();
    }
  }
}
