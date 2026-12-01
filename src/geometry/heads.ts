import { createSeededStream } from '../domain/prng';
import type {
  CharacterDefinition,
  CompiledSkeleton,
  ResolvedMorphology,
  Vec3,
} from '../domain/types';
import { ATLAS_REGIONS } from '../textures/atlasLayout';
import { getDetailSegments } from './body';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { clamp, lerp } from './math';

/**
 * Generates parametric head families (human, bovine, elf_orc, skeletal, mechanical),
 * ears, sculpted nose/snout, and scalp-anchored hair masses (docs/05-face-hair.md).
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

  // --- 1. CRANIUM & FACE PROFILE ---
  const familyExp =
    f.headFamily === 'mechanical'
      ? 0.62
      : f.headFamily === 'bovine'
        ? 0.82
        : f.headFamily === 'skeletal'
          ? 0.88
          : 0.96;

  const jawScale = clamp(f.jawWidth, 0.6, 1.5);
  const brow = clamp(f.browRidge, 0, 1);

  const rings: LoftRing[] = [
    // Chin / Jaw base
    {
      center: [cx, cy - ry * 0.96, cz + rz * (f.headFamily === 'bovine' ? 0.18 : 0.08)],
      rx: rx * 0.42 * jawScale,
      rz: rz * 0.46,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.04,
      influences: headInf,
    },
    // Jawline / Mouth plane
    {
      center: [cx, cy - ry * 0.56, cz + rz * (f.headFamily === 'bovine' ? 0.14 : 0.05)],
      rx: rx * (f.headFamily === 'skeletal' ? 0.66 : 0.78) * (0.72 + jawScale * 0.28),
      rz: rz * 0.82,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.24,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        return 1 + front * (f.headFamily === 'skeletal' ? 0.1 : 0.06);
      },
      influences: headInf,
    },
    // Cheekbones / Nose base
    {
      center: [cx, cy - ry * 0.12, cz + rz * 0.02],
      rx: rx * (f.headFamily === 'skeletal' ? 0.94 : 0.96),
      rz: rz * 0.98,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.46,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        const cheek = Math.pow(Math.abs(Math.sin(theta)), 2) * Math.max(0, Math.cos(theta));
        return 1 + front * 0.06 + cheek * (f.headFamily === 'skeletal' ? 0.12 : 0.04);
      },
      influences: headInf,
    },
    // Eye orbit / Brow ridge
    {
      center: [cx, cy + ry * 0.24, cz],
      rx: rx * 1.02,
      rz: rz * 1.0,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.66,
      profileMod: (theta) => {
        const front = Math.max(0, Math.cos(theta));
        return 1 + front * (0.04 + brow * 0.14);
      },
      influences: headInf,
    },
    // Forehead / Upper cranium
    {
      center: [cx, cy + ry * 0.66, cz - rz * 0.03],
      rx: rx * 0.94,
      rz: rz * 0.94,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.84,
      influences: headInf,
    },
    // Crown top
    {
      center: [cx, cy + ry * 0.98, cz - rz * 0.05],
      rx: rx * 0.46,
      rz: rz * 0.48,
      exponent: familyExp,
      twist: Math.PI,
      vCoord: 0.98,
      influences: headInf,
    },
  ];

  builder.beginPart('head_cranium', 'Cabeça', 'head_primary', 'head');
  builder.addLoft({
    rings,
    radialSegments: seg.headRadial,
    uvRect: ATLAS_REGIONS.face.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: headBoneIndex,
  });

  // --- 2. SNOUT / MUZZLE OR SCULPTED NOSE ---
  if (f.headFamily === 'bovine' || f.snoutLength > 0.2) {
    const snoutLen = rz * (f.headFamily === 'bovine' ? 0.68 + f.snoutLength * 0.48 : f.snoutLength * 0.55);
    const snoutY = cy - ry * (f.headFamily === 'bovine' ? 0.34 : 0.22);
    const snoutBaseZ = cz + rz * 0.62;
    const snoutW = rx * (f.headFamily === 'bovine' ? 0.62 : 0.44);
    const snoutH = ry * (f.headFamily === 'bovine' ? 0.38 : 0.26);

    const snoutRings: LoftRing[] = [
      {
        center: [cx, snoutY + snoutH * 0.12, snoutBaseZ],
        rx: snoutW,
        rz: snoutH,
        exponent: 0.78,
        vCoord: 0.15,
        influences: headInf,
      },
      {
        center: [cx, snoutY - snoutH * 0.04, snoutBaseZ + snoutLen * 0.6],
        rx: snoutW * 0.88,
        rz: snoutH * 0.86,
        exponent: 0.72,
        vCoord: 0.48,
        influences: headInf,
      },
      {
        center: [cx, snoutY - snoutH * 0.12, snoutBaseZ + snoutLen],
        rx: snoutW * 0.76,
        rz: snoutH * 0.74,
        exponent: 0.66,
        vCoord: 0.85,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: snoutRings,
      radialSegments: Math.max(6, seg.limbRadial),
      uvRect: ATLAS_REGIONS.skin.uv,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: headBoneIndex,
    });
  } else if (f.headFamily === 'human' || f.headFamily === 'elf_orc') {
    // Subtle stylized PS1 nose bridge aligned cleanly with face plane
    const noseY = cy - ry * 0.1;
    const noseZ = cz + rz * 0.96;
    const noseW = rx * 0.11;
    const noseH = ry * 0.14;
    const noseD = rz * 0.14;
    builder.addBox(
      [cx, noseY, noseZ + noseD * 0.14],
      [noseW * 0.65, noseH * 0.65, noseD * 0.55],
      ATLAS_REGIONS.skin.uv,
      headInf,
      headBoneIndex,
    );
  }

  // --- 3. EARS (human, pointed, bovine, mechanical) ---
  if (f.earStyle !== 'none') {
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? 1 : -1;
      const sock = morph.socketMap[`head_primary:ear_${side === 'left' ? 'l' : 'r'}`];
      const basePos: Vec3 = sock
        ? sock.position
        : [cx + sign * rx * 0.95, cy, cz - rz * 0.08];

      if (f.earStyle === 'pointed' || f.earStyle === 'bovine') {
        const earLen = rx * (f.earStyle === 'bovine' ? 0.75 : 0.62);
        const earLift = f.earStyle === 'bovine' ? -0.15 * earLen : 0.26 * earLen;
        const earR = ry * (f.earStyle === 'bovine' ? 0.17 : 0.13);
        const earRings: LoftRing[] = [
          {
            center: basePos,
            rx: earR * 0.65,
            rz: earR * 1.0,
            exponent: 0.85,
            vCoord: 0.0,
            influences: headInf,
          },
          {
            center: [basePos[0] + sign * earLen * 0.55, basePos[1] + earLift * 0.5, basePos[2] - earLen * 0.15],
            rx: earR * 0.52,
            rz: earR * 0.82,
            exponent: 0.88,
            vCoord: 0.55,
            influences: headInf,
          },
          {
            center: [basePos[0] + sign * earLen, basePos[1] + earLift, basePos[2] - earLen * 0.28],
            rx: earR * 0.15,
            rz: earR * 0.22,
            exponent: 0.95,
            vCoord: 1.0,
            influences: headInf,
          },
        ];
        builder.addLoft({
          rings: earRings,
          radialSegments: 5,
          uvRect: ATLAS_REGIONS.skin.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
      } else if (f.earStyle === 'mechanical') {
        // Sensor dish / antenna pod on side of head
        builder.addBox(
          [basePos[0] + sign * rx * 0.14, basePos[1], basePos[2]],
          [rx * 0.14, ry * 0.2, rz * 0.2],
          ATLAS_REGIONS.metal.uv,
          headInf,
          headBoneIndex,
        );
      } else {
        // Subtle stylized human ear
        builder.addBox(
          [basePos[0] + sign * rx * 0.08, basePos[1] - ry * 0.04, basePos[2]],
          [rx * 0.09, ry * 0.16, rz * 0.11],
          ATLAS_REGIONS.skin.uv,
          headInf,
          headBoneIndex,
        );
      }
    }
  }
  builder.endPart();

  // --- 4. SCALP-ANCHORED HAIR MASSES (suppressed when enclosed knight_helm or hood is worn) ---
  const hairSuppressed = def.style.helmet === 'knight_helm' || def.style.helmet === 'hood';
  if (f.hairStyle !== 'none' && !hairSuppressed) {
    buildHairGeometry(builder, def, morph, headBoneIndex, [cx, cy, cz], [rx, ry, rz], seg.headRadial);
  }
}

function buildHairGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  morph: ResolvedMorphology,
  headBoneIndex: number,
  headCenter: Vec3,
  headR: Vec3,
  limbRadial: number,
): void {
  const [cx, cy, cz] = headCenter;
  const [rx, ry, rz] = headR;
  const style = def.facial.hairStyle;
  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];
  const rng = createSeededStream(def.seed, 'hair', 'head_primary', style);

  builder.beginPart(`hair_${style}`, 'Cabelo', 'head_primary', 'hair');

  // Scalp shell base for cropped / bob / spiky / ponytail styles
  if (style === 'short_crop' || style === 'bob' || style === 'spiky' || style === 'ponytail') {
    const backDrop = style === 'bob' ? -ry * 0.56 : style === 'short_crop' ? ry * 0.1 : ry * 0.02;
    const capRings: LoftRing[] = [
      {
        center: [cx, cy + backDrop, cz - rz * 0.16],
        rx: rx * (style === 'bob' ? 1.2 : 1.15),
        rz: rz * (style === 'bob' ? 1.1 : 1.04),
        exponent: 0.88,
        twist: Math.PI,
        vCoord: 0.0,
        profileMod: (theta) => {
          // Open front face so eyes & nose are never occluded!
          const front = Math.max(0, Math.cos(theta));
          return 1 - front * (style === 'bob' ? 0.3 : 0.24);
        },
        influences: headInf,
      },
      {
        center: [cx, cy + ry * 0.48, cz - rz * 0.03],
        rx: rx * 1.15,
        rz: rz * 1.1,
        exponent: 0.88,
        twist: Math.PI,
        vCoord: 0.48,
        profileMod: (theta) => {
          const front = Math.max(0, Math.cos(theta));
          return 1 - front * 0.02;
        },
        influences: headInf,
      },
      {
        center: [cx, cy + ry * 0.88, cz - rz * 0.03],
        rx: rx * 1.08,
        rz: rz * 1.08,
        exponent: 0.86,
        twist: Math.PI,
        vCoord: 0.82,
        influences: headInf,
      },
      {
        center: [cx, cy + ry * 1.16, cz - rz * 0.04],
        rx: rx * 0.48,
        rz: rz * 0.5,
        exponent: 0.92,
        twist: Math.PI,
        vCoord: 1.0,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: capRings,
      radialSegments: Math.max(6, limbRadial + 1),
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });

    // Stylized front hair bangs/fringe tuft on forehead (gives crisp PS1 JRPG hero read!)
    if (style === 'short_crop' || style === 'bob') {
      builder.addBox(
        [cx, cy + ry * 0.62, cz + rz * 0.88],
        [rx * 0.68, ry * 0.16, rz * 0.24],
        ATLAS_REGIONS.hair.uv,
        headInf,
        headBoneIndex,
      );
    }
  }

  if (style === 'spiky') {
    // Stylized PS1 JRPG hair spikes radiating from crown
    const spikeCount = def.visual.topologyDetail === 'low' ? 5 : 7;
    for (let i = 0; i < spikeCount; i++) {
      const frac = i / Math.max(1, spikeCount - 1);
      const angle = lerp(-1.1, 1.1, frac) + rng.signed() * 0.08;
      const pitch = lerp(0.25, 0.95, Math.abs(frac - 0.5) * 1.4);
      const spikeLen = ry * (0.58 + rng.next() * 0.25);
      const base: Vec3 = [
        cx + Math.sin(angle) * rx * 0.72,
        cy + ry * (0.62 + (1 - Math.abs(frac - 0.5)) * 0.28),
        cz + Math.cos(angle) * rz * 0.25 - rz * 0.1,
      ];
      const tip: Vec3 = [
        base[0] + Math.sin(angle) * spikeLen * 0.72,
        base[1] + spikeLen * (0.65 - pitch * 0.3),
        base[2] - spikeLen * 0.25,
      ];
      const r = rx * 0.22;
      builder.addLoft({
        rings: [
          { center: base, rx: r, rz: r * 0.8, vCoord: 0, influences: headInf },
          { center: tip, rx: r * 0.14, rz: r * 0.14, vCoord: 1, influences: headInf },
        ],
        radialSegments: 4,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBoneIndex,
      });
    }
  } else if (style === 'mohawk' || style === 'long_mane') {
    const isMane = style === 'long_mane';
    const crestRings: LoftRing[] = [
      {
        center: [cx, cy + ry * 0.55, cz + rz * 0.56],
        rx: rx * (isMane ? 0.34 : 0.2),
        rz: ry * (isMane ? 0.26 : 0.22),
        exponent: 0.75,
        vCoord: 0.0,
        influences: headInf,
      },
      {
        center: [cx, cy + ry * (isMane ? 1.16 : 1.32), cz + rz * 0.08],
        rx: rx * (isMane ? 0.46 : 0.22),
        rz: ry * (isMane ? 0.34 : 0.38),
        exponent: 0.75,
        vCoord: 0.35,
        influences: headInf,
      },
      {
        center: [cx, cy + ry * 0.62, cz - rz * 0.94],
        rx: rx * (isMane ? 0.56 : 0.24),
        rz: ry * (isMane ? 0.38 : 0.28),
        exponent: 0.8,
        vCoord: 0.7,
        influences: headInf,
      },
      {
        center: [cx, cy - ry * (isMane ? 0.85 : 0.15), cz - rz * (isMane ? 1.05 : 0.92)],
        rx: rx * (isMane ? 0.62 : 0.14),
        rz: ry * (isMane ? 0.28 : 0.16),
        exponent: 0.85,
        vCoord: 1.0,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: crestRings,
      radialSegments: 6,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 1, 0],
      fallbackBoneIndex: headBoneIndex,
    });
  } else if (style === 'ponytail') {
    const tailLen = ry * 1.45;
    const base: Vec3 = [cx, cy + ry * 0.24, cz - rz * 0.96];
    const tailRings: LoftRing[] = [
      { center: base, rx: rx * 0.2, rz: rx * 0.2, vCoord: 0.0, influences: headInf },
      {
        center: [cx, base[1] - tailLen * 0.35, base[2] - rz * 0.38],
        rx: rx * 0.3,
        rz: rx * 0.28,
        vCoord: 0.42,
        influences: headInf,
      },
      {
        center: [cx, base[1] - tailLen, base[2] - rz * 0.45],
        rx: rx * 0.12,
        rz: rx * 0.12,
        vCoord: 1.0,
        influences: headInf,
      },
    ];
    builder.addLoft({
      rings: tailRings,
      radialSegments: 6,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: true,
      capEnd: true,
      hintNormal: [0, 0, -1],
      fallbackBoneIndex: headBoneIndex,
    });
  }

  builder.endPart();
}
