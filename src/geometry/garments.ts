import {
  estimateHairBrowScale,
  isFaceMaskBlockedByHeadFamily,
  isFootwearAllowedForFootType,
  isFullHeadCovering,
  resolveEffectiveFootType,
} from '../domain/headgearRules';
import type {
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  SleeveStyle,
  TopGarment,
  Vec3,
} from '../domain/types';
import { resolveAnatomicalSurfaceFromMorphology } from '../morphology/anatomicalSurface';
import { chainSkinWeights, type SkinInfluence } from '../rigging/skeleton';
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
    case 'tank_top':
      return 'sleeveless';
    case 'tshirt':
    case 'tunic':
    case 'chainmail':
    case 'dress_casual':
      return 'short';
    case 'shirt_collar':
    case 'sweater':
    case 'jacket':
    case 'hoodie':
    case 'trench_coat':
    case 'dress_long':
      return 'long';
    case 'robe':
      return 'flared';
  }
}

/**
 * Generates high-craft procedural garments & accessories (ADR-05 & docs/06-clothing.md):
 * - Dedicated per-slot UV regions so inline color/pattern edits update each item independently.
 * - Zero-gap top garments, dresses, skirts, pants, footwear, gloves, belts, neckwear, capes,
 *   pauldrons, headgear (hair-cleared), eyewear (including sci-fi visor), face masks, earrings, and back gear.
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
  const neckBone = boneIdx(skel, 'head_primary/neck', chestBone);
  const headBone = boneIdx(skel, 'head_primary/head', neckBone);
  const skirtFrontBone = boneIdx(skel, 'garment_skirt/front', pelvisBone);
  const skirtBackBone = boneIdx(skel, 'garment_skirt/back', pelvisBone);
  const skirtLeftBone = boneIdx(skel, 'garment_skirt/left', pelvisBone);
  const skirtRightBone = boneIdx(skel, 'garment_skirt/right', pelvisBone);
  const hasSkirtRig =
    'garment_skirt/front' in skel.idToIndex &&
    'garment_skirt/back' in skel.idToIndex &&
    'garment_skirt/left' in skel.idToIndex &&
    'garment_skirt/right' in skel.idToIndex;

  // R5: Per-azimuth auxiliary drape weights (at most 3 bones per vertex, C1-continuous)
  const makeSkirtDrapeWeights = (
    drapeAmount: number,
    topToBottom: boolean,
  ): ((theta: number) => SkinInfluence[]) | undefined => {
    if (!hasSkirtRig || drapeAmount <= 0) return undefined;
    const d = clamp(drapeAmount, 0, 1);
    return (theta: number) => {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const front = Math.max(0, cosT);
      const back = Math.max(0, -cosT);
      // top-to-bottom lofts invert tangent T = -Y so binormal B = -X (sinT > 0 is right side)
      const sideLeft = topToBottom ? -sinT : sinT;
      const left = Math.max(0, sideLeft);
      const right = Math.max(0, -sideLeft);

      const inf: SkinInfluence[] = [];
      if (1 - d > 1e-4) inf.push({ boneIndex: pelvisBone, weight: (1 - d) * 0.85 });
      if (front > 1e-4) inf.push({ boneIndex: skirtFrontBone, weight: d * Math.pow(front, 1.35) });
      if (back > 1e-4) inf.push({ boneIndex: skirtBackBone, weight: d * Math.pow(back, 1.35) });
      if (left > 1e-4) inf.push({ boneIndex: skirtLeftBone, weight: d * Math.pow(left, 1.4) });
      if (right > 1e-4) inf.push({ boneIndex: skirtRightBone, weight: d * Math.pow(right, 1.4) });
      return inf;
    };
  };

  // R2: Canonical AnatomicalSurface single source of truth shared with graph.ts & body.ts
  const surface = resolveAnatomicalSurfaceFromMorphology(def, morph);
  const pelvisY = surface.pelvisY;
  const torsoTopY = surface.torsoTopY;
  const torsoH = surface.torsoH;
  const leanZ = surface.leanZ;

  const chestW = surface.chestW;
  const chestD = surface.chestD;
  const waistW = surface.waistW;
  const waistD = surface.waistD;
  const hipW = surface.hipW;
  const hipD = surface.hipD;

  // Exact anatomical neck dimensions matching body.ts so collars, necklines, neckwear & cape yokes fit flush
  const neckR = surface.neckR;
  const neckBaseRx = surface.neckBaseRx;
  const neckBaseRz = surface.neckBaseRz;

  const torsoCapsules = morph.capsules.filter((c) => c.nodeId === 'torso_main');
  const armNodes = morph.nodes.filter((n) => n.family === 'arm');
  const bodyPlan = morph.capabilities.bodyPlan;
  const isBiped = bodyPlan === 'biped';
  const legNodes = isBiped ? morph.nodes.filter((n) => n.family === 'leg') : [];

  // Unified torso skinning matching body.ts (torsoStops = [0.26, 0.6, 0.9]) so body, top,
  // bottom waistband, and belt deform in lockstep during idle/walk/run/jump with zero shear.
  const fullTorsoChain = [pelvisBone, spineBone, chestBone, neckBone];
  const bodyTorsoStops = [0.26, 0.6, 0.9];
  const torsoSkinAt = (yFrac: number, allowNeck = false): SkinInfluence[] => {
    const t = clamp(yFrac * 0.95 + 0.06, 0.0, allowNeck ? 0.95 : 0.78);
    return chainSkinWeights(t, fullTorsoChain, bodyTorsoStops, 0.13);
  };

  // Shared anatomical body center-Z, outer envelope radii, and directional profile modulation (R2/R7)
  const bodyCenterZAt = (yFrac: number): number => surface.sampleBodyEnvelope(yFrac).centerZ;

  const bodyTorsoRadiusAt = (yFrac: number): { rx: number; rz: number } => {
    const env = surface.sampleBodyEnvelope(yFrac);
    return { rx: env.rx, rz: env.rz };
  };

  const abdomenModAt = (yFrac: number): ((theta: number) => number) => {
    const env = surface.sampleBodyEnvelope(yFrac);
    return env.profileMod;
  };

  // Shared garment metadata used by Top, Bottom, Belt, Neckwear, and Cape for strict radial layering
  const isArmorTop = s.top === 'armor_cuirass';
  const isChainTop = s.top === 'chainmail';
  const isRobeTop = s.top === 'robe';
  const isCoatTop = s.top === 'trench_coat';
  const isTunicTop = s.top === 'tunic';
  const isJacketTop = s.top === 'jacket';
  const isHoodieTop = s.top === 'hoodie';
  const isSweaterTop = s.top === 'sweater';
  const isTankTop = s.top === 'tank_top';
  const isVestTop = s.top === 'vest';
  const isCropTop = s.top === 'crop_top';
  const isDressCasual = s.top === 'dress_casual';
  const isDressLong = s.top === 'dress_long';
  const isDressTop = isDressCasual || isDressLong;
  const isCollarShirtTop = s.top === 'shirt_collar';
  const hasSkirtBottom =
    s.bottom === 'skirt_short' || s.bottom === 'skirt_long' || s.bottom === 'kilt';
  const hasBelt = s.belt !== 'none';
  const isTuckedTop =
    Boolean(s.topTucked) &&
    !isRobeTop &&
    !isCoatTop &&
    !isDressTop &&
    !isCropTop &&
    !isArmorTop &&
    s.bottom !== 'none';

  const topEase =
    s.top === 'none'
      ? 0
      : isArmorTop
        ? 0.026 * scaleH
        : isCoatTop || isJacketTop || isHoodieTop || isSweaterTop
          ? 0.022 * scaleH
          : isRobeTop || isTunicTop || isDressTop
            ? 0.019 * scaleH
            : 0.015 * scaleH;
  const topExp =
    s.top === 'none' ? 0.9 : isArmorTop ? 0.74 : isJacketTop || isCoatTop ? 0.82 : 0.9;
  const bottomEase =
    s.bottom === 'none' ? 0 : s.bottom === 'armor_greaves' ? 0.018 * scaleH : 0.013 * scaleH;

  // Belt vertical stations (shared by Top cinch rings, Bottom waistband, and Belt rings)
  const beltFrac = 0.2;
  const beltY = pelvisY + torsoH * beltFrac;
  const beltH = (s.belt === 'sash' ? 0.044 : 0.03) * scaleH;
  const beltBotFrac = clamp((beltY - beltH - pelvisY) / torsoH, 0.08, 0.16);
  const beltTopFrac = clamp((beltY + beltH - pelvisY) / torsoH, 0.24, 0.32);

  // Compute top garment radii inside the waist/belt zone (cinches cleanly when a cloth top wears a belt)
  const topWaistRadiusAt = (yFrac: number): { rx: number; rz: number } => {
    const b = bodyTorsoRadiusAt(yFrac);
    const cinchFactor =
      hasBelt && !isArmorTop ? (1.0 - 0.045 * Math.exp(-Math.pow((yFrac - beltFrac) / 0.075, 2))) : 1.0;
    const baseMultX = isArmorTop ? 1.08 : isHoodieTop || isSweaterTop ? 1.09 : 1.05;
    const baseMultZ = isArmorTop ? 1.1 : isHoodieTop || isSweaterTop ? 1.11 : 1.06;
    const easeScale = hasBelt && !isArmorTop ? 0.72 : 0.9;
    // Guarantee top always stays outside bottom waistband at the belt line while hugging the waist snugly
    const minOverBottomX =
      s.bottom !== 'none'
        ? b.rx * (hasSkirtBottom ? 1.04 : 1.025) + bottomEase * 0.8 + 0.003 * scaleH
        : b.rx + 0.005 * scaleH;
    const minOverBottomZ =
      s.bottom !== 'none'
        ? b.rz * (hasSkirtBottom ? 1.05 : 1.03) + bottomEase * 0.8 + 0.003 * scaleH
        : b.rz + 0.005 * scaleH;
    return {
      rx: Math.max(minOverBottomX, b.rx * baseMultX * cinchFactor + topEase * easeScale),
      rz: Math.max(minOverBottomZ, b.rz * baseMultZ * cinchFactor + topEase * easeScale),
    };
  };

  // Shared upper-thigh outer envelope (covers both bare legs and clothed legs so skirts/tunics/dresses never clip thighs)
  const bottomWidthMultGlobal =
    s.bottom === 'baggy_pants'
      ? 1.32
      : s.bottom === 'cargo_pants'
        ? 1.16
        : s.bottom === 'armor_greaves'
          ? 1.14
          : s.bottom !== 'none'
            ? 1.04
            : 1.0;
  let sharedLegHipOuterX = hipW * 1.06 + bottomEase;
  let sharedLegHipOuterZ = hipD * 1.1 + bottomEase;
  for (const legNode of legNodes) {
    const tb = skel.bones[boneIdx(skel, `${legNode.id}/thigh`)];
    if (!tb) continue;
    const lThick = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
    const lR = clamp(0.068 * scaleH * lThick * surface.legAdiposeMult, 0.036, 0.165);
    const ox = Math.abs(tb.head[0]) + lR * (1.14 + p.musculature * 0.14) * bottomWidthMultGlobal + bottomEase;
    const oz = Math.abs(tb.head[2]) + lR * (1.16 + p.musculature * 0.16) * bottomWidthMultGlobal + bottomEase;
    if (ox > sharedLegHipOuterX) sharedLegHipOuterX = ox;
    if (oz > sharedLegHipOuterZ) sharedLegHipOuterZ = oz;
  }

  // Shared anatomical bust/pectoral profile modulation for tops
  const bustLift = p.chestBust * 0.22 + p.musculature * 0.08;
  const chestMod = (theta: number) => {
    const front = Math.max(0, Math.cos(theta));
    const back = Math.max(0, -Math.cos(theta));
    const dual = Math.pow(Math.abs(Math.sin(theta * 2)), 0.7) * front;
    return 1 + front * (0.04 + bustLift * 0.55) + dual * bustLift * 0.38 + back * (0.04 + p.musculature * 0.06);
  };

  // =========================================================================
  // 1. TOP GARMENT (15 styles + 6 sleeve styles + fitted necklines & collars)
  // =========================================================================
  if (s.top !== 'none') {
    const isArmor = isArmorTop;
    const isChain = isChainTop;
    const isRobe = isRobeTop;
    const isCoat = isCoatTop;
    const isTunic = isTunicTop;
    const isJacket = isJacketTop;
    const isHoodie = isHoodieTop;
    const isSweater = isSweaterTop;
    const isTank = isTankTop;
    const isVest = isVestTop;
    const isCrop = isCropTop;
    const isDress = isDressTop;
    const isCollarShirt = isCollarShirtTop;

    // Dedicated per-slot top UV tile so inline top color & pattern always update the top
    const uvRect: UvRect = ATLAS_REGIONS.primaryCloth.uv;

    const ease = topEase;
    const exp = topExp;

    const rawHemY = isDressLong
      ? pelvisY - morph.capabilities.legLength * 0.78
      : isDressCasual
        ? pelvisY - morph.capabilities.legLength * 0.42
        : isRobe
          ? pelvisY - morph.capabilities.legLength * 0.62
          : isCoat
            ? pelvisY - morph.capabilities.legLength * 0.48
            : (isTunic || isChain) && !hasSkirtBottom && !isTuckedTop
              ? pelvisY - torsoH * 0.15
              : isCrop
                ? pelvisY + torsoH * 0.36
                : isTuckedTop || hasSkirtBottom
                  ? pelvisY + torsoH * beltBotFrac
                  : isJacket || isHoodie || isSweater
                    ? pelvisY - torsoH * 0.04
                    : pelvisY + torsoH * 0.08;

    // On centaur / arachnid / serpentine body plans, tailor upper garment hem above the horizontal chassis/coil junction
    const hemY = isBiped ? rawHemY : Math.max(rawHemY, pelvisY - torsoH * 0.06);

    const rawHemFlare = isDressLong
      ? 1.66
      : isDressCasual
        ? 1.54
        : isRobe
          ? 1.58
          : isCoat
            ? 1.46
            : (isTunic || isChain) && !hasSkirtBottom && !isTuckedTop
              ? 1.36
              : isJacket
                ? 1.14
                : 1.04;
    const hemFlare = isBiped ? rawHemFlare : Math.min(rawHemFlare, 1.24);
    const isOpenFront = isJacket || isCoat || isVest;

    const legHipOuterX = sharedLegHipOuterX;
    const legHipOuterZ = sharedLegHipOuterZ;

    // Sculpted torso garment loft with aligned belt-cinch rings and anatomical trapezius/neck slope
    const topRings: LoftRing[] = [];
    if (!isCrop) {
      if ((!hasSkirtBottom && !isTuckedTop) || isRobe || isCoat || isDress) {
        const isLongDrapeTop = isRobe || isCoat || isDress;
        const isMidDrapeTop = (isTunic || isChain) && !hasSkirtBottom && !isTuckedTop;
        const hemRx = Math.max(hipW * hemFlare + ease, legHipOuterX + (isMidDrapeTop ? 0.024 : 0.018) * scaleH);
        const hemRz = Math.max(
          hipD * (hemFlare + (isTunic || isChain ? 0.12 : 0.05)) + ease,
          legHipOuterZ + (isMidDrapeTop ? 0.034 : 0.026) * scaleH,
        );
        topRings.push({
          center: [0, hemY, isTunic || isChain ? 0.006 * scaleH : -0.002 * scaleH],
          rx: hemRx,
          rz: hemRz,
          exponent: Math.min(exp, 0.86),
          twist: Math.PI,
          vCoord: 0.0,
          skipConform: true,
          profileMod: isDress
            ? (theta) => 1 + 0.03 * Math.cos(theta * 8)
            : isMidDrapeTop
              ? (theta) => 1 + 0.06 * Math.abs(Math.cos(theta))
              : undefined,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
          vertexInfluences:
            isLongDrapeTop || isMidDrapeTop
              ? makeSkirtDrapeWeights(isLongDrapeTop ? 0.96 : 0.88, false)
              : undefined,
        });
        if (isLongDrapeTop) {
          topRings.push({
            center: [0, lerp(hemY, pelvisY + torsoH * 0.04, 0.5), 0.002 * scaleH],
            rx: Math.max(hipW * lerp(hemFlare, 1.2, 0.52) + ease, legHipOuterX + 0.02 * scaleH),
            rz: Math.max(hipD * lerp(hemFlare, 1.22, 0.52) + ease, legHipOuterZ + 0.026 * scaleH),
            exponent: Math.min(exp, 0.86),
            twist: Math.PI,
            vCoord: 0.14,
            skipConform: true,
            influences: [{ boneIndex: pelvisBone, weight: 1 }],
            vertexInfluences: makeSkirtDrapeWeights(0.74, false),
          });
        }
        if (hemY < pelvisY + torsoH * 0.05) {
          const env04 = surface.sampleBodyEnvelope(0.04);
          topRings.push({
            center: [0, pelvisY + torsoH * 0.04, env04.centerZ],
            rx: Math.max(env04.rx * 1.1 + ease, legHipOuterX + 0.012 * scaleH),
            rz: Math.max(env04.rz * 1.12 + ease, legHipOuterZ + 0.014 * scaleH),
            exponent: Math.min(exp, env04.exponent),
            twist: Math.PI,
            vCoord: 0.22,
            skipConform: true,
            profileMod: env04.profileMod,
            influences: torsoSkinAt(0.04),
          });
        }
      }

      // Explicit aligned belt-zone rings matching belt & bottom waistband skinning 1:1
      const wBot = topWaistRadiusAt(beltBotFrac);
      const wMid = topWaistRadiusAt(beltFrac);
      const wTop = topWaistRadiusAt(beltTopFrac);
      topRings.push(
        {
          center: [0, pelvisY + torsoH * beltBotFrac, bodyCenterZAt(beltBotFrac)],
          rx: wBot.rx,
          rz: wBot.rz,
          exponent: Math.min(exp, 0.88),
          twist: Math.PI,
          vCoord: 0.28,
          skipConform: true,
          profileMod: abdomenModAt(beltBotFrac),
          influences: torsoSkinAt(beltBotFrac),
        },
        {
          center: [0, beltY, bodyCenterZAt(beltFrac)],
          rx: wMid.rx,
          rz: wMid.rz,
          exponent: Math.min(exp, 0.88),
          twist: Math.PI,
          vCoord: 0.34,
          skipConform: true,
          profileMod: abdomenModAt(beltFrac),
          influences: torsoSkinAt(beltFrac),
        },
      );
      if (def.visual.topologyDetail !== 'low') {
        topRings.push({
          center: [0, pelvisY + torsoH * beltTopFrac, bodyCenterZAt(beltTopFrac)],
          rx: wTop.rx,
          rz: wTop.rz,
          exponent: Math.min(exp, 0.88),
          twist: Math.PI,
          vCoord: 0.4,
          skipConform: true,
          profileMod: abdomenModAt(beltTopFrac),
          influences: torsoSkinAt(beltTopFrac),
        });
      }
    }

    const neckEase = isArmor
      ? 0.011 * scaleH
      : isHoodie || isCoat || isJacket
        ? 0.01 * scaleH
        : 0.007 * scaleH;
    const neckOpenScale =
      isCrop || isVest ? 1.14 : s.top === 'tshirt' || isTunic || isRobe ? 1.08 : 1.06;
    const neckTiltZ = -0.05;
    const neckRimY = torsoTopY + (isCrop || isVest ? 0.008 : 0.015) * scaleH;
    const env38 = surface.sampleBodyEnvelope(0.38);
    const env62 = surface.sampleBodyEnvelope(0.62);
    const env82 = surface.sampleBodyEnvelope(0.82);
    const env90 = surface.sampleBodyEnvelope(0.9);
    const env96 = surface.sampleBodyEnvelope(0.965);
    const env100 = surface.sampleBodyEnvelope(1.005);
    const neckRimRx = Math.max(env100.rx * neckOpenScale, neckBaseRx * 1.06) + neckEase;
    const neckRimRz = Math.max(env100.rz * neckOpenScale, neckBaseRz * 1.06) + neckEase;
    const neckRimInf = torsoSkinAt(0.94, true);

    topRings.push(
      {
        center: [0, env38.y, env38.centerZ],
        rx: env38.rx * (isArmor ? 1.1 : isHoodie ? 1.12 : 1.06) + ease,
        rz: env38.rz * (isArmor ? 1.12 : isHoodie ? 1.14 : 1.08) + ease,
        exponent: Math.min(exp, env38.exponent),
        twist: Math.PI,
        vCoord: isCrop ? 0.0 : 0.48,
        skipConform: true,
        profileMod: env38.profileMod,
        influences: torsoSkinAt(0.38),
      },
      {
        center: [0, env62.y, env62.centerZ],
        rx: env62.rx * (isArmor ? 1.1 : 1.07) + ease,
        rz: env62.rz * (isArmor ? 1.12 : 1.09) + ease,
        exponent: Math.min(exp, env62.exponent),
        twist: Math.PI,
        vCoord: 0.66,
        profileMod: (theta) => Math.max(env62.profileMod(theta), chestMod(theta) + surface.abdomenProfileBoost(0.62, theta)),
        influences: torsoSkinAt(0.62),
      },
      {
        center: [0, env82.y, env82.centerZ],
        rx: env82.rx * 1.07 + ease,
        rz: env82.rz * 1.09 + ease,
        exponent: Math.min(exp, env82.exponent),
        twist: Math.PI,
        vCoord: 0.78,
        profileMod: (theta) => Math.max(env82.profileMod(theta), chestMod(theta)),
        influences: torsoSkinAt(0.82),
      },
      // Clavicle & shoulder girdle (matches body_torso sec90 contour + tiltZ so clavicles never poke through!)
      {
        center: [0, env90.y, env90.centerZ],
        rx: env90.rx * (isCrop || isTank ? 0.98 : 1.07) + ease * 0.92,
        rz: env90.rz * 1.08 + ease * 0.92,
        exponent: Math.min(exp, env90.exponent),
        twist: Math.PI,
        vCoord: 0.86,
        tiltZ: 0.04,
        profileMod: env90.profileMod,
        skipConform: true,
        influences: torsoSkinAt(0.9, true),
      },
      // Contoured trapezius slope bridging smoothly from shoulders into neck base (always strictly outside body_torso!)
      {
        center: [0, env96.y, env96.centerZ],
        rx: Math.max(env96.rx * 1.08 + ease * 0.82, lerp(env90.rx * 1.05, neckRimRx, 0.36)),
        rz: Math.max(env96.rz * 1.08 + ease * 0.82, lerp(env90.rz * 1.06, neckRimRz, 0.36)),
        exponent: Math.min(0.88, env96.exponent),
        twist: Math.PI,
        vCoord: 0.92,
        tiltZ: 0.02,
        profileMod: env96.profileMod,
        skipConform: true,
        influences: torsoSkinAt(0.965, true),
      },
      // Tailored neckline rim hugging the anatomical neck column closely above torsoTopY
      {
        center: [0, neckRimY, leanZ + 0.002 * scaleH],
        rx: neckRimRx,
        rz: neckRimRz,
        exponent: 0.94,
        twist: Math.PI,
        vCoord: 0.97,
        tiltZ: neckTiltZ,
        skipConform: true,
        influences: neckRimInf,
      },
      // Folded inner neckline return sealing flush against the neck column above torsoTopY
      {
        center: [0, neckRimY - 0.002 * scaleH, leanZ + 0.001 * scaleH],
        rx: Math.min(neckRimRx - 0.004 * scaleH, neckR * 0.96),
        rz: Math.min(neckRimRz - 0.004 * scaleH, neckR * 0.96),
        exponent: 0.96,
        twist: Math.PI,
        vCoord: 1.0,
        tiltZ: neckTiltZ,
        skipConform: true,
        influences: neckRimInf,
      },
    );

    builder.beginPart(`garment_top_${s.top}`, 'Vestimenta Superior', 'torso_main', 'garment');
    builder.addLoft({
      rings: topRings,
      radialSegments: seg.torsoRadial,
      uvRect,
      capStart: false,
      capEnd: false,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: spineBone,
      conformCapsules: torsoCapsules,
      conformOffset: ease * 0.75,
      taubinIterations: 0,
    });

    // Under-shirt front placket panel for open-front jackets / trench coats / vests
    // Narrow lateral rx stays strictly inside the outer jacket while central front (+Z) shows cleanly between lapels
    if (isOpenFront) {
      const isLowTopDetail = def.visual.topologyDetail === 'low';
      const underTopY = neckRimY - 0.002 * scaleH;
      const underPlacketMod = (baseFn: (th: number) => number) => (theta: number) => {
        const frontPlacket = Math.pow(Math.max(0, Math.cos(theta)), 8);
        return baseFn(theta) * (0.94 + frontPlacket * 0.11);
      };
      const underRings: LoftRing[] = [
        {
          center: [0, pelvisY + torsoH * Math.max(0.28, beltTopFrac + 0.02), bodyCenterZAt(0.28)],
          rx: bodyTorsoRadiusAt(0.28).rx * 0.68,
          rz: bodyTorsoRadiusAt(0.28).rz * 1.05 + ease * 0.85,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.25,
          profileMod: underPlacketMod(abdomenModAt(0.28)),
          influences: torsoSkinAt(0.28),
        },
        {
          center: [0, env62.y, env62.centerZ],
          rx: env62.rx * 0.64,
          rz: env62.rz * 1.08 + ease * 0.92,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.62,
          profileMod: underPlacketMod((theta) => Math.max(env62.profileMod(theta), chestMod(theta))),
          influences: torsoSkinAt(0.62),
        },
        ...(isLowTopDetail
          ? []
          : [
              {
                center: [0, env82.y, env82.centerZ] as Vec3,
                rx: env82.rx * 0.6,
                rz: env82.rz * 1.08 + ease * 0.92,
                exponent: 0.86,
                twist: Math.PI,
                vCoord: 0.84,
                profileMod: underPlacketMod((theta) => Math.max(env82.profileMod(theta), chestMod(theta))),
                influences: torsoSkinAt(0.82),
              },
            ]),
        {
          center: [0, underTopY, leanZ + 0.002 * scaleH],
          rx: neckRimRx * 0.82,
          rz: neckRimRz * 1.02,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.92,
          tiltZ: -0.06,
          influences: neckRimInf,
        },
      ];
      builder.addLoft({
        rings: underRings,
        radialSegments: isLowTopDetail ? seg.limbRadial : Math.max(8, seg.limbRadial),
        uvRect: ATLAS_REGIONS.secondaryCloth.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });

      // Sculpted folded lapels on jacket / trench coat riding cleanly outside the chest wall into the collar
      if (isJacket || isCoat) {
        const frontSurfaceZ = (xAbs: number, rx: number, rz: number, baseZ: number, applyChestMod: boolean): number => {
          const u = clamp(xAbs / Math.max(1e-4, rx), 0, 0.92);
          const sZ = Math.pow(Math.max(0.04, 1 - Math.pow(u, 2 / exp)), exp / 2);
          const theta = Math.atan2(u, Math.max(0.05, sZ));
          const mod = applyChestMod ? chestMod(theta) : 1.0;
          return baseZ + rz * sZ * mod;
        };
        const rx56 = lerp(waistW, chestW, 0.56) * 1.07 + ease;
        const rz56 = lerp(waistD, chestD, 0.56) * 1.11 + ease;
        const x56 = chestW * 0.18;
        const z56 = frontSurfaceZ(x56, rx56, rz56, leanZ * 0.56 + 0.007 * scaleH, true) + 0.008 * scaleH;

        const rx82 = chestW * (1.06 + p.musculature * 0.06) + ease;
        const rz82 = chestD * (1.09 + p.musculature * 0.07) + ease;
        const x82 = chestW * 0.28;
        const z82 = frontSurfaceZ(x82, rx82, rz82, leanZ * 0.82 + 0.008 * scaleH, true) + 0.01 * scaleH;

        const xTop = neckRimRx * 0.78;
        const zTop =
          frontSurfaceZ(xTop, neckRimRx + 0.006 * scaleH, neckRimRz + 0.006 * scaleH, leanZ + 0.002 * scaleH, false) +
          0.009 * scaleH;

        for (const sign of [-1, 1] as const) {
          const lapelRings: LoftRing[] = [
            {
              center: [sign * x56, pelvisY + torsoH * 0.56, z56],
              rx: 0.016 * scaleH,
              rz: 0.01 * scaleH,
              vCoord: 0.0,
              skipConform: true,
              influences: torsoSkinAt(0.56),
            },
            {
              center: [sign * x82, pelvisY + torsoH * 0.82, z82],
              rx: 0.03 * scaleH,
              rz: 0.012 * scaleH,
              vCoord: 0.6,
              skipConform: true,
              influences: torsoSkinAt(0.82),
            },
            {
              center: [sign * xTop, torsoTopY + 0.006 * scaleH, zTop],
              rx: 0.022 * scaleH,
              rz: 0.011 * scaleH,
              vCoord: 1.0,
              skipConform: true,
              influences: neckRimInf,
            },
          ];
          builder.addLoft({
            rings: lapelRings,
            radialSegments: isLowTopDetail ? 4 : 6,
            uvRect: ATLAS_REGIONS.accent.uv,
            capStart: !isLowTopDetail,
            capEnd: !isLowTopDetail,
            hintNormal: [0, 0, 1],
            fallbackBoneIndex: chestBone,
          });
        }
      }
    }

    // Optional chest pocket (CharsCraft-style per-item detail toggle)
    if (s.topPocket && !isArmor && !isChain && !isCrop && !isTank) {
      const pZ = leanZ * 0.72 + 0.008 * scaleH + (lerp(waistD, chestD, 0.72) * 1.12 + ease) * (1 + 0.04 + bustLift * 0.52);
      const pInf = torsoSkinAt(0.72);
      builder.addLoft({
        rings: [
          { center: [chestW * 0.34, pelvisY + torsoH * 0.66, pZ], rx: 0.028 * scaleH, rz: 0.008 * scaleH, exponent: 0.65, vCoord: 0, influences: pInf },
          { center: [chestW * 0.34, pelvisY + torsoH * 0.77, pZ], rx: 0.028 * scaleH, rz: 0.008 * scaleH, exponent: 0.65, vCoord: 1, influences: pInf },
        ],
        radialSegments: 6,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });
    }

    // Fitted double-walled Collars / Hoodie Cowl / Sweater Rib / Armor Gorget / Ribbed Neckline Trim
    const hasRaisedCollar = isCollarShirt || isJacket || isCoat || isArmor || isHoodie || isSweater;
    const hasRibbedTrim = s.top === 'tshirt' || isTunic || isRobe || isChain || isDress;
    if (hasRaisedCollar || hasRibbedTrim) {
      const collarH = isCoat
        ? 0.046 * scaleH
        : isHoodie
          ? 0.042 * scaleH
          : isSweater
            ? 0.036 * scaleH
            : isJacket
              ? 0.032 * scaleH
              : isCollarShirt
                ? 0.028 * scaleH
                : isArmor
                  ? 0.026 * scaleH
                  : 0.014 * scaleH;
      const collarTiltZ = isCoat
        ? -0.32
        : isCollarShirt
          ? -0.28
          : isJacket || isHoodie || isSweater
            ? -0.22
            : isArmor
              ? -0.14
              : -0.17;
      const collarTopRx = isHoodie
        ? neckR * 1.3 + neckEase
        : isCoat
          ? neckR * 1.24 + neckEase
          : isArmor
            ? neckR * 1.2 + neckEase
            : hasRaisedCollar
              ? neckR * 1.16 + neckEase
              : neckRimRx + 0.003 * scaleH;
      const collarTopRz = isHoodie
        ? neckR * 1.36 + neckEase
        : isCoat
          ? neckR * 1.24 + neckEase
          : isArmor
            ? neckR * 1.19 + neckEase
            : hasRaisedCollar
              ? neckR * 1.15 + neckEase
              : neckRimRz + 0.003 * scaleH;
      const collarUpperInf: SkinInfluence[] = [
        { boneIndex: chestBone, weight: 0.4 },
        { boneIndex: neckBone, weight: 0.6 },
      ];
      const hoodMod = isHoodie
        ? (theta: number) => 1 + Math.max(0, -Math.cos(theta)) * 0.36
        : undefined;

      const collarBaseY = neckRimY - 0.007 * scaleH;
      const collarRings: LoftRing[] = [
        {
          center: [0, collarBaseY, leanZ + 0.002 * scaleH],
          rx: neckRimRx + 0.006 * scaleH,
          rz: neckRimRz + 0.006 * scaleH,
          exponent: 0.93,
          twist: Math.PI,
          vCoord: 0.0,
          tiltZ: collarTiltZ * 0.7,
          influences: [
            { boneIndex: chestBone, weight: 0.72 },
            { boneIndex: neckBone, weight: 0.28 },
          ],
        },
        {
          center: [0, neckRimY + collarH, leanZ - (isHoodie ? 0.012 * scaleH : 0.001 * scaleH)],
          rx: collarTopRx,
          rz: collarTopRz,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.58,
          tiltZ: collarTiltZ,
          profileMod: hoodMod,
          influences: collarUpperInf,
        },
      ];
      if (hasRaisedCollar || def.visual.topologyDetail !== 'low') {
        collarRings.push({
          center: [0, neckRimY + collarH + 0.001 * scaleH, leanZ - (isHoodie ? 0.008 * scaleH : 0.0)],
          rx: Math.max(neckR * 1.01, collarTopRx - 0.007 * scaleH),
          rz: Math.max(neckR * 1.01, collarTopRz - 0.007 * scaleH),
          exponent: 0.95,
          twist: Math.PI,
          vCoord: 0.78,
          tiltZ: collarTiltZ,
          profileMod: isHoodie ? (theta) => 1 + Math.max(0, -Math.cos(theta)) * 0.2 : undefined,
          influences: collarUpperInf,
        });
      }
      collarRings.push({
        center: [0, collarBaseY + 0.002 * scaleH, leanZ + 0.001 * scaleH],
        rx: neckR * 0.9,
        rz: neckR * 0.9,
        exponent: 0.96,
        twist: Math.PI,
        vCoord: 1.0,
        tiltZ: collarTiltZ * 0.65,
        influences: neckRimInf,
      });
      builder.addLoft({
        rings: collarRings,
        radialSegments: def.visual.topologyDetail === 'low' ? seg.limbRadial : Math.max(8, seg.limbRadial),
        uvRect: isChain ? ATLAS_REGIONS.accent.uv : uvRect,
        capStart: false,
        capEnd: false,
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
        const armR = clamp(0.044 * scaleH * thick * surface.armAdiposeMult, 0.024, 0.125);
        const sEase = ease * 0.85;

        // Yoke anchor tucked cleanly inside the torso shoulder so zero gap or yellow v=0 cap ever pokes out!
        const yokeCenter: Vec3 = [
          upperBone.head[0] - sign * armR * 0.46,
          upperBone.head[1] - armR * 0.04,
          upperBone.head[2],
        ];
        const deltoidCenter = lerp3(upperBone.head, upperBone.tail, 0.14);
        const deltoidMod = (theta: number) =>
          1 + Math.max(0, Math.sin(theta) * sign) * (0.08 + p.musculature * 0.1);
        const bicepElbowMod = (theta: number) => {
          const front = Math.max(0, Math.cos(theta));
          const back = Math.max(0, -Math.cos(theta));
          return 1 + front * p.musculature * 0.12 + back * p.musculature * 0.08;
        };

        const sleeveRings: LoftRing[] = [
          {
            center: yokeCenter,
            rx: armR * 1.04 + sEase,
            rz: armR * 1.06 + sEase,
            exponent: 0.9,
            vCoord: 0.14,
            influences: [
              { boneIndex: chestBone, weight: 0.65 },
              { boneIndex: upperBone.index, weight: 0.35 },
            ],
          },
          {
            center: deltoidCenter,
            rx: armR * (1.24 + p.musculature * 0.26) + sEase,
            rz: armR * (1.2 + p.musculature * 0.22) + sEase,
            exponent: 0.92,
            vCoord: 0.28,
            profileMod: deltoidMod,
            influences: [{ boneIndex: upperBone.index, weight: 1 }],
          },
        ];

        if (effSleeve === 'short') {
          sleeveRings.push({
            center: lerp3(upperBone.head, upperBone.tail, 0.76),
            rx: armR * (1.08 + p.musculature * 0.22) + sEase,
            rz: armR * (1.1 + p.musculature * 0.22) + sEase,
            exponent: 0.92,
            vCoord: 1.0,
            profileMod: bicepElbowMod,
            influences: [{ boneIndex: upperBone.index, weight: 1 }],
          });
        } else if (effSleeve === 'three_quarter') {
          sleeveRings.push(
            {
              center: upperBone.tail,
              rx: armR * (1.02 + p.musculature * 0.22) + sEase,
              rz: armR * (1.04 + p.musculature * 0.22) + sEase,
              exponent: 0.92,
              vCoord: 0.62,
              profileMod: bicepElbowMod,
              influences: [
                { boneIndex: upperBone.index, weight: 0.5 },
                { boneIndex: foreBone.index, weight: 0.5 },
              ],
            },
            {
              center: lerp3(foreBone.head, foreBone.tail, 0.48),
              rx: armR * (0.94 + p.musculature * 0.18) + sEase,
              rz: armR * (0.92 + p.musculature * 0.16) + sEase,
              exponent: 0.92,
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
              rx: armR * (1.04 + p.musculature * 0.22) + sEase,
              rz: armR * (1.06 + p.musculature * 0.22) + sEase,
              exponent: 0.92,
              vCoord: 0.54,
              profileMod: bicepElbowMod,
              influences: [
                { boneIndex: upperBone.index, weight: 0.5 },
                { boneIndex: foreBone.index, weight: 0.5 },
              ],
            },
            {
              center: lerp3(foreBone.head, foreBone.tail, 0.55),
              rx: armR * (isFlared ? 1.2 + p.musculature * 0.14 : 0.94 + p.musculature * 0.18) + sEase,
              rz: armR * (isFlared ? 1.16 + p.musculature * 0.14 : 0.92 + p.musculature * 0.16) + sEase,
              exponent: 0.92,
              vCoord: 0.78,
              influences: [{ boneIndex: foreBone.index, weight: 1 }],
            },
            {
              center: lerp3(foreBone.head, foreBone.tail, 0.92),
              rx: armR * (isFlared ? 1.46 : 0.86 + p.musculature * 0.1) + sEase,
              rz: armR * (isFlared ? 1.42 : 0.84 + p.musculature * 0.1) + sEase,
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
  const isLeggedBottom =
    s.bottom === 'pants' ||
    s.bottom === 'cargo_pants' ||
    s.bottom === 'baggy_pants' ||
    s.bottom === 'shorts' ||
    s.bottom === 'armor_greaves';

  if (s.bottom !== 'none' && (isBiped || !isLeggedBottom)) {
    builder.beginPart(`garment_bottom_${s.bottom}`, 'Vestimenta Inferior', 'torso_main', 'garment');
    const isGreaves = s.bottom === 'armor_greaves';
    // Dedicated per-slot bottom UV tile so inline bottom color & pattern update all bottoms
    const uvBottom = ATLAS_REGIONS.secondaryCloth.uv;
    const ease = bottomEase;

    const isLegged = isLeggedBottom;

    if (isLegged) {
      // Continuous pelvis & waistband bridge aligned with beltY & unified torsoSkinAt so
      // pants/shorts/greaves deform in lockstep with top garments and belts without shear.
      const bBeltBot = bodyTorsoRadiusAt(beltBotFrac);
      const bBeltMid = bodyTorsoRadiusAt(beltFrac);
      const pelvisBridge: LoftRing[] = [
        {
          center: [0, pelvisY - 0.056 * scaleH, -0.004 * scaleH],
          rx: hipW * 0.95 + ease,
          rz: hipD * 0.96 + ease,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.18,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
        },
        {
          center: [0, pelvisY + torsoH * 0.04, bodyCenterZAt(0.04)],
          rx: hipW * 1.06 + ease,
          rz: hipD * 1.1 + ease,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.24,
          profileMod: abdomenModAt(0.04),
          influences: torsoSkinAt(0.04),
        },
        {
          center: [0, pelvisY + torsoH * beltBotFrac, bodyCenterZAt(beltBotFrac)],
          rx: bBeltBot.rx * 1.03 + ease * 0.85,
          rz: bBeltBot.rz * 1.04 + ease * 0.85,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.3,
          profileMod: abdomenModAt(beltBotFrac),
          influences: torsoSkinAt(beltBotFrac),
        },
        {
          center: [0, beltY, bodyCenterZAt(beltFrac)],
          rx: bBeltMid.rx * 1.03 + ease * 0.85,
          rz: bBeltMid.rz * 1.04 + ease * 0.85,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.36,
          profileMod: abdomenModAt(beltFrac),
          influences: torsoSkinAt(beltFrac),
        },
      ];
      builder.addLoft({
        rings: pelvisBridge,
        radialSegments: seg.torsoRadial,
        uvRect: uvBottom,
        capStart: true,
        capEnd: s.top === 'none' || isCropTop,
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
        const legR = clamp(0.068 * scaleH * thick * surface.legAdiposeMult, 0.036, 0.165);
        const legCaps = morph.capsules.filter((c) => c.nodeId === legNode.id);

        const rings: LoftRing[] = [
          {
            center: [thighBone.head[0], thighBone.head[1] + 0.016 * scaleH, thighBone.head[2]],
            rx: legR * 1.08 * widthMult + ease,
            rz: legR * 1.1 * widthMult + ease,
            exponent: isGreaves ? 0.76 : 0.9,
            vCoord: 0.2,
            influences: [
              { boneIndex: pelvisBone, weight: 0.45 },
              { boneIndex: thighBone.index, weight: 0.55 },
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
      const rawDrop = morph.capabilities.legLength * (isLong ? 0.78 : isKilt ? 0.46 : isLoin ? 0.4 : 0.36);
      // On non-biped plans, keep skirts/kilts/loincloths as a clean waist drape clearing the lower body
      const drop = isBiped ? rawDrop : Math.min(rawDrop, torsoH * 0.32);
      const flare = isBiped
        ? isLong
          ? 1.66
          : isKilt
            ? 1.46
            : isLoin
              ? 1.44
              : 1.54
        : isLoin
          ? 1.24
          : 1.42;
      const pleatFn = isKilt
        ? (theta: number) => 1 + 0.075 * Math.cos(theta * 12)
        : isLoin
          ? (theta: number) => 1.03 + 0.12 * Math.abs(Math.cos(theta)) + 0.03 * Math.cos(theta * 6)
          : (theta: number) => 1 + 0.03 * Math.cos(theta * 8);

      const skirtEase = ease + (isLoin ? 0.018 : 0.014) * scaleH;
      const bBeltMid = bodyTorsoRadiusAt(beltFrac);
      const bBeltBot = bodyTorsoRadiusAt(beltBotFrac);
      const bHip03 = bodyTorsoRadiusAt(0.03);
      // Generous hip & upper-thigh envelope so high-hip or striding legs NEVER poke through skirts, while the waistband hugs the actual waist!
      const hipRingRx = Math.max(
        bHip03.rx * (isLoin ? 1.18 : 1.15) + skirtEase,
        sharedLegHipOuterX + 0.018 * scaleH,
      );
      const hipRingRz = Math.max(
        bHip03.rz * (isLoin ? 1.2 : 1.16) + skirtEase,
        sharedLegHipOuterZ + 0.024 * scaleH,
      );
      const midSkirtRx = Math.max(
        hipRingRx * 1.04,
        hipW * lerp(1.18, flare, 0.48) + skirtEase,
        sharedLegHipOuterX + 0.026 * scaleH,
      );
      const midSkirtRz = Math.max(
        hipRingRz * 1.06,
        hipD * lerp(1.2, flare, 0.48) + skirtEase,
        sharedLegHipOuterZ + 0.034 * scaleH,
      );
      const lowerSkirtRx = Math.max(
        midSkirtRx * 1.05,
        hipW * lerp(1.18, flare, 0.82) + skirtEase,
        sharedLegHipOuterX + 0.032 * scaleH,
      );
      const lowerSkirtRz = Math.max(
        midSkirtRz * 1.06,
        hipD * lerp(1.2, flare, 0.82) + skirtEase,
        sharedLegHipOuterZ + 0.042 * scaleH,
      );
      const hemSkirtRx = Math.max(lowerSkirtRx * 1.04, hipW * flare + skirtEase);
      const hemSkirtRz = Math.max(lowerSkirtRz * 1.05, hipD * flare + skirtEase);
      const skirtRings: LoftRing[] = [
        {
          center: [0, beltY, bodyCenterZAt(beltFrac)],
          rx: bBeltMid.rx * 1.035 + ease * 0.8,
          rz: bBeltMid.rz * 1.045 + ease * 0.8,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: abdomenModAt(beltFrac),
          influences: torsoSkinAt(beltFrac),
        },
        {
          center: [0, pelvisY + torsoH * beltBotFrac, bodyCenterZAt(beltBotFrac)],
          rx: bBeltBot.rx * 1.04 + ease * 0.85,
          rz: bBeltBot.rz * 1.05 + ease * 0.85,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.1,
          profileMod: abdomenModAt(beltBotFrac),
          influences: torsoSkinAt(beltBotFrac),
        },
        {
          center: [0, pelvisY + torsoH * 0.03, bodyCenterZAt(0.03)],
          rx: hipRingRx,
          rz: hipRingRz,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.22,
          profileMod: abdomenModAt(0.03),
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
          vertexInfluences: makeSkirtDrapeWeights(0.28, true),
        },
        {
          center: [0, pelvisY - drop * 0.34, 0.004 * scaleH],
          rx: midSkirtRx,
          rz: midSkirtRz,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.48,
          profileMod: pleatFn,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
          vertexInfluences: makeSkirtDrapeWeights(0.76, true),
        },
        {
          center: [0, pelvisY - drop * 0.72, 0.006 * scaleH],
          rx: lowerSkirtRx,
          rz: lowerSkirtRz,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.78,
          profileMod: pleatFn,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
          vertexInfluences: makeSkirtDrapeWeights(0.94, true),
        },
        {
          center: [0, pelvisY - drop, 0.006 * scaleH],
          rx: hemSkirtRx,
          rz: hemSkirtRz,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 1.0,
          profileMod: pleatFn,
          influences: [{ boneIndex: pelvisBone, weight: 1 }],
          vertexInfluences: makeSkirtDrapeWeights(1.0, true),
        },
      ];
      builder.addLoft({
        rings: skirtRings,
        radialSegments: Math.max(10, seg.garmentRadial),
        uvRect: uvBottom,
        capStart: s.top === 'none' || isCropTop,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 3. FOOTWEAR CUFFS / GREAVES / SNEAKER COLLARS (8 styles — biped only)
  // =========================================================================
  const effectiveFootType = resolveEffectiveFootType(def);
  if (
    isBiped &&
    s.footwear !== 'none' &&
    s.footwear !== 'hooves' &&
    isFootwearAllowedForFootType(effectiveFootType, s.footwear)
  ) {
    builder.beginPart(`garment_footwear_${s.footwear}`, 'Calçado', 'torso_main', 'garment');
    const isArmored = s.footwear === 'armored_boots';
    const isTall = s.footwear === 'tall_boots' || isArmored;
    const isSneaker = s.footwear === 'sneakers';
    const isBoot = s.footwear === 'boots' || isTall;
    const isSandal = s.footwear === 'sandals';
    const isAnimalFoot = effectiveFootType !== 'human';
    const uvFoot = ATLAS_REGIONS.footwear.uv;

    for (const legNode of legNodes) {
      const shinBone = skel.bones[boneIdx(skel, `${legNode.id}/shin`)];
      const footBone = skel.bones[boneIdx(skel, `${legNode.id}/foot`)];
      if (!shinBone || !footBone) continue;

      const thick = (legNode.parameters.thicknessScale ?? 1.0) * p.legThickness;
      const legR = clamp(0.068 * scaleH * thick * surface.legAdiposeMult, 0.036, 0.165);

      if (isBoot) {
        // On non-human hooves/talons, armored_boots renders sculpted knee-to-ankle shin greaves
        // leaving the sculpted hooves/claws cleanly exposed underneath!
        const startT = isArmored && isAnimalFoot ? 0.06 : isTall ? 0.18 : 0.48;
        const endT = isArmored && isAnimalFoot ? 0.94 : 1.0;
        const cuffTop = lerp3(shinBone.head, shinBone.tail, startT);
        const cuffUpper = lerp3(shinBone.head, shinBone.tail, lerp(startT, endT, 0.34));
        const cuffMid = lerp3(shinBone.head, shinBone.tail, lerp(startT, endT, 0.68));
        const cuffBot = lerp3(shinBone.head, shinBone.tail, endT);
        const cuffRings: LoftRing[] = [
          {
            center: cuffTop,
            rx: legR * (isArmored && isAnimalFoot ? 1.04 : isTall ? 0.96 : 0.88),
            rz: legR * (isArmored && isAnimalFoot ? 1.12 : isTall ? 1.0 : 0.9),
            exponent: isArmored ? 0.72 : 0.88,
            vCoord: 0.0,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          ...(isArmored && isAnimalFoot
            ? [
                {
                  center: cuffUpper,
                  rx: legR * 0.98,
                  rz: legR * 1.04,
                  exponent: 0.74,
                  vCoord: 0.34,
                  influences: [{ boneIndex: shinBone.index, weight: 1 }],
                },
              ]
            : []),
          {
            center: cuffMid,
            rx: legR * (isArmored && isAnimalFoot ? 0.86 : 0.82),
            rz: legR * (isArmored && isAnimalFoot ? 0.9 : 0.86),
            exponent: isArmored ? 0.74 : 0.88,
            vCoord: 0.68,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          {
            center: cuffBot,
            rx: legR * (isArmored && isAnimalFoot ? 0.76 : 0.72),
            rz: legR * (isArmored && isAnimalFoot ? 0.8 : 0.76),
            exponent: isArmored ? 0.78 : 0.88,
            vCoord: 1.0,
            influences: isArmored && isAnimalFoot
              ? [{ boneIndex: shinBone.index, weight: 0.78 }, { boneIndex: footBone.index, weight: 0.22 }]
              : [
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

        // Folded top cuff rim (knee-guard crest on armored greaves)
        const rimRings: LoftRing[] = [
          {
            center: lerp3(shinBone.head, shinBone.tail, startT + 0.06),
            rx: legR * (isArmored && isAnimalFoot ? 1.09 : isTall ? 1.04 : 0.96),
            rz: legR * (isArmored && isAnimalFoot ? 1.18 : isTall ? 1.06 : 0.98),
            exponent: isArmored ? 0.7 : 0.88,
            vCoord: 0.0,
            influences: [{ boneIndex: shinBone.index, weight: 1 }],
          },
          {
            center: lerp3(shinBone.head, shinBone.tail, Math.max(0.0, startT - 0.03)),
            rx: legR * (isArmored && isAnimalFoot ? 1.05 : isTall ? 1.02 : 0.94),
            rz: legR * (isArmored && isAnimalFoot ? 1.15 : isTall ? 1.04 : 0.96),
            exponent: isArmored ? 0.7 : 0.88,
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

        // Lower ankle trim band on armored shin greaves above animal hooves/talons
        if (isArmored && isAnimalFoot) {
          const ankleRimRings: LoftRing[] = [
            {
              center: lerp3(shinBone.head, shinBone.tail, endT - 0.06),
              rx: legR * 0.8,
              rz: legR * 0.84,
              exponent: 0.78,
              vCoord: 0.0,
              influences: [{ boneIndex: shinBone.index, weight: 0.8 }, { boneIndex: footBone.index, weight: 0.2 }],
            },
            {
              center: lerp3(shinBone.head, shinBone.tail, endT + 0.01),
              rx: legR * 0.82,
              rz: legR * 0.86,
              exponent: 0.78,
              vCoord: 1.0,
              influences: [{ boneIndex: shinBone.index, weight: 0.7 }, { boneIndex: footBone.index, weight: 0.3 }],
            },
          ];
          builder.addLoft({
            rings: ankleRimRings,
            radialSegments: seg.limbRadial,
            uvRect: ATLAS_REGIONS.accent.uv,
            capStart: false,
            capEnd: false,
            hintNormal: [0, 0, 1],
            fallbackBoneIndex: shinBone.index,
          });
        }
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
            uvRect: uvFoot,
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
    const uvGlove = ATLAS_REGIONS.gloves.uv;

    for (const armNode of armNodes) {
      const foreBone = skel.bones[boneIdx(skel, `${armNode.id}/forearm`)];
      const handBone = skel.bones[boneIdx(skel, `${armNode.id}/hand`)];
      if (!foreBone || !handBone) continue;

      const thick = (armNode.parameters.thicknessScale ?? 1.0) * p.armThickness;
      const armR = clamp(0.044 * scaleH * thick * surface.armAdiposeMult, 0.024, 0.125);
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
  // 5. BELT / UTILITY BELT / SASH / ARMOR TASSETS (envelope-cleared & skin-locked)
  // =========================================================================
  if (s.belt !== 'none') {
    builder.beginPart(`accessory_belt_${s.belt}`, 'Cinto / Faixa', 'torso_main', 'accessory');
    const isSash = s.belt === 'sash';
    const isTassets = s.belt === 'armor_tassets';
    const isUtility = s.belt === 'utility_belt';
    const uvBelt = ATLAS_REGIONS.belt.uv;

    // Exact outer garment envelope at any yFrac inside the belt band so the belt hugs the waist snugly without clipping clothing
    const outerEnvelopeAt = (yFrac: number): { rx: number; rz: number; z: number } => {
      const b = bodyTorsoRadiusAt(yFrac);
      let rx = b.rx + 0.004 * scaleH;
      let rz = b.rz + 0.004 * scaleH;
      if (s.bottom !== 'none') {
        if (hasSkirtBottom || s.bottom === 'loincloth') {
          const skRx = b.rx * 1.055 + bottomEase * 0.9;
          const skRz = b.rz * 1.065 + bottomEase * 0.9;
          rx = Math.max(rx, skRx);
          rz = Math.max(rz, skRz);
        } else {
          rx = Math.max(rx, b.rx * 1.03 + bottomEase * 0.85);
          rz = Math.max(rz, b.rz * 1.04 + bottomEase * 0.85);
        }
      }
      if (s.top !== 'none' && !isCropTop) {
        const tEnv = topWaistRadiusAt(yFrac);
        rx = Math.max(rx, tEnv.rx);
        rz = Math.max(rz, tEnv.rz);
      }
      return { rx, rz, z: bodyCenterZAt(yFrac) };
    };

    const envBot = outerEnvelopeAt(beltBotFrac);
    const envMid = outerEnvelopeAt(beltFrac);
    const envTop = outerEnvelopeAt(beltTopFrac);
    const midEnvRx = envMid.rx;
    const midEnvRz = Math.max(envMid.rz, envBot.rz);

    const beltBotInf = torsoSkinAt(beltBotFrac);
    const beltMidInf = torsoSkinAt(beltFrac);
    const beltTopInf = torsoSkinAt(beltTopFrac);

    // Match or undercut garment superellipse exponent so boxy armor corners never poke through!
    const beltExp = Math.min(0.84, topExp);
    const innerPad = 0.002 * scaleH;
    const outerPad = (isTassets ? 0.013 : 0.011) * scaleH;

    // Beveled strap on medium/high, inward-tucked 3-ring strap on low (PS1 triangle budget, zero gap!)
    const beltRings: LoftRing[] =
      def.visual.topologyDetail === 'low'
        ? [
            {
              center: [0, beltY - beltH, envBot.z],
              rx: envBot.rx + innerPad,
              rz: envBot.rz + innerPad,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 0.0,
              profileMod: abdomenModAt(beltBotFrac),
              influences: beltBotInf,
            },
            {
              center: [0, beltY, envMid.z],
              rx: midEnvRx + outerPad + 0.002 * scaleH,
              rz: midEnvRz + outerPad + 0.002 * scaleH,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 0.5,
              profileMod: abdomenModAt(beltFrac),
              influences: beltMidInf,
            },
            {
              center: [0, beltY + beltH, envTop.z],
              rx: envTop.rx + innerPad,
              rz: envTop.rz + innerPad,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 1.0,
              profileMod: abdomenModAt(beltTopFrac),
              influences: beltTopInf,
            },
          ]
        : [
            {
              center: [0, beltY - beltH, envBot.z],
              rx: envBot.rx + innerPad,
              rz: envBot.rz + innerPad,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 0.0,
              profileMod: abdomenModAt(beltBotFrac),
              influences: beltBotInf,
            },
            {
              center: [0, beltY - beltH * 0.78, envBot.z],
              rx: envBot.rx + outerPad,
              rz: envBot.rz + outerPad,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 0.2,
              profileMod: abdomenModAt(beltBotFrac),
              influences: beltBotInf,
            },
            {
              center: [0, beltY, envMid.z],
              rx: midEnvRx + outerPad + 0.002 * scaleH,
              rz: midEnvRz + outerPad + 0.002 * scaleH,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 0.5,
              profileMod: abdomenModAt(beltFrac),
              influences: beltMidInf,
            },
            {
              center: [0, beltY + beltH * 0.78, envTop.z],
              rx: envTop.rx + outerPad,
              rz: envTop.rz + outerPad,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 0.8,
              profileMod: abdomenModAt(beltTopFrac),
              influences: beltTopInf,
            },
            {
              center: [0, beltY + beltH, envTop.z],
              rx: envTop.rx + innerPad,
              rz: envTop.rz + innerPad,
              exponent: beltExp,
              twist: Math.PI,
              vCoord: 1.0,
              profileMod: abdomenModAt(beltTopFrac),
              influences: beltTopInf,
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

    const beltFrontZBot =
      envBot.z + (envBot.rz + outerPad) * (1 + surface.abdomenProfileBoost(beltBotFrac, 0));
    const beltFrontZMid =
      envMid.z + (envMid.rz + outerPad + 0.003 * scaleH) * (1 + surface.abdomenProfileBoost(beltFrac, 0));
    const beltFrontZTop =
      envTop.z + (envTop.rz + outerPad) * (1 + surface.abdomenProfileBoost(beltTopFrac, 0));
    const beltFrontZ = Math.max(beltFrontZBot, beltFrontZMid, beltFrontZTop);
    const beltSideX = Math.max(envBot.rx, envMid.rx) + outerPad;

    // Sculpted buckle (skin-locked to beltBotInf / beltTopInf and contoured to belly slope so it never sinks in!)
    if (!isSash) {
      const bZBot = Math.max(beltFrontZBot, beltFrontZMid) + 0.009 * scaleH;
      const bZTop = Math.max(beltFrontZTop, beltFrontZMid) + 0.009 * scaleH;
      const bRings: LoftRing[] = [
        {
          center: [0, beltY - beltH * 1.02, bZBot],
          rx: 0.032 * scaleH,
          rz: 0.011 * scaleH,
          exponent: 0.65,
          vCoord: 0.0,
          influences: beltBotInf,
        },
        {
          center: [0, beltY + beltH * 1.02, bZTop],
          rx: 0.032 * scaleH,
          rz: 0.011 * scaleH,
          exponent: 0.65,
          vCoord: 1.0,
          influences: beltTopInf,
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
      // Hanging sash tail on left hip flush outside the belt strap and gently following left thigh stride
      const leftThighIdx = boneIdx(skel, 'leg_l/thigh', pelvisBone);
      const hipOuterX = Math.max(beltSideX, hipW * (hasSkirtBottom || isRobeTop ? 1.24 : 1.15) + Math.max(topEase, bottomEase)) + 0.018 * scaleH;
      const sashTail: LoftRing[] = [
        {
          center: [beltSideX + 0.014 * scaleH, beltY - beltH * 0.25, envBot.z + envBot.rz * 0.28],
          rx: 0.012 * scaleH,
          rz: 0.022 * scaleH,
          vCoord: 0.0,
          influences: beltBotInf,
        },
        {
          center: [hipOuterX + 0.018 * scaleH, pelvisY - morph.capabilities.legLength * 0.24, envBot.z + envBot.rz * 0.24],
          rx: 0.011 * scaleH,
          rz: 0.034 * scaleH,
          vCoord: 1.0,
          influences: [
            { boneIndex: pelvisBone, weight: 0.76 },
            { boneIndex: leftThighIdx, weight: 0.24 },
          ],
        },
      ];
      builder.addLoft({
        rings: sashTail,
        radialSegments: 6,
        uvRect: uvBelt,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: pelvisBone,
      });
    }

    // Utility pouches seated squarely ON the belt strap (never dangling into the flared tunic/hip skirt)
    if (isUtility) {
      const pouchOuterX = Math.max(envBot.rx, envMid.rx) + outerPad + 0.014 * scaleH;
      for (const sign of [-1, 1] as const) {
        const pz = envMid.z + envMid.rz * 0.18;
        const pouchRings: LoftRing[] = [
          {
            center: [sign * (pouchOuterX + 0.004 * scaleH), beltY - beltH * 0.85, pz],
            rx: 0.013 * scaleH,
            rz: 0.025 * scaleH,
            exponent: 0.68,
            vCoord: 0.0,
            influences: beltBotInf,
          },
          {
            center: [sign * pouchOuterX, beltY + beltH * 0.78, pz],
            rx: 0.012 * scaleH,
            rz: 0.024 * scaleH,
            exponent: 0.68,
            vCoord: 1.0,
            influences: beltTopInf,
          },
        ];
        builder.addLoft({
          rings: pouchRings,
          radialSegments: 6,
          uvRect: uvBelt,
          capStart: true,
          capEnd: true,
          hintNormal: [sign, 0, 0],
          fallbackBoneIndex: pelvisBone,
        });
      }
    }

    // Armored hip tassets plates (clear hips/skirts and gently pivot with thighs during run/walk/jump)
    if (isTassets) {
      const hipEnvelopeX =
        Math.max(
          beltSideX,
          hipW * (hasSkirtBottom || isRobeTop ? 1.24 : 1.14) + Math.max(topEase, bottomEase),
        ) + 0.012 * scaleH;
      for (const side of ['left', 'right'] as const) {
        const sign = side === 'left' ? 1 : -1;
        const tag = side === 'left' ? 'l' : 'r';
        const thighIdx = boneIdx(skel, `leg_${tag}/thigh`, pelvisBone);
        const tassetRings: LoftRing[] = [
          {
            center: [sign * (beltSideX + 0.008 * scaleH), beltY - beltH * 0.7, envBot.z + 0.006 * scaleH],
            rx: 0.018 * scaleH,
            rz: Math.max(envBot.rz * 0.78, hipD * 0.72),
            exponent: 0.68,
            vCoord: 0.0,
            influences: beltBotInf,
          },
          {
            center: [sign * (hipEnvelopeX + 0.028 * scaleH), pelvisY - morph.capabilities.legLength * 0.21, envBot.z + 0.008 * scaleH],
            rx: 0.016 * scaleH,
            rz: hipD * 0.72,
            exponent: 0.68,
            vCoord: 1.0,
            influences: [
              { boneIndex: pelvisBone, weight: 0.68 },
              { boneIndex: thighIdx, weight: 0.32 },
            ],
          },
        ];
        builder.addLoft({
          rings: tassetRings,
          radialSegments: 6,
          uvRect: uvBelt,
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
  // 6. NECKWEAR (scarf, necklace, choker, collar_fur — fitted to anatomical neckR)
  // =========================================================================
  if (s.neckwear !== 'none') {
    builder.beginPart(`accessory_neck_${s.neckwear}`, 'Pescoço', 'torso_main', 'accessory');
    const nInf: SkinInfluence[] = [
      { boneIndex: chestBone, weight: 0.55 },
      { boneIndex: neckBone, weight: 0.45 },
    ];
    const collarPad = s.top !== 'none' ? topEase * 0.55 + 0.012 * scaleH : 0.006 * scaleH;

    if (s.neckwear === 'scarf' || s.neckwear === 'collar_fur') {
      const isFur = s.neckwear === 'collar_fur';
      const scRx = neckBaseRx * (isFur ? 1.56 : 1.32) + collarPad;
      const scRz = neckBaseRz * (isFur ? 1.48 : 1.28) + collarPad;
      const scRings: LoftRing[] = [
        {
          center: [0, torsoTopY - 0.012 * scaleH, leanZ + 0.002 * scaleH],
          rx: scRx,
          rz: scRz,
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 0.0,
          tiltZ: -0.14,
          profileMod: isFur ? (theta) => 1 + 0.09 * Math.cos(theta * 9) : undefined,
          influences: [{ boneIndex: chestBone, weight: 1 }],
        },
        {
          center: [0, torsoTopY + 0.036 * scaleH, leanZ + 0.003 * scaleH],
          rx: scRx * 1.04,
          rz: scRz * 1.04,
          exponent: 0.88,
          twist: Math.PI,
          vCoord: 0.5,
          tiltZ: -0.12,
          profileMod: isFur ? (theta) => 1 + 0.1 * Math.sin(theta * 11) : undefined,
          influences: nInf,
        },
        {
          center: [0, torsoTopY + 0.056 * scaleH, leanZ + 0.002 * scaleH],
          rx: neckBaseRx * 1.12 + collarPad * 0.5,
          rz: neckBaseRz * 1.12 + collarPad * 0.5,
          exponent: 0.9,
          twist: Math.PI,
          vCoord: 0.82,
          tiltZ: -0.12,
          influences: nInf,
        },
        {
          center: [0, torsoTopY + 0.038 * scaleH, leanZ + 0.001 * scaleH],
          rx: neckR * 0.96,
          rz: neckR * 0.96,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 1.0,
          influences: nInf,
        },
      ];
      builder.addLoft({
        rings: scRings,
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.neckwear.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: chestBone,
      });

      // Trailing scarf tail clearing chest + top garment
      if (!isFur) {
        const tailRings: LoftRing[] = [
          {
            center: [neckR * 0.65, torsoTopY + 0.004 * scaleH, leanZ + neckBaseRz + collarPad + 0.012 * scaleH],
            rx: 0.032 * scaleH,
            rz: 0.012 * scaleH,
            vCoord: 0.0,
            influences: [{ boneIndex: chestBone, weight: 1 }],
          },
          {
            center: [neckR * 0.85, pelvisY + torsoH * 0.56, leanZ * 0.56 + chestD * 1.2 + topEase + 0.016 * scaleH],
            rx: 0.04 * scaleH,
            rz: 0.011 * scaleH,
            vCoord: 1.0,
            influences: torsoSkinAt(0.56),
          },
        ];
        builder.addLoft({
          rings: tailRings,
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.neckwear.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: chestBone,
        });
      }
    } else if (s.neckwear === 'choker' || s.neckwear === 'necklace') {
      const isChoker = s.neckwear === 'choker';
      const baseY = torsoTopY + (isChoker ? 0.042 : 0.014) * scaleH;
      const bandRings: LoftRing[] = [
        {
          center: [0, baseY - 0.01 * scaleH, leanZ + 0.002 * scaleH],
          rx: isChoker ? neckR * 1.12 : neckBaseRx * 1.1 + collarPad * 0.7,
          rz: isChoker ? neckR * 1.12 : neckBaseRz * 1.1 + collarPad * 0.7,
          twist: Math.PI,
          vCoord: 0.0,
          tiltZ: isChoker ? 0 : -0.18,
          influences: nInf,
        },
        {
          center: [0, baseY + 0.01 * scaleH, leanZ + 0.002 * scaleH],
          rx: isChoker ? neckR * 1.12 : neckBaseRx * 1.04 + collarPad * 0.5,
          rz: isChoker ? neckR * 1.12 : neckBaseRz * 1.04 + collarPad * 0.5,
          twist: Math.PI,
          vCoord: 1.0,
          tiltZ: isChoker ? 0 : -0.16,
          influences: nInf,
        },
      ];
      builder.addLoft({
        rings: bandRings,
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.neckwear.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: neckBone,
      });

      // Pendant gem / medallion anchored directly to the front edge of the neck band & upper sternum (zero floating!)
      const bandFrontRz = isChoker ? neckR * 1.12 : neckBaseRz * 1.1 + collarPad * 0.7;
      const bandTiltZ = isChoker ? 0 : -0.18;
      const pendY = isChoker
        ? baseY
        : baseY - 0.01 * scaleH + bandTiltZ * bandFrontRz - 0.008 * scaleH;
      const pendZ = leanZ + 0.002 * scaleH + bandFrontRz + 0.004 * scaleH;
      const pendRings: LoftRing[] = [
        { center: [0, pendY - 0.016 * scaleH, pendZ], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 0.0, influences: nInf },
        { center: [0, pendY, pendZ + 0.005 * scaleH], rx: 0.016 * scaleH, rz: 0.01 * scaleH, vCoord: 0.5, influences: nInf },
        { center: [0, pendY + 0.015 * scaleH, pendZ], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 1.0, influences: nInf },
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
  // 7. CAPE / MANTLE (sculpted shoulder yoke + front clasps/strap + curved back drape)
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

    const garmentPad = s.top !== 'none' ? topEase : 0.004 * scaleH;
    const yokePad = garmentPad + 0.012 * scaleH;

    builder.beginPart(`garment_cape_${s.cape}`, 'Capa', 'torso_main', 'garment');

    // 7A. Continuous shoulder mantle / collar yoke wrapping over trapezius & both shoulders
    // Aligned with sampleBodyEnvelope so the mantle never clips into top garments or chest!
    const yokeLowFrac = isMantle ? 0.78 : 0.84;
    const envYokeLow = surface.sampleBodyEnvelope(yokeLowFrac);
    const envYokeSh = surface.sampleBodyEnvelope(0.92);
    const envYokeNeck = surface.sampleBodyEnvelope(1.005);
    const yokeNeckY = torsoTopY + 0.018 * scaleH;
    const yokeNeckRx = Math.max(envYokeNeck.rx * 1.14, neckBaseRx * 1.14) + yokePad * 0.72;
    const yokeNeckRz = Math.max(envYokeNeck.rz * 1.14, neckBaseRz * 1.14) + yokePad * 0.72;
    const yokeNeckInf = torsoSkinAt(0.94, true);

    // Sample mid-fabric vCoord (0.35..0.85) so the mantle never puts a bottom-hem border stripe across the chest
    const yokeRings: LoftRing[] = [
      {
        center: [0, envYokeLow.y, envYokeLow.centerZ],
        rx: envYokeLow.rx * (isMantle ? 1.12 : 1.09) + yokePad,
        rz: envYokeLow.rz * (isMantle ? 1.12 : 1.1) + yokePad,
        exponent: Math.min(0.84, topExp, envYokeLow.exponent),
        twist: Math.PI,
        vCoord: 0.36,
        tiltZ: 0.05,
        profileMod: (theta) => Math.max(envYokeLow.profileMod(theta), chestMod(theta)),
        influences: torsoSkinAt(yokeLowFrac),
      },
      {
        center: [0, envYokeSh.y, envYokeSh.centerZ],
        rx: envYokeSh.rx * 1.09 + yokePad * 0.92,
        rz: envYokeSh.rz * 1.1 + yokePad * 0.92,
        exponent: Math.min(0.86, topExp, envYokeSh.exponent),
        twist: Math.PI,
        vCoord: 0.62,
        tiltZ: 0.04,
        profileMod: envYokeSh.profileMod,
        influences: torsoSkinAt(0.92, true),
      },
      {
        center: [0, yokeNeckY, leanZ + 0.002 * scaleH],
        rx: yokeNeckRx,
        rz: yokeNeckRz,
        exponent: 0.92,
        twist: Math.PI,
        vCoord: 0.84,
        tiltZ: -0.06,
        influences: yokeNeckInf,
      },
    ];
    if (def.visual.topologyDetail !== 'low') {
      yokeRings.push({
        center: [0, yokeNeckY - 0.002 * scaleH, leanZ + 0.001 * scaleH],
        rx: Math.min(yokeNeckRx - 0.005 * scaleH, neckR * 0.96),
        rz: Math.min(yokeNeckRz - 0.005 * scaleH, neckR * 0.96),
        exponent: 0.95,
        twist: Math.PI,
        vCoord: 0.9,
        tiltZ: -0.06,
        influences: yokeNeckInf,
      });
    }
    builder.addLoft({
      rings: yokeRings,
      radialSegments: def.visual.topologyDetail === 'low' ? seg.limbRadial : Math.max(8, seg.limbRadial),
      uvRect: ATLAS_REGIONS.cape.uv,
      capStart: false,
      capEnd: false,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: chestBone,
    });

    // 7B. Twin front clavicle clasps/brooches + curved fastening strap anchoring cape to the torso/clothing
    const claspY = pelvisY + torsoH * 0.89;
    const claspX = chestW * 0.35;
    const frontSurfaceZ =
      leanZ * 0.89 +
      0.005 * scaleH +
      chestD * (0.94 + bustLift * 0.25) +
      yokePad +
      0.006 * scaleH;
    const claspInf: SkinInfluence[] = [{ boneIndex: chestBone, weight: 1 }];

    const isLowCapeDetail = def.visual.topologyDetail === 'low';
    for (const sign of [-1, 1] as const) {
      const broochR = 0.017 * scaleH;
      const broochRings: LoftRing[] = [
        {
          center: [sign * claspX, claspY, frontSurfaceZ - 0.006 * scaleH],
          rx: broochR,
          rz: broochR,
          exponent: 0.85,
          vCoord: 0.0,
          influences: claspInf,
        },
        {
          center: [sign * claspX, claspY, frontSurfaceZ + 0.009 * scaleH],
          rx: broochR * 0.72,
          rz: broochR * 0.72,
          exponent: 0.88,
          vCoord: 1.0,
          influences: claspInf,
        },
      ];
      builder.addLoft({
        rings: broochRings,
        radialSegments: isLowCapeDetail ? 3 : 5,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: !isLowCapeDetail,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: chestBone,
      });
    }

    // Fastening chain / collar strap spanning across the front sternum between the twin clasps
    const strapRings: LoftRing[] = isLowCapeDetail
      ? [
          {
            center: [-claspX, claspY, frontSurfaceZ + 0.004 * scaleH],
            rx: 0.007 * scaleH,
            rz: 0.008 * scaleH,
            vCoord: 0.0,
            influences: claspInf,
          },
          {
            center: [claspX, claspY, frontSurfaceZ + 0.004 * scaleH],
            rx: 0.007 * scaleH,
            rz: 0.008 * scaleH,
            vCoord: 1.0,
            influences: claspInf,
          },
        ]
      : [
          {
            center: [-claspX, claspY, frontSurfaceZ + 0.004 * scaleH],
            rx: 0.007 * scaleH,
            rz: 0.008 * scaleH,
            vCoord: 0.0,
            influences: claspInf,
          },
          {
            center: [0, claspY - 0.016 * scaleH, frontSurfaceZ + 0.012 * scaleH],
            rx: 0.008 * scaleH,
            rz: 0.009 * scaleH,
            vCoord: 0.5,
            influences: claspInf,
          },
          {
            center: [claspX, claspY, frontSurfaceZ + 0.004 * scaleH],
            rx: 0.007 * scaleH,
            rz: 0.008 * scaleH,
            vCoord: 1.0,
            influences: claspInf,
          },
        ];
    builder.addLoft({
      rings: strapRings,
      radialSegments: isLowCapeDetail ? 3 : 4,
      uvRect: ATLAS_REGIONS.metal.uv,
      capStart: !isLowCapeDetail,
      capEnd: !isLowCapeDetail,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: chestBone,
    });

    // 7C. Curved hanging cape drape flush-anchored inside the rear of the shoulder yoke
    // Uses archN curvature so left/right top corners wrap FORWARD around the shoulders (zero floating gap!)
    const topW = chestW * (isMantle ? 1.04 : 0.94) + garmentPad;
    const hemW = chestW * (isLong ? 1.48 : isMantle ? 1.34 : 1.26) + garmentPad;
    const thick = 0.011 * scaleH;

    const backAnchorY = pelvisY + torsoH * 0.87;
    const backAnchorZ =
      leanZ * 0.87 + 0.004 * scaleH - (chestD * 0.89 + yokePad - 0.003 * scaleH);
    const hipClearBackZ =
      -0.004 * scaleH - (hipD * 1.16 + Math.max(garmentPad, bottomEase) + 0.026 * scaleH);

    const endPos = isMantle ? lerp3(pTop, pMid, 0.82) : pHem;
    const y1 = lerp(backAnchorY, endPos[1], 0.22);
    const y2 = lerp(backAnchorY, endPos[1], 0.56);
    const z1 = Math.min(backAnchorZ - 0.014 * scaleH, hipClearBackZ + 0.012 * scaleH);
    const z2 = Math.min(backAnchorZ - 0.036 * scaleH, hipClearBackZ - 0.014 * scaleH);
    const z3 = Math.min(backAnchorZ - 0.066 * scaleH, hipClearBackZ - 0.038 * scaleH);

    const capeRings: LoftRing[] = [
      {
        center: [0, backAnchorY, backAnchorZ],
        rx: topW,
        rz: thick,
        exponent: 0.62,
        twist: Math.PI,
        vCoord: 0.0,
        archN: -chestD * 0.44,
        influences: [{ boneIndex: chestBone, weight: 1 }],
      },
      {
        center: [0, y1, z1],
        rx: lerp(topW, hemW, 0.24),
        rz: thick * 1.15,
        exponent: 0.6,
        twist: Math.PI,
        vCoord: 0.24,
        archN: -chestD * 0.3,
        influences: [
          { boneIndex: chestBone, weight: 0.72 },
          { boneIndex: capeTopBone.index, weight: 0.28 },
        ],
      },
      {
        center: [0, y2, z2],
        rx: lerp(topW, hemW, 0.62),
        rz: thick * 1.2,
        exponent: 0.58,
        twist: Math.PI,
        vCoord: 0.6,
        archN: -chestD * 0.16,
        profileMod: (theta) => 1 + 0.07 * Math.cos(theta * 4),
        influences: [
          { boneIndex: chestBone, weight: 0.14 },
          { boneIndex: capeTopBone.index, weight: 0.56 },
          { boneIndex: capeHemBone.index, weight: 0.3 },
        ],
      },
      {
        center: [0, endPos[1], z3],
        rx: hemW,
        rz: thick * 1.05,
        exponent: 0.56,
        twist: Math.PI,
        vCoord: 1.0,
        archN: -chestD * 0.08,
        profileMod: isTattered
          ? (theta) => 0.85 + 0.24 * Math.abs(Math.sin(theta * 5))
          : (theta) => 1 + 0.09 * Math.cos(theta * 6),
        influences: [{ boneIndex: capeHemBone.index, weight: 1 }],
      },
    ];
    builder.addLoft({
      rings: capeRings,
      radialSegments: def.visual.topologyDetail === 'low' ? seg.limbRadial : Math.max(8, seg.limbRadial),
      uvRect: ATLAS_REGIONS.cape.uv,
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
    const uv = ATLAS_REGIONS.pauldrons.uv;
    builder.beginPart(`accessory_pauldrons_${s.pauldrons}`, 'Ombreiras', 'torso_main', 'accessory');

    const sides: Array<'left' | 'right'> = isAsym ? ['left'] : ['left', 'right'];
    for (const side of sides) {
      const sign = side === 'left' ? 1 : -1;
      const tag = side === 'left' ? 'l' : 'r';
      const sock = morph.socketMap[`torso_main:pauldron_${tag}`];
      const upperArmIdx = boneIdx(skel, `arm_upper_${tag}/upper_arm`, chestBone);
      if (!sock) continue;

      const r =
        sock.radius *
        (isPlate || isAsym ? 1.26 : 1.06) *
        (1 + p.musculature * 0.14 + (s.top !== 'none' ? 0.1 : 0));
      const pLiftY = r * 0.12;
      const pInf = [
        { boneIndex: chestBone, weight: 0.55 },
        { boneIndex: upperArmIdx, weight: 0.45 },
      ];
      const rings: LoftRing[] = [
        {
          center: [sock.position[0] - sign * r * 0.28, sock.position[1] + r * 0.38 + pLiftY, sock.position[2]],
          rx: r * 0.5,
          rz: r * 0.9,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 0.0,
          influences: pInf,
        },
        {
          center: [sock.position[0] + sign * r * 0.16, sock.position[1] + r * 0.16 + pLiftY, sock.position[2]],
          rx: r * 0.88,
          rz: r * 1.16,
          exponent: isPlate ? 0.65 : 0.85,
          vCoord: 0.5,
          influences: pInf,
        },
        {
          center: [sock.position[0] + sign * r * 0.5, sock.position[1] - r * 0.34 + pLiftY, sock.position[2]],
          rx: r * 0.76,
          rz: r * 1.04,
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
  // 9. HEADGEAR / HELMETS (12 styles — hair-cleared domes & dynamic hair-band fit)
  // =========================================================================
  const hY = morph.metrics.headCenterY;
  const hRx = morph.metrics.headRadiusX;
  const hRy = morph.metrics.headRadiusY;
  const hRz = morph.metrics.headRadiusZ;
  const hBone = skel.bones[headBone];
  const hx = hBone ? hBone.head[0] : 0;
  const hz = hBone ? hBone.head[2] : 0;
  const hInf = [{ boneIndex: headBone, weight: 1 }];
  const browHairScale = estimateHairBrowScale(def.facial.hairStyle, def.facial.hairVolume);
  const fullHeadLocked = isFullHeadCovering(s.helmet);

  const isBovineHead = def.facial.headFamily === 'bovine';
  const snoutFwd = isBovineHead ? 0.22 + clamp(def.facial.snoutLength, 0.2, 1.5) * 0.2 : 0;
  const hatLiftY = isBovineHead ? hRy * 0.24 : 0;
  const hatShiftZ = isBovineHead ? -hRz * 0.08 : 0;

  if (s.helmet !== 'none') {
    builder.beginPart(`accessory_helmet_${s.helmet}`, 'Chapéu / Elmo', 'head_primary', 'accessory');
    const uvHelm = ATLAS_REGIONS.helmet.uv;

    if (s.helmet === 'knight_helm' || s.helmet === 'open_helm' || s.helmet === 'hood') {
      const isClosed = s.helmet === 'knight_helm';
      const isOpen = s.helmet === 'open_helm';
      const isHood = s.helmet === 'hood';
      const snoutHelmZ = isClosed && isBovineHead ? hRz * snoutFwd * 0.35 : 0;
      const snoutHelmRz = isClosed && isBovineHead ? 1.24 + snoutFwd * 0.55 : isHood ? 1.28 : 1.24;
      const helmRings: LoftRing[] = [
        {
          center: [
            hx,
            hY + (isClosed ? -hRy * 0.56 : isHood ? -hRy * 0.38 : -hRy * 0.04 + hatLiftY * 0.75),
            hz - hRz * 0.04 + snoutHelmZ,
          ],
          rx: hRx * (isHood ? 1.32 : 1.26),
          rz: hRz * snoutHelmRz,
          exponent: isHood ? 0.88 : 0.78,
          twist: Math.PI,
          vCoord: 0.0,
          // Positive tiltZ lowers the back/nape guard while arching the front opening cleanly above the brow & eyes!
          tiltZ: isClosed ? 0 : isOpen ? 0.54 : 0.46,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.42 + hatLiftY * 0.75, hz - hRz * 0.02 + snoutHelmZ * 0.6],
          rx: hRx * (isHood ? 1.34 : 1.28),
          rz: hRz * (isClosed && isBovineHead ? 1.26 + snoutFwd * 0.35 : isHood ? 1.3 : 1.26),
          exponent: isHood ? 0.88 : 0.8,
          twist: Math.PI,
          vCoord: 0.48,
          tiltZ: isClosed ? 0 : isOpen ? 0.24 : 0.22,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.94 + hatLiftY * 0.65, hz - hRz * 0.05],
          rx: hRx * 1.16,
          rz: hRz * 1.18,
          exponent: isHood ? 0.9 : 0.82,
          twist: Math.PI,
          vCoord: 0.82,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 1.28 + hatLiftY * 0.65, hz - hRz * (isHood ? 0.4 : 0.05)],
          rx: hRx * (isHood ? 0.3 : 0.42),
          rz: hRz * (isHood ? 0.36 : 0.44),
          exponent: 0.86,
          twist: Math.PI,
          vCoord: 1.0,
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: helmRings,
        radialSegments: Math.max(10, seg.limbRadial),
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });

      if (isClosed) {
        // Sculpted metallic visor slit bar
        const visorZ = hz + hRz * (isBovineHead ? 1.22 + snoutFwd * 0.65 : 1.18);
        const visorY = hY + hRy * (isBovineHead ? 0.2 : 0.02);
        builder.addLoft({
          rings: [
            { center: [hx, visorY, visorZ], rx: hRx * 0.86, rz: hRz * 0.14, exponent: 0.65, vCoord: 0.0, influences: hInf },
            { center: [hx, visorY + hRy * 0.22, visorZ + hRz * 0.04], rx: hRx * 0.88, rz: hRz * 0.14, exponent: 0.65, vCoord: 1.0, influences: hInf },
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
        // Nasal guard bar adapted to equine/bovine bridge or humanoid nose/mask clearance
        const nasalTopY = hY + hRy * (isBovineHead ? 0.64 : 0.48);
        const nasalBotY = hY + hRy * (isBovineHead ? 0.22 : 0.06);
        const nasalTopZ = hz + hRz * (isBovineHead ? 1.08 + snoutFwd * 0.32 : 1.16);
        const nasalBotZ =
          hz +
          hRz *
            (isBovineHead
              ? 1.16 + snoutFwd * 0.62
              : 1.2 + Math.max(0, (def.facial.noseProjection ?? 1) - 0.8) * 0.14 + (s.faceMask !== 'none' ? 0.06 : 0));
        builder.addLoft({
          rings: [
            { center: [hx, nasalTopY, nasalTopZ], rx: hRx * 0.11, rz: hRz * 0.08, vCoord: 0.0, influences: hInf },
            { center: [hx, nasalBotY, nasalBotZ], rx: hRx * 0.085, rz: hRz * 0.08, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 6,
          uvRect: uvHelm,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBone,
        });
      }
    } else if (s.helmet === 'helmet_sci_fi') {
      // Full-head aerodynamic sci-fi helmet enclosing skull & jaw (and equine/bovine snout) + tinted faceplate visor
      const sfSnoutZ = isBovineHead ? hRz * snoutFwd * 0.38 : 0;
      const sfSnoutRz = isBovineHead ? 1.34 + snoutFwd * 0.55 : 1.32;
      const sfRings: LoftRing[] = [
        { center: [hx, hY - hRy * 0.62, hz - hRz * 0.04 + sfSnoutZ], rx: hRx * 1.18, rz: hRz * (isBovineHead ? 1.22 + snoutFwd * 0.45 : 1.2), exponent: 0.82, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY - hRy * 0.08, hz + hRz * 0.04 + sfSnoutZ], rx: hRx * 1.28, rz: hRz * sfSnoutRz, exponent: 0.86, twist: Math.PI, vCoord: 0.34, influences: hInf },
        { center: [hx, hY + hRy * 0.46 + hatLiftY * 0.5, hz - hRz * 0.02 + sfSnoutZ * 0.5], rx: hRx * 1.26, rz: hRz * 1.28, exponent: 0.9, twist: Math.PI, vCoord: 0.68, influences: hInf },
        { center: [hx, hY + hRy * 1.04 + hatLiftY * 0.6, hz - hRz * 0.08], rx: hRx * 0.98, rz: hRz * 1.02, exponent: 0.94, twist: Math.PI, vCoord: 0.9, influences: hInf },
        { center: [hx, hY + hRy * 1.28 + hatLiftY * 0.6, hz - hRz * 0.12], rx: hRx * 0.36, rz: hRz * 0.4, exponent: 0.96, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: sfRings,
        radialSegments: Math.max(10, seg.limbRadial),
        uvRect: uvHelm,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Integrated dark reflective sci-fi faceplate shield
      const shieldCol: [number, number, number] = [0.16, 0.28, 0.38];
      const shieldZ = hz + hRz * (isBovineHead ? 0.86 + snoutFwd * 0.65 : 0.82);
      builder.addLoft({
        rings: [
          { center: [hx, hY - hRy * 0.12 + hatLiftY * 0.3, shieldZ], rx: hRx * 1.06, rz: hRz * 0.56, exponent: 0.84, twist: Math.PI, vCoord: 0.0, influences: hInf, color: shieldCol },
          { center: [hx, hY + hRy * 0.16 + hatLiftY * 0.3, shieldZ + hRz * 0.04], rx: hRx * 1.12, rz: hRz * 0.58, exponent: 0.86, twist: Math.PI, vCoord: 0.5, influences: hInf, color: shieldCol },
          { center: [hx, hY + hRy * 0.42 + hatLiftY * 0.3, shieldZ - hRz * 0.04], rx: hRx * 1.02, rz: hRz * 0.5, exponent: 0.88, twist: Math.PI, vCoord: 1.0, influences: hInf, color: shieldCol },
        ],
        radialSegments: 10,
        uvRect: ATLAS_REGIONS.metal.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'wizard_hat') {
      // Wide tilted brim + roomy crown collar + tall curved pointed arcane cone (poll-lifted on equine/bovine heads)
      const brimRings: LoftRing[] = [
        {
          center: [hx, hY + hRy * 0.46 + hatLiftY, hz - hRz * 0.04 + hatShiftZ],
          rx: hRx * 2.18,
          rz: hRz * 2.18,
          exponent: 0.96,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: (theta) => 1 + 0.06 * Math.sin(theta * 3),
          tiltZ: 0.07,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 0.56 + hatLiftY, hz - hRz * 0.03 + hatShiftZ],
          rx: hRx * 1.18,
          rz: hRz * 1.18,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.24,
          influences: hInf,
        },
        {
          center: [hx, hY + hRy * 1.16 + hatLiftY, hz - hRz * 0.08 + hatShiftZ],
          rx: hRx * 1.02,
          rz: hRz * 1.02,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.5,
          influences: hInf,
        },
        {
          center: [hx + hRx * 0.18, hY + hRy * 1.98 + hatLiftY, hz - hRz * 0.42 + hatShiftZ],
          rx: hRx * 0.44,
          rz: hRz * 0.44,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.78,
          influences: hInf,
        },
        {
          center: [hx + hRx * 0.56, hY + hRy * 2.38 + hatLiftY, hz - hRz * 0.92 + hatShiftZ],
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
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Decorative hatband around cone base
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.56 + hatLiftY, hz - hRz * 0.03 + hatShiftZ], rx: hRx * 1.24, rz: hRz * 1.24, twist: Math.PI, vCoord: 0.0, influences: hInf },
          { center: [hx, hY + hRy * 0.78 + hatLiftY, hz - hRz * 0.04 + hatShiftZ], rx: hRx * 1.16, rz: hRz * 1.16, twist: Math.PI, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'beanie') {
      // Ribbed knit cuff + generously sized dome clearing compressed hair completely
      const beanieRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.28 + hatLiftY, hz - hRz * 0.04 + hatShiftZ], rx: hRx * 1.18, rz: hRz * 1.2, exponent: 0.92, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * 0.52 + hatLiftY, hz - hRz * 0.05 + hatShiftZ], rx: hRx * 1.2, rz: hRz * 1.22, exponent: 0.94, twist: Math.PI, vCoord: 0.28, influences: hInf },
        { center: [hx, hY + hRy * 0.98 + hatLiftY, hz - hRz * 0.12 + hatShiftZ], rx: hRx * 1.04, rz: hRz * 1.08, exponent: 0.96, twist: Math.PI, vCoord: 0.7, influences: hInf },
        { center: [hx, hY + hRy * 1.28 + hatLiftY, hz - hRz * 0.26 + hatShiftZ], rx: hRx * 0.34, rz: hRz * 0.36, exponent: 0.98, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: beanieRings,
        radialSegments: 12,
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'bandana' || s.helmet === 'headband') {
      // Dynamically wraps cleanly OUTSIDE active hair brow volume (and above eyes/ears on equine/bovine heads)
      const isBandana = s.helmet === 'bandana';
      const bandScale = browHairScale + 0.055;
      const bandRx = hRx * bandScale;
      const bandRz = hRz * (bandScale + 0.015);
      const bandRings: LoftRing[] = [
        { center: [hx, hY + hRy * (isBandana ? 0.28 : 0.36) + hatLiftY * 0.7, hz - hRz * 0.02 + hatShiftZ], rx: bandRx, rz: bandRz, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * (isBandana ? 0.56 : 0.54) + hatLiftY * 0.7, hz - hRz * 0.04 + hatShiftZ], rx: bandRx * 0.99, rz: bandRz * 0.99, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: bandRings,
        radialSegments: 12,
        uvRect: uvHelm,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      if (isBandana) {
        // Two fluttering tie ribbons anchored flush behind the outer bandana ring
        const knotZ = hz - bandRz - 0.008 * scaleH + hatShiftZ;
        for (const sign of [-1, 1] as const) {
          builder.addLoft({
            rings: [
              { center: [hx + sign * hRx * 0.12, hY + hRy * 0.42 + hatLiftY * 0.7, knotZ], rx: 0.018 * scaleH, rz: 0.008 * scaleH, vCoord: 0.0, influences: hInf },
              { center: [hx + sign * hRx * 0.52, hY - hRy * 0.32 + hatLiftY * 0.7, knotZ - hRz * 0.54], rx: 0.026 * scaleH, rz: 0.007 * scaleH, vCoord: 1.0, influences: hInf },
            ],
            radialSegments: 5,
            uvRect: uvHelm,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, -1],
            fallbackBoneIndex: headBone,
          });
        }
      }
    } else if (s.helmet === 'cap') {
      // Baseball / street cap dome with generous clearance over compressed hair + curved bill
      const domeRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.38 + hatLiftY, hz - hRz * 0.02 + hatShiftZ], rx: hRx * 1.18, rz: hRz * 1.18, exponent: 0.92, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * 0.86 + hatLiftY, hz - hRz * 0.04 + hatShiftZ], rx: hRx * 1.08, rz: hRz * 1.08, exponent: 0.94, twist: Math.PI, vCoord: 0.64, influences: hInf },
        { center: [hx, hY + hRy * 1.2 + hatLiftY, hz - hRz * 0.04 + hatShiftZ], rx: hRx * 0.42, rz: hRz * 0.42, exponent: 0.96, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: domeRings,
        radialSegments: 12,
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Forward cap bill
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.42 + hatLiftY, hz + hRz * 0.96 + hatShiftZ], rx: hRx * 0.98, rz: hRy * 0.06, exponent: 0.74, vCoord: 0.0, influences: hInf },
          { center: [hx, hY + hRy * 0.36 + hatLiftY, hz + hRz * 1.72 + hatShiftZ], rx: hRx * 0.78, rz: hRy * 0.04, exponent: 0.78, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 8,
        uvRect: uvHelm,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'beret') {
      // Tilted sculpted artist beret clearing the crown completely + little top stem
      const beretRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.44 + hatLiftY, hz - hRz * 0.04 + hatShiftZ], rx: hRx * 1.16, rz: hRz * 1.16, exponent: 0.92, twist: Math.PI, tiltX: 0.14, vCoord: 0.0, influences: hInf },
        { center: [hx + hRx * 0.14, hY + hRy * 0.88 + hatLiftY, hz - hRz * 0.06 + hatShiftZ], rx: hRx * 1.38, rz: hRz * 1.34, exponent: 0.94, twist: Math.PI, tiltX: 0.18, vCoord: 0.55, influences: hInf },
        { center: [hx + hRx * 0.18, hY + hRy * 1.24 + hatLiftY, hz - hRz * 0.08 + hatShiftZ], rx: hRx * 0.56, rz: hRz * 0.56, exponent: 0.96, twist: Math.PI, tiltX: 0.16, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: beretRings,
        radialSegments: 12,
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Beret stem nub
      builder.addLoft({
        rings: [
          { center: [hx + hRx * 0.18, hY + hRy * 1.22 + hatLiftY, hz - hRz * 0.08 + hatShiftZ], rx: hRx * 0.08, rz: hRx * 0.08, vCoord: 0, influences: hInf },
          { center: [hx + hRx * 0.24, hY + hRy * 1.42 + hatLiftY, hz - hRz * 0.1 + hatShiftZ], rx: hRx * 0.05, rz: hRx * 0.05, vCoord: 1, influences: hInf },
        ],
        radialSegments: 5,
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'tophat') {
      // Classic Victorian / steampunk top hat with oval brim, tall flared cylinder, and ribbon band
      const topHatRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.48 + hatLiftY, hz - hRz * 0.03 + hatShiftZ], rx: hRx * 1.66, rz: hRz * 1.72, exponent: 0.94, twist: Math.PI, vCoord: 0.0, influences: hInf },
        { center: [hx, hY + hRy * 0.56 + hatLiftY, hz - hRz * 0.03 + hatShiftZ], rx: hRx * 1.16, rz: hRz * 1.16, exponent: 0.92, twist: Math.PI, vCoord: 0.2, influences: hInf },
        { center: [hx, hY + hRy * 1.32 + hatLiftY, hz - hRz * 0.04 + hatShiftZ], rx: hRx * 1.14, rz: hRz * 1.14, exponent: 0.92, twist: Math.PI, vCoord: 0.64, influences: hInf },
        { center: [hx, hY + hRy * 1.94 + hatLiftY, hz - hRz * 0.05 + hatShiftZ], rx: hRx * 1.24, rz: hRz * 1.24, exponent: 0.92, twist: Math.PI, vCoord: 1.0, influences: hInf },
      ];
      builder.addLoft({
        rings: topHatRings,
        radialSegments: 12,
        uvRect: uvHelm,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Ribbon band around crown base
      builder.addLoft({
        rings: [
          { center: [hx, hY + hRy * 0.58 + hatLiftY, hz - hRz * 0.03 + hatShiftZ], rx: hRx * 1.2, rz: hRz * 1.2, twist: Math.PI, vCoord: 0, influences: hInf },
          { center: [hx, hY + hRy * 0.82 + hatLiftY, hz - hRz * 0.03 + hatShiftZ], rx: hRx * 1.19, rz: hRz * 1.19, twist: Math.PI, vCoord: 1, influences: hInf },
        ],
        radialSegments: 12,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.helmet === 'crown') {
      // Regal serrated crown dynamically scaled outside hair volume & poll
      const cScale = Math.max(1.04, browHairScale * 0.98);
      const crownRings: LoftRing[] = [
        { center: [hx, hY + hRy * 0.66 + hatLiftY * 0.6, hz - hRz * 0.03 + hatShiftZ], rx: hRx * cScale, rz: hRz * cScale, exponent: 0.9, twist: Math.PI, vCoord: 0.0, influences: hInf },
        {
          center: [hx, hY + hRy * 1.16 + hatLiftY * 0.6, hz - hRz * 0.03 + hatShiftZ],
          rx: hRx * (cScale + 0.12),
          rz: hRz * (cScale + 0.12),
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
        uvRect: uvHelm,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 10. EYEWEAR & SCI-FI VISOR (7 styles — adapted to equine/bovine high wide-set orbits & humanoid brow/cheek relief)
  // =========================================================================
  if (s.eyewear !== 'none' && !fullHeadLocked) {
    builder.beginPart(`accessory_eyewear_${s.eyewear}`, 'Óculos / Visor', 'head_primary', 'accessory');
    const uvEye = ATLAS_REGIONS.eyewear.uv;
    const eyeY = isBovineHead
      ? hY + hRy * (0.24 + def.facial.eyeHeight * 1.6)
      : hY + hRy * (0.06 + def.facial.eyeHeight * 2.2);
    const eyeSpan = hRx * (isBovineHead ? 0.56 : 0.42) * clamp(def.facial.eyeSpacing, 0.85, 1.25);
    const frontZ = isBovineHead
      ? hz + hRz * (0.98 + snoutFwd * 0.56)
      : hz +
        hRz *
          (1.06 +
            Math.max(0, def.facial.browRidge ?? 0) * 0.12 +
            Math.max(0, (def.facial.noseProjection ?? 1) - 0.8) * 0.08 +
            Math.max(0, (def.facial.cheekboneProminence ?? 0.3) - 0.3) * 0.08);
    const templeBackY = isBovineHead ? hY + hRy * 0.34 : eyeY + hRy * 0.02;
    const templeBackZ = isBovineHead ? hz - hRz * 0.16 : hz - hRz * 0.12;

    if (
      s.eyewear === 'glasses_round' ||
      s.eyewear === 'glasses_rect' ||
      s.eyewear === 'sunglasses' ||
      s.eyewear === 'aviator'
    ) {
      const isRound = s.eyewear === 'glasses_round';
      const isAviator = s.eyewear === 'aviator';
      const isSun = s.eyewear === 'sunglasses' || isAviator;
      const lensExp = isRound ? 1.0 : isAviator ? 0.85 : 0.55;
      const lensR = hRx * (isSun ? 0.32 : 0.27);
      const lensH = hRy * (isAviator ? 0.25 : isRound ? 0.23 : 0.18);
      const lensColor: [number, number, number] | undefined = isSun ? [0.18, 0.22, 0.28] : undefined;

      for (const sign of [-1, 1] as const) {
        builder.addLoft({
          rings: [
            { center: [hx + sign * eyeSpan, eyeY - (isAviator ? hRy * 0.03 : 0), frontZ - 0.004 * scaleH], rx: lensR, rz: lensH, exponent: lensExp, vCoord: 0.0, influences: hInf, color: lensColor },
            { center: [hx + sign * eyeSpan, eyeY - (isAviator ? hRy * 0.03 : 0), frontZ + 0.011 * scaleH], rx: lensR * 0.96, rz: lensH * 0.96, exponent: lensExp, vCoord: 1.0, influences: hInf, color: lensColor },
          ],
          radialSegments: isRound ? 10 : 8,
          uvRect: uvEye,
          capStart: isSun,
          capEnd: isSun,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
        // Temple arm to ear socket
        builder.addLoft({
          rings: [
            { center: [hx + sign * (eyeSpan + lensR * 0.92), eyeY + lensH * 0.2, frontZ], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 0.0, influences: hInf },
            { center: [hx + sign * hRx * 1.04, templeBackY, templeBackZ], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 4,
          uvRect: uvEye,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      }
      // Nose/snout bridge (arched forward to clear equine nasal bridge or human nose)
      const bridgeSpan = Math.max(0.012 * scaleH, eyeSpan - lensR * 0.88);
      const bridgeFrontZ = frontZ + (isBovineHead ? hRz * 0.14 : 0.008 * scaleH);
      builder.addLoft({
        rings: [
          { center: [hx - bridgeSpan, eyeY + lensH * 0.15, bridgeFrontZ], rx: 0.007 * scaleH, rz: 0.007 * scaleH, vCoord: 0.0, influences: hInf },
          { center: [hx + bridgeSpan, eyeY + lensH * 0.15, bridgeFrontZ], rx: 0.007 * scaleH, rz: 0.007 * scaleH, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 4,
        uvRect: uvEye,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
      if (isAviator) {
        builder.addLoft({
          rings: [
            { center: [hx - eyeSpan * 0.52, eyeY + lensH * 0.72, bridgeFrontZ + 0.002 * scaleH], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 0.0, influences: hInf },
            { center: [hx + eyeSpan * 0.52, eyeY + lensH * 0.72, bridgeFrontZ + 0.002 * scaleH], rx: 0.006 * scaleH, rz: 0.006 * scaleH, vCoord: 1.0, influences: hInf },
          ],
          radialSegments: 4,
          uvRect: uvEye,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      }
    } else if (s.eyewear === 'visor') {
      // Sleek curved futuristic sci-fi visor wrap with upper frame & side temple arms
      const visorBaseZ = isBovineHead ? hz + hRz * (0.86 + snoutFwd * 0.52) : hz + hRz * 0.9;
      builder.addLoft({
        rings: [
          { center: [hx, eyeY - hRy * 0.12, visorBaseZ], rx: hRx * (isBovineHead ? 1.18 : 1.12), rz: hRz * 0.38, exponent: 0.74, twist: Math.PI, vCoord: 0.0, influences: hInf },
          { center: [hx, eyeY + hRy * 0.18, visorBaseZ + hRz * 0.02], rx: hRx * (isBovineHead ? 1.2 : 1.14), rz: hRz * 0.4, exponent: 0.74, twist: Math.PI, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 10,
        uvRect: uvEye,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      // Side temple arms anchoring visor to temples/ears
      for (const sign of [-1, 1] as const) {
        builder.addLoft({
          rings: [
            { center: [hx + sign * hRx * 1.08, eyeY + hRy * 0.02, visorBaseZ - hRz * 0.14], rx: 0.009 * scaleH, rz: 0.016 * scaleH, vCoord: 0, influences: hInf },
            { center: [hx + sign * hRx * 1.06, templeBackY, templeBackZ], rx: 0.008 * scaleH, rz: 0.012 * scaleH, vCoord: 1, influences: hInf },
          ],
          radialSegments: 5,
          uvRect: uvEye,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      }
    } else if (s.eyewear === 'eyepatch') {
      builder.addLoft({
        rings: [
          { center: [hx - eyeSpan, eyeY, frontZ - 0.004 * scaleH], rx: hRx * 0.28, rz: hRy * 0.22, exponent: 0.85, vCoord: 0.0, influences: hInf },
          { center: [hx - eyeSpan, eyeY, frontZ + 0.016 * scaleH], rx: hRx * 0.22, rz: hRy * 0.18, exponent: 0.85, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 8,
        uvRect: uvEye,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
      // Strap wrapping around skull outside hair / bovine brow
      const strapScale = Math.max(1.08, browHairScale * 0.99);
      builder.addLoft({
        rings: [
          { center: [hx, eyeY + hRy * 0.12, hz], rx: hRx * strapScale, rz: hRz * (strapScale + snoutFwd * 0.35), twist: Math.PI, tiltX: -0.22, vCoord: 0.0, influences: hInf },
          { center: [hx, eyeY + hRy * 0.18, hz], rx: hRx * strapScale, rz: hRz * (strapScale + snoutFwd * 0.35), twist: Math.PI, tiltX: -0.22, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 10,
        uvRect: uvEye,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.eyewear === 'monocle') {
      builder.addLoft({
        rings: [
          { center: [hx + eyeSpan, eyeY, frontZ - 0.002 * scaleH], rx: hRx * 0.25, rz: hRy * 0.22, vCoord: 0.0, influences: hInf },
          { center: [hx + eyeSpan, eyeY, frontZ + 0.014 * scaleH], rx: hRx * 0.24, rz: hRy * 0.21, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 10,
        uvRect: uvEye,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBone,
      });
    }
    builder.endPart();
  }

  // =========================================================================
  // 10B. FACE MASK (urban_mask, bandana_mask, tech_mask — blocked on full-head helmets & bovine heads)
  // =========================================================================
  if (
    s.faceMask &&
    s.faceMask !== 'none' &&
    !fullHeadLocked &&
    !isFaceMaskBlockedByHeadFamily(def.facial.headFamily)
  ) {
    builder.beginPart(`accessory_mask_${s.faceMask}`, 'Máscara Facial', 'head_primary', 'accessory');
    const uvMask = ATLAS_REGIONS.faceMask.uv;
    const noseBoostZ = Math.max(0, (def.facial.noseProjection ?? 1) - 0.8) * 0.14;
    if (s.faceMask === 'urban_mask' || s.faceMask === 'bandana_mask') {
      const isBandanaMask = s.faceMask === 'bandana_mask';
      const maskRings: LoftRing[] = [
        {
          center: [hx, hY - hRy * (isBandanaMask ? 1.12 : 0.88), hz + hRz * (isBandanaMask ? 0.14 : 0.06)],
          rx: hRx * (isBandanaMask ? 0.76 : 0.9),
          rz: hRz * 1.02,
          twist: Math.PI,
          vCoord: 0.0,
          influences: hInf,
        },
        {
          center: [hx, hY - hRy * 0.46, hz + hRz * (0.1 + noseBoostZ * 0.5)],
          rx: hRx * 1.08,
          rz: hRz * (1.16 + noseBoostZ * 0.5),
          twist: Math.PI,
          vCoord: 0.55,
          influences: hInf,
        },
        {
          center: [hx, hY - hRy * 0.14, hz + hRz * (0.08 + noseBoostZ * 0.4)],
          rx: hRx * 1.08,
          rz: hRz * (1.14 + noseBoostZ * 0.4),
          twist: Math.PI,
          tiltZ: -0.04,
          vCoord: 1.0,
          influences: hInf,
        },
      ];
      builder.addLoft({
        rings: maskRings,
        radialSegments: 10,
        uvRect: uvMask,
        capStart: true,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
    } else if (s.faceMask === 'tech_mask') {
      // Angular cyber-respirator + twin cheek filters seated cleanly below the eyes
      builder.addLoft({
        rings: [
          { center: [hx, hY - hRy * 0.88, hz + hRz * 0.12], rx: hRx * 0.86, rz: hRz * 1.04, exponent: 0.65, twist: Math.PI, vCoord: 0.0, influences: hInf },
          { center: [hx, hY - hRy * 0.44, hz + hRz * (0.18 + noseBoostZ * 0.5)], rx: hRx * 1.06, rz: hRz * (1.2 + noseBoostZ * 0.5), exponent: 0.65, twist: Math.PI, vCoord: 0.58, influences: hInf },
          { center: [hx, hY - hRy * 0.14, hz + hRz * (0.12 + noseBoostZ * 0.4)], rx: hRx * 1.04, rz: hRz * (1.14 + noseBoostZ * 0.4), exponent: 0.7, twist: Math.PI, tiltZ: -0.04, vCoord: 1.0, influences: hInf },
        ],
        radialSegments: 8,
        uvRect: uvMask,
        capStart: true,
        capEnd: false,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBone,
      });
      for (const sign of [-1, 1] as const) {
        builder.addLoft({
          rings: [
            { center: [hx + sign * hRx * 0.62, hY - hRy * 0.46, hz + hRz * 0.9], rx: hRx * 0.2, rz: hRx * 0.2, vCoord: 0, influences: hInf },
            { center: [hx + sign * hRx * 0.78, hY - hRy * 0.48, hz + hRz * 1.08], rx: hRx * 0.17, rz: hRx * 0.17, vCoord: 1, influences: hInf },
          ],
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      }
    }
    builder.endPart();
  }

  // =========================================================================
  // 10C. EARRINGS (studs, hoops, drops — socket-anchored to human, elf, and equine/bovine ear pinnae!)
  // =========================================================================
  if (s.earrings && s.earrings !== 'none' && !fullHeadLocked && def.facial.earStyle !== 'none') {
    builder.beginPart(`accessory_earrings_${s.earrings}`, 'Brincos', 'head_primary', 'accessory');
    const uvEar = ATLAS_REGIONS.earrings.uv;
    const earScale = clamp(def.facial.earScale ?? 1.0, 0.5, 1.8);
    const isBovineEar = isBovineHead || def.facial.earStyle === 'bovine';
    for (const sign of [-1, 1] as const) {
      const sockKey = sign === 1 ? 'head_primary:ear_l' : 'head_primary:ear_r';
      const earSock = morph.socketMap[sockKey];
      const baseEarX = earSock ? earSock.position[0] : hx + sign * hRx * (isBovineEar ? 0.94 : 0.98);
      const baseEarY = earSock ? earSock.position[1] : hY + hRy * (isBovineEar ? 0.34 : -0.02);
      const baseEarZ = earSock ? earSock.position[2] : hz - hRz * (isBovineEar ? 0.14 : 0.04);

      const ex = baseEarX + sign * hRx * (isBovineEar ? 0.28 : 0.12) * earScale;
      const ey = baseEarY - hRy * (isBovineEar ? 0.06 : 0.12) * earScale;
      const ez = baseEarZ - hRz * (isBovineEar ? 0.04 : 0.0);
      if (s.earrings === 'studs') {
        builder.addLoft({
          rings: [
            { center: [ex - sign * 0.004 * scaleH, ey, ez], rx: 0.011 * scaleH, rz: 0.011 * scaleH, vCoord: 0, influences: hInf },
            { center: [ex + sign * 0.014 * scaleH, ey, ez], rx: 0.008 * scaleH, rz: 0.008 * scaleH, vCoord: 1, influences: hInf },
          ],
          radialSegments: 6,
          uvRect: uvEar,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      } else if (s.earrings === 'hoops') {
        builder.addLoft({
          rings: [
            { center: [ex + sign * 0.004 * scaleH, ey - 0.024 * scaleH, ez], rx: 0.006 * scaleH, rz: 0.024 * scaleH, vCoord: 0, influences: hInf },
            { center: [ex + sign * 0.012 * scaleH, ey - 0.024 * scaleH, ez], rx: 0.006 * scaleH, rz: 0.024 * scaleH, vCoord: 1, influences: hInf },
          ],
          radialSegments: 8,
          uvRect: uvEar,
          capStart: false,
          capEnd: false,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBone,
        });
      } else if (s.earrings === 'drops') {
        builder.addLoft({
          rings: [
            { center: [ex + sign * 0.006 * scaleH, ey, ez], rx: 0.005 * scaleH, rz: 0.005 * scaleH, vCoord: 0, influences: hInf },
            { center: [ex + sign * 0.01 * scaleH, ey - 0.026 * scaleH, ez], rx: 0.013 * scaleH, rz: 0.013 * scaleH, vCoord: 0.65, influences: hInf },
            { center: [ex + sign * 0.01 * scaleH, ey - 0.046 * scaleH, ez], rx: 0.003 * scaleH, rz: 0.003 * scaleH, vCoord: 1, influences: hInf },
          ],
          radialSegments: 6,
          uvRect: uvEar,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBone,
        });
      }
    }
    builder.endPart();
  }

  // =========================================================================
  // 11. BACKPACK / QUIVER / SHIELD / GREATSWORD / BAT & ANGEL WINGS / JETPACK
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
      const uvBack = ATLAS_REGIONS.backpack.uv;

      builder.beginPart(`accessory_back_${s.backpack}`, 'Equipamento Costas', 'torso_main', 'accessory');

      if (s.backpack === 'adventurer_pack') {
        const packRings: LoftRing[] = [
          { center: [basePos[0], basePos[1] - torsoH * 0.34, basePos[2] - 0.08 * scaleH], rx: chestW * 0.62, rz: 0.078 * scaleH, exponent: 0.62, vCoord: 0.0, influences: packInf },
          { center: [basePos[0], basePos[1], basePos[2] - 0.092 * scaleH], rx: chestW * 0.68, rz: 0.092 * scaleH, exponent: 0.62, vCoord: 0.5, influences: packInf },
          { center: [basePos[0], basePos[1] + torsoH * 0.32, basePos[2] - 0.075 * scaleH], rx: chestW * 0.58, rz: 0.072 * scaleH, exponent: 0.65, vCoord: 1.0, influences: packInf },
        ];
        builder.addLoft({
          rings: packRings,
          radialSegments: 8,
          uvRect: uvBack,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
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
        const qBot: Vec3 = [basePos[0] - chestW * 0.24, basePos[1] - torsoH * 0.32, basePos[2] - 0.05 * scaleH];
        const qTop: Vec3 = [basePos[0] + chestW * 0.38, basePos[1] + torsoH * 0.4, basePos[2] - 0.068 * scaleH];
        builder.addLoft({
          rings: [
            { center: qBot, rx: 0.04 * scaleH, rz: 0.04 * scaleH, vCoord: 0.0, influences: packInf },
            { center: qTop, rx: 0.056 * scaleH, rz: 0.056 * scaleH, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 8,
          uvRect: uvBack,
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
        const shRings: LoftRing[] = [
          { center: [basePos[0], basePos[1] - torsoH * 0.44, basePos[2] - 0.048 * scaleH], rx: chestW * 0.24, rz: 0.022 * scaleH, exponent: 0.65, vCoord: 0.0, influences: packInf },
          { center: [basePos[0], basePos[1] - torsoH * 0.08, basePos[2] - 0.062 * scaleH], rx: chestW * 0.88, rz: 0.032 * scaleH, exponent: 0.62, vCoord: 0.5, influences: packInf },
          { center: [basePos[0], basePos[1] + torsoH * 0.36, basePos[2] - 0.052 * scaleH], rx: chestW * 0.94, rz: 0.028 * scaleH, exponent: 0.58, vCoord: 1.0, influences: packInf },
        ];
        builder.addLoft({
          rings: shRings,
          radialSegments: 8,
          uvRect: uvBack,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
      } else if (s.backpack === 'sword_back') {
        const tip: Vec3 = [basePos[0] - chestW * 0.95, basePos[1] - torsoH * 0.78, basePos[2] - 0.055 * scaleH];
        const guard: Vec3 = [basePos[0] + chestW * 0.52, basePos[1] + torsoH * 0.42, basePos[2] - 0.065 * scaleH];
        const pommel: Vec3 = [basePos[0] + chestW * 0.96, basePos[1] + torsoH * 0.78, basePos[2] - 0.068 * scaleH];

        builder.addLoft({
          rings: [
            { center: tip, rx: 0.005 * scaleH, rz: 0.004 * scaleH, vCoord: 0.0, influences: packInf },
            { center: lerp3(tip, guard, 0.16), rx: 0.042 * scaleH, rz: 0.011 * scaleH, exponent: 1.3, vCoord: 0.2, influences: packInf },
            { center: guard, rx: 0.052 * scaleH, rz: 0.014 * scaleH, exponent: 1.3, vCoord: 1.0, influences: packInf },
          ],
          radialSegments: 4,
          uvRect: uvBack,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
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
      } else if (s.backpack === 'jetpack') {
        // Retro sci-fi twin-thruster jetpack
        builder.addLoft({
          rings: [
            { center: [basePos[0], basePos[1] - torsoH * 0.2, basePos[2] - 0.055 * scaleH], rx: chestW * 0.44, rz: 0.05 * scaleH, exponent: 0.65, vCoord: 0, influences: packInf },
            { center: [basePos[0], basePos[1] + torsoH * 0.24, basePos[2] - 0.055 * scaleH], rx: chestW * 0.46, rz: 0.05 * scaleH, exponent: 0.65, vCoord: 1, influences: packInf },
          ],
          radialSegments: 6,
          uvRect: uvBack,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, -1],
          fallbackBoneIndex: chestBone,
        });
        for (const sign of [-1, 1] as const) {
          const tx = basePos[0] + sign * chestW * 0.48;
          const tz = basePos[2] - 0.075 * scaleH;
          builder.addLoft({
            rings: [
              { center: [tx, basePos[1] - torsoH * 0.36, tz], rx: 0.044 * scaleH, rz: 0.044 * scaleH, vCoord: 0.0, influences: packInf },
              { center: [tx, basePos[1] - torsoH * 0.24, tz], rx: 0.032 * scaleH, rz: 0.032 * scaleH, vCoord: 0.18, influences: packInf },
              { center: [tx, basePos[1] + torsoH * 0.28, tz], rx: 0.048 * scaleH, rz: 0.048 * scaleH, vCoord: 0.85, influences: packInf },
              { center: [tx, basePos[1] + torsoH * 0.38, tz], rx: 0.022 * scaleH, rz: 0.022 * scaleH, vCoord: 1.0, influences: packInf },
            ],
            radialSegments: 8,
            uvRect: uvBack,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, -1],
            fallbackBoneIndex: chestBone,
          });
        }
      } else if (s.backpack === 'wings_bat' || s.backpack === 'wings_angel') {
        const isAngel = s.backpack === 'wings_angel';
        const isLowWings = def.visual.topologyDetail === 'low';
        const wingSpan = clamp(0.66 * scaleH, 0.42, 0.92);

        for (const sign of [-1, 1] as const) {
          const wingBone = boneIdx(
            skel,
            sign > 0 ? 'garment_wings/wing_l' : 'garment_wings/wing_r',
            chestBone,
          );
          const rootInf: SkinInfluence[] =
            wingBone !== chestBone
              ? [
                  { boneIndex: chestBone, weight: 0.28 },
                  { boneIndex: wingBone, weight: 0.72 },
                ]
              : packInf;
          const wingFullInf: SkinInfluence[] = [{ boneIndex: wingBone, weight: 1.0 }];

          const root: Vec3 = [basePos[0] + sign * chestW * 0.34, basePos[1] + torsoH * 0.2, basePos[2] - 0.02 * scaleH];
          const elbow: Vec3 = [root[0] + sign * wingSpan * 0.52, root[1] + wingSpan * (isAngel ? 0.38 : 0.44), root[2] - wingSpan * 0.24];
          const tip: Vec3 = [root[0] + sign * wingSpan * 1.1, root[1] + wingSpan * (isAngel ? 0.16 : 0.32), root[2] - wingSpan * 0.42];

          builder.addLoft({
            rings: [
              { center: root, rx: 0.032 * scaleH, rz: 0.026 * scaleH, vCoord: 0.0, influences: rootInf },
              { center: elbow, rx: 0.026 * scaleH, rz: 0.02 * scaleH, vCoord: 0.5, influences: wingFullInf },
              { center: tip, rx: 0.01 * scaleH, rz: 0.009 * scaleH, vCoord: 1.0, influences: wingFullInf },
            ],
            radialSegments: isLowWings ? 4 : 6,
            uvRect: uvBack,
            capStart: true,
            capEnd: true,
            hintNormal: [0, 0, -1],
            fallbackBoneIndex: wingBone,
          });

          const vaneCount = isLowWings ? (isAngel ? 5 : 4) : isAngel ? 8 : 5;
          const vaneWidthBoost = isLowWings ? 1.28 : 1.0;
          for (let f = 0; f < vaneCount; f++) {
            const t = (f + 0.3) / vaneCount;
            const anchor = t < 0.45 ? lerp3(root, elbow, t / 0.45) : lerp3(elbow, tip, (t - 0.45) / 0.55);
            const fLen = wingSpan * (isAngel ? 0.46 + 0.34 * Math.sin(t * Math.PI * 0.85) : 0.48 + 0.24 * (1 - t));
            const spreadX = sign * (0.2 + t * 0.62) * fLen * 0.52;
            const dropY = -fLen * (isAngel ? 0.9 - t * 0.28 : 0.8 - t * 0.22);
            const sweptZ = -fLen * 0.26;
            const featherTip: Vec3 = [anchor[0] + spreadX, anchor[1] + dropY, anchor[2] + sweptZ];
            const vaneAnchorInf: SkinInfluence[] =
              t < 0.2 && wingBone !== chestBone
                ? [
                    { boneIndex: chestBone, weight: 0.15 },
                    { boneIndex: wingBone, weight: 0.85 },
                  ]
                : wingFullInf;

            builder.addLoft({
              rings: [
                { center: anchor, rx: (isAngel ? 0.056 : 0.068) * vaneWidthBoost * scaleH, rz: 0.011 * scaleH, vCoord: 0.0, influences: vaneAnchorInf },
                { center: lerp3(anchor, featherTip, 0.52), rx: (isAngel ? 0.064 : 0.082) * vaneWidthBoost * scaleH, rz: 0.009 * scaleH, vCoord: 0.55, influences: wingFullInf },
                { center: featherTip, rx: 0.008 * scaleH, rz: 0.005 * scaleH, vCoord: 1.0, influences: wingFullInf },
              ],
              radialSegments: isLowWings ? 4 : 5,
              uvRect: uvBack,
              capStart: !isLowWings,
              capEnd: true,
              hintNormal: [0, 0, -1],
              fallbackBoneIndex: wingBone,
            });
          }
        }
      }

      builder.endPart();
    }
  }
}
