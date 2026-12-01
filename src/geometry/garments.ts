import type {
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  SleeveStyle,
  TopGarment,
  Vec3,
} from '../domain/types';
import { chainSkinWeights } from '../rigging/skeleton';
import { ATLAS_REGIONS } from '../textures/atlasLayout';
import { getDetailSegments } from './body';
import type { LoftRing, ProceduralMeshBuilder, UvRect } from './loft';
import { clamp, lerp, lerp3 } from './math';

function boneIdx(skel: CompiledSkeleton, id: string, fallback = 0): number {
  return id in skel.idToIndex ? skel.idToIndex[id] : fallback;
}

function resolveEffectiveSleeve(top: TopGarment, style: SleeveStyle): Exclude<SleeveStyle, 'auto'> {
  if (style !== 'auto') return style;
  switch (top) {
    case 'none':
    case 'vest':
    case 'armor_cuirass':
    case 'crop_top':
      return 'sleeveless';
    case 'tshirt':
    case 'tunic':
    case 'chainmail':
      return 'short';
    case 'shirt_collar':
    case 'jacket':
    case 'hoodie':
    case 'trench_coat':
      return 'long';
    case 'robe':
      return 'flared';
  }
}

/**
 * Generates high-craft procedural garments & accessories (ADR-05 & docs/06-clothing.md):
 * - Zero-gap top garments with anatomical pectoral/bust shaping, collars/lapels, and shoulder-yoke sleeve transitions for ALL arm chains (2, 4, or N arms).
 * - Continuous pelvis-bridge bottom garments so pants/shorts/greaves never leave waist/hip gaps.
 * - Full footwear (boots, tall boots, sneakers, shoes, sandals, armored greaves), gloves/bracers/gauntlets,
 *   belts/sashes/tassets, neckwear, capes, 10 headwear styles, 7 eyewear styles, 5 pauldron styles, and 7 back gear/wings styles.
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
  const neckBone = boneIdx(skel, 'torso_main/neck', chestBone);
  const headBone = boneIdx(skel, 'head_primary/head', neckBone);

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
  const armNodes = morph.nodes.filter((n) => n.family === 'arm');
  const legNodes = morph.nodes.filter((n) => n.family === 'leg');

  const torsoChain = [pelvisBone, spineBone, chestBone];
  const torsoStops = [0.34, 0.68];

  // Shared anatomical bust/pectoral profile modulation for tops
  const bustLift = p.chestBust * 0.22 + p.musculature * 0.08;
  const chestMod = (theta: number) => {
    const front = Math.max(0, Math.cos(theta));
    const back = Math.max(0, -Math.cos(theta));
    const dual = Math.pow(Math.abs(Math.sin(theta * 2)), 0.7) * front;
    return 1 + front * (0.04 + bustLift * 0.55) + dual * bustLift * 0.38 + back * (0.04 + p.musculature * 0.06);
  };

  // =========================================================================
  // 1. TOP GARMENT (12 styles + 6 sleeve styles + collars/lapels/trims)
  // =========================================================================
  if (s.top !== 'none') {
    const isArmor = s.top === 'armor_cuirass';
    const isChain = s.top === 'chainmail';
    const isRobe = s.top === 'robe';
    const isCoat = s.top === 'trench_coat';
    const isTunic = s.top === 'tunic';
    const isJacket = s.top === 'jacket';
    const isHoodie = s.top === 'hoodie';
    const isVest = s.top === 'vest';
    const isCrop = s.top === 'crop_top';
    const isCollarShirt = s.top === 'shirt_collar';

    const uvRect: UvRect = isArmor
      ? ATLAS_REGIONS.metal.uv
      : isChain
        ? ATLAS_REGIONS.metal.uv
        : ATLAS_REGIONS.primaryCloth.uv;

    const ease = isArmor
      ? 0.028 * scaleH
      : isCoat || isJacket || isHoodie
        ? 0.025 * scaleH
        : isRobe || isTunic
          ? 0.02 * scaleH
          : 0.015 * scaleH;

    const exp = isArmor ? 0.72 : isJacket || isCoat ? 0.82 : 0.9;

    const hasSkirtBottom =
      s.bottom === 'skirt_short' || s.bottom === 'skirt_long' || s.bottom === 'kilt';

    const hemY = isRobe
      ? pelvisY - morph.capabilities.legLength * 0.62
      : isCoat
        ? pelvisY - morph.capabilities.legLength * 0.48
        : (isTunic || isChain) && !hasSkirtBottom
          ? pelvisY - torsoH * 0.24
          : isCrop
            ? pelvisY + torsoH * 0.36
            : isJacket || isHoodie
              ? pelvisY - torsoH * 0.06
              : pelvisY + torsoH * 0.08;

    const hemFlare = isRobe
      ? 1.58
      : isCoat
        ? 1.44
        : (isTunic || isChain) && !hasSkirtBottom
          ? 1.32
          : isJacket
            ? 1.12
            : 1.02;
    const isOpenFront = isJacket || isCoat || isVest;

    // 7-station sculpted torso garment loft
    const topRings: LoftRing[] = [];
    if (!isCrop) {
      topRings.push({
        center: [0, hemY, -0.004 * scaleH],
        rx: hipW * hemFlare + ease,
        rz: hipD * hemFlare + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.0,
        profileMod: isOpenFront
          ? (theta) => {
              const frontSplit = Math.pow(Math.max(0, Math.cos(theta)), 6);
              return 1 - frontSplit * 0.06;
            }
          : undefined,
        influences: [{ boneIndex: pelvisBone, weight: 1 }],
      });
      if (isRobe || isCoat) {
        topRings.push({
          center: [0, lerp(hemY, pelvisY + torsoH * 0.06, 0.5), -0.001 * scaleH],
          rx: hipW * lerp(hemFlare, 1.16, 0.52) + ease,
          rz: hipD * lerp(hemFlare, 1.16, 0.52) + ease,
          exponent: exp,
          twist: Math.PI,
          vCoord: 0.16,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        });
      }
      topRings.push({
        center: [0, pelvisY + torsoH * 0.08, 0.002 * scaleH],
        rx: hipW * 1.09 + ease,
        rz: hipD * 1.11 + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.28,
        influences: chainSkinWeights(0.2, torsoChain, torsoStops, 0.14),
      });
    }

    topRings.push(
      {
        center: [0, pelvisY + torsoH * 0.36, leanZ * 0.34],
        rx: waistW * (isArmor ? 1.14 : isHoodie ? 1.16 : 1.08) + ease,
        rz: waistD * (isArmor ? 1.16 : isHoodie ? 1.18 : 1.1) + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: isCrop ? 0.0 : 0.48,
        influences: chainSkinWeights(0.46, torsoChain, torsoStops, 0.16),
      },
      {
        center: [0, pelvisY + torsoH * 0.62, leanZ * 0.62 + 0.006 * scaleH],
        rx: lerp(waistW, chestW, 0.62) * 1.08 + ease,
        rz: lerp(waistD, chestD, 0.62) * 1.12 + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.68,
        profileMod: chestMod,
        influences: chainSkinWeights(0.66, torsoChain, torsoStops, 0.14),
      },
      {
        center: [0, pelvisY + torsoH * 0.84, leanZ * 0.84 + 0.008 * scaleH],
        rx: chestW * (1.08 + p.musculature * 0.07) + ease,
        rz: chestD * (1.12 + p.musculature * 0.08) + ease,
        exponent: exp,
        twist: Math.PI,
        vCoord: 0.86,
        profileMod: chestMod,
        influences: chainSkinWeights(0.86, torsoChain, torsoStops, 0.14),
      },
      {
        center: [0, torsoTopY + 0.004 * scaleH, leanZ],
        rx: chestW * 0.56 + ease * 0.65,
        rz: chestD * 0.58 + ease * 0.65,
        exponent: 0.92,
        twist: Math.PI,
        vCoord: 1.0,
        influences: [{ boneIndex: chestBone, weight: 1 }],
      },
    );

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
      conformOffset: ease * 0.82,
      taubinIterations: 1,
    });

    // Under-shirt chest panel for open-front jackets / trench coats / vests
    if (isOpenFront) {
      const underRings: LoftRing[] = [
        {
          center: [0, pelvisY + torsoH * 0.28, leanZ * 0.28 + 0.005 * scaleH],
          rx: waistW * 0.78,
          rz: waistD * 1.06 + ease * 0.55,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.25,
          influences: [{ boneIndex: spineBone, weight: 1 }],
        },
        {
          center: [0, pelvisY + torsoH * 0.78, leanZ * 0.78 + 0.008 * scaleH],
          rx: chestW * 0.68,
          rz: chestD * 1.08 + ease * 0.55,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.85,
          influences: [{ boneIndex: chestBone, weight: 1 }],
        },
      ];
      builder.addLoft({
        rings: underRings,
        radialSegments: Math.max(8, seg.limbRadial),
        uvRect: ATLAS_REGIONS.secondaryCloth.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });

      // Sculpted folded lapels on jacket / trench coat
      if (isJacket || isCoat) {
        for (const sign of [-1, 1] as const) {
          const lapelRings: LoftRing[] = [
            {
              center: [sign * chestW * 0.2, pelvisY + torsoH * 0.56, leanZ * 0.56 + chestD * 1.1 + ease],
              rx: 0.018 * scaleH,
              rz: 0.011 * scaleH,
              vCoord: 0.0,
              influences: [{ boneIndex: chestBone, weight: 1 }],
            },
            {
              center: [sign * chestW * 0.34, pelvisY + torsoH * 0.82, leanZ * 0.82 + chestD * 1.04 + ease],
              rx: 0.036 * scaleH,
              rz: 0.014 * scaleH,
              vCoord: 0.6,
              influences: [{ boneIndex: chestBone, weight: 1 }],
            },
            {
              center: [sign * chestW * 0.26, torsoTopY + 0.012 * scaleH, leanZ + chestD * 0.55],
              rx: 0.028 * scaleH,
              rz: 0.016 * scaleH,
              vCoord: 1.0,
              influences: [{ boneIndex: chestBone, weight: 1 }],
            },
          ];
          builder.addLoft({
            rings: lapelRings,
            radialSegments: 6,
            uvRect: ATLAS_REGIONS.accent.uv,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, 1],
            fallbackBoneIndex: chestBone,
          });
        }
      }
    }

    // Collar / Hoodie bunched hood / Armor gorget rim
    if (isCollarShirt || isJacket || isCoat || isArmor || isHoodie) {
      const neckR = clamp(0.056 * scaleH * p.neckThickness, 0.036, 0.12);
      const collarH = isCoat ? 0.058 * scaleH : isArmor ? 0.034 * scaleH : 0.038 * scaleH;
      const collarRings: LoftRing[] = [
        {
          center: [0, torsoTopY - 0.005 * scaleH, leanZ],
          rx: neckR * 1.38 + ease * 0.6,
          rz: neckR * 1.34 + ease * 0.6,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.0,
          influences: [{ boneIndex: chestBone, weight: 1 }],
        },
        {
          center: [0, torsoTopY + collarH, leanZ - (isHoodie ? 0.025 * scaleH : 0.006 * scaleH)],
          rx: neckR * (isHoodie ? 1.65 : isCoat ? 1.52 : 1.34) + ease * 0.5,
          rz: neckR * (isHoodie ? 1.85 : isCoat ? 1.48 : 1.3) + ease * 0.5,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 1.0,
          profileMod: isHoodie ? (theta) => 1 + Math.max(0, -Math.cos(theta)) * 0.45 : undefined,
          influences: [
            { boneIndex: chestBone, weight: 0.6 },
            { boneIndex: neckBone, weight: 0.4 },
          ],
        },
      ];
      builder.addLoft({
        rings: collarRings,
        radialSegments: Math.max(8, seg.limbRadial),
        uvRect: isArmor ? ATLAS_REGIONS.metal.uv : isCollarShirt ? ATLAS_REGIONS.secondaryCloth.uv : uvRect,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });
    }

    // Dynamic ZERO-GAP Sleeves with shoulder-yoke cap for EVERY arm chain (2, 4, or N arms)
    const effSleeve = resolveEffectiveSleeve(s.top, s.sleeveStyle);
    if (effSleeve !== 'sleeveless') {
      for (const armNode of armNodes) {
        const upperBone = skel.bones[boneIdx(skel, `${armNode.id}/upper_arm`)];
        const foreBone = skel.bones[boneIdx(skel, `${armNode.id}/forearm`)];
        if (!upperBone || !foreBone) continue;

        const sign = armNode.side === 'left' ? 1 : -1;
        const thick = (armNode.parameters.thicknessScale ?? 1.0) * p.armThickness;
        const armR = clamp(0.044 * scaleH * thick, 0.024, 0.11);
        const sEase = ease * 0.85;

        // Yoke anchor slightly inside the torso shoulder so zero gap ever appears at the deltoid!
        const yokeCenter: Vec3 = [
          upperBone.head[0] - sign * armR * 0.72,
          upperBone.head[1] + armR * 0.2,
          upperBone.head[2],
        ];
        const deltoidCenter = lerp3(upperBone.head, upperBone.tail, 0.14);

        const sleeveRings: LoftRing[] = [
          {
            center: yokeCenter,
            rx: armR * 1.18 + sEase,
            rz: armR * 1.24 + sEase,
            exponent: 0.9,
            vCoord: 0.0,
            influences: [
              { boneIndex: chestBone, weight: 0.78 },
              { boneIndex: upperBone.index, weight: 0.22 },
            ],
          },
          {
            center: deltoidCenter,
            rx: armR * 1.26 + sEase,
            rz: armR * 1.22 + sEase,
            exponent: 0.92,
            vCoord: 0.2,
            influences: [
              { boneIndex: chestBone, weight: 0.22 },
              { boneIndex: upperBone.index, weight: 0.78 },
            ],
          },
        ];

        if (effSleeve === 'short') {
          sleeveRings.push({
            center: lerp3(upperBone.head, upperBone.tail, 0.76),
            rx: armR * 1.06 + sEase,
            rz: armR * 1.04 + sEase,
            exponent: 0.94,
            vCoord: 1.0,
            influences: [{ boneIndex: upperBone.index, weight: 1 }],
          });
        } else if (effSleeve === 'three_quarter') {
          sleeveRings.push(
            {
              center: upperBone.tail,
              rx: armR * 1.0 + sEase,
              rz: armR * 0.98 + sEase,
              exponent: 0.94,
              vCoord: 0.62,
              influences: [
                { boneIndex: upperBone.index, weight: 0.55 },
                { boneIndex: foreBone.index, weight: 0.45 },
              ],
            },
            {
              center: lerp3(foreBone.head, foreBone.tail, 0.48),
              rx: armR * 0.92 + sEase,
              rz: armR * 0.9 + sEase,
              exponent: 0.94,
              vCoord: 1.0,
              influences: [{ boneIndex: foreBone.index, weight: 1 }],
            },
          );
        } else {
          // long or flared
          const isFlared = effSleeve === 'flared';
          sleeveRings.push(
            {
              center: upperBone.tail,
              rx: armR * 1.02 + sEase,
              rz: armR * 1.0 + sEase,
              exponent: 0.94,
              vCoord: 0.52,
              influences: [
                { boneIndex: upperBone.index, weight: 0.5 },
                { boneIndex: foreBone.index, weight: 0.5 },
              ],
            },
            {
              center: lerp3(foreBone.head, foreBone.tail, 0.55),
              rx: armR * (isFlared ? 1.18 : 0.92) + sEase,
              rz: armR * (isFlared ? 1.14 : 0.9) + sEase,
              exponent: 0.94,
              vCoord: 0.78,
              influences: [{ boneIndex: foreBone.index, weight: 1 }],
            },
            {
              center: lerp3(foreBone.head, foreBone.tail, 0.92),
              rx: armR * (isFlared ? 1.46 : 0.84) + sEase,
              rz: armR * (isFlared ? 1.42 : 0.82) + sEase,
              exponent: 0.92,
              vCoord: 1.0,
              influences: [{ boneIndex: foreBone.index, weight: 1 }],
            },
          );
        }

        builder.addLoft({
          rings: sleeveRings,
          radialSegments: seg.limbRadial,
          uvRect,
          capStart: true,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: upperBone.index,
        });
      }
    }
    builder.endPart();
  }

  // =========================================================================
  // 2. BOTTOM GARMENT (10 styles with continuous pelvis/waistband bridge!)
  // =========================================================================
  if (s.bottom !== 'none') {
    builder.beginPart(`garment_bottom_${s.bottom}`, 'Vestimenta Inferior', 'torso_main', 'garment');
    const isGreaves = s.bottom === 'armor_greaves';
    const uvBottom = isGreaves ? ATLAS_REGIONS.metal.uv : ATLAS_REGIONS.secondaryCloth.uv;
    const ease = isGreaves ? 0.02 * scaleH : 0.015 * scaleH;

    const isLegged =
      s.bottom === 'pants' ||
      s.bottom === 'cargo_pants' ||
      s.bottom === 'baggy_pants' ||
      s.bottom === 'shorts' ||
      s.bottom === 'armor_greaves';

    if (isLegged) {
      // Continuous pelvis & waistband bridge so hips/crotch are 100% clothed with zero skin gaps
      const pelvisBridge: LoftRing[] = [
        {
          center: [0, pelvisY - 0.068 * scaleH, 0],
          rx: hipW * 0.96 + ease,
          rz: hipD * 0.96 + ease,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY + 0.012 * scaleH, 0.002 * scaleH],
          rx: hipW * 1.08 + ease,
          rz: hipD * 1.12 + ease,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.16,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY + torsoH * 0.18, leanZ * 0.14],
          rx: lerp(hipW, waistW, 0.55) * 1.07 + ease,
          rz: lerp(hipD, waistD, 0.55) * 1.09 + ease,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.28,
          influences: [
            { boneIndex: pelvisBone, weight: 0.72 },
            { boneIndex: spineBone, weight: 0.28 },
          ],
        },
      ];
      builder.addLoft({
        rings: pelvisBridge,
        radialSegments: seg.torsoRadial,
        uvRect: uvBottom,
        capStart: true,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });

      const isShorts = s.bottom === 'shorts';
      const isBaggy = s.bottom === 'baggy_pants';
      const isCargo = s.bottom === 'cargo_pants';
      const widthMult = isBaggy ? 1.32 : isCargo ? 1.16 : isGreaves ? 1.14 : 1.04;

      for (const legNode of legNodes) {
        const thighBone = skel.bones[boneIdx(skel, `${legNode.id}/thigh`)];
        const shinBone = skel.bones[boneIdx(skel, `${legNode.id}/shin`)];
        if (!thighBone || !shinBone) continue;

        const sign = legNode.side === 'left' ? 1 : -1;
        const thick = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
        const legR = clamp(0.068 * scaleH * thick, 0.036, 0.15);
        const legCaps = morph.capsules.filter((c) => c.nodeId === legNode.id);

        const rings: LoftRing[] = [
          {
            center: [thighBone.head[0], thighBone.head[1] + 0.025 * scaleH, thighBone.head[2]],
            rx: legR * 1.12 * widthMult + ease,
            rz: legR * 1.14 * widthMult + ease,
            exponent: isGreaves ? 0.76 : 0.9,
            vCoord: 0.2,
            influences: [
              { boneIndex: pelvisBone, weight: 0.25 },
              { boneIndex: thighBone.index, weight: 0.75 },
            ],
          },
          {
            center: lerp3(thighBone.head, thighBone.tail, 0.52),
            rx: legR * 0.98 * widthMult + ease,
            rz: legR * 1.02 * widthMult + ease,
            exponent: isGreaves ? 0.76 : 0.9,
            vCoord: isShorts ? 0.65 : 0.45,
            influences: [{ boneIndex: thighBone.index, weight: 1 }],
          },
        ];

        if (isShorts) {
          rings.push({
            center: lerp3(thighBone.head, thighBone.tail, 0.82),
            rx: legR * 0.94 * widthMult + ease,
            rz: legR * 0.96 * widthMult + ease,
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
              rx: legR * (isBaggy ? 1.16 : isGreaves ? 0.96 : 0.84) + ease,
              rz: legR * (isBaggy ? 1.18 : isGreaves ? 1.0 : 0.86) + ease,
              exponent: isGreaves ? 0.74 : 0.9,
              vCoord: 0.62,
              influences: [
                { boneIndex: thighBone.index, weight: 0.5 },
                { boneIndex: shinBone.index, weight: 0.5 },
              ],
            },
            {
              center: lerp3(shinBone.head, shinBone.tail, 0.42),
              rx: legR * (isBaggy ? 1.18 : isCargo ? 0.9 : 0.84) + ease,
              rz: legR * (isBaggy ? 1.2 : isCargo ? 0.92 : 0.88) + ease,
              exponent: isGreaves ? 0.74 : 0.9,
              vCoord: 0.8,
              influences: [{ boneIndex: shinBone.index, weight: 1 }],
            },
            {
              center: lerp3(shinBone.head, shinBone.tail, 0.88),
              rx: legR * (isBaggy ? 0.96 : 0.68) + ease,
              rz: legR * (isBaggy ? 0.98 : 0.7) + ease,
              exponent: 0.9,
              vCoord: 1.0,
              influences: [{ boneIndex: shinBone.index, weight: 1 }],
            },
          );
        }

        builder.addLoft({
          rings,
          radialSegments: seg.limbRadial,
          uvRect: uvBottom,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: thighBone.index,
          conformCapsules: legCaps,
          conformOffset: ease * 0.82,
        });

        // Cargo thigh pockets (sleek contour flush with outer thigh)
        if (isCargo) {
          const pMid = lerp3(thighBone.head, thighBone.tail, 0.5);
          const pInf = [{ boneIndex: thighBone.index, weight: 1 }];
          const pktRings: LoftRing[] = [
            {
              center: [pMid[0] + sign * (legR * 1.1 + ease), pMid[1] - 0.044 * scaleH, pMid[2]],
              rx: 0.013 * scaleH,
              rz: 0.036 * scaleH,
              exponent: 0.68,
              vCoord: 0.0,
              influences: pInf,
            },
            {
              center: [pMid[0] + sign * (legR * 1.1 + ease), pMid[1] + 0.044 * scaleH, pMid[2]],
              rx: 0.013 * scaleH,
              rz: 0.036 * scaleH,
              exponent: 0.68,
              vCoord: 1.0,
              influences: pInf,
            },
          ];
          builder.addLoft({
            rings: pktRings,
            radialSegments: 6,
            uvRect: ATLAS_REGIONS.secondaryCloth.uv,
            capStart: true,
            capEnd: true,
            hintNormal: [sign, 0, 0],
            fallbackBoneIndex: thighBone.index,
          });
        }

        // Armored poleyn knee guards
        if (isGreaves) {
          const kInf = [
            { boneIndex: thighBone.index, weight: 0.45 },
            { boneIndex: shinBone.index, weight: 0.55 },
          ];
          const kPos = thighBone.tail;
          const kneeRings: LoftRing[] = [
            {
              center: [kPos[0], kPos[1] - 0.036 * scaleH, kPos[2] + legR * 0.72],
              rx: legR * 0.54,
              rz: 0.022 * scaleH,
              exponent: 0.7,
              vCoord: 0.0,
              influences: kInf,
            },
            {
              center: [kPos[0], kPos[1], kPos[2] + legR * 0.94],
              rx: legR * 0.68,
              rz: 0.032 * scaleH,
              exponent: 0.68,
              vCoord: 0.5,
              influences: kInf,
            },
            {
              center: [kPos[0], kPos[1] + 0.036 * scaleH, kPos[2] + legR * 0.72],
              rx: legR * 0.5,
              rz: 0.022 * scaleH,
              exponent: 0.7,
              vCoord: 1.0,
              influences: kInf,
            },
          ];
          builder.addLoft({
            rings: kneeRings,
            radialSegments: 6,
            uvRect: ATLAS_REGIONS.metal.uv,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, 1],
            fallbackBoneIndex: shinBone.index,
          });
        }
      }
    } else {
      // Skirts (short/long), Pleated Kilt, or Loincloth anchored to pelvis
      const isLong = s.bottom === 'skirt_long';
      const isKilt = s.bottom === 'kilt';
      const isLoin = s.bottom === 'loincloth';
      const drop = morph.capabilities.legLength * (isLong ? 0.78 : isKilt ? 0.46 : isLoin ? 0.4 : 0.36);
      const flare = isLong ? 1.66 : isKilt ? 1.46 : isLoin ? 1.08 : 1.54;
      const pleatFn = isKilt
        ? (theta: number) => 1 + 0.075 * Math.cos(theta * 12)
        : isLoin
          ? (theta: number) => 0.42 + 0.66 * Math.abs(Math.cos(theta))
          : (theta: number) => 1 + 0.03 * Math.cos(theta * 8);

      const skirtEase = ease + 0.012 * scaleH;
      const skirtRings: LoftRing[] = [
        {
          center: [0, pelvisY + torsoH * 0.18, 0.003 * scaleH],
          rx: hipW * 1.1 + skirtEase,
          rz: hipD * 1.12 + skirtEase,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY - drop * 0.32, 0],
          rx: hipW * lerp(1.08, flare, 0.45) + ease,
          rz: hipD * lerp(1.1, flare, 0.45) + ease,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.38,
          profileMod: pleatFn,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY - drop * 0.7, 0],
          rx: hipW * lerp(1.08, flare, 0.8) + ease,
          rz: hipD * lerp(1.1, flare, 0.8) + ease,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.74,
          profileMod: pleatFn,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY - drop, 0],
          rx: hipW * flare + ease,
          rz: hipD * flare + ease,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 1.0,
          profileMod: pleatFn,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
      ];
      builder.addLoft({
        rings: skirtRings,
        radialSegments: Math.max(12, seg.garmentRadial),
        uvRect: uvBottom,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 3. FOOTWEAR CUFFS / GREAVES / SNEAKER COLLARS (8 styles)
  // =========================================================================
  if (s.footwear !== 'none' && s.footwear !== 'hooves') {
    builder.beginPart(`garment_footwear_${s.footwear}`, 'Calçado', 'torso_main', 'garment');
    const isArmored = s.footwear === 'armored_boots';
    const isTall = s.footwear === 'tall_boots' || isArmored;
    const isSneaker = s.footwear === 'sneakers';
    const isBoot = s.footwear === 'boots' || isTall;
    const isSandal = s.footwear === 'sandals';
    const uvFoot = isArmored
      ? ATLAS_REGIONS.metal.uv
      : isSneaker
        ? ATLAS_REGIONS.primaryCloth.uv
        : ATLAS_REGIONS.accent.uv;

    for (const legNode of legNodes) {
      const shinBone = skel.bones[boneIdx(skel, `${legNode.id}/shin`)];
      const footBone = skel.bones[boneIdx(skel, `${legNode.id}/foot`)];
      if (!shinBone || !footBone) continue;

      const thick = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
      const legR = clamp(0.068 * scaleH * thick, 0.036, 0.15);

      if (isBoot) {
        const startT = isTall ? 0.18 : 0.48;
        const cuffTop = lerp3(shinBone.head, shinBone.tail, startT);
        const cuffMid = lerp3(shinBone.head, shinBone.tail, lerp(startT, 0.96, 0.52));
        const cuffRings: LoftRing[] = [
          {
            center: cuffTop,
            rx: legR * (isTall ? 0.96 : 0.88),
            rz: legR * (isTall ? 1.0 : 0.9),
            exponent: isArmored ? 0.74 : 0.88,
            vCoord: 0.0,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          {
            center: cuffMid,
            rx: legR * 0.82,
            rz: legR * 0.86,
            exponent: isArmored ? 0.74 : 0.88,
            vCoord: 0.55,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          {
            center: shinBone.tail,
            rx: legR * 0.72,
            rz: legR * 0.76,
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
          uvRect: uvFoot,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: shinBone.index,
        });

        // Folded top cuff rim on boots
        const rimRings: LoftRing[] = [
          {
            center: lerp3(shinBone.head, shinBone.tail, startT + 0.06),
            rx: legR * (isTall ? 1.04 : 0.96),
            rz: legR * (isTall ? 1.06 : 0.98),
            exponent: isArmored ? 0.72 : 0.88,
            vCoord: 0.0,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          {
            center: lerp3(shinBone.head, shinBone.tail, startT - 0.02),
            rx: legR * (isTall ? 1.02 : 0.94),
            rz: legR * (isTall ? 1.04 : 0.96),
            exponent: isArmored ? 0.72 : 0.88,
            vCoord: 1.0,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
        ];
        builder.addLoft({
          rings: rimRings,
          radialSegments: seg.limbRadial,
          uvRect: isArmored ? ATLAS_REGIONS.accent.uv : uvFoot,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: shinBone.index,
        });
      } else if (isSneaker || s.footwear === 'shoes') {
        const ankleRings: LoftRing[] = [
          {
            center: lerp3(shinBone.head, shinBone.tail, 0.84),
            rx: legR * (isSneaker ? 0.82 : 0.72),
            rz: legR * (isSneaker ? 0.88 : 0.76),
            exponent: 0.86,
            vCoord: 0.0,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          {
            center: shinBone.tail,
            rx: legR * (isSneaker ? 0.86 : 0.74),
            rz: legR * (isSneaker ? 0.92 : 0.78),
            exponent: 0.86,
            vCoord: 1.0,
            influences: [{ boneIndex: footBone.index, weight: 1 }],
          },
        ];
        builder.addLoft({
          rings: ankleRings,
          radialSegments: seg.limbRadial,
          uvRect: uvFoot,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: footBone.index,
        });
      } else if (isSandal) {
        // Two ankle straps
        for (const t of [0.76, 0.92]) {
          const strapRings: LoftRing[] = [
            {
              center: lerp3(shinBone.head, shinBone.tail, t - 0.03),
              rx: legR * 0.72,
              rz: legR * 0.74,
              vCoord: 0.0,
              influences: [{ boneIndex: shinBone.index, weight: 1 }],
            },
            {
              center: lerp3(shinBone.head, shinBone.tail, t + 0.03),
              rx: legR * 0.72,
              rz: legR * 0.74,
              vCoord: 1.0,
              influences: [{ boneIndex: shinBone.index, weight: 1 }],
            },
          ];
          builder.addLoft({
            rings: strapRings,
            radialSegments: seg.limbRadial,
            uvRect: ATLAS_REGIONS.accent.uv,
            capStart: false,
            capEnd: false,
            hintNormal: [0, 0, 1],
            fallbackBoneIndex: shinBone.index,
          });
        }
      }
    }
    builder.endPart();
  }

  // =========================================================================
  // 4. GLOVES / BRACERS / GAUNTLETS (for EVERY arm chain)
  // =========================================================================
  if (s.gloves !== 'none') {
    builder.beginPart(`garment_gloves_${s.gloves}`, 'Luvas / Manoplas', 'torso_main', 'garment');
    const isGauntlet = s.gloves === 'gauntlets';
    const isBracer = s.gloves === 'bracers';
    const isFingerless = s.gloves === 'fingerless';
    const uvGlove = isGauntlet ? ATLAS_REGIONS.metal.uv : ATLAS_REGIONS.accent.uv;

    for (const armNode of armNodes) {
      const foreBone = skel.bones[boneIdx(skel, `${armNode.id}/forearm`)];
      const handBone = skel.bones[boneIdx(skel, `${armNode.id}/hand`)];
      if (!foreBone || !handBone) continue;

      const thick = (armNode.parameters.thicknessScale ?? 1.0) * p.armThickness;
      const armR = clamp(0.044 * scaleH * thick, 0.024, 0.11);
      const startT = isGauntlet || isBracer ? 0.34 : 0.76;

      const rings: LoftRing[] = [
        {
          center: lerp3(foreBone.head, foreBone.tail, startT),
          rx: armR * (isGauntlet ? 1.06 : 0.94),
          rz: armR * (isGauntlet ? 1.04 : 0.92),
          exponent: isGauntlet ? 0.72 : 0.88,
          vCoord: 0.0,
          influences: [{ boneIndex: foreBone.index, weight: 1 }],
        },
        {
          center: foreBone.tail,
          rx: armR * (isGauntlet ? 0.88 : 0.78),
          rz: armR * (isGauntlet ? 0.86 : 0.74),
          exponent: isGauntlet ? 0.74 : 0.88,
          vCoord: isBracer ? 1.0 : 0.55,
          influences: [
            { boneIndex: foreBone.index, weight: 0.5 },
            { boneIndex: handBone.index, weight: 0.5 },
          ],
        },
      ];

      if (!isBracer) {
        rings.push({
          center: lerp3(handBone.head, handBone.tail, isFingerless ? 0.52 : 0.96),
          rx: armR * (isGauntlet ? 0.86 : 0.78) * p.handScale,
          rz: armR * (isGauntlet ? 0.58 : 0.48) * p.handScale,
          exponent: 0.78,
          vCoord: 1.0,
          influences: [{ boneIndex: handBone.index, weight: 1 }],
        });
      }

      builder.addLoft({
        rings,
        radialSegments: seg.limbRadial,
        uvRect: uvGlove,
        capStart: false,
        capEnd: !isBracer && !isFingerless,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: foreBone.index,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 5. BELT / UTILITY BELT / SASH / ARMOR TASSETS
  // =========================================================================
  if (s.belt !== 'none') {
    builder.beginPart(`accessory_belt_${s.belt}`, 'Cinto / Faixa', 'torso_main', 'accessory');
    const beltY = pelvisY + torsoH * 0.2;
    const isSash = s.belt === 'sash';
    const isTassets = s.belt === 'armor_tassets';
    const isUtility = s.belt === 'utility_belt';
    const beltH = (isSash ? 0.048 : 0.032) * scaleH;
    const ease = 0.042 * scaleH;
    const uvBelt = isTassets ? ATLAS_REGIONS.metal.uv : isSash ? ATLAS_REGIONS.secondaryCloth.uv : ATLAS_REGIONS.accent.uv;

    const beltRings: LoftRing[] = [
      {
        center: [0, beltY - beltH, leanZ * 0.16],
        rx: waistW * 1.15 + ease,
        rz: waistD * 1.17 + ease,
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: pelvisBone, weight: 1 }],
      },
      {
        center: [0, beltY, leanZ * 0.18],
        rx: waistW * 1.18 + ease,
        rz: waistD * 1.2 + ease,
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 0.5,
        influences: [
          { boneIndex: pelvisBone, weight: 0.82 },
          { boneIndex: spineBone, weight: 0.18 },
        ],
      },
      {
        center: [0, beltY + beltH, leanZ * 0.2],
        rx: waistW * 1.14 + ease,
        rz: waistD * 1.16 + ease,
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 1.0,
        influences: [
          { boneIndex: pelvisBone, weight: 0.65 },
          { boneIndex: spineBone, weight: 0.35 },
        ],
      },
    ];
    builder.addLoft({
      rings: beltRings,
      radialSegments: seg.torsoRadial,
      uvRect: uvBelt,
      capStart: false,
      capEnd: false,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: pelvisBone,
    });

    // Sculpted buckle (for leather / utility / tassets)
    if (!isSash) {
      const bZ = leanZ * 0.18 + waistD * 1.2 + ease + 0.008 * scaleH;
      const bRings: LoftRing[] = [
        {
          center: [0, beltY - beltH * 1.1, bZ],
          rx: 0.034 * scaleH,
          rz: 0.014 * scaleH,
          exponent: 0.65,
          vCoord: 0.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, beltY + beltH * 1.1, bZ],
          rx: 0.034 * scaleH,
          rz: 0.014 * scaleH,
          exponent: 0.65,
          vCoord: 1.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
      ];
      builder.addLoft({
        rings: bRings,
        radialSegments: 6,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });
    } else {
      // Hanging sash tail on left hip
      const sashTail: LoftRing[] = [
        {
          center: [waistW * 1.02 + ease, beltY - 0.01 * scaleH, leanZ * 0.16 + waistD * 0.55],
          rx: 0.032 * scaleH,
          rz: 0.012 * scaleH,
          vCoord: 0.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [hipW * 1.24 + ease, pelvisY - morph.capabilities.legLength * 0.24, waistD * 0.42],
          rx: 0.044 * scaleH,
          rz: 0.01 * scaleH,
          vCoord: 1.0,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
      ];
      builder.addLoft({
        rings: sashTail,
        radialSegments: 6,
        uvRect: ATLAS_REGIONS.secondaryCloth.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });
    }

    // Utility pouches around hips (sleek low-profile)
    if (isUtility) {
      for (const sign of [-1, 1] as const) {
        const pouchRings: LoftRing[] = [
          {
            center: [sign * (waistW * 1.16 + ease + 0.006 * scaleH), beltY - 0.036 * scaleH, 0.024 * scaleH],
            rx: 0.014 * scaleH,
            rz: 0.028 * scaleH,
            exponent: 0.68,
            vCoord: 0.0,
            influences: [{ boneIndex: pelvisBone, weight: 1 }],
          },
          {
            center: [sign * (waistW * 1.16 + ease + 0.006 * scaleH), beltY + 0.022 * scaleH, 0.024 * scaleH],
            rx: 0.014 * scaleH,
            rz: 0.028 * scaleH,
            exponent: 0.68,
            vCoord: 1.0,
            influences: [{ boneIndex: pelvisBone, weight: 1 }],
          },
        ];
        builder.addLoft({
          rings: pouchRings,
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [sign, 0, 0],
          fallbackBoneIndex: pelvisBone,
        });
      }
    }

    // Armored hip tassets plates
    if (isTassets) {
      for (const sign of [-1, 1] as const) {
        const tassetRings: LoftRing[] = [
          {
            center: [sign * (hipW * 1.14 + ease * 0.7), beltY - beltH, 0.01 * scaleH],
            rx: 0.022 * scaleH,
            rz: hipD * 0.92,
            exponent: 0.68,
            vCoord: 0.0,
            influences: [{ boneIndex: pelvisBone, weight: 1 }],
          },
          {
            center: [sign * (hipW * 1.32 + ease * 0.7), pelvisY - morph.capabilities.legLength * 0.2, 0.01 * scaleH],
            rx: 0.018 * scaleH,
            rz: hipD * 0.78,
            exponent: 0.68,
            vCoord: 1.0,
            influences: [{ boneIndex: pelvisBone, weight: 1 }],
          },
        ];
        builder.addLoft({
          rings: tassetRings,
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [sign, 0, 0],
          fallbackBoneIndex: pelvisBone,
        });
      }
    }
    builder.endPart();
  }

  // =========================================================================
  // 6. NECKWEAR (scarf, necklace, choker, collar_fur)
  // =========================================================================
  if (s.neckwear !== 'none') {
    builder.beginPart(`accessory_neck_${s.neckwear}`, 'Pescoço', 'torso_main', 'accessory');
    const neckR = clamp(0.056 * scaleH * p.neckThickness, 0.036, 0.12);
    const nInf = [
      { boneIndex: chestBone, weight: 0.55 },
      { boneIndex: neckBone, weight: 0.45 },
    ];

    if (s.neckwear === 'scarf' || s.neckwear === 'collar_fur') {
      const isFur = s.neckwear === 'collar_fur';
      const scRings: LoftRing[] = [
        {
          center: [0, torsoTopY - 0.01 * scaleH, leanZ],
          rx: neckR * (isFur ? 2.15 : 1.72),
          rz: neckR * (isFur ? 1.95 : 1.62),
          exponent: 0.85,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: isFur ? (theta) => 1 + 0.1 * Math.cos(theta * 9) : undefined,
          influences: [{ boneIndex: chestBone, weight: 1 }],
        },
        {
          center: [0, torsoTopY + 0.045 * scaleH, leanZ + 0.004 * scaleH],
          rx: neckR * (isFur ? 2.25 : 1.76),
          rz: neckR * (isFur ? 2.0 : 1.66),
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.55,
          profileMod: isFur ? (theta) => 1 + 0.12 * Math.sin(theta * 11) : undefined,
          influences: nInf,
        },
        {
          center: [0, torsoTopY + 0.08 * scaleH, leanZ + 0.002 * scaleH],
          rx: neckR * (isFur ? 1.72 : 1.48),
          rz: neckR * (isFur ? 1.6 : 1.45),
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 1.0,
          influences: nInf,
        },
      ];
      builder.addLoft({
        rings: scRings,
        radialSegments: 12,
        uvRect: isFur ? ATLAS_REGIONS.hair.uv : ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });

      // Trailing scarf tail in front/back
      if (!isFur) {
        const tailRings: LoftRing[] = [
          {
            center: [neckR * 0.7, torsoTopY + 0.01 * scaleH, leanZ + chestD * 0.85],
            rx: 0.036 * scaleH,
            rz: 0.014 * scaleH,
            vCoord: 0.0,
            influences: [{ boneIndex: chestBone, weight: 1 }],
          },
          {
            center: [neckR * 0.9, pelvisY + torsoH * 0.52, leanZ * 0.55 + chestD * 1.24],
            rx: 0.044 * scaleH,
            rz: 0.012 * scaleH,
            vCoord: 1.0,
            influences: [{ boneIndex: chestBone, weight: 1 }],
          },
        ];
        builder.addLoft({
          rings: tailRings,
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: chestBone,
        });
      }
    } else if (s.neckwear === 'choker' || s.neckwear === 'necklace') {
      const isChoker = s.neckwear === 'choker';
      const baseY = torsoTopY + (isChoker ? 0.042 : 0.012) * scaleH;
      const bandRings: LoftRing[] = [
        {
          center: [0, baseY - 0.012 * scaleH, leanZ],
          rx: neckR * (isChoker ? 1.18 : 1.38),
          rz: neckR * (isChoker ? 1.16 : 1.38),
          twist: Math.PI,
          vCoord: 0.0,
          influences: nInf,
        },
        {
          center: [0, baseY + 0.012 * scaleH, leanZ],
          rx: neckR * (isChoker ? 1.18 : 1.26),
          rz: neckR * (isChoker ? 1.16 : 1.26),
          twist: Math.PI,
          vCoord: 1.0,
          influences: nInf,
        },
      ];
      builder.addLoft({
        rings: bandRings,
        radialSegments: 10,
        uvRect: isChoker ? ATLAS_REGIONS.accent.uv : ATLAS_REGIONS.metal.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: neckBone,
      });

      // Pendant gem / medallion
      const pendY = isChoker ? baseY : torsoTopY - 0.032 * scaleH;
      const pendZ = leanZ + (isChoker ? neckR * 1.24 : chestD * 0.96);
      const pendRings: LoftRing[] = [
        { center: [0, pendY - 0.022 * scaleH, pendZ], rx: 0.008 * scaleH, rz: 0.008 * scaleH, vCoord: 0.0, influences: [{ boneIndex: chestBone, weight: 1 }] },
        { center: [0, pendY, pendZ + 0.006 * scaleH], rx: 0.02 * scaleH, rz: 0.012 * scaleH, vCoord: 0.5, influences: [{ boneIndex: chestBone, weight: 1 }] },
        { center: [0, pendY + 0.02 * scaleH, pendZ], rx: 0.008 * scaleH, rz: 0.008 * scaleH, vCoord: 1.0, influences: [{ boneIndex: chestBone, weight: 1 }] },
      ];
      builder.addLoft({
        rings: pendRings,
        radialSegments: 6,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 7. CAPE / MANTLE (4 active styles + sculpted drape curvature)
  // =========================================================================
  if (s.cape !== 'none') {
    const capeTopBone = skel.bones[boneIdx(skel, 'garment_cape/cape_top', chestBone)];
    const capeHemBone = skel.bones[boneIdx(skel, 'garment_cape/cape_hem', capeTopBone.index)];
    const pTop = capeTopBone.head;
    const pMid = capeTopBone.tail;
    const pHem = capeHemBone.tail;

    const isMantle = s.cape === 'shoulder_mantle';
    const isLong = s.cape === 'long_cape';
    const isTattered = s.cape === 'tattered_cape';

    const topW = chestW * (isMantle ? 1.18 : 1.02);
    const hemW = chestW * (isLong ? 1.56 : isMantle ? 1.42 : 1.32);
    const thick = 0.014 * scaleH;

    const endPos = isMantle ? lerp3(pTop, pMid, 0.82) : pHem;
    const midPos = lerp3(pTop, endPos, 0.48);

    builder.beginPart(`garment_cape_${s.cape}`, 'Capa', 'torso_main', 'garment');
    const capeRings: LoftRing[] = [
      {
        center: pTop,
        rx: topW,
        rz: thick,
        exponent: 0.58,
        twist: Math.PI,
        vCoord: 0.0,
        influences: [{ boneIndex: chestBone, weight: 1 }],
      },
      {
        center: [midPos[0], midPos[1], midPos[2] - 0.018 * scaleH],
        rx: lerp(topW, hemW, 0.54),
        rz: thick * 1.25,
        exponent: 0.56,
        twist: Math.PI,
        vCoord: 0.5,
        profileMod: (theta) => 1 + 0.08 * Math.cos(theta * 4),
        influences: [
          { boneIndex: capeTopBone.index, weight: 0.65 },
          { boneIndex: capeHemBone.index, weight: 0.35 },
        ],
      },
      {
        center: [endPos[0], endPos[1], endPos[2] - 0.024 * scaleH],
        rx: hemW,
        rz: thick * 1.1,
        exponent: 0.56,
        twist: Math.PI,
        vCoord: 1.0,
        profileMod: isTattered
          ? (theta) => 0.85 + 0.24 * Math.abs(Math.sin(theta * 5))
          : (theta) => 1 + 0.1 * Math.cos(theta * 6),
        influences: [{ boneIndex: capeHemBone.index, weight: 1 }],
      },
    ];
    builder.addLoft({
      rings: capeRings,
      radialSegments: 10,
      uvRect: ATLAS_REGIONS.primaryCloth.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, -1],
      fallbackBoneIndex: capeTopBone.index,
    });
    builder.endPart();
  }

  // =========================================================================
  // 8. PAULDRONS (leather, plate, spiked, asymmetric)
  // =========================================================================
  if (s.pauldrons !== 'none') {
    const isPlate = s.pauldrons === 'plate' || s.pauldrons === 'spiked';
    const isSpiked = s.pauldrons === 'spiked';
    const isAsym = s.pauldrons === 'asymmetric';
    const uv = isPlate || isAsym ? ATLAS_REGIONS.metal.uv : ATLAS_REGIONS.accent.uv;
    builder.beginPart(`accessory_pauldrons_${s.pauldrons}`, 'Ombreiras', 'torso_main', 'accessory');

    const sides: Array<'left' | 'right'> = isAsym ? ['left'] : ['left', 'right'];
    for (const side of sides) {
      const sign = side === 'left' ? 1 : -1;
      const tag = side === 'left' ? 'l' : 'r';
      const sock = morph.socketMap[`torso_main:pauldron_${tag}`];
      const upperArmIdx = boneIdx(skel, `arm_upper_${tag}/upper_arm`, chestBone);
      if (!sock) continue;

      const r = sock.radius * (isPlate || isAsym ? 1.24 : 1.02);
      const pInf = [
        { boneIndex: chestBone, weight: 0.55 },
        { boneIndex: upperArmIdx, weight: 0.45 },
      ];
      const rings: LoftRing[] = [
        {
          center: [sock.position[0] - sign * r * 0.3, sock.position[1] + r * 0.36, sock.position[2]],
          rx: r * 0.48,
          rz: r * 0.88,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 0.0,
          influences: pInf,
        },
        {
          center: [sock.position[0] + sign * r * 0.14, sock.position[1] + r * 0.14, sock.position[2]],
          rx: r * 0.86,
          rz: r * 1.14,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 0.5,
          influences: pInf,
        },
        {
          center: [sock.position[0] + sign * r * 0.48, sock.position[1] - r * 0.36, sock.position[2]],
          rx: r * 0.74,
          rz: r * 1.02,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 1.0,
          influences: pInf,
        },
      ];
      builder.addLoft({
        rings,
        radialSegments: 8,
        uvRect: uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: chestBone,
      });

      if (isSpiked) {
        // Two curved armor spikes projecting from the pauldron crown
        for (const zOff of [-0.35, 0.35]) {
          const spikeBase: Vec3 = [
            sock.position[0] + sign * r * 0.18,
            sock.position[1] + r * 0.32,
            sock.position[2] + zOff * r * 0.5,
          ];
          const spikeTip: Vec3 = [
            spikeBase[0] + sign * r * 0.85,
            spikeBase[1] + r * 0.82,
            spikeBase[2] + zOff * r * 0.35,
          ];
          builder.addLoft({
            rings: [
              { center: spikeBase, rx: r * 0.2, rz: r * 0.2, vCoord: 0.0, influences: pInf },
              { center: spikeTip, rx: 0.003, rz: 0.003, vCoord: 1.0, influences: pInf },
            ],
            radialSegments: 6,
            uvRect: ATLAS_REGIONS.metal.uv,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, 1],
            fallbackBoneIndex: chestBone,
          });
        }
      }
    }
    builder.endPart();
  }

  // =========================================================================
  // 9. HEADGEAR / HELMETS (9 active styles)
  // =========================================================================
  const hY = morph.metrics.headCenterY;
  const hRx = morph.metrics.headRadiusX;
  const hRy = morph.metrics.headRadiusY;
  const hRz = morph.metrics.headRadiusZ;
  const hBone = skel.bones[headBone];
  const hx = hBone ? hBone.head[0] : 0;
  const hz = hBone ? hBone.head[2] : 0;
  const hInf = [{ boneIndex: headBone, weight: 1 }];

  if (s.helmet !== 'none') {
    builder.beginPart(`accessory_helmet_${s.helmet}`, 'Chapéu / Elmo', 'head_primary', 'accessory');

    if (s.helmet === 'knight_helm' || s.helmet === 'open_helm' || s.helmet === 'hood') {
      const isClosed = s.helmet === 'knight_helm';
      const isOpen = s.helmet === 'open_helm';
      const isHood = s.helmet === 'hood';
      const helmRings: LoftRing[] = [
        {
          center: [hx, hY - hRy * (isClosed ? 0.54 : isHood ? 0.88 : 0.14), hz - hRz * 0.06],
          rx: hRx * (isHood ? 1.28 : 1.18),
          rz: hRz * (isHood ? 1.24 : 1.16),
          exponent: isHood ? 0.88 : 0.74,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: isClosed
            ? undefined
            : (theta) => 1 - Math.max(0, Math.cos(theta)) * (isOpen ? 0.24 : 0.18),
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.28, hz - hRz * 0.02],
          rx: hRx * (isHood ? 1.3 : 1.22),
          rz: hRz * (isHood ? 1.26 : 1.2),
          exponent: isHood ? 0.88 : 0.74,
          twist: Math.PI,
          vCoord: 0.48,
          profileMod: isOpen
            ? (theta) => 1 - Math.max(0, Math.cos(theta)) * 0.2
            : undefined,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.88, hz - hRz * 0.06],
          rx: hRx * 1.06,
          rz: hRz * 1.08,
          exponent: isHood ? 0.9 : 0.78,
          twist: Math.PI,
          vCoord: 0.82,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 1.22, hz - hRz * (isHood ? 0.42 : 0.06)],
          rx: hRx * (isHood ? 0.28 : 0.38),
          rz: hRz * (isHood ? 0.34 : 0.42),
          exponent: 0.84,
          twist: Math.PI,
          vCoord: 1.0,
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: helmRings,
        radialSegments: Math.max(10, seg.limbRadial),
        uvRect: isHood ? ATLAS_REGIONS.primaryCloth.uv : ATLAS_REGIONS.metal.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });

      if (isClosed) {
        // Sculpted metallic visor slit bar + top plume crest
        builder.addLoft({
          rings: [
            { center: [hx, hY + hRy * 0.02, hz + hRz * 1.14], rx: hRx * 0.84, rz: hRz * 0.14, exponent: 0.65, vCoord: 0.0, influences: hInf },
            { center: [hx, hY + hRy * 0.24, hz + hRz * 1.18], rx: hRx * 0.86, rz: hRz * 0.14, exponent: 0.65, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBone,
        });
      }
      if (isOpen) {
        // Nasal guard bar
        builder.addLoft({
          rings: [
            { center: [hx, hY + hRy * 0.42, hz + hRz * 1.06], rx: hRx * 0.12, rz: hRz * 0.08, vCoord: 0.0, influences: hInf },
            { center: [hx, hY - hRy * 0.06, hz + hRz * 1.14], rx: hRx * 0.09, rz: hRz * 0.08, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBone,
        });
      }
    } else if (s.helmet === 'wizard_hat') {
      // Wide tilted brim + tall curved pointed arcane cone + decorative band
      const brimRings: LoftRing[] = [
        {
          center: [hx, hY + hRy * 0.52, hz - hRz * 0.04],
          rx: hRx * 2.18,
          rz: hRz * 2.18,
          exponent: 0.96,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: (theta) => 1 + 0.06 * Math.sin(theta * 3),
          tiltZ: 0.08,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.64, hz - hRz * 0.02],
          rx: hRx * 1.12,
          rz: hRz * 1.12,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.25,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 1.18, hz - hRz * 0.1],
          rx: hRx * 0.88,
          rz: hRz * 0.88,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.5,
          influences: hInf,
        },
        {
          center: [hx + hRx * 0.18, hY + hRy * 1.98, hz - hRz * 0.42],
          rx: hRx * 0.42,
          rz: hRz * 0.42,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.78,
          influences: hInf,
        },
        {
          center: [hx + hRx * 0.56, hY + hRy * 2.38, hz - hRz * 0.92],
          rx: hRx * 0.05,
          rz: hRz * 0.05,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 1.0,
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: brimRings,
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.primaryCloth.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Gold hatband around cone base
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.64, hz - hRz * 0.02], rx: hRx * 1.18, rz: hRz * 1.18, twist: Math.PI, vCoord: 0.0, influences: hInf },
          { center: [hx, hY + hRy * 0.84, hz - hRz * 0.04], rx: hRx * 1.08, rz: hRz * 1.08, twist: Math.PI, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'beanie') {
      const beanieRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.34, hz - hRz * 0.04], rx: hRx * 1.12, rz: hRz * 1.14, exponent: 0.92, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * 0.62, hz - hRz * 0.06], rx: hRx * 1.14, rz: hRz * 1.16, exponent: 0.94, twist: Math.PI, vCoord: 0.35, influences: hInf },
        { center: [hx, hY + hRy * 1.02, hz - hRz * 0.14], rx: hRx * 0.92, rz: hRz * 0.96, exponent: 0.96, twist: Math.PI, vCoord: 0.72, influences: hInf },
        { center: [hx, hY + hRy * 1.24, hz - hRz * 0.28], rx: hRx * 0.28, rz: hRz * 0.3, exponent: 0.98, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: beanieRings,
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.secondaryCloth.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'bandana') {
      const bandRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.3, hz], rx: hRx * 1.07, rz: hRz * 1.08, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * 0.56, hz - hRz * 0.02], rx: hRx * 1.06, rz: hRz * 1.07, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: bandRings,
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Two fluttering tie ribbons at back
      for (const sign of [-1, 1] as const) {
        builder.addLoft({
          rings: [
            { center: [hx + sign * hRx * 0.12, hY + hRy * 0.4, hz - hRz * 1.06], rx: 0.018 * scaleH, rz: 0.008 * scaleH, vCoord: 0.0, influences: hInf },
            { center: [hx + sign * hRx * 0.48, hY - hRy * 0.32, hz - hRz * 1.56], rx: 0.026 * scaleH, rz: 0.007 * scaleH, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 5,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: headBone,
        });
      }
    } else if (s.helmet === 'cap') {
      // Baseball / street cap dome + forward curved brim
      const domeRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.42, hz - hRz * 0.02], rx: hRx * 1.1, rz: hRz * 1.1, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * 0.86, hz - hRz * 0.04], rx: hRx * 0.98, rz: hRz * 0.98, twist: Math.PI, vCoord: 0.65, influences: hInf },
        { center: [hx, hY + hRy * 1.12, hz - hRz * 0.04], rx: hRx * 0.34, rz: hRz * 0.34, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: domeRings,
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.primaryCloth.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Forward cap bill
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.44, hz + hRz * 0.85], rx: hRx * 0.92, rz: hRy * 0.06, exponent: 0.72, vCoord: 0.0, influences: hInf },
          { center: [hx, hY + hRy * 0.38, hz + hRz * 1.64], rx: hRx * 0.74, rz: hRy * 0.04, exponent: 0.78, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 8,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'crown') {
      const crownRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.64, hz], rx: hRx * 1.02, rz: hRz * 1.02, exponent: 0.9, twist: Math.PI, vCoord: 0.0, influences: hInf },
        {
          center: [hx, hY + hRy * 1.12, hz],
          rx: hRx * 1.14,
          rz: hRz * 1.14,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 1.0,
          profileMod: (theta) => 1 + 0.14 * Math.cos(theta * 6),
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: crownRings,
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'visor') {
      // Sleek curved sci-fi visor wrap
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.04, hz + hRz * 0.86], rx: hRx * 1.08, rz: hRz * 0.36, exponent: 0.72, twist: Math.PI, vCoord: 0.0, influences: hInf },
          { center: [hx, hY + hRy * 0.28, hz + hRz * 0.88], rx: hRx * 1.08, rz: hRz * 0.38, exponent: 0.72, twist: Math.PI, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 10. EYEWEAR & FACE MASK (6 active styles)
  // =========================================================================
  if (s.eyewear !== 'none') {
    builder.beginPart(`accessory_eyewear_${s.eyewear}`, 'Óculos / Máscara', 'head_primary', 'accessory');
    const eyeY = hY + hRy * (0.06 + def.facial.eyeHeight * 2.2);
    const eyeSpan = hRx * 0.42 * def.facial.eyeSpacing;
    const frontZ = hz + hRz * 1.02;

    if (s.eyewear === 'glasses_round' || s.eyewear === 'glasses_rect' || s.eyewear === 'sunglasses') {
      const isRound = s.eyewear === 'glasses_round';
      const isSun = s.eyewear === 'sunglasses';
      const lensExp = isRound ? 1.0 : 0.55;
      const lensR = hRx * (isSun ? 0.33 : 0.28);
      const lensH = hRy * (isRound ? 0.24 : 0.18);
      const lensUv = ATLAS_REGIONS.metal.uv;
      const lensColor: [number, number, number] | undefined = isSun ? [0.16, 0.18, 0.24] : undefined;

      for (const sign of [-1, 1] as const) {
        builder.addLoft({
          rings: [
            { center: [hx + sign * eyeSpan, eyeY, frontZ - 0.008 * scaleH], rx: lensR, rz: lensH, exponent: lensExp, vCoord: 0.0, influences: hInf, color: lensColor },
            { center: [hx + sign * eyeSpan, eyeY, frontZ + 0.009 * scaleH], rx: lensR * 0.96, rz: lensH * 0.96, exponent: lensExp, vCoord: 1.0, influences: hInf, color: lensColor },
          ],
          radialSegments: isRound ? 10 : 8,
          uvRect: lensUv,
          capStart: isSun,
          capEnd: isSun,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
        // Temple arm to ear
        builder.addLoft({
          rings: [
            { center: [hx + sign * (eyeSpan + lensR * 0.92), eyeY + lensH * 0.2, frontZ], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 0.0, influences: hInf },
            { center: [hx + sign * hRx * 1.04, eyeY + hRy * 0.02, hz - hRz * 0.12], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 4,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      }
      // Nose bridge
      builder.addLoft({
        rings: [
          { center: [hx - eyeSpan * 0.35, eyeY + lensH * 0.15, frontZ + 0.004 * scaleH], rx: 0.007 * scaleH, rz: 0.007 * scaleH, vCoord: 0.0, influences: hInf },
          { center: [hx + eyeSpan * 0.35, eyeY + lensH * 0.15, frontZ + 0.004 * scaleH], rx: 0.007 * scaleH, rz: 0.007 * scaleH, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 4,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
    } else if (s.eyewear === 'eyepatch') {
      // Pirate / tactical eyepatch over right eye + diagonal strap
      builder.addLoft({
        rings: [
          { center: [hx - eyeSpan, eyeY, frontZ - 0.006 * scaleH], rx: hRx * 0.28, rz: hRy * 0.22, exponent: 0.85, vCoord: 0.0, influences: hInf },
          { center: [hx - eyeSpan, eyeY, frontZ + 0.014 * scaleH], rx: hRx * 0.22, rz: hRy * 0.18, exponent: 0.85, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 8,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
      // Strap wrapping around skull
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.18, hz], rx: hRx * 1.05, rz: hRz * 1.05, twist: Math.PI, tiltX: -0.22, vCoord: 0.0, influences: hInf },
          { center: [hx, hY + hRy * 0.24, hz], rx: hRx * 1.05, rz: hRz * 1.05, twist: Math.PI, tiltX: -0.22, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.eyewear === 'monocle') {
      builder.addLoft({
        rings: [
          { center: [hx + eyeSpan, eyeY, frontZ - 0.006 * scaleH], rx: hRx * 0.25, rz: hRy * 0.22, vCoord: 0.0, influences: hInf },
          { center: [hx + eyeSpan, eyeY, frontZ + 0.01 * scaleH], rx: hRx * 0.24, rz: hRy * 0.21, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
    } else if (s.eyewear === 'face_mask') {
      // Shinobi / scout lower-face cloth wrap
      const maskRings: LoftRing[] = [
        { center: [hx, hY - hRy * 0.94, hz + hRz * 0.04], rx: hRx * 0.88, rz: hRz * 0.98, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY - hRy * 0.42, hz + hRz * 0.08], rx: hRx * 1.04, rz: hRz * 1.12, twist: Math.PI, vCoord: 0.55, influences: hInf },
        { center: [hx, hY - hRy * 0.06, hz + hRz * 0.06], rx: hRx * 1.06, rz: hRz * 1.1, twist: Math.PI, tiltZ: 0.14, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: maskRings,
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.secondaryCloth.uv,
        capStart: true,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 11. BACKPACK / QUIVER / SHIELD / GREATSWORD / BAT & ANGEL WINGS
  // =========================================================================
  if (s.backpack !== 'none') {
    const backSock = morph.socketMap['torso_main:back_mount'];
    if (backSock) {
      const capeOffset = s.cape !== 'none' ? 0.048 * scaleH : 0;
      const basePos: Vec3 = [
        backSock.position[0],
        backSock.position[1] - 0.02 * scaleH,
        backSock.position[2] - capeOffset,
      ];
      const packInf = [{ boneIndex: chestBone, weight: 1 }];

      builder.beginPart(`accessory_back_${s.backpack}`, 'Equipamento Costas', 'torso_main', 'accessory');

      if (s.backpack === 'adventurer_pack') {
        // Sculpted rounded pack + bedroll cylinder
        const packRings: LoftRing[] = [
          { center: [basePos[0], basePos[1] - torsoH * 0.34, basePos[2] - 0.08 * scaleH], rx: chestW * 0.62, rz: 0.078 * scaleH, exponent: 0.62, vCoord: 0.0, influences: packInf },
          { center: [basePos[0], basePos[1], basePos[2] - 0.092 * scaleH], rx: chestW * 0.68, rz: 0.092 * scaleH, exponent: 0.62, vCoord: 0.5, influences: packInf },
          { center: [basePos[0], basePos[1] + torsoH * 0.32, basePos[2] - 0.075 * scaleH], rx: chestW * 0.58, rz: 0.072 * scaleH, exponent: 0.65, vCoord: 1.0, influences: packInf },
        ];
        builder.addLoft({
          rings: packRings,
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
        // Bedroll on top
        builder.addLoft({
          rings: [
            { center: [basePos[0] - chestW * 0.72, basePos[1] + torsoH * 0.38, basePos[2] - 0.075 * scaleH], rx: 0.05 * scaleH, rz: 0.05 * scaleH, vCoord: 0.0, influences: packInf },
            { center: [basePos[0] + chestW * 0.72, basePos[1] + torsoH * 0.38, basePos[2] - 0.075 * scaleH], rx: 0.05 * scaleH, rz: 0.05 * scaleH, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.secondaryCloth.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: chestBone,
        });
      } else if (s.backpack === 'quiver') {
        // Angled quiver + 3 protruding arrow shafts with fletching
        const qBot: Vec3 = [basePos[0] - chestW * 0.24, basePos[1] - torsoH * 0.32, basePos[2] - 0.05 * scaleH];
        const qTop: Vec3 = [basePos[0] + chestW * 0.38, basePos[1] + torsoH * 0.4, basePos[2] - 0.068 * scaleH];
        builder.addLoft({
          rings: [
            { center: qBot, rx: 0.04 * scaleH, rz: 0.04 * scaleH, vCoord: 0.0, influences: packInf },
            { center: qTop, rx: 0.056 * scaleH, rz: 0.056 * scaleH, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
        for (let a = -1; a <= 1; a++) {
          const aStart: Vec3 = [qTop[0] + a * 0.018 * scaleH, qTop[1] - 0.02 * scaleH, qTop[2] + (a === 0 ? 0.01 : -0.01) * scaleH];
          const aEnd: Vec3 = [aStart[0] + 0.08 * scaleH, aStart[1] + 0.14 * scaleH, aStart[2] - 0.01 * scaleH];
          builder.addLoft({
            rings: [
              { center: aStart, rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 0.0, influences: packInf },
              { center: aEnd, rx: 0.015 * scaleH, rz: 0.006 * scaleH, vCoord: 1.0, influences: packInf },
            ],
            radialSegments: 4,
            uvRect: ATLAS_REGIONS.primaryCloth.uv,
            capStart: false,
            capEnd: true,
            hintNormal: [0, 0, -1],
            fallbackBoneIndex: chestBone,
          });
        }
      } else if (s.backpack === 'shield_back') {
        // Kite/heater shield strapped across back
        const shRings: LoftRing[] = [
          { center: [basePos[0], basePos[1] - torsoH * 0.44, basePos[2] - 0.048 * scaleH], rx: chestW * 0.24, rz: 0.022 * scaleH, exponent: 0.65, vCoord: 0.0, influences: packInf },
          { center: [basePos[0], basePos[1] - torsoH * 0.08, basePos[2] - 0.062 * scaleH], rx: chestW * 0.88, rz: 0.032 * scaleH, exponent: 0.62, vCoord: 0.5, influences: packInf },
          { center: [basePos[0], basePos[1] + torsoH * 0.36, basePos[2] - 0.052 * scaleH], rx: chestW * 0.94, rz: 0.028 * scaleH, exponent: 0.58, vCoord: 1.0, influences: packInf },
        ];
        builder.addLoft({
          rings: shRings,
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
      } else if (s.backpack === 'sword_back') {
        // Diagonal JRPG greatsword strapped across back: blade + crossguard + hilt
        const tip: Vec3 = [basePos[0] - chestW * 0.95, basePos[1] - torsoH * 0.78, basePos[2] - 0.055 * scaleH];
        const guard: Vec3 = [basePos[0] + chestW * 0.52, basePos[1] + torsoH * 0.42, basePos[2] - 0.065 * scaleH];
        const pommel: Vec3 = [basePos[0] + chestW * 0.96, basePos[1] + torsoH * 0.78, basePos[2] - 0.068 * scaleH];

        // Tapered diamond blade
        builder.addLoft({
          rings: [
            { center: tip, rx: 0.005 * scaleH, rz: 0.004 * scaleH, vCoord: 0.0, influences: packInf },
            { center: lerp3(tip, guard, 0.16), rx: 0.042 * scaleH, rz: 0.011 * scaleH, exponent: 1.3, vCoord: 0.2, influences: packInf },
            { center: guard, rx: 0.052 * scaleH, rz: 0.014 * scaleH, exponent: 1.3, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 4,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
        // Crossguard
        builder.addLoft({
          rings: [
            { center: [guard[0] - 0.095 * scaleH, guard[1] + 0.075 * scaleH, guard[2]], rx: 0.016 * scaleH, rz: 0.018 * scaleH, vCoord: 0.0, influences: packInf },
            { center: [guard[0] + 0.095 * scaleH, guard[1] - 0.075 * scaleH, guard[2]], rx: 0.016 * scaleH, rz: 0.018 * scaleH, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
        // Grip + pommel
        builder.addLoft({
          rings: [
            { center: guard, rx: 0.016 * scaleH, rz: 0.014 * scaleH, vCoord: 0.0, influences: packInf },
            { center: pommel, rx: 0.022 * scaleH, rz: 0.022 * scaleH, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
      } else if (s.backpack === 'wings_bat' || s.backpack === 'wings_angel') {
        // Sculpted lush overlapping feathered angel wings OR ribbed leathery bat wings!
        const isAngel = s.backpack === 'wings_angel';
        const wingUv = isAngel ? ATLAS_REGIONS.secondaryCloth.uv : ATLAS_REGIONS.accent.uv;
        const wingSpan = clamp(0.66 * scaleH, 0.42, 0.92);

        for (const sign of [-1, 1] as const) {
          const root: Vec3 = [basePos[0] + sign * chestW * 0.34, basePos[1] + torsoH * 0.2, basePos[2] - 0.02 * scaleH];
          const elbow: Vec3 = [root[0] + sign * wingSpan * 0.52, root[1] + wingSpan * (isAngel ? 0.38 : 0.44), root[2] - wingSpan * 0.24];
          const tip: Vec3 = [root[0] + sign * wingSpan * 1.1, root[1] + wingSpan * (isAngel ? 0.16 : 0.32), root[2] - wingSpan * 0.42];

          // Main wing leading arm / scapula arch
          builder.addLoft({
            rings: [
              { center: root, rx: 0.032 * scaleH, rz: 0.026 * scaleH, vCoord: 0.0, influences: packInf },
              { center: elbow, rx: 0.026 * scaleH, rz: 0.02 * scaleH, vCoord: 0.5, influences: packInf },
              { center: tip, rx: 0.01 * scaleH, rz: 0.009 * scaleH, vCoord: 1.0, influences: packInf },
            ],
            radialSegments: 6,
            uvRect: isAngel ? ATLAS_REGIONS.secondaryCloth.uv : ATLAS_REGIONS.skin.uv,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, -1],
            fallbackBoneIndex: chestBone,
          });

          // Lush overlapping primary feathers (angel) or scalloped membrane vanes (bat)
          const vaneCount = isAngel ? 8 : 5;
          for (let f = 0; f < vaneCount; f++) {
            const t = (f + 0.3) / vaneCount;
            const anchor = t < 0.45 ? lerp3(root, elbow, t / 0.45) : lerp3(elbow, tip, (t - 0.45) / 0.55);
            const fLen = wingSpan * (isAngel ? 0.46 + 0.34 * Math.sin(t * Math.PI * 0.85) : 0.48 + 0.24 * (1 - t));
            const spreadX = sign * (0.2 + t * 0.62) * fLen * 0.52;
            const dropY = -fLen * (isAngel ? 0.9 - t * 0.28 : 0.8 - t * 0.22);
            const sweptZ = -fLen * 0.26;
            const featherTip: Vec3 = [anchor[0] + spreadX, anchor[1] + dropY, anchor[2] + sweptZ];

            builder.addLoft({
              rings: [
                { center: anchor, rx: (isAngel ? 0.056 : 0.068) * scaleH, rz: 0.011 * scaleH, vCoord: 0.0, influences: packInf },
                { center: lerp3(anchor, featherTip, 0.52), rx: (isAngel ? 0.064 : 0.082) * scaleH, rz: 0.009 * scaleH, vCoord: 0.55, influences: packInf },
                { center: featherTip, rx: 0.008 * scaleH, rz: 0.005 * scaleH, vCoord: 1.0, influences: packInf },
              ],
              radialSegments: 5,
              uvRect: wingUv,
              capStart: true,
              capEnd: true,
              hintNormal: [0, 0, -1],
              fallbackBoneIndex: chestBone,
            });
          }
        }
      }

      builder.endPart();
    }
  }
}
