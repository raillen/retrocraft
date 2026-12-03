import {
  getHeadgearCoverageMode,
  getHeadgearRimFraction,
  isHairBlockedByHeadFamily,
} from '../domain/headgearRules';
import { createSeededStream } from '../domain/prng';
import type {
  BangsStyle,
  CharacterDefinition,
  HairStyle,
  ResolvedMorphology,
  Vec3,
} from '../domain/types';
import { ATLAS_REGIONS } from '../textures/atlasLayout';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { clamp, lerp } from './math';

/**
 * Generates 23 distinct procedural sculpted scalp-anchored hairstyles + 7 curved bangs styles.
 * Respects head dimensions, hairLength, hairVolume, and headwear coverage/rim rules (docs/05-face-hair.md).
 */
export function buildHairGeometry(
  builder: ProceduralMeshBuilder,
  def: CharacterDefinition,
  _morph: ResolvedMorphology,
  headBoneIndex: number,
  headCenter: Vec3,
  headR: Vec3,
  headRadial: number,
): void {
  const f = def.facial;
  const style = f.hairStyle;
  const helmet = def.style.helmet;
  const coverageMode = getHeadgearCoverageMode(helmet);
  const fullSuppress = coverageMode === 'full_head' || helmet === 'hood';
  if (style === 'none' || fullSuppress || isHairBlockedByHeadFamily(f.headFamily)) return;

  const [cx, cy, cz] = headCenter;
  const [rx, ry, rz] = headR;
  const len = clamp(f.hairLength ?? 1.0, 0.6, 1.5);
  const vol = clamp(f.hairVolume ?? 1.0, 0.7, 1.45);
  const isBovine = f.headFamily === 'bovine';
  const isCrownCovered = coverageMode === 'crown_cover';
  const rimFrac = isCrownCovered ? getHeadgearRimFraction(helmet) : 1.5;
  const rimY = cy + ry * rimFrac;
  const vScale = isCrownCovered ? Math.min(vol, 0.86) : vol;

  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];
  const rng = createSeededStream(def.seed, 'hair', 'head_primary', style);
  const seg = Math.max(8, headRadial);
  const strandSeg = def.visual.topologyDetail === 'low' ? 3 : def.visual.topologyDetail === 'high' ? 7 : 5;

  builder.beginPart(`hair_${style}`, 'Cabelo', 'head_primary', 'hair');

  // Helper: add a curved tapered hair lock lofted through control points.
  // When wearing crown-covering headgear, crown-only locks are suppressed and draping locks
  // anchor strictly underneath rimY so hair never pierces hats or helmets.
  // On bovine/minotaur heads, locks stay cleanly clear of the forward-sloping brow, eyes,
  // long muzzle, and lateral horn sockets while draping down the back of the neck.
  const addCurvedLock = (
    pts: Vec3[],
    rBase: number,
    rMid: number,
    rTip: number,
    flatZ = 0.62,
    isBovineForelock = false,
  ) => {
    let effPts = pts;
    let effRBase = rBase;
    let effRMid = rMid;

    if (isBovine && !isBovineForelock) {
      effPts = effPts.map((pt, idx) => {
        let px = pt[0];
        let py = pt[1];
        let pz = pt[2];

        // Shift rear/occiput hair slightly further back behind the thick bull neck ruff
        if (pz <= cz + rz * 0.14) {
          pz -= rz * 0.14;
          // Gently keep upper poll locks between horns
          if (py > cy + ry * 0.56 && pz > cz - rz * 0.45) {
            const dx = px - cx;
            const maxX = rx * 0.62;
            if (Math.abs(dx) > maxX) {
              px = cx + Math.sign(dx) * lerp(maxX, Math.abs(dx), 0.35);
            }
          }
        } else {
          // Forward face/snout exclusion: sweep temple/front locks neatly behind the brow & cheek
          const maxForwardZ = py > cy + ry * 0.64 ? cz + rz * 0.34 : cz + rz * 0.08;
          if (pz > maxForwardZ) {
            pz = maxForwardZ - idx * rz * 0.04;
          }
          // Keep lower temple strands outside the cheek/ear base rather than cutting across the eye
          if (py < cy + ry * 0.56) {
            const dx = px - cx;
            const sideSign = dx === 0 ? 1 : Math.sign(dx);
            const minSide = rx * 0.94;
            if (Math.abs(dx) < minSide) {
              px = cx + sideSign * minSide;
            }
          }
        }
        return [px, py, pz] as Vec3;
      });
      effRBase = Math.min(effRBase, rx * 0.24 * vScale);
      effRMid = Math.min(effRMid, rx * 0.21 * vScale);
    }

    if (isCrownCovered) {
      let minY = Infinity;
      for (const pt of effPts) {
        if (pt[1] < minY) minY = pt[1];
      }
      // Entire lock sits inside/above the hat crown -> suppress completely
      if (minY >= rimY - ry * 0.05) return;

      const maxAllowedY = rimY - ry * 0.03;
      effPts = effPts.map((pt, idx) => {
        if (pt[1] <= maxAllowedY) return pt;
        // Pull clamped upper anchor slightly inward so lock emerges cleanly from under the rim
        const pull = idx === 0 ? 0.86 : 0.92;
        return [
          cx + (pt[0] - cx) * pull,
          maxAllowedY - idx * ry * 0.015,
          cz + (pt[2] - cz) * pull,
        ] as Vec3;
      });
      effRBase = Math.min(effRBase, rx * 0.14);
      effRMid = Math.min(effRMid, rx * 0.15);
    }

    const rings: LoftRing[] = effPts.map((pt, i) => {
      const t = i / Math.max(1, effPts.length - 1);
      const r = t < 0.45 ? lerp(effRBase, effRMid, t / 0.45) : lerp(effRMid, rTip, (t - 0.45) / 0.55);
      return {
        center: pt,
        rx: r,
        rz: r * flatZ,
        exponent: 0.85,
        vCoord: t,
        influences: headInf,
      };
    });
    builder.addLoft({
      rings,
      radialSegments: strandSeg,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });
  };

  // Helper: base contoured scalp shell opening cleanly around the face
  const addScalpShell = (opts: {
    backDrop: number;
    sideFlare: number;
    crownLift: number;
    tightness?: number;
    wavyAmp?: number;
    frontOpen?: number;
  }) => {
    const tight = (opts.tightness ?? 1.08) * (0.94 + vScale * 0.08);
    const frontOpen = opts.frontOpen ?? 0.22;
    const wave = isCrownCovered ? 0 : (opts.wavyAmp ?? 0);
    const backDrop = isBovine ? Math.max(opts.backDrop, -ry * 0.36) : opts.backDrop;
    const effCrownLift = isCrownCovered ? 0 : isBovine ? opts.crownLift * 0.65 : opts.crownLift;

    const rawRings: LoftRing[] = isBovine
      ? [
          // Bovine poll & occiput crest shell — sits cleanly behind the brow/eyes and between the horn bases
          {
            center: [cx, cy + Math.min(backDrop, ry * 0.24), cz - rz * 0.36],
            rx: rx * tight * Math.min(opts.sideFlare, 1.06) * 0.9,
            rz: rz * tight * 0.72,
            exponent: 0.88,
            twist: Math.PI,
            vCoord: 0.0,
            profileMod: (theta) => {
              const front = Math.max(0, Math.cos(theta));
              const w = wave ? Math.sin(theta * 5) * wave : 0;
              return 1 - Math.pow(front, 0.58) * 0.74 + w;
            },
            influences: headInf,
          },
          {
            center: [cx, cy + lerp(Math.min(backDrop, ry * 0.24), ry * 0.56, 0.56), cz - rz * 0.28],
            rx: rx * tight * 0.92,
            rz: rz * tight * 0.78,
            exponent: 0.88,
            twist: Math.PI,
            vCoord: 0.36,
            profileMod: (theta) => {
              const front = Math.max(0, Math.cos(theta));
              const w = wave ? Math.sin(theta * 5 + 0.8) * wave * 0.65 : 0;
              return 1 - Math.pow(front, 0.6) * 0.64 + w;
            },
            influences: headInf,
          },
          {
            center: [cx, cy + ry * 0.68, cz - rz * 0.16],
            rx: rx * tight * 0.86,
            rz: rz * tight * 0.82,
            exponent: 0.86,
            twist: Math.PI,
            vCoord: 0.66,
            profileMod: (theta) => {
              const front = Math.max(0, Math.cos(theta));
              return 1 - Math.pow(front, 0.78) * 0.28;
            },
            influences: headInf,
          },
          {
            center: [cx, cy + ry * (0.86 + effCrownLift * 0.4), cz - rz * 0.14],
            rx: rx * tight * 0.76,
            rz: rz * tight * 0.76,
            exponent: 0.86,
            twist: Math.PI,
            vCoord: 0.86,
            influences: headInf,
          },
          {
            center: [cx, cy + ry * (0.98 + effCrownLift * 0.85), cz - rz * 0.14],
            rx: rx * 0.36 * vScale,
            rz: rz * 0.38 * vScale,
            exponent: 0.94,
            twist: Math.PI,
            vCoord: 1.0,
            influences: headInf,
          },
        ]
      : [
          {
            center: [cx, cy + backDrop, cz - rz * 0.14],
            rx: rx * tight * opts.sideFlare,
            rz: rz * tight * 0.98,
            exponent: 0.9,
            twist: Math.PI,
            vCoord: 0.0,
            profileMod: (theta) => {
              const front = Math.max(0, Math.cos(theta));
              const w = wave ? Math.sin(theta * 5) * wave : 0;
              // Deeply recess front-facing hidden wall well behind facial eye sockets
              return 1 - Math.pow(front, 0.72) * Math.max(frontOpen * 1.9, 0.44) + w;
            },
            influences: headInf,
          },
          {
            center: [cx, cy + lerp(backDrop, ry * 0.48, 0.55), cz - rz * 0.08],
            rx: rx * tight * (1 + (opts.sideFlare - 1) * 0.55),
            rz: rz * tight * 1.03,
            exponent: 0.9,
            twist: Math.PI,
            vCoord: 0.34,
            profileMod: (theta) => {
              const front = Math.max(0, Math.cos(theta));
              const w = wave ? Math.sin(theta * 5 + 0.8) * wave * 0.7 : 0;
              // Keep upper orbital / cheek plane strictly clear of recessed eye sockets
              return 1 - Math.pow(front, 0.72) * Math.max(frontOpen * 1.55, 0.36) + w;
            },
            influences: headInf,
          },
          {
            center: [cx, cy + ry * 0.54, cz - rz * 0.03],
            rx: rx * tight * 1.04,
            rz: rz * tight * 1.04,
            exponent: 0.88,
            twist: Math.PI,
            vCoord: 0.64,
            profileMod: (theta) => 1 - Math.max(0, Math.cos(theta)) * 0.03,
            influences: headInf,
          },
          {
            center: [cx, cy + ry * (0.88 + effCrownLift * 0.45), cz - rz * 0.04],
            rx: rx * tight * 0.95,
            rz: rz * tight * 0.96,
            exponent: 0.88,
            twist: Math.PI,
            vCoord: 0.86,
            influences: headInf,
          },
          {
            center: [cx, cy + ry * (1.06 + effCrownLift), cz - rz * 0.05],
            rx: rx * 0.42 * vScale,
            rz: rz * 0.44 * vScale,
            exponent: 0.94,
            twist: Math.PI,
            vCoord: 1.0,
            influences: headInf,
          },
        ];

    // Compress any scalp ring at or above the headgear rim strictly inside the hat cavity
    const capRings: LoftRing[] = isCrownCovered
      ? rawRings.map((ring, idx) => {
          const y = ring.center[1];
          const isUpper = y >= rimY - ry * 0.06 || idx >= 2;
          if (!isUpper) return ring;
          const capMaxRx = idx === 4 ? rx * 0.34 : rx * 0.93;
          const capMaxRz = idx === 4 ? rz * 0.36 : rz * 0.93;
          const capMaxY = idx === 4 ? cy + ry * 0.94 : idx === 3 ? cy + ry * 0.8 : Math.min(y, rimY + ry * 0.05);
          return {
            ...ring,
            center: [ring.center[0], Math.min(y, capMaxY), ring.center[2]],
            rx: Math.min(ring.rx, capMaxRx),
            rz: Math.min(ring.rz, capMaxRz),
          };
        })
      : rawRings;

    builder.addLoft({
      rings: capRings,
      radialSegments: seg,
      uvRect: ATLAS_REGIONS.hair.uv,
      capStart: false,
      capEnd: true,
      hintNormal: [0, 0, 1],
      fallbackBoneIndex: headBoneIndex,
    });
  };

  // --- 1. MAIN HAIRSTYLE GEOMETRY (23 DISTINCT MODELS) ---
  switch (style) {
    case 'buzz_cut': {
      addScalpShell({ backDrop: ry * 0.24, sideFlare: 1.0, crownLift: 0.02, tightness: 1.04, frontOpen: 0.14 });
      break;
    }

    case 'short_crop': {
      addScalpShell({ backDrop: ry * 0.08, sideFlare: 1.04, crownLift: 0.08 * vScale, tightness: 1.09, frontOpen: 0.2 });
      // Tapered temple sideburn locks
      for (const s of [-1, 1]) {
        addCurvedLock(
          [
            [cx + s * rx * 0.92, cy + ry * 0.42, cz + rz * 0.22],
            [cx + s * rx * 1.04, cy + ry * 0.12, cz + rz * 0.3],
            [cx + s * rx * 0.96, cy - ry * 0.22 * len, cz + rz * 0.22],
          ],
          rx * 0.18 * vScale,
          rx * 0.15 * vScale,
          rx * 0.04,
          0.55,
        );
      }
      break;
    }

    case 'messy_shag': {
      addScalpShell({ backDrop: -ry * 0.22 * len, sideFlare: 1.12, crownLift: 0.12 * vScale, wavyAmp: 0.05 });
      const tuftCount = 8;
      for (let i = 0; i < tuftCount; i++) {
        const ang = lerp(-2.5, 2.5, i / (tuftCount - 1)) + rng.signed() * 0.15;
        const kick = (0.32 + rng.next() * 0.28) * len;
        const bPos: Vec3 = [
          cx + Math.sin(ang) * rx * 0.92,
          cy + ry * (0.28 + rng.next() * 0.36),
          cz - Math.cos(ang) * rz * 0.88,
        ];
        const mPos: Vec3 = [
          bPos[0] + Math.sin(ang) * rx * 0.26 * vScale,
          bPos[1] - ry * kick * 0.55,
          bPos[2] - Math.cos(ang) * rz * 0.24 * vScale,
        ];
        const tPos: Vec3 = [
          mPos[0] + Math.sin(ang) * rx * 0.34 * vScale,
          mPos[1] - ry * kick * 0.65,
          mPos[2] - Math.cos(ang) * rz * 0.16,
        ];
        addCurvedLock([bPos, mPos, tPos], rx * 0.22 * vScale, rx * 0.17 * vScale, rx * 0.035);
      }
      break;
    }

    case 'spiky_jrpg': {
      addScalpShell({ backDrop: -ry * 0.06, sideFlare: 1.08, crownLift: 0.1 * vScale });
      const count = def.visual.topologyDetail === 'low' ? 7 : 10;
      for (let i = 0; i < count; i++) {
        const row = i < Math.ceil(count * 0.55) ? 0 : 1;
        const frac =
          row === 0
            ? i / Math.max(1, Math.ceil(count * 0.55) - 1)
            : (i - Math.ceil(count * 0.55)) / Math.max(1, count - Math.ceil(count * 0.55) - 1);
        const ang = lerp(-1.45, 1.45, frac) + rng.signed() * 0.09;
        const spikeLen = ry * (0.64 + rng.next() * 0.32) * len * vScale;
        const elev = row === 0 ? 0.78 : 0.42;
        const base: Vec3 = [
          cx + Math.sin(ang) * rx * (row === 0 ? 0.62 : 0.88),
          cy + ry * (elev + (1 - Math.abs(frac - 0.5)) * 0.18),
          cz + Math.cos(ang) * rz * (row === 0 ? 0.24 : -0.45),
        ];
        const mid: Vec3 = [
          base[0] + Math.sin(ang) * spikeLen * 0.45,
          base[1] + spikeLen * (row === 0 ? 0.52 : 0.18),
          base[2] - spikeLen * (row === 0 ? 0.18 : 0.35),
        ];
        const tip: Vec3 = [
          mid[0] + Math.sin(ang) * spikeLen * 0.52,
          mid[1] + spikeLen * (row === 0 ? 0.24 : -0.16),
          mid[2] - spikeLen * (row === 0 ? 0.28 : 0.26),
        ];
        addCurvedLock([base, mid, tip], rx * 0.25 * vScale, rx * 0.18 * vScale, rx * 0.03);
      }
      break;
    }

    case 'anime_swept': {
      addScalpShell({ backDrop: -ry * 0.28 * len, sideFlare: 1.12, crownLift: 0.12 * vScale });
      // Signature dramatic side-swept locks + nape flair
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const startX = cx + lerp(-rx * 0.55, rx * 0.78, t);
        addCurvedLock(
          [
            [startX, cy + ry * 0.88, cz + rz * 0.22],
            [startX + rx * 0.38, cy + ry * 0.52, cz + rz * 0.94],
            [startX + rx * 0.52, cy + ry * (0.04 - t * 0.28 * len), cz + rz * 0.78],
          ],
          rx * 0.2 * vScale,
          rx * 0.16 * vScale,
          rx * 0.03,
          0.45,
        );
      }
      break;
    }

    case 'curtain_part': {
      addScalpShell({ backDrop: -ry * 0.24 * len, sideFlare: 1.12, crownLift: 0.1 * vScale });
      // Classic 90s PS1 Leon/Squall middle-parted curtain strands
      for (const s of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
          const offset = k * 0.22;
          addCurvedLock(
            [
              [cx + s * rx * (0.24 + offset * 0.5), cy + ry * 0.92, cz + rz * (0.6 - offset * 0.35)],
              [cx + s * rx * (1.02 + offset * 0.2), cy + ry * 0.48, cz + rz * (0.94 - offset * 0.42)],
              [cx + s * rx * (1.12 + offset * 0.14), cy - ry * (0.04 + offset * 0.38) * len, cz + rz * (0.56 - offset * 0.35)],
              [cx + s * rx * (0.98 + offset * 0.1), cy - ry * (0.36 + offset * 0.3) * len, cz + rz * (0.3 - offset * 0.3)],
            ],
            rx * 0.2 * vScale,
            rx * 0.18 * vScale,
            rx * 0.04,
            0.46,
          );
        }
      }
      break;
    }

    case 'slick_back': {
      addScalpShell({ backDrop: -ry * 0.14 * len, sideFlare: 1.03, crownLift: 0.14 * vScale, tightness: 1.06 });
      // Sculpted swept-back ridges along the crown
      for (const xFrac of [-0.42, 0, 0.42]) {
        addCurvedLock(
          [
            [cx + xFrac * rx, cy + ry * 0.78, cz + rz * 0.65],
            [cx + xFrac * rx * 1.1, cy + ry * (1.06 + 0.08 * vScale), cz + rz * 0.02],
            [cx + xFrac * rx * 1.05, cy + ry * 0.68, cz - rz * 0.94],
            [cx + xFrac * rx * 0.9, cy - ry * 0.18 * len, cz - rz * 1.05],
          ],
          rx * 0.26 * vScale,
          rx * 0.24 * vScale,
          rx * 0.08,
          0.55,
        );
      }
      break;
    }

    case 'pompadour': {
      addScalpShell({ backDrop: ry * 0.06, sideFlare: 1.02, crownLift: 0.06, tightness: 1.05 });
      // Iconic retro rolled wave pompadour crest (tucked away when wearing crown-covering headgear)
      if (!isCrownCovered) {
        const pompRings: LoftRing[] = [
          {
            center: [cx, cy + ry * 0.62, cz - rz * 0.72],
            rx: rx * 0.56 * vScale,
            rz: ry * 0.22 * vScale,
            exponent: 0.85,
            vCoord: 0.0,
            influences: headInf,
          },
          {
            center: [cx, cy + ry * (1.16 + 0.16 * vScale), cz + rz * 0.08],
            rx: rx * 0.74 * vScale,
            rz: ry * 0.36 * vScale,
            exponent: 0.78,
            vCoord: 0.45,
            influences: headInf,
          },
          {
            center: [cx, cy + ry * (1.12 + 0.2 * vScale), cz + rz * (0.92 * len)],
            rx: rx * 0.64 * vScale,
            rz: ry * 0.32 * vScale,
            exponent: 0.76,
            vCoord: 0.82,
            influences: headInf,
          },
          {
            center: [cx, cy + ry * 0.74, cz + rz * (1.12 * len)],
            rx: rx * 0.36 * vScale,
            rz: ry * 0.14 * vScale,
            exponent: 0.85,
            vCoord: 1.0,
            influences: headInf,
          },
        ];
        builder.addLoft({
          rings: pompRings,
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
      }
      break;
    }

    case 'bob_cut': {
      addScalpShell({
        backDrop: -ry * 0.72 * len,
        sideFlare: 1.2,
        crownLift: 0.1 * vScale,
        frontOpen: 0.34,
      });
      // Chin-framing bob front panels
      for (const s of [-1, 1]) {
        addCurvedLock(
          [
            [cx + s * rx * 0.88, cy + ry * 0.58, cz + rz * 0.48],
            [cx + s * rx * 1.12, cy + ry * 0.05, cz + rz * 0.56],
            [cx + s * rx * 0.96, cy - ry * 0.72 * len, cz + rz * 0.46],
          ],
          rx * 0.28 * vScale,
          rx * 0.26 * vScale,
          rx * 0.08,
          0.52,
        );
      }
      break;
    }

    case 'layered_shoulder': {
      addScalpShell({ backDrop: -ry * 0.92 * len, sideFlare: 1.24, crownLift: 0.11 * vScale, frontOpen: 0.36 });
      for (const s of [-1, 1]) {
        addCurvedLock(
          [
            [cx + s * rx * 0.86, cy + ry * 0.56, cz + rz * 0.45],
            [cx + s * rx * 1.15, cy - ry * 0.18, cz + rz * 0.5],
            [cx + s * rx * 1.06, cy - ry * 0.95 * len, cz + rz * 0.38],
            [cx + s * rx * 1.2, cy - ry * 1.38 * len, cz + rz * 0.26],
          ],
          rx * 0.28 * vScale,
          rx * 0.26 * vScale,
          rx * 0.07,
          0.5,
        );
      }
      break;
    }

    case 'long_straight':
    case 'long_wavy': {
      const isWavy = style === 'long_wavy';
      addScalpShell({
        backDrop: -ry * 0.42,
        sideFlare: 1.16,
        crownLift: 0.11 * vScale,
        frontOpen: 0.34,
        wavyAmp: isWavy ? 0.05 : 0,
      });
      // Flowing sculpted back hair curtain down past shoulders
      const drop = ry * (2.25 * len);
      const backRings: LoftRing[] = [
        {
          center: [cx, cy + ry * 0.35, cz - rz * 0.76],
          rx: rx * 1.1 * vScale,
          rz: rz * 0.44 * vScale,
          exponent: 0.72,
          twist: Math.PI,
          vCoord: 0.0,
          influences: headInf,
        },
        {
          center: [cx, cy - drop * 0.24, cz - rz * (isWavy ? 1.05 : 0.96)],
          rx: rx * (isWavy ? 1.32 : 1.22) * vScale,
          rz: rz * 0.36 * vScale,
          exponent: 0.72,
          twist: Math.PI,
          vCoord: 0.32,
          profileMod: isWavy ? (th) => 1 + Math.sin(th * 6) * 0.12 : undefined,
          influences: headInf,
        },
        {
          center: [cx, cy - drop * 0.62, cz - rz * (isWavy ? 0.92 : 1.08)],
          rx: rx * (isWavy ? 1.44 : 1.3) * vScale,
          rz: rz * 0.3 * vScale,
          exponent: 0.72,
          twist: Math.PI,
          vCoord: 0.66,
          profileMod: isWavy ? (th) => 1 + Math.cos(th * 6) * 0.14 : undefined,
          influences: headInf,
        },
        {
          center: [cx, cy - drop, cz - rz * (isWavy ? 1.18 : 1.14)],
          rx: rx * 1.08 * vScale,
          rz: rz * 0.16 * vScale,
          exponent: 0.78,
          twist: Math.PI,
          vCoord: 1.0,
          influences: headInf,
        },
      ];
      builder.addLoft({
        rings: backRings,
        radialSegments: Math.max(8, seg - 2),
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, -1],
        fallbackBoneIndex: headBoneIndex,
      });

      // Front cheek-framing shoulder locks
      for (const s of [-1, 1]) {
        const wOff = isWavy ? s * rx * 0.16 : 0;
        addCurvedLock(
          [
            [cx + s * rx * 0.86, cy + ry * 0.52, cz + rz * 0.48],
            [cx + s * rx * 1.14 + wOff, cy - ry * 0.25, cz + rz * 0.52],
            [cx + s * rx * 1.05 - wOff, cy - ry * 1.15 * len, cz + rz * 0.46],
            [cx + s * rx * 1.12 + wOff, cy - ry * 1.75 * len, cz + rz * 0.34],
          ],
          rx * 0.26 * vScale,
          rx * 0.22 * vScale,
          rx * 0.05,
          0.48,
        );
      }
      break;
    }

    case 'ponytail_high':
    case 'ponytail_low': {
      const high = style === 'ponytail_high';
      addScalpShell({ backDrop: ry * 0.04, sideFlare: 1.05, crownLift: 0.06 * vScale, tightness: 1.06 });
      const rawTieY = cy + ry * (high ? 0.62 : -0.14);
      const tieY = isCrownCovered ? Math.min(rawTieY, rimY - ry * 0.14) : rawTieY;
      const effHigh = high && !isCrownCovered;
      const tiePos: Vec3 = [cx, tieY, cz - rz * (effHigh ? 0.96 : 1.04)];
      // Hair tie band in accent color
      builder.addLoft({
        rings: [
          { center: [tiePos[0], tiePos[1] - ry * 0.06, tiePos[2]], rx: rx * 0.24, rz: rx * 0.24, vCoord: 0, influences: headInf },
          { center: [tiePos[0], tiePos[1] + ry * 0.06, tiePos[2]], rx: rx * 0.24, rz: rx * 0.24, vCoord: 1, influences: headInf },
        ],
        radialSegments: 6,
        uvRect: ATLAS_REGIONS.accent.uv,
        capStart: false,
        capEnd: false,
        hintNormal: [0, 0, -1],
        fallbackBoneIndex: headBoneIndex,
      });

      const tailLen = ry * (effHigh ? 2.0 : 1.65) * len;
      const tailRings: LoftRing[] = [
        { center: tiePos, rx: rx * 0.22 * vScale, rz: rx * 0.22 * vScale, vCoord: 0.0, influences: headInf },
        {
          center: [cx, tiePos[1] + (effHigh ? ry * 0.22 : -ry * 0.16), tiePos[2] - rz * (effHigh ? 0.56 : 0.34)],
          rx: rx * 0.42 * vScale,
          rz: rx * 0.36 * vScale,
          vCoord: 0.28,
          influences: headInf,
        },
        {
          center: [cx, tiePos[1] - tailLen * 0.48, tiePos[2] - rz * (effHigh ? 0.72 : 0.48)],
          rx: rx * 0.36 * vScale,
          rz: rx * 0.3 * vScale,
          vCoord: 0.65,
          influences: headInf,
        },
        {
          center: [cx, tiePos[1] - tailLen, tiePos[2] - rz * (effHigh ? 0.54 : 0.42)],
          rx: rx * 0.1 * vScale,
          rz: rx * 0.1 * vScale,
          vCoord: 1.0,
          influences: headInf,
        },
      ];
      builder.addLoft({
        rings: tailRings,
        radialSegments: 7,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, -1],
        fallbackBoneIndex: headBoneIndex,
      });
      break;
    }

    case 'twin_tails': {
      addScalpShell({ backDrop: ry * 0.02, sideFlare: 1.06, crownLift: 0.07 * vScale });
      const tieY = isCrownCovered ? Math.min(cy + ry * 0.48, rimY - ry * 0.18) : cy + ry * 0.48;
      for (const s of [-1, 1]) {
        const tie: Vec3 = [cx + s * rx * 1.05, tieY, cz - rz * 0.28];
        const tLen = ry * 1.95 * len;
        builder.addLoft({
          rings: [
            { center: tie, rx: rx * 0.18 * vScale, rz: rx * 0.18 * vScale, vCoord: 0.0, influences: headInf },
            {
              center: [tie[0] + s * rx * 0.54, tie[1] + (isCrownCovered ? -ry * 0.08 : ry * 0.1), tie[2] - rz * 0.26],
              rx: rx * 0.34 * vScale,
              rz: rx * 0.32 * vScale,
              vCoord: 0.26,
              influences: headInf,
            },
            {
              center: [tie[0] + s * rx * 0.68, tie[1] - tLen * 0.52, tie[2] - rz * 0.36],
              rx: rx * 0.3 * vScale,
              rz: rx * 0.28 * vScale,
              vCoord: 0.66,
              influences: headInf,
            },
            {
              center: [tie[0] + s * rx * 0.48, tie[1] - tLen, tie[2] - rz * 0.28],
              rx: rx * 0.09 * vScale,
              rz: rx * 0.09 * vScale,
              vCoord: 1.0,
              influences: headInf,
            },
          ],
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBoneIndex,
        });
      }
      break;
    }

    case 'top_bun': {
      addScalpShell({ backDrop: ry * 0.08, sideFlare: 1.04, crownLift: 0.05, tightness: 1.06 });
      if (!isCrownCovered) {
        const bunBaseY = cy + ry * 1.02;
        const bunR = rx * 0.46 * vScale;
        builder.addLoft({
          rings: [
            { center: [cx, bunBaseY - ry * 0.04, cz - rz * 0.24], rx: bunR * 0.45, rz: bunR * 0.45, vCoord: 0, influences: headInf },
            { center: [cx, bunBaseY + ry * 0.16, cz - rz * 0.28], rx: bunR * 1.06, rz: bunR * 1.06, vCoord: 0.42, influences: headInf },
            { center: [cx, bunBaseY + ry * 0.38, cz - rz * 0.28], rx: bunR * 0.92, rz: bunR * 0.92, vCoord: 0.78, influences: headInf },
            { center: [cx, bunBaseY + ry * 0.5, cz - rz * 0.26], rx: bunR * 0.35, rz: bunR * 0.35, vCoord: 1.0, influences: headInf },
          ],
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 0, 1],
          fallbackBoneIndex: headBoneIndex,
        });
        // Samurai decorative hair pin / wrap
        builder.addLoft({
          rings: [
            { center: [cx - bunR * 1.35, bunBaseY + ry * 0.22, cz - rz * 0.28], rx: rx * 0.04, rz: rx * 0.04, vCoord: 0, influences: headInf },
            { center: [cx + bunR * 1.35, bunBaseY + ry * 0.26, cz - rz * 0.28], rx: rx * 0.04, rz: rx * 0.04, vCoord: 1, influences: headInf },
          ],
          radialSegments: 5,
          uvRect: ATLAS_REGIONS.accent.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
      }
      break;
    }

    case 'double_buns': {
      addScalpShell({ backDrop: ry * 0.02, sideFlare: 1.06, crownLift: 0.06, tightness: 1.06 });
      const bunR = rx * (isCrownCovered ? 0.32 : 0.42) * vScale;
      const by = isCrownCovered ? Math.min(cy + ry * 0.82, rimY - ry * 0.38) : cy + ry * 0.82;
      for (const s of [-1, 1]) {
        const bx = cx + s * rx * 0.95;
        const bz = cz - rz * 0.14;
        builder.addLoft({
          rings: [
            { center: [bx - s * bunR * 0.35, by, bz], rx: bunR * 0.4, rz: bunR * 0.4, vCoord: 0, influences: headInf },
            { center: [bx + s * bunR * 0.25, by + (isCrownCovered ? -ry * 0.04 : ry * 0.1), bz], rx: bunR, rz: bunR, vCoord: 0.5, influences: headInf },
            { center: [bx + s * bunR * 0.82, by + (isCrownCovered ? -ry * 0.06 : ry * 0.16), bz], rx: bunR * 0.35, rz: bunR * 0.35, vCoord: 1.0, influences: headInf },
          ],
          radialSegments: 8,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: false,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
      }
      break;
    }

    case 'braid_back': {
      addScalpShell({ backDrop: -ry * 0.04, sideFlare: 1.06, crownLift: 0.06, tightness: 1.06 });
      const links = 7;
      const braidLen = ry * 2.1 * len;
      const braidRings: LoftRing[] = [];
      for (let i = 0; i <= links; i++) {
        const t = i / links;
        const swayX = Math.sin(i * Math.PI) * rx * 0.08;
        const pinch = i % 2 === 0 ? 1.18 : 0.78;
        const baseR = lerp(rx * 0.28, rx * 0.1, t) * vScale;
        braidRings.push({
          center: [cx + swayX, cy + ry * 0.18 - braidLen * t, cz - rz * (0.98 + Math.sin(t * Math.PI) * 0.22)],
          rx: baseR * pinch,
          rz: baseR * 0.85,
          exponent: 0.88,
          vCoord: t,
          influences: headInf,
        });
      }
      builder.addLoft({
        rings: braidRings,
        radialSegments: 6,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 0, -1],
        fallbackBoneIndex: headBoneIndex,
      });
      break;
    }

    case 'mohawk': {
      if (isCrownCovered) {
        // Keep only the low nape ridge beneath the hat brim
        const napeRings: LoftRing[] = [
          { center: [cx, rimY - ry * 0.14, cz - rz * 0.94], rx: rx * 0.14 * vScale, rz: ry * 0.16, exponent: 0.72, vCoord: 0.0, influences: headInf },
          { center: [cx, cy - ry * 0.22, cz - rz * 1.04], rx: rx * 0.12 * vScale, rz: ry * 0.15, exponent: 0.8, vCoord: 1.0, influences: headInf },
        ];
        builder.addLoft({
          rings: napeRings,
          radialSegments: 6,
          uvRect: ATLAS_REGIONS.hair.uv,
          capStart: true,
          capEnd: true,
          hintNormal: [0, 1, 0],
          fallbackBoneIndex: headBoneIndex,
        });
        break;
      }
      const crestH = ry * (0.58 * len * vScale);
      const crestRings: LoftRing[] = [
        { center: [cx, cy + ry * 0.56, cz + rz * 0.62], rx: rx * 0.16 * vScale, rz: ry * 0.2, exponent: 0.72, vCoord: 0.0, influences: headInf },
        { center: [cx, cy + ry * 1.08 + crestH * 0.82, cz + rz * 0.22], rx: rx * 0.2 * vScale, rz: ry * 0.36 + crestH * 0.35, exponent: 0.68, vCoord: 0.34, influences: headInf },
        { center: [cx, cy + ry * 0.72 + crestH * 0.45, cz - rz * 0.92], rx: rx * 0.2 * vScale, rz: ry * 0.32 + crestH * 0.22, exponent: 0.7, vCoord: 0.68, influences: headInf },
        { center: [cx, cy - ry * 0.22, cz - rz * 1.04], rx: rx * 0.12 * vScale, rz: ry * 0.16, exponent: 0.8, vCoord: 1.0, influences: headInf },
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
      break;
    }

    case 'afro_puff': {
      const aScale = (isCrownCovered ? 1.12 : 1.38) * vScale;
      const rawAfro: LoftRing[] = [
        {
          center: [cx, cy - ry * 0.18, cz - rz * 0.14],
          rx: rx * aScale * 0.92,
          rz: rz * aScale * 0.88,
          exponent: 0.92,
          twist: Math.PI,
          vCoord: 0.0,
          profileMod: (th) => 1 - Math.max(0, Math.cos(th)) * 0.4 + Math.sin(th * 7) * 0.05,
          influences: headInf,
        },
        {
          center: [cx, isCrownCovered ? Math.min(cy + ry * 0.42, rimY - ry * 0.04) : cy + ry * 0.42, cz - rz * 0.08],
          rx: isCrownCovered ? rx * 0.95 : rx * aScale * 1.12,
          rz: isCrownCovered ? rz * 0.95 : rz * aScale * 1.08,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.36,
          profileMod: (th) =>
            isCrownCovered
              ? 1 - Math.max(0, Math.cos(th)) * 0.22
              : 1 - Math.max(0, Math.cos(th)) * 0.16 + Math.cos(th * 8) * 0.06,
          influences: headInf,
        },
        {
          center: [cx, isCrownCovered ? cy + ry * 0.78 : cy + ry * 0.98, cz - rz * 0.06],
          rx: isCrownCovered ? rx * 0.9 : rx * aScale * 1.06,
          rz: isCrownCovered ? rz * 0.9 : rz * aScale * 1.04,
          exponent: 0.94,
          twist: Math.PI,
          vCoord: 0.72,
          profileMod: isCrownCovered ? undefined : (th) => 1 + Math.sin(th * 8) * 0.06,
          influences: headInf,
        },
        {
          center: [cx, isCrownCovered ? cy + ry * 0.94 : cy + ry * (1.36 + 0.15 * vScale), cz - rz * 0.08],
          rx: isCrownCovered ? rx * 0.34 : rx * aScale * 0.45,
          rz: isCrownCovered ? rz * 0.34 : rz * aScale * 0.45,
          exponent: 0.95,
          twist: Math.PI,
          vCoord: 1.0,
          influences: headInf,
        },
      ];
      builder.addLoft({
        rings: rawAfro,
        radialSegments: seg,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: false,
        capEnd: true,
        hintNormal: [0, 0, 1],
        fallbackBoneIndex: headBoneIndex,
      });
      break;
    }

    case 'dreadlocks': {
      addScalpShell({ backDrop: ry * 0.25, sideFlare: 1.06, crownLift: 0.08 * vScale });
      const locCount = def.visual.topologyDetail === 'low' ? 10 : 14;
      for (let i = 0; i < locCount; i++) {
        const ang = lerp(-Math.PI * 0.85, Math.PI * 0.85, i / Math.max(1, locCount - 1));
        const frontSkip = Math.abs(ang) < 0.42;
        if (frontSkip) continue;
        const locLen = ry * (1.35 + rng.next() * 0.55) * len;
        const r = rx * 0.13 * vScale;
        const sx = Math.sin(ang);
        const czSign = Math.cos(ang);
        const p0: Vec3 = [cx + sx * rx * 0.65, cy + ry * 0.88, cz + czSign * rz * 0.55];
        const p1: Vec3 = [cx + sx * rx * 1.18, cy + ry * 0.42, cz + czSign * rz * 1.12];
        const p2: Vec3 = [cx + sx * rx * 1.24, cy + ry * 0.42 - locLen * 0.52, cz + czSign * rz * 1.16];
        const p3: Vec3 = [cx + sx * rx * 1.18, cy + ry * 0.42 - locLen, cz + czSign * rz * 1.08];
        addCurvedLock([p0, p1, p2, p3], r, r * 0.95, r * 0.72, 0.95);
      }
      break;
    }

    case 'long_mane': {
      const maneRings: LoftRing[] = isCrownCovered
        ? [
            { center: [cx, rimY - ry * 0.08, cz - rz * 0.88], rx: rx * 0.78 * vScale, rz: ry * 0.3, exponent: 0.82, vCoord: 0.0, influences: headInf },
            { center: [cx, cy - ry * (0.45 * len), cz - rz * 1.08], rx: rx * 0.84 * vScale, rz: ry * 0.34, exponent: 0.82, vCoord: 0.5, influences: headInf },
            { center: [cx, cy - ry * (1.15 * len), cz - rz * 1.14], rx: rx * 0.74 * vScale, rz: ry * 0.26, exponent: 0.85, vCoord: 1.0, influences: headInf },
          ]
        : isBovine
          ? [
              // Bovine/equine poll crest sweeping cleanly between horns and down the muscular neck
              { center: [cx, cy + ry * 0.8, cz + rz * 0.32], rx: rx * 0.34 * vScale, rz: ry * 0.22, exponent: 0.8, vCoord: 0.0, influences: headInf },
              { center: [cx, cy + ry * 1.06, cz - rz * 0.14], rx: rx * 0.54 * vScale, rz: ry * 0.32, exponent: 0.8, vCoord: 0.34, influences: headInf },
              { center: [cx, cy + ry * 0.38, cz - rz * 1.02], rx: rx * 0.74 * vScale, rz: ry * 0.36, exponent: 0.82, vCoord: 0.68, influences: headInf },
              { center: [cx, cy - ry * (1.05 * len), cz - rz * 1.18], rx: rx * 0.68 * vScale, rz: ry * 0.26, exponent: 0.85, vCoord: 1.0, influences: headInf },
            ]
          : [
              { center: [cx, cy + ry * 0.56, cz + rz * 0.52], rx: rx * 0.42 * vScale, rz: ry * 0.28, exponent: 0.78, vCoord: 0.0, influences: headInf },
              { center: [cx, cy + ry * 1.18, cz + rz * 0.04], rx: rx * 0.64 * vScale, rz: ry * 0.36, exponent: 0.78, vCoord: 0.34, influences: headInf },
              { center: [cx, cy + ry * 0.52, cz - rz * 0.98], rx: rx * 0.88 * vScale, rz: ry * 0.42, exponent: 0.82, vCoord: 0.68, influences: headInf },
              { center: [cx, cy - ry * (1.15 * len), cz - rz * 1.14], rx: rx * 0.78 * vScale, rz: ry * 0.28, exponent: 0.85, vCoord: 1.0, influences: headInf },
            ];
      builder.addLoft({
        rings: maneRings,
        radialSegments: 8,
        uvRect: ATLAS_REGIONS.hair.uv,
        capStart: true,
        capEnd: true,
        hintNormal: [0, 1, 0],
        fallbackBoneIndex: headBoneIndex,
      });
      break;
    }
  }

  // --- 2. INDEPENDENT SCULPTED CURVED BANGS / FRINGE (ZERO BOXES!) ---
  const resolvedBangs = resolveAutoBangs(f.bangsStyle, style);
  if (resolvedBangs !== 'none') {
    buildSculptedBangs(resolvedBangs, addCurvedLock, cx, cy, cz, rx, ry, rz, vScale, len, isBovine);
  }

  builder.endPart();
}

function resolveAutoBangs(bangs: BangsStyle, hairStyle: HairStyle): Exclude<BangsStyle, 'auto'> {
  if (bangs !== 'auto') return bangs;
  switch (hairStyle) {
    case 'short_crop':
    case 'bob_cut':
    case 'layered_shoulder':
      return 'full';
    case 'anime_swept':
    case 'messy_shag':
      return 'side_right';
    case 'curtain_part':
    case 'long_wavy':
      return 'curtain';
    case 'spiky_jrpg':
      return 'spiky';
    case 'ponytail_high':
    case 'twin_tails':
    case 'double_buns':
    case 'long_straight':
      return 'wispy';
    default:
      return 'none';
  }
}

function buildSculptedBangs(
  bangs: Exclude<BangsStyle, 'auto' | 'none'>,
  addCurvedLock: (
    pts: Vec3[],
    rBase: number,
    rMid: number,
    rTip: number,
    flatZ?: number,
    isBovineForelock?: boolean,
  ) => void,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
  vScale: number,
  len: number,
  isBovine: boolean,
): void {
  if (isBovine) {
    // Sculpted bull/equine poll forelock centered between horns and strictly above the bull eyes & snout
    const drop = ry * clamp(0.2 * len, 0.14, 0.28);
    if (bangs === 'side_left' || bangs === 'side_right') {
      const dir = bangs === 'side_right' ? 1 : -1;
      for (let i = 0; i < 3; i++) {
        const t = i / 2;
        const sx = cx - dir * rx * 0.16 + dir * rx * t * 0.26;
        const ex = cx + dir * rx * (0.1 + t * 0.34);
        addCurvedLock(
          [
            [sx, cy + ry * 0.9, cz + rz * 0.14],
            [lerp(sx, ex, 0.55), cy + ry * 0.82, cz + rz * 0.52],
            [ex, cy + ry * 0.74 - drop, cz + rz * 0.6],
          ],
          rx * 0.13 * vScale,
          rx * 0.1 * vScale,
          rx * 0.025,
          0.48,
          true,
        );
      }
      return;
    }

    const xs =
      bangs === 'curtain'
        ? [-0.28, 0.28]
        : bangs === 'wispy'
          ? [-0.3, -0.1, 0.1, 0.3]
          : [-0.34, -0.12, 0.12, 0.34];
    const isSpiky = bangs === 'spiky';
    for (const f of xs) {
      const arcZ = Math.cos(f * 1.15);
      addCurvedLock(
        [
          [cx + f * rx * 0.7, cy + ry * 0.9, cz + rz * (0.14 * arcZ)],
          [cx + f * rx * 0.92, cy + ry * (isSpiky ? 0.88 : 0.82), cz + rz * (0.54 * arcZ)],
          [
            cx + f * rx * (isSpiky ? 1.05 : 0.88),
            cy + ry * (isSpiky ? 0.8 : 0.74) - drop,
            cz + rz * ((isSpiky ? 0.68 : 0.6) * arcZ),
          ],
        ],
        rx * (bangs === 'wispy' ? 0.095 : 0.135) * vScale,
        rx * (bangs === 'wispy' ? 0.075 : 0.105) * vScale,
        rx * 0.024,
        0.48,
        true,
      );
    }
    return;
  }

  const fDrop = ry * clamp(0.38 * len, 0.26, 0.56);

  if (bangs === 'full') {
    const count = 5;
    for (let i = 0; i < count; i++) {
      const f = lerp(-0.66, 0.66, i / (count - 1));
      const arcZ = Math.cos(f * 1.08);
      addCurvedLock(
        [
          [cx + f * rx * 0.72, cy + ry * 0.9, cz + rz * (0.56 * arcZ)],
          [cx + f * rx * 0.96, cy + ry * 0.72, cz + rz * (1.06 * arcZ)],
          [cx + f * rx * 0.94, cy + ry * 0.7 - fDrop, cz + rz * (1.08 * arcZ)],
        ],
        rx * 0.19 * vScale,
        rx * 0.17 * vScale,
        rx * 0.05,
        0.42,
      );
    }
  } else if (bangs === 'side_left' || bangs === 'side_right') {
    const dir = bangs === 'side_right' ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const startX = cx - dir * rx * 0.36 + dir * rx * t * 0.48;
      const endX = cx + dir * rx * (0.18 + t * 0.78);
      const midZ = cz + rz * (1.1 - t * 0.12);
      const endZ = cz + rz * (1.06 - t * 0.32);
      addCurvedLock(
        [
          [startX, cy + ry * 0.9, cz + rz * 0.62],
          [lerp(startX, endX, 0.52), cy + ry * (0.72 - t * 0.06), midZ],
          [endX, cy + ry * (0.44 - t * 0.28 * len), endZ],
        ],
        rx * 0.18 * vScale,
        rx * 0.15 * vScale,
        rx * 0.032,
        0.42,
      );
    }
  } else if (bangs === 'curtain') {
    for (const s of [-1, 1]) {
      addCurvedLock(
        [
          [cx + s * rx * 0.16, cy + ry * 0.94, cz + rz * 0.72],
          [cx + s * rx * 0.84, cy + ry * 0.72, cz + rz * 1.08],
          [cx + s * rx * 1.12, cy + ry * (0.6 - fDrop * 1.05), cz + rz * 0.68],
        ],
        rx * 0.18 * vScale,
        rx * 0.15 * vScale,
        rx * 0.036,
        0.42,
      );
    }
  } else if (bangs === 'wispy') {
    for (const f of [-0.56, -0.2, 0.2, 0.56]) {
      const arcZ = Math.cos(f * 1.08);
      addCurvedLock(
        [
          [cx + f * rx * 0.65, cy + ry * 0.9, cz + rz * (0.62 * arcZ)],
          [cx + f * rx * 0.9, cy + ry * 0.68, cz + rz * (1.06 * arcZ)],
          [cx + f * rx * 0.88, cy + ry * 0.66 - fDrop * (0.8 + Math.abs(f) * 0.35), cz + rz * (1.06 * arcZ)],
        ],
        rx * 0.12 * vScale,
        rx * 0.095 * vScale,
        rx * 0.025,
        0.42,
      );
    }
  } else if (bangs === 'spiky') {
    for (const f of [-0.55, -0.22, 0.06, 0.34, 0.62]) {
      const arcZ = Math.cos(f * 1.05);
      addCurvedLock(
        [
          [cx + f * rx * 0.6, cy + ry * 0.88, cz + rz * (0.56 * arcZ)],
          [cx + f * rx * 0.94, cy + ry * 0.68, cz + rz * (1.08 * arcZ)],
          [cx + f * rx * 1.04, cy + ry * 0.66 - fDrop * 1.05, cz + rz * (1.16 * arcZ)],
        ],
        rx * 0.15 * vScale,
        rx * 0.11 * vScale,
        rx * 0.025,
        0.46,
      );
    }
  }
}
