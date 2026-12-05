import { isHairBlockedByHeadFamily } from '../domain/headgearRules';
import type {
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  Vec3,
} from '../domain/types';
import { ATLAS_REGIONS, ORGANIC_SKIN_SUBREGIONS } from '../textures/atlasLayout';
import { getDetailSegments } from './body';
import { buildHairGeometry } from './hair';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { clamp, lerp } from './math';
import { buildSkeletalSkullGeometry } from './skeletonBody';

/**
 * Generates anatomically sculpted parametric heads across 8 head families
 * (human, elf, orc, bovine, feline, reptilian, skeletal, mechanical),
 * with recessed eye sockets, zygomatic cheekbones, brow ridges,
 * integrated 3D sculpted noses (zero boxes!), contoured ears (9 styles),
 * orc tusks, 3D sculpted beards/facial hair, and delegates 23 hairstyles to hair.ts.
 */
export function buildHeadAndHairGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  skel: CompiledSkeleton,
): void {
  const seg = getDetailSegments(def.visual.topologyDetail);
  const f = def.facial;
  const headBoneIndex =
    'head_primary/head' in skel.idToIndex ? skel.idToIndex['head_primary/head'] : 0;
  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];

  const headBone = skel.bones[headBoneIndex];
  const cx = headBone ? headBone.head[0] : 0;
  const cz = headBone ? headBone.head[2] : 0;
  const cy = morph.metrics.headCenterY;
  const rx = morph.metrics.headRadiusX;
  const ry = morph.metrics.headRadiusY;
  const rz = morph.metrics.headRadiusZ;

  // --- 1. 10-RING SCULPTED ANATOMICAL CRANIUM ---
  const family = f.headFamily;
  const familyExp =
    family === 'mechanical'
      ? 0.62
      : family === 'bovine' || family === 'orc'
        ? 0.84
        : family === 'skeletal' || family === 'reptilian'
          ? 0.88
          : 0.96;

  const jawScale = clamp(f.jawWidth, 0.6, 1.45);
  const chinScale = clamp(f.chinLength ?? 1.0, 0.65, 1.4);
  const cheek = clamp(f.cheekboneProminence ?? 0.38, 0, 1);
  const brow = clamp(f.browRidge, 0, 1);
  const isNarrowChin = family === 'elf' || family === 'feline' || family === 'skeletal';
  const chinW = (isNarrowChin ? 0.32 : family === 'orc' ? 0.5 : 0.39) * jawScale;

  // Helper: subtle recessed eye sockets + sculpted face planes on middle rings
  const makeFaceMod = (
    orbitDepth: number,
    cheekLift: number,
    browBoost: number,
    jawFlare: number,
  ) => {
    return (theta: number) => {
      const front = Math.max(0, Math.cos(theta));
      const absSin = Math.abs(Math.sin(theta));
      // Orbit hollows sit around ±28 degrees from front center
      const eyeRegion = Math.exp(-Math.pow((absSin - 0.44) / 0.22, 2)) * front;
      // Zygomatic cheekbones sit around ±52 degrees
      const cheekRegion = Math.exp(-Math.pow((absSin - 0.72) / 0.24, 2)) * Math.pow(front, 0.6);
      // Occipital curve at back of skull
      const back = Math.max(0, -Math.cos(theta));
      return (
        1 -
        eyeRegion * orbitDepth +
        cheekRegion * cheekLift +
        Math.pow(front, 2) * browBoost +
        absSin * jawFlare +
        back * 0.04
      );
    };
  };

  const rings: LoftRing[] = [
    // 0: Chin tip (tapered forward & shaped by chinLength)
    {
      center: [
        cx,
        cy - ry * (0.94 + (chinScale - 1) * 0.2),
        cz + rz * (family === 'bovine' ? 0.2 : 0.14),
      ],
      rx: rx * chinW * 0.78,
      rz: rz * 0.42,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.04,
      influences: headInf,
    },
    // 1: Lower jaw / chin plane
    {
      center: [cx, cy - ry * 0.74, cz + rz * (family === 'bovine' ? 0.18 : 0.1)],
      rx: rx * (isNarrowChin ? 0.58 : 0.68) * (0.72 + jawScale * 0.28),
      rz: rz * 0.68,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.14,
      profileMod: makeFaceMod(0, 0.02, 0.04, 0.04),
      influences: headInf,
    },
    // 2: Mouth & mandibular corner
    {
      center: [cx, cy - ry * 0.46, cz + rz * (family === 'bovine' ? 0.14 : 0.07)],
      rx: rx * (family === 'skeletal' ? 0.66 : 0.8) * (0.74 + jawScale * 0.26),
      rz: rz * 0.84,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.27,
      profileMod: makeFaceMod(0, 0.03 + cheek * 0.04, 0.06, 0.03),
      influences: headInf,
    },
    // 3: Cheekbones & upper lip / sub-nasal plane
    {
      center: [cx, cy - ry * 0.18, cz + rz * 0.04],
      rx: rx * (family === 'skeletal' ? 0.92 : 0.94),
      rz: rz * 0.94,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.41,
      profileMod: makeFaceMod(0.02, 0.05 + cheek * 0.13, 0.05, 0),
      influences: headInf,
    },
    // 4: Eye socket / orbital plane (recessed orbits make painted eyes look truly 3D!)
    {
      center: [cx, cy + ry * 0.06, cz + rz * 0.01],
      rx: rx * 0.98,
      rz: rz * 0.97,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.54,
      profileMod: makeFaceMod(
        family === 'skeletal' ? 0.16 : 0.065,
        0.04 + cheek * 0.08,
        0.03,
        0,
      ),
      influences: headInf,
    },
    // 5: Brow ridge & temple plane
    {
      center: [cx, cy + ry * 0.28, cz],
      rx: rx * 1.01,
      rz: rz * 1.0,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.66,
      profileMod: makeFaceMod(0.01, 0.02, 0.05 + brow * 0.15, 0),
      influences: headInf,
    },
    // 6: Forehead slope
    {
      center: [cx, cy + ry * 0.54, cz - rz * 0.02],
      rx: rx * 0.98,
      rz: rz * 0.98,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.78,
      influences: headInf,
    },
    // 7: Upper cranium dome
    {
      center: [cx, cy + ry * 0.8, cz - rz * 0.04],
      rx: rx * 0.84,
      rz: rz * 0.86,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.9,
      influences: headInf,
    },
    // 8: Crown apex
    {
      center: [cx, cy + ry * 0.99, cz - rz * 0.05],
      rx: rx * 0.42,
      rz: rz * 0.44,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.99,
      influences: headInf,
    },
  ];

  builder.beginPart('head_cranium', 'Cabeça', 'head_primary', 'head');
  if (family === 'skeletal') {
    buildSkeletalSkullGeometry(
      builder,
      def,
      headBoneIndex,
      [cx, cy, cz],
      [rx, ry, rz],
      seg.headRadial,
    );
  } else if (family === 'bovine') {
    const neckBoneIndex =
      'head_primary/neck' in skel.idToIndex ? skel.idToIndex['head_primary/neck'] : headBoneIndex;
    const chestBoneIndex =
      'torso_main/chest' in skel.idToIndex ? skel.idToIndex['torso_main/chest'] : neckBoneIndex;
    buildBovineHeadGeometry(
      builder,
      def,
      morph,
      headBoneIndex,
      neckBoneIndex,
      chestBoneIndex,
      [cx, cy, cz],
      [rx, ry, rz],
      seg.headRadial,
    );
  } else {
    builder.addLoft({
      rings,
      radialSegments: seg.headRadial,
      uvRect: ATLAS_REGIONS.face.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });
  }

  // --- 2. INTEGRATED 3D SCULPTED SNOUT OR NOSE (ZERO BOXES!) ---
  const hasSnout =
    family === 'feline' ||
    family === 'reptilian' ||
    (family !== 'bovine' && (f.noseStyle === 'snout' || f.snoutLength > 0.22));

  if (hasSnout && family !== 'mechanical' && family !== 'skeletal') {
    const snoutLen =
      rz *
      (family === 'reptilian'
        ? 0.72 + f.snoutLength * 0.52
        : family === 'feline'
          ? 0.34 + f.snoutLength * 0.32
          : f.snoutLength * 0.52);
    const snoutY = cy - ry * (family === 'feline' ? 0.24 : 0.26);
    const snoutBaseZ = cz + rz * 0.6;
    const snoutW =
      rx * (family === 'feline' ? 0.4 : 0.46) * clamp(f.noseWidth ?? 1, 0.6, 1.5);
    const snoutH = ry * (family === 'feline' ? 0.24 : 0.26);

    const snoutRings: LoftRing[] = [
      {
        center: [cx, snoutY + snoutH * 0.12, snoutBaseZ],
        rx: snoutW,
        rz: snoutH,
        exponent: 0.82,
        vCoord: 0.14,
        influences: headInf,
      },
      {
        center: [cx, snoutY - snoutH * 0.04, snoutBaseZ + snoutLen * 0.55],
        rx: snoutW * (family === 'reptilian' ? 0.74 : 0.88),
        rz: snoutH * 0.84,
        exponent: 0.76,
        vCoord: 0.5,
        influences: headInf,
      },
      {
        center: [cx, snoutY - snoutH * 0.1, snoutBaseZ + snoutLen],
        rx: snoutW * (family === 'reptilian' ? 0.5 : 0.76),
        rz: snoutH * (family === 'feline' ? 0.6 : 0.72),
        exponent: 0.72,
        vCoord: 0.88,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: snoutRings,
      radialSegments: Math.max(6, seg.limbRadial),
      uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: headBoneIndex,
    });
  } else if (family !== 'mechanical' && family !== 'skeletal' && family !== 'bovine' && f.noseStyle !== 'flat') {
    // Sculpted 4-station triangular/bridged anatomical nose (embedded seamlessly into face!)
    const nW = clamp(f.noseWidth ?? 1, 0.6, 1.5);
    const nL = clamp(f.noseLength ?? 1, 0.65, 1.45);
    const nP = clamp(f.noseProjection ?? 1, 0.5, 1.6);

    const isAquiline = f.noseStyle === 'aquiline';
    const isButton = f.noseStyle === 'button' || f.noseStyle === 'snub';
    const isBroad = f.noseStyle === 'broad';
    const isLong = f.noseStyle === 'long';

    const bridgeTopY = cy + ry * 0.08;
    const tipY = cy - ry * ((isLong ? 0.24 : isButton ? 0.14 : 0.19) * nL);
    const baseZ = cz + rz * 0.9;
    const proj = rz * (isButton ? 0.13 : isAquiline ? 0.2 : 0.16) * nP;
    const widthBase = rx * (isBroad ? 0.17 : isButton ? 0.11 : 0.13) * nW;

    const faceUv = ATLAS_REGIONS.face.uv;
    const fw = faceUv.u1 - faceUv.u0;
    const fh = faceUv.v1 - faceUv.v0;
    const noseUv = {
      u0: faceUv.u0 + fw * 0.475,
      u1: faceUv.u0 + fw * 0.525,
      v0: faceUv.v0 + fh * 0.38,
      v1: faceUv.v0 + fh * 0.53,
    };

    const noseRings: LoftRing[] = [
      // Root between eyes (embedded cleanly into brow)
      {
        center: [cx, bridgeTopY, baseZ - rz * 0.04],
        rx: widthBase * 0.42,
        rz: rz * 0.055,
        exponent: 0.85,
        vCoord: 1.0,
        influences: headInf,
      },
      // Nasal bridge (hump if aquiline, gentle scoop if button/snub)
      {
        center: [
          cx,
          lerp(bridgeTopY, tipY, 0.48),
          baseZ + proj * (isAquiline ? 0.82 : isButton ? 0.42 : 0.58),
        ],
        rx: widthBase * 0.62,
        rz: rz * 0.075 * nP,
        exponent: 0.78,
        vCoord: 0.62,
        influences: headInf,
      },
      // Nasal tip & alar wings
      {
        center: [cx, tipY + (isButton ? ry * 0.02 : 0), baseZ + proj * 0.92],
        rx: widthBase * (isBroad ? 1.12 : 0.9),
        rz: rz * 0.075 * nP,
        exponent: 0.78,
        vCoord: 0.25,
        influences: headInf,
      },
      // Columella tuck under tip into philtrum
      {
        center: [cx, tipY - ry * 0.05, baseZ + proj * 0.14],
        rx: widthBase * 0.58,
        rz: rz * 0.045,
        exponent: 0.85,
        vCoord: 0.0,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: noseRings,
      radialSegments: 6,
      uvRect: noseUv,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });
  }

  // Orc / Monster sculpted lower tusks
  if (family === 'orc' || f.mouthStyle === 'fangs') {
    for (const s of [-1, 1]) {
      const tBase: Vec3 = [cx + s * rx * 0.24, cy - ry * 0.54, cz + rz * 0.78];
      const tTip: Vec3 = [cx + s * rx * 0.28, cy - ry * 0.34, cz + rz * 0.94];
      builder.addLoft({
        rings: [
          { center: tBase, rx: rx * 0.065, rz: rx * 0.065, vCoord: 0, influences: headInf },
          { center: tTip, rx: rx * 0.015, rz: rx * 0.015, vCoord: 1, influences: headInf },
        ],
        radialSegments: 4,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBoneIndex,
      });
    }
  }

  // --- 3. SCULPTED CONTOURED EARS (9 STYLES, ZERO BOXES!) ---
  if (f.earStyle !== 'none') {
    const eScale = clamp(f.earScale ?? 1.0, 0.6, 1.5);
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const sock = morph.socketMap[`head_primary:ear_${side === 'left' ? 'l' : 'r'}`];
      const basePos: Vec3 = sock ? sock.position : [cx + sign * rx * 0.95, cy, cz - rz * 0.08];

      if (f.earStyle === 'feline') {
        // Pointed cat ears perched high on top-sides of cranium!
        const cBase: Vec3 = [cx + sign * rx * 0.58, cy + ry * 0.74, cz - rz * 0.02];
        const cMid: Vec3 = [cx + sign * rx * (0.76 * eScale), cy + ry * (1.16 * eScale), cz + rz * 0.04];
        const cTip: Vec3 = [cx + sign * rx * (0.86 * eScale), cy + ry * (1.42 * eScale), cz + rz * 0.06];
        builder.addLoft({
          rings: [
            { center: cBase, rx: rx * 0.24 * eScale, rz: rz * 0.16 * eScale, exponent: 0.78, vCoord: 0, influences: headInf },
            { center: cMid, rx: rx * 0.16 * eScale, rz: rz * 0.1 * eScale, exponent: 0.78, vCoord: 0.55, influences: headInf },
            { center: cTip, rx: rx * 0.03, rz: rz * 0.025, exponent: 0.9, vCoord: 1, influences: headInf },
          ],
          radialSegments: 5,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBoneIndex,
        });
      } else if (f.earStyle === 'bovine') {
        // Horizontal pointed leaf-shaped Minoan bull ears emerging directly below horn roots
        const earLen = rx * 0.78 * eScale;
        const earH = ry * 0.145 * eScale;
        const earD = rz * 0.175 * eScale;
        const earUv = family === 'bovine' ? ATLAS_REGIONS.hair.uv : ORGANIC_SKIN_SUBREGIONS.limbs.uv;
        builder.addLoft({
          rings: [
            {
              center: [basePos[0] - sign * rx * 0.08, basePos[1], basePos[2]],
              rx: earH * 0.78,
              rz: earD * 0.85,
              exponent: 0.78,
              vCoord: 0.0,
              color: [0.82, 0.82, 0.84],
              influences: headInf,
            },
            {
              center: [
                basePos[0] + sign * earLen * 0.42,
                basePos[1] - earLen * 0.04,
                basePos[2] - earLen * 0.06,
              ],
              rx: earH * 0.92,
              rz: earD * 1.15,
              exponent: 0.76,
              vCoord: 0.46,
              color: [0.92, 0.92, 0.95],
              profileMod: (theta) => {
                // Slightly flatter front-concave inner pinna facing forward
                const front = Math.max(0, Math.sin(theta));
                return 1 - front * 0.22;
              },
              influences: headInf,
            },
            {
              center: [
                basePos[0] + sign * earLen * 0.82,
                basePos[1] - earLen * 0.08,
                basePos[2] - earLen * 0.12,
              ],
              rx: earH * 0.44,
              rz: earD * 0.56,
              exponent: 0.82,
              vCoord: 0.82,
              color: [0.86, 0.86, 0.88],
              influences: headInf,
            },
            {
              center: [
                basePos[0] + sign * earLen * 1.04,
                basePos[1] - earLen * 0.1,
                basePos[2] - earLen * 0.16,
              ],
              rx: earH * 0.08,
              rz: earD * 0.12,
              exponent: 0.94,
              vCoord: 1.0,
              color: [0.76, 0.76, 0.78],
              influences: headInf,
            },
          ],
          radialSegments: 6,
          uvRect: earUv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
      } else if (
        f.earStyle === 'pointed' ||
        f.earStyle === 'long_elf' ||
        f.earStyle === 'goblin' ||
        f.earStyle === 'fin'
      ) {
        const lenMult =
          f.earStyle === 'long_elf'
            ? 0.95
            : f.earStyle === 'goblin'
              ? 0.85
              : 0.58;
        const earLen = rx * lenMult * eScale;
        const earLift = f.earStyle === 'goblin' ? -0.04 * earLen : 0.28 * earLen;
        const earR = ry * (f.earStyle === 'fin' ? 0.24 : 0.13) * eScale;
        builder.addLoft({
          rings: [
            { center: basePos, rx: earR * 0.55, rz: earR * 1.0, exponent: 0.82, vCoord: 0.0, influences: headInf },
            {
              center: [
                basePos[0] + sign * earLen * 0.52,
                basePos[1] + earLift * 0.52,
                basePos[2] - earLen * 0.22,
              ],
              rx: earR * 0.44,
              rz: earR * (f.earStyle === 'fin' ? 1.2 : 0.82),
              exponent: 0.84,
              vCoord: 0.55,
              influences: headInf,
            },
            {
              center: [
                basePos[0] + sign * earLen,
                basePos[1] + earLift,
                basePos[2] - earLen * 0.42,
              ],
              rx: earR * 0.12,
              rz: earR * 0.18,
              exponent: 0.92,
              vCoord: 1.0,
              influences: headInf,
            },
          ],
          radialSegments: 6,
          uvRect: f.earStyle === 'fin' ? ATLAS_REGIONS.accent.uv : ORGANIC_SKIN_SUBREGIONS.limbs.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
      } else if (f.earStyle === 'mechanical') {
        // Tapered cylindrical audio/sensor pod + upright antenna
        const podR = ry * 0.2 * eScale;
        builder.addLoft({
          rings: [
            { center: basePos, rx: podR, rz: podR, exponent: 0.78, vCoord: 0, influences: headInf },
            { center: [basePos[0] + sign * rx * 0.22 * eScale, basePos[1], basePos[2]], rx: podR * 0.82, rz: podR * 0.82, exponent: 0.78, vCoord: 1, influences: headInf },
          ],
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.metal.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
        builder.addLoft({
          rings: [
            { center: [basePos[0] + sign * rx * 0.14 * eScale, basePos[1] + podR * 0.6, basePos[2]], rx: rx * 0.04, rz: rx * 0.04, vCoord: 0, influences: headInf },
            { center: [basePos[0] + sign * rx * 0.18 * eScale, basePos[1] + ry * 0.72 * eScale, basePos[2] - rz * 0.14], rx: rx * 0.02, rz: rx * 0.02, vCoord: 1, influences: headInf },
          ],
          radialSegments: 4,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBoneIndex,
        });
      } else {
        // Contoured curved human ear pinna (zero rectangular boxes!)
        const eH = ry * 0.22 * eScale;
        const eW = rx * 0.14 * eScale;
        builder.addLoft({
          rings: [
            { center: [basePos[0] - sign * rx * 0.03, basePos[1] - eH * 0.6, basePos[2]], rx: eW * 0.4, rz: eH * 0.26, exponent: 0.85, vCoord: 0.0, influences: headInf },
            { center: [basePos[0] + sign * eW * 0.75, basePos[1] - eH * 0.18, basePos[2] - rz * 0.08], rx: eW * 0.56, rz: eH * 0.48, exponent: 0.85, vCoord: 0.4, influences: headInf },
            { center: [basePos[0] + sign * eW * 0.82, basePos[1] + eH * 0.36, basePos[2] - rz * 0.12], rx: eW * 0.52, rz: eH * 0.5, exponent: 0.85, vCoord: 0.76, influences: headInf },
            { center: [basePos[0] + sign * eW * 0.12, basePos[1] + eH * 0.68, basePos[2] - rz * 0.04], rx: eW * 0.28, rz: eH * 0.22, exponent: 0.9, vCoord: 1.0, influences: headInf },
          ],
          radialSegments: 5,
          uvRect: ORGANIC_SKIN_SUBREGIONS.limbs.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBoneIndex,
        });
      }
    }
  }
  builder.endPart();

  // --- 4. 3D SCULPTED FACIAL HAIR / BEARD ---
  if (
    f.facialHair !== 'none' &&
    f.facialHair !== 'stubble' &&
    f.facialHair !== 'sideburns' &&
    def.style.faceMask === 'none' &&
    def.style.helmet !== 'knight_helm' &&
    def.style.helmet !== 'helmet_sci_fi'
  ) {
    buildFacialHairGeometry(builder, f.facialHair, cx, cy, cz, rx, ry, rz, jawScale, headBoneIndex);
  }

  // --- 5. SCALP-ANCHORED HAIR (23 HAIRSTYLES + 7 BANGS — suppressed on bovine/minotaur/horse heads) ---
  if (!isHairBlockedByHeadFamily(f.headFamily)) {
    buildHairGeometry(builder, def, morph, headBoneIndex, [cx, cy, cz], [rx, ry, rz], seg.headRadial);
  }
}

function buildFacialHairGeometry(
  builder: ProceduralMeshBuilder,
  style: CharacterDefinition['facial']['facialHair'],
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  jawScale: number,
  headBoneIndex: number,
): void {
  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];
  builder.beginPart(`facial_hair_${style}`, 'Barba', 'head_primary', 'hair');

  if (style === 'mustache' || style === 'full_beard' || style === 'wizard_beard') {
    for (const s of [-1, 1]) {
      builder.addLoft({
        rings: [
          { center: [cx, cy - ry * 0.34, cz + rz * 0.9], rx: rx * 0.09, rz: ry * 0.08, vCoord: 0, influences: headInf },
          { center: [cx + s * rx * 0.26, cy - ry * 0.38, cz + rz * 0.86], rx: rx * 0.1, rz: ry * 0.085, vCoord: 0.55, influences: headInf },
          { center: [cx + s * rx * 0.44, cy - ry * 0.48, cz + rz * 0.7], rx: rx * 0.04, rz: ry * 0.04, vCoord: 1, influences: headInf },
        ],
        radialSegments: 5,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBoneIndex,
      });
    }
  }

  if (style === 'goatee') {
    builder.addLoft({
      rings: [
        { center: [cx, cy - ry * 0.62, cz + rz * 0.72], rx: rx * 0.24, rz: rz * 0.2, exponent: 0.82, vCoord: 0, influences: headInf },
        { center: [cx, cy - ry * 0.98, cz + rz * 0.62], rx: rx * 0.2, rz: rz * 0.18, exponent: 0.82, vCoord: 0.55, influences: headInf },
        { center: [cx, cy - ry * 1.24, cz + rz * 0.52], rx: rx * 0.08, rz: rz * 0.08, exponent: 0.9, vCoord: 1, influences: headInf },
      ],
      radialSegments: 6,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });
  } else if (style === 'short_beard' || style === 'full_beard' || style === 'wizard_beard' || style === 'braided_beard') {
    const drop =
      style === 'wizard_beard'
        ? ry * 2.45
        : style === 'braided_beard'
          ? ry * 1.85
          : style === 'full_beard'
            ? ry * 1.38
            : ry * 1.04;
    const widthM = style === 'short_beard' ? 0.96 : 1.04;
    const beardRings: LoftRing[] = [
      {
        center: [cx, cy - ry * 0.34, cz + rz * 0.14],
        rx: rx * widthM * jawScale,
        rz: rz * 0.96,
        exponent: 0.84,
        twist: Math.PI,
        vCoord: 0.0,
        profileMod: (th) => 0.78 + 0.34 * Math.max(0, Math.cos(th)),
        influences: headInf,
      },
      {
        center: [cx, cy - ry * 0.82, cz + rz * 0.24],
        rx: rx * (style === 'short_beard' ? 0.78 : 0.9) * jawScale,
        rz: rz * 0.86,
        exponent: 0.82,
        twist: Math.PI,
        vCoord: 0.36,
        profileMod: (th) => 0.76 + 0.32 * Math.max(0, Math.cos(th)),
        influences: headInf,
      },
      {
        center: [cx, cy - drop * 0.72, cz + rz * 0.44],
        rx: rx * (style === 'braided_beard' ? 0.36 : 0.56) * jawScale,
        rz: rz * 0.44,
        exponent: 0.84,
        twist: Math.PI,
        vCoord: 0.72,
        influences: headInf,
      },
      {
        center: [cx, cy - drop, cz + rz * 0.4],
        rx: rx * (style === 'wizard_beard' ? 0.14 : 0.22),
        rz: rz * 0.16,
        exponent: 0.9,
        twist: Math.PI,
        vCoord: 1.0,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: beardRings,
      radialSegments: 8,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });
  }

  builder.endPart();
}

/**
 * Dedicated single-piece sculpted Minoan Bull's Head (bovine family):
 * - Broad flat-topped poll between the lyre horn bases
 * - Wide angular supraorbital brow & forward-angled bovine eye planes
 * - Long chiseled tapered triangular bull chamfron (sloping straight down in profile)
 * - Compact squared forward-projecting rhinarium muzzle pad & tucked lower jaw (zero detached potato cylinder!)
 * - Scalloped dark furred bull neck ruff blending seamlessly onto human/minotaur shoulders
 */
function buildBovineHeadGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  headBoneIndex: number,
  neckBoneIndex: number,
  chestBoneIndex: number,
  center: Vec3,
  radii: Vec3,
  radialSegments: number,
): void {
  const [cx, cy, cz] = center;
  const [rx, ry, rz] = radii;
  const f = def.facial;
  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];
  const snoutBoost = clamp(f.snoutLength, 0.2, 1.5);
  const jawScale = clamp(f.jawWidth, 0.7, 1.45);
  const brow = clamp(f.browRidge, 0, 1);

  // Sculpted angular bovine cross-section: flat chamfered nasal bridge, prominent orbital rims, tucked cheeks
  const bovineMod = (
    chamfronFlat: number,
    cheekHollow: number,
    orbitRim: number,
    muzzleSquare: number,
  ) => {
    return (theta: number) => {
      const front = Math.max(0, Math.cos(theta));
      const back = Math.max(0, -Math.cos(theta));
      const absSin = Math.abs(Math.sin(theta));
      // Broad flattened front chamfron/muzzle plane (|sin| < 0.38)
      const bridgeCenter = Math.pow(front, 4);
      // Angular nasal/muzzle shoulder edges around ±32° (|sin| ~ 0.5)
      const muzzleCorner = Math.exp(-Math.pow((absSin - 0.48) / 0.18, 2)) * front;
      // Wide-set bovine orbital prominence around ±46° (|sin| ~ 0.72)
      const orbitFlare = Math.exp(-Math.pow((absSin - 0.72) / 0.18, 2)) * Math.pow(front, 0.5);
      // Hollowed lean cheeks on the lateral sides (|sin| ~ 0.88)
      const flankHollow = Math.exp(-Math.pow((absSin - 0.88) / 0.18, 2));
      return (
        1 -
        bridgeCenter * chamfronFlat +
        muzzleCorner * muzzleSquare +
        orbitFlare * orbitRim -
        flankHollow * cheekHollow -
        back * 0.06
      );
    };
  };

  const snoutFwd = 0.22 + snoutBoost * 0.2;
  const rings: LoftRing[] = [
    // 0: Flat compact bull jaw underside tucked cleanly behind muzzle (no pointy goat chin!)
    {
      center: [cx, cy - ry * 0.84, cz + rz * (0.05 + snoutFwd * 0.32)],
      rx: rx * 0.52 * (0.8 + jawScale * 0.18),
      rz: rz * 0.56,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.05,
      color: [0.74, 0.74, 0.78],
      influences: headInf,
    },
    // 1: Broad lower lip / chin base stepping cleanly forward
    {
      center: [cx, cy - ry * 0.7, cz + rz * (0.14 + snoutFwd * 0.64)],
      rx: rx * 0.62 * (0.8 + jawScale * 0.18),
      rz: rz * (0.76 + snoutFwd * 0.24),
      exponent: 0.78,
      twist: Math.PI,
      vCoord: 0.15,
      color: [0.84, 0.84, 0.88],
      profileMod: bovineMod(0.08, 0.05, 0, 0.08),
      influences: headInf,
    },
    // 2: Iconic chiseled wide forward-projecting Bovine Rhinarium / Muzzle Pad (vCoord = 0.26!)
    {
      center: [cx, cy - ry * 0.52, cz + rz * (0.2 + snoutFwd * 0.88)],
      rx: rx * 0.66 * (0.84 + jawScale * 0.14),
      rz: rz * (0.86 + snoutFwd * 0.32),
      exponent: 0.72,
      twist: Math.PI,
      vCoord: 0.26,
      color: [1.0, 1.0, 1.0],
      profileMod: bovineMod(0.12, 0.06, 0, 0.14),
      influences: headInf,
    },
    // 3: Upper nostril crest sloping cleanly up the bull chamfron
    {
      center: [cx, cy - ry * 0.3, cz + rz * (0.13 + snoutFwd * 0.58)],
      rx: rx * 0.72,
      rz: rz * (0.88 + snoutFwd * 0.18),
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.38,
      color: [0.98, 0.98, 1.0],
      profileMod: bovineMod(0.07, 0.08, 0.02, 0.08),
      influences: headInf,
    },
    // 4: Muscular mid-face & tapered bull nasal bridge
    {
      center: [cx, cy - ry * 0.04, cz + rz * (0.06 + snoutFwd * 0.26)],
      rx: rx * 0.88,
      rz: rz * (0.9 + snoutFwd * 0.08),
      exponent: 0.8,
      twist: Math.PI,
      vCoord: 0.5,
      color: [0.96, 0.96, 0.98],
      profileMod: bovineMod(0.05, 0.06, 0.06, 0.04),
      influences: headInf,
    },
    // 5: Broad Forward-Facing Bovine Orbital Plane (vCoord = 0.60 — eyes face cleanly forward/3-4!)
    {
      center: [cx, cy + ry * 0.18, cz + rz * 0.02],
      rx: rx * 1.06,
      rz: rz * 0.92,
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.6,
      color: [1.0, 1.0, 1.0],
      profileMod: bovineMod(0.05, 0.02, 0.08 + brow * 0.04, 0.05),
      influences: headInf,
    },
    // 6: Heavy Supraorbital Brow & Broad Squared Bull Forehead
    {
      center: [cx, cy + ry * 0.44, cz - rz * 0.02],
      rx: rx * 1.05,
      rz: rz * 0.9,
      exponent: 0.76,
      twist: Math.PI,
      vCoord: 0.72,
      color: [0.98, 0.98, 1.0],
      profileMod: bovineMod(0.08, 0.0, 0.08 + brow * 0.05, 0.04),
      influences: headInf,
    },
    // 7: Broad Flat-Topped Bull Poll (horn-root plane — rounded back without box overhang)
    {
      center: [cx, cy + ry * 0.68, cz - rz * 0.05],
      rx: rx * 0.94,
      rz: rz * 0.82,
      exponent: 0.78,
      twist: Math.PI,
      vCoord: 0.85,
      color: [0.94, 0.94, 0.96],
      influences: headInf,
    },
    // 8: Flat Poll Crest between the horns
    {
      center: [cx, cy + ry * 0.84, cz - rz * 0.06],
      rx: rx * 0.74,
      rz: rz * 0.64,
      exponent: 0.8,
      twist: Math.PI,
      vCoord: 0.95,
      color: [0.92, 0.92, 0.95],
      influences: headInf,
    },
    // 9: Crown Cap
    {
      center: [cx, cy + ry * 0.91, cz - rz * 0.07],
      rx: rx * 0.36,
      rz: rz * 0.32,
      exponent: 0.84,
      twist: Math.PI,
      vCoord: 0.99,
      color: [0.9, 0.9, 0.94],
      influences: headInf,
    },
  ];

  builder.addLoft({
    rings,
    radialSegments: Math.max(12, radialSegments),
    uvRect: ATLAS_REGIONS.face.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: headBoneIndex,
  });

  // Sculpted Dark Furred Bovine Neck Ruff / Dewlap draped cleanly onto chest & shoulders (zero skin gap!)
  const torsoTopY = morph.metrics.torsoTopY;
  const neckTopY = cy - ry * 0.34;
  const neckUpperY = lerp(torsoTopY, neckTopY, 0.62);
  const neckBaseY = torsoTopY + ry * 0.02;
  const hasTop = def.style.top !== 'none';
  const ruffBotY = torsoTopY - ry * (hasTop ? 0.14 : 0.34);
  const neckR = clamp(rx * 0.64 * (def.proportions.neckThickness ?? 1.0), 0.06, rx * 1.04);
  const ruffMod = (jagged: number, frontFlare: number) => (theta: number) => {
    const front = Math.max(0, Math.cos(theta));
    const tuft = Math.sin(theta * 9) * jagged;
    return 1 + Math.pow(front, 2) * frontFlare + tuft;
  };

  builder.addLoft({
    rings: [
      {
        center: [cx, ruffBotY, cz + rz * (hasTop ? 0.0 : 0.06)],
        rx: neckR * (hasTop ? 0.92 : 1.38),
        rz: neckR * (hasTop ? 0.92 : 1.2),
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 0.0,
        color: [0.8, 0.8, 0.84],
        profileMod: ruffMod(hasTop ? 0.015 : 0.055, hasTop ? 0.04 : 0.16),
        influences: [
          { boneIndex: chestBoneIndex, weight: 0.85 },
          { boneIndex: neckBoneIndex, weight: 0.15 },
        ],
      },
      {
        center: [cx, neckBaseY, cz + rz * 0.01],
        rx: neckR * (hasTop ? 1.04 : 1.18),
        rz: neckR * (hasTop ? 1.02 : 1.12),
        exponent: 0.88,
        twist: Math.PI,
        vCoord: 0.34,
        color: [0.88, 0.88, 0.92],
        profileMod: ruffMod(hasTop ? 0.02 : 0.035, hasTop ? 0.04 : 0.08),
        influences: [
          { boneIndex: chestBoneIndex, weight: 0.55 },
          { boneIndex: neckBoneIndex, weight: 0.45 },
        ],
      },
      {
        center: [cx, neckUpperY, cz - rz * 0.02],
        rx: neckR * 1.02,
        rz: neckR * 1.02,
        exponent: 0.9,
        twist: Math.PI,
        vCoord: 0.68,
        color: [0.92, 0.92, 0.95],
        profileMod: ruffMod(0.02, 0.04),
        influences: [
          { boneIndex: neckBoneIndex, weight: 0.72 },
          { boneIndex: headBoneIndex, weight: 0.28 },
        ],
      },
      {
        center: [cx, neckTopY, cz - rz * 0.04],
        rx: neckR * 0.9,
        rz: neckR * 0.9,
        exponent: 0.92,
        twist: Math.PI,
        vCoord: 1.0,
        color: [0.88, 0.88, 0.92],
        influences: [
          { boneIndex: headBoneIndex, weight: 0.65 },
          { boneIndex: neckBoneIndex, weight: 0.35 },
        ],
      },
    ],
    radialSegments: Math.max(12, radialSegments),
    uvRect: ATLAS_REGIONS.hair.uv,
    capStart: true,
    capEnd: false,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: neckBoneIndex,
  });
}
