import { createSeededStream, fnv1a32 } from '../domain/prng';
import type { CharacterDefinition, ProceduralAtlasData } from '../domain/types';
import { clamp, hexToRgb255, lerp, mixRgb255, shadeRgb255 } from '../geometry/math';
import { ATLAS_REGION_LIST, ATLAS_REGIONS } from './atlasLayout';

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/**
 * Pure deterministic procedural texture atlas generator (zero DOM / Three.js dependencies).
 * Row y = 0 maps to v = 0 (bottom), row y = height - 1 maps to v = 1 (top),
 * matching Three.js DataTexture (flipY = false) directly.
 */
export function generateProceduralAtlas(def: CharacterDefinition): ProceduralAtlasData {
  const size = def.visual.atlasResolution;
  const rgba = new Uint8ClampedArray(size * size * 4);
  const pal = def.visual.palette;

  const skin = hexToRgb255(pal.skin);
  const skinShadow = hexToRgb255(pal.skinShadow);
  const cloth1 = hexToRgb255(pal.primaryCloth);
  const cloth2 = hexToRgb255(pal.secondaryCloth);
  const hair = hexToRgb255(pal.hair);
  const eye = hexToRgb255(pal.eye);
  const metal = hexToRgb255(pal.metal);
  const accent = hexToRgb255(pal.accent);

  const rng = createSeededStream(def.seed, 'textures', 'atlas_main', def.facial.headFamily);
  // Precompute deterministic tiny noise table for cloth weave & grain
  const noiseTable = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    noiseTable[i] = rng.signed();
  }
  const sampleNoise = (x: number, y: number): number => {
    const idx = ((x * 37 + y * 17) & 255) >>> 0;
    return noiseTable[idx];
  };

  const setPixel = (x: number, y: number, rgb: [number, number, number]) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = clamp(rgb[0], 0, 255);
    rgba[idx + 1] = clamp(rgb[1], 0, 255);
    rgba[idx + 2] = clamp(rgb[2], 0, 255);
    rgba[idx + 3] = 255;
  };

  const paintRegion = (
    rect: { u0: number; v0: number; u1: number; v1: number },
    painter: (lu: number, lv: number, px: number, py: number) => [number, number, number],
  ) => {
    const x0 = Math.floor(rect.u0 * size);
    const x1 = Math.ceil(rect.u1 * size);
    const y0 = Math.floor(rect.v0 * size);
    const y1 = Math.ceil(rect.v1 * size);
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);

    for (let y = y0; y < y1; y++) {
      const lv = (y - y0 + 0.5) / h;
      for (let x = x0; x < x1; x++) {
        const lu = (x - x0 + 0.5) / w;
        setPixel(x, y, painter(lu, lv, x, y));
      }
    }
  };

  // --- 1. SKIN & LIMBS REGION ---
  paintRegion(ATLAS_REGIONS.skin.rect, (lu, lv, px, py) => {
    const grad = lerp(0.84, 1.06, lv);
    const sideAo = 1 - Math.abs(lu - 0.5) * 0.18;
    const grain = sampleNoise(px, py) * 0.03;
    const base = mixRgb255(skinShadow, skin, clamp(0.45 + lv * 0.55, 0, 1));
    // Subtle joint shadow line near middle (elbow / knee crease)
    const crease = Math.exp(-Math.pow((lv - 0.48) / 0.06, 2)) * 0.12;
    return shadeRgb255(base, grad * sideAo * (1 - crease) + grain);
  });

  // --- 2. HAIR / FUR REGION ---
  paintRegion(ATLAS_REGIONS.hair.rect, (lu, lv, px, py) => {
    const strand = Math.sin(lu * Math.PI * 18 + sampleNoise(px, 0) * 1.4) * 0.11;
    const rootAo = lerp(0.74, 1.12, lv);
    const highlight = Math.exp(-Math.pow((lv - 0.72) / 0.12, 2)) * 0.16;
    return shadeRgb255(hair, rootAo + strand + highlight);
  });

  // --- 3. PRIMARY CLOTH REGION (tunic/vest/robe/cape with trim, folds & collar) ---
  paintRegion(ATLAS_REGIONS.primaryCloth.rect, (lu, lv, px, py) => {
    const weave = ((px + py) & 1) === 0 ? 0.025 : -0.025;
    const fold = Math.sin(lu * Math.PI * 8) * 0.07 * (1 - lv * 0.45);
    const grad = lerp(0.76, 1.08, lv);
    let col = shadeRgb255(cloth1, grad + fold + weave + sampleNoise(px, py) * 0.025);

    // Decorative embroidered hem & collar trim
    if (lv < 0.11 || lv > 0.91) {
      col = shadeRgb255(accent, lerp(0.85, 1.08, lv));
    } else if (lv < 0.14 || lv > 0.88) {
      col = shadeRgb255(cloth1, 0.55);
    }

    // Center placket seam on front (lu ≈ 0.5)
    if (Math.abs(lu - 0.5) < 0.032 && lv > 0.25 && lv < 0.9) {
      col = mixRgb255(col, accent, 0.38);
    }
    return col;
  });

  // --- 4. SECONDARY CLOTH REGION (pants, skirt, loincloth with stitching) ---
  paintRegion(ATLAS_REGIONS.secondaryCloth.rect, (lu, lv, px, py) => {
    const twill = ((px + py * 2) % 3 === 0 ? 0.03 : -0.015);
    const kneeFade = Math.exp(-Math.pow((lv - 0.52) / 0.14, 2)) * 0.08;
    const grad = lerp(0.74, 1.04, 1 - lv);
    let col = shadeRgb255(cloth2, grad + kneeFade + twill + sampleNoise(px, py) * 0.02);
    if (lv < 0.08 || lv > 0.92) {
      col = shadeRgb255(cloth2, 0.65);
    }
    return col;
  });

  // --- 5. METAL & ARMOR REGION (brushed metallic gradient, specular band & rivets) ---
  paintRegion(ATLAS_REGIONS.metal.rect, (lu, lv, px, py) => {
    const specBand = Math.exp(-Math.pow((lv - 0.68) / 0.14, 2)) * 0.34;
    const darkBand = Math.exp(-Math.pow((lv - 0.32) / 0.16, 2)) * 0.22;
    const brush = sampleNoise(px, Math.floor(py / 2)) * 0.05;
    let col = shadeRgb255(metal, 0.88 + specBand - darkBand + brush);

    // Trim edge and rivets
    if (lv < 0.09 || lv > 0.91) {
      col = shadeRgb255(accent, 0.96);
    } else if ((lv > 0.12 && lv < 0.18) || (lv > 0.82 && lv < 0.88)) {
      const rivetSpacing = (lu * 10) % 1;
      if (Math.abs(rivetSpacing - 0.5) < 0.14) {
        col = shadeRgb255(metal, 1.32);
      }
    }
    return col;
  });

  // --- 6. ACCENT / LEATHER / BOOTS / HORNS REGION ---
  paintRegion(ATLAS_REGIONS.accent.rect, (lu, lv, px, py) => {
    const ridge = Math.sin(lv * Math.PI * 16) * 0.08;
    const grad = lerp(0.7, 1.14, lv);
    const grain = sampleNoise(px, py) * 0.04;
    return shadeRgb255(accent, grad + ridge + grain);
  });

  // --- 7. FACE & HEAD QUADRANT (u = 0.5 is front nose center, v = 0.0 chin -> v = 1.0 crown) ---
  const f = def.facial;
  const eyeCount = clamp(Math.round(f.eyeCount), 0, 6);
  const eyeScale = clamp(f.eyeScale, 0.65, 1.6);

  // Map 0..6 eyes into clean UV coordinates centered at lu = 0.5, lv ≈ 0.58
  const eyeCenters = computeFaceUvEyes(eyeCount, f.headFamily);

  paintRegion(ATLAS_REGIONS.face.rect, (lu, lv, px, py) => {
    const dxCenter = Math.abs(lu - 0.5);
    const frontMask = clamp(1 - dxCenter / 0.34, 0, 1);

    // Base head skin/material with painted anatomical shading (chin shadow, cheekbone lift, brow shadow)
    const chinAo = smoothstepLocal(0.06, 0.26, lv);
    const cheekLight = Math.exp(-Math.pow((lv - 0.44) / 0.18, 2)) * frontMask * 0.12;
    const crownShade = lerp(0.92, 1.06, lv);
    const grain = sampleNoise(px, py) * 0.025;

    let col = mixRgb255(skinShadow, skin, clamp(0.35 + chinAo * 0.65, 0, 1));
    col = shadeRgb255(col, crownShade + cheekLight + grain);

    // Hairline / scalp tone near top & back of cranium
    if (f.hairStyle !== 'none' && f.headFamily !== 'skeletal' && f.headFamily !== 'mechanical') {
      const backHair = dxCenter > 0.28 && lv > 0.38;
      const topHair = lv > 0.82 - dxCenter * 0.25;
      if (backHair || topHair) {
        col = shadeRgb255(hair, lerp(0.82, 1.08, lv) + Math.sin(lu * 50) * 0.06);
      }
    }

    // Head-family specific painted anatomy
    if (f.headFamily === 'bovine') {
      // Fur stripes & darker muzzle / nostrils on lower front
      const fur = Math.sin(lu * 45 + lv * 14) * 0.07;
      col = shadeRgb255(col, 1 + fur);
      if (frontMask > 0.35 && lv > 0.14 && lv < 0.44) {
        const muzzleTint = shadeRgb255(skinShadow, 0.72);
        col = mixRgb255(col, muzzleTint, 0.55);
      }
    } else if (f.headFamily === 'mechanical') {
      // Panel seams & metallic visor housing
      const seam =
        Math.abs(lv - 0.74) < 0.018 ||
        Math.abs(lv - 0.34) < 0.018 ||
        Math.abs(dxCenter - 0.18) < 0.014;
      if (seam) col = shadeRgb255(metal, 0.42);
      if (frontMask > 0.4 && lv > 0.48 && lv < 0.68) {
        col = [26, 32, 38];
      }
    } else if (f.headFamily === 'skeletal') {
      // Dark cheekbones, nasal cavity, and vertical tooth bars
      if (frontMask > 0.4 && lv > 0.36 && lv < 0.48 && dxCenter < 0.045) {
        col = [24, 21, 20];
      }
      if (frontMask > 0.45 && lv > 0.16 && lv < 0.28 && dxCenter < 0.11) {
        const tooth = Math.sin((lu - 0.5) * 140) > -0.2;
        col = tooth ? shadeRgb255(skin, 1.12) : [32, 26, 24];
      }
    } else if (f.headFamily === 'elf_orc') {
      // Subtle tribal/monk brow mark or cheekbone contour
      if (dxCenter < 0.025 && lv > 0.64 && lv < 0.78) {
        col = mixRgb255(col, accent, 0.75);
      }
    }

    // Brow line above eyes
    if (eyeCount > 0 && frontMask > 0.35 && lv > 0.65 && lv < 0.71 && dxCenter < 0.21) {
      const browColor = f.headFamily === 'mechanical' ? shadeRgb255(metal, 0.55) : shadeRgb255(hair, 0.78);
      col = mixRgb255(col, browColor, 0.82);
    }

    // Nose shadow & mouth line (non-mechanical, non-skeletal)
    if (f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal') {
      if (dxCenter < 0.028 && lv > 0.37 && lv < 0.54) {
        col = mixRgb255(col, skinShadow, 0.35);
      }
      if (dxCenter < 0.078 && Math.abs(lv - 0.26) < 0.022) {
        const mouthCol = shadeRgb255(skinShadow, 0.56);
        col = mixRgb255(col, mouthCol, 0.82);
      }
    }

    // Dynamic Eyes (0..6 eyes) with bold lash outline, sclera, iris, pupil & specular glint
    const rxEye = 0.056 * eyeScale * (eyeCount > 2 ? 0.8 : 1.0);
    const ryEye = 0.052 * eyeScale * (eyeCount > 2 ? 0.8 : 1.0);

    for (const [eu, ev] of eyeCenters) {
      const ex = (lu - eu) / rxEye;
      const ey = (lv - ev) / ryEye;
      const d2 = ex * ex + ey * ey;
      if (d2 <= 1.25) {
        if (f.headFamily === 'mechanical') {
          if (d2 > 0.9) {
            col = [36, 44, 52];
          } else if (d2 > 0.28) {
            col = eye;
          } else {
            col = [235, 250, 255];
          }
        } else if (f.headFamily === 'skeletal') {
          if (d2 > 0.36) {
            col = [20, 16, 18];
          } else {
            col = eye;
          }
        } else {
          if (d2 > 0.86 || (ey > 0.52 && d2 > 0.52)) {
            col = shadeRgb255(hair, 0.42);
          } else if (d2 > 0.44) {
            col = [242, 238, 230];
          } else if (d2 > 0.14) {
            col = eye;
          } else {
            col = [16, 18, 24];
          }
          const gx = ex - 0.24;
          const gy = ey - 0.24;
          if (gx * gx + gy * gy < 0.11) {
            col = [254, 254, 255];
          }
        }
      }
    }

    return col;
  });

  // Optional baked subtle 15-bit + Bayer pass ONLY if colorQuantize15Bit is active AND resolution <= 128
  // (Live shader also performs real-time screen-space 15-bit quantization + Bayer 4x4.)
  if (def.visual.shader.enabled && def.visual.shader.colorQuantize15Bit && size <= 128) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const bayer = def.visual.shader.bayerDither
          ? ((BAYER_4X4[y & 3][x & 3] / 16) - 0.5) * 6.0
          : 0;
        for (let c = 0; c < 3; c++) {
          const v = clamp(rgba[idx + c] + bayer, 0, 255);
          rgba[idx + c] = Math.round((v / 255) * 31) * (255 / 31);
        }
      }
    }
  }

  // Deterministic full-buffer FNV-1a checksum over all RGBA pixels
  let h = fnv1a32(`${size}|${def.seed}`);
  for (let i = 0; i < rgba.length; i += 4) {
    h ^= rgba[i];
    h = Math.imul(h, 0x01000193);
    h ^= rgba[i + 1];
    h = Math.imul(h, 0x01000193);
    h ^= rgba[i + 2];
    h = Math.imul(h, 0x01000193);
  }

  return {
    width: size,
    height: size,
    rgba,
    hash: (h >>> 0).toString(16).padStart(8, '0'),
    regions: ATLAS_REGION_LIST.map((r) => ({
      id: r.id,
      label: r.label,
      ...r.rect,
    })),
  };
}

function computeFaceUvEyes(
  eyeCount: number,
  family: CharacterDefinition['facial']['headFamily'],
): Array<[number, number]> {
  const spread = family === 'bovine' ? 0.145 : 0.105;
  const baseV = family === 'bovine' ? 0.58 : 0.54;
  switch (eyeCount) {
    case 0:
      return [];
    case 1:
      return [[0.5, baseV + 0.02]];
    case 2:
      return [
        [0.5 - spread, baseV],
        [0.5 + spread, baseV],
      ];
    case 3:
      return [
        [0.5 - spread, baseV - 0.02],
        [0.5 + spread, baseV - 0.02],
        [0.5, baseV + 0.11],
      ];
    case 4:
      return [
        [0.5 - spread, baseV - 0.03],
        [0.5 + spread, baseV - 0.03],
        [0.5 - spread * 0.72, baseV + 0.1],
        [0.5 + spread * 0.72, baseV + 0.1],
      ];
    case 5:
      return [
        [0.5 - spread, baseV - 0.03],
        [0.5 + spread, baseV - 0.03],
        [0.5 - spread * 0.84, baseV + 0.09],
        [0.5 + spread * 0.84, baseV + 0.09],
        [0.5, baseV + 0.13],
      ];
    default:
      return [
        [0.5 - spread, baseV - 0.04],
        [0.5 + spread, baseV - 0.04],
        [0.5 - spread * 0.88, baseV + 0.06],
        [0.5 + spread * 0.88, baseV + 0.06],
        [0.5 - spread * 0.52, baseV + 0.14],
        [0.5 + spread * 0.52, baseV + 0.14],
      ];
  }
}

function smoothstepLocal(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}
