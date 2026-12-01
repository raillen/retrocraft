import { fnv1a32 } from '../domain/prng';
import type {
  CharacterDefinition,
  ClothPattern,
  EyeHighlightStyle,
  EyeShape,
  HeadFamily,
  ProceduralAtlasData,
  PupilStyle,
} from '../domain/types';
import { clamp, hexToRgb255, lerp, mixRgb255, shadeRgb255 } from '../geometry/math';
import { ATLAS_REGION_LIST, ATLAS_REGIONS } from './atlasLayout';

type Rgb = [number, number, number];

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Deterministic integer 2D hash in [0, 1) — zero Math.random() */
function hash2(ix: number, iy: number, seed: number): number {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [0, 1] */
function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** 3-octave fractional Brownian motion in [0, 1] */
function fbm2D(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 0.54;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < 3; o++) {
    sum += valueNoise2D(x * freq, y * freq, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/** Distance to segment (ax,ay)-(bx,by) */
function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const len2 = vx * vx + vy * vy || 1e-6;
  const t = clamp((wx * vx + wy * vy) / len2, 0, 1);
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

/**
 * Evaluates a rich cloth/armor procedural pattern in local region UV [0..1]^2.
 */
function sampleClothPattern(
  pattern: ClothPattern,
  lu: number,
  lv: number,
  base: Rgb,
  trim: Rgb,
  metal: Rgb,
  accent: Rgb,
  detail: number,
  seed: number,
): Rgb {
  const fbm = fbm2D(lu * 18, lv * 18, seed);
  const fine = valueNoise2D(lu * 58, lv * 58, seed + 13);
  const fold = Math.sin(lu * Math.PI * 10 + fbm * 1.4) * 0.08 * (1 - lv * 0.4);
  const grad = lerp(0.76, 1.09, lv);
  const weaveAmt = 0.03 + detail * 0.06;

  switch (pattern) {
    case 'solid_shaded': {
      const micro = (fine - 0.5) * weaveAmt;
      return shadeRgb255(base, grad + fold + micro);
    }

    case 'woven_linen': {
      const warp = Math.sin(lu * Math.PI * 64) * 0.5;
      const weft = Math.sin(lv * Math.PI * 64) * 0.5;
      const weave = (warp * weft) * (0.06 + detail * 0.08);
      const slub = (fbm - 0.5) * 0.09 * detail;
      return shadeRgb255(base, grad + fold + weave + slub);
    }

    case 'quilted': {
      // Diamond quilted gambeson with stitch lines and puffed centers
      const du = ((lu * 10 + lv * 10) % 1 + 1) % 1;
      const dv = ((lu * 10 - lv * 10) % 1 + 1) % 1;
      const edge = Math.min(Math.min(du, 1 - du), Math.min(dv, 1 - dv));
      const puff = smoothstep(0.0, 0.24, edge);
      const seamDark = edge < 0.06 ? -0.26 * (0.5 + detail * 0.5) : 0;
      const puffLight = puff * 0.14 * (0.5 + detail * 0.5);
      return shadeRgb255(base, grad + fold * 0.6 + puffLight + seamDark + (fine - 0.5) * 0.03);
    }

    case 'striped': {
      const stripe = Math.sin(lu * Math.PI * 16) > 0.15 ? 1 : 0;
      const c = stripe ? mixRgb255(base, trim, 0.42) : base;
      return shadeRgb255(c, grad + fold + (fine - 0.5) * weaveAmt);
    }

    case 'plaid': {
      const bandU = Math.abs(((lu * 6) % 1) - 0.5) < 0.14 ? 1 : 0;
      const bandV = Math.abs(((lv * 6) % 1) - 0.5) < 0.14 ? 1 : 0;
      const thinU = Math.abs(((lu * 6 + 0.5) % 1) - 0.5) < 0.035 ? 1 : 0;
      const thinV = Math.abs(((lv * 6 + 0.5) % 1) - 0.5) < 0.035 ? 1 : 0;
      let c = base;
      if (bandU || bandV) c = mixRgb255(c, shadeRgb255(base, 0.62), bandU && bandV ? 0.68 : 0.42);
      if (thinU || thinV) c = mixRgb255(c, trim, 0.65);
      return shadeRgb255(c, grad + fold * 0.8 + (fine - 0.5) * weaveAmt);
    }

    case 'ornate_trim': {
      // Refined damask weave + delicate gold border piping near hem & collar
      const brocade = Math.sin(lu * Math.PI * 26) * Math.cos(lv * Math.PI * 26);
      const brocadeAmt = smoothstep(0.55, 0.92, Math.abs(brocade)) * 0.1 * (0.4 + detail * 0.6);
      let c = mixRgb255(base, trim, brocadeAmt);
      c = shadeRgb255(c, grad + fold + (fine - 0.5) * 0.03);
      if ((lv > 0.09 && lv < 0.13) || (lv > 0.87 && lv < 0.91)) {
        const diamond = Math.abs(((lu * 18) % 1) - 0.5) + Math.abs((((lv - 0.09) * 18) % 1) - 0.5);
        if (diamond < 0.28) c = mixRgb255(c, trim, 0.78);
      }
      return c;
    }

    case 'camo': {
      const n1 = fbm2D(lu * 7.5, lv * 7.5, seed + 21);
      const n2 = fbm2D(lu * 12 + 4.3, lv * 12 + 1.7, seed + 55);
      let c = base;
      if (n1 > 0.57) c = shadeRgb255(base, 0.66);
      else if (n2 > 0.6) c = mixRgb255(base, accent, 0.58);
      else if (n1 < 0.36) c = shadeRgb255(base, 1.18);
      return shadeRgb255(c, grad + fold * 0.7 + (fine - 0.5) * 0.04);
    }

    case 'chainmail': {
      // Interlocking metallic maille ring rows
      const row = Math.floor(lv * 26);
      const uOff = (row & 1) * 0.5;
      const cellU = ((lu * 24 + uOff) % 1) - 0.5;
      const cellV = ((lv * 26) % 1) - 0.5;
      const r = Math.hypot(cellU, cellV);
      const isRing = r > 0.24 && r < 0.48;
      const ringSpec = isRing ? 1.15 - Math.abs(r - 0.36) * 2.5 + (cellV > 0 ? 0.15 : -0.15) : 0.42;
      const mailBase = mixRgb255(metal, base, 0.28);
      return shadeRgb255(mailBase, clamp(ringSpec, 0.35, 1.38) * lerp(0.84, 1.08, lv));
    }

    case 'worn_leather': {
      const pebble = valueNoise2D(lu * 38, lv * 38, seed + 31) * 0.12 * (0.4 + detail * 0.6);
      const grain = (fbm - 0.5) * 0.16;
      const sheen = Math.exp(-Math.pow((lv - 0.65) / 0.22, 2)) * 0.16;
      const c = mixRgb255(base, accent, 0.22);
      return shadeRgb255(c, grad + fold * 0.75 + pebble + grain + sheen);
    }

    case 'scales': {
      const row = Math.floor(lv * 18);
      const uOff = (row & 1) * 0.5;
      const cu = ((lu * 16 + uOff) % 1) - 0.5;
      const cv = (lv * 18) % 1;
      const d = Math.hypot(cu * 1.15, (cv - 0.18) * 1.05);
      const edgeShadow = smoothstep(0.42, 0.54, d) * -0.34;
      const centerSpec = Math.exp(-Math.pow(d / 0.26, 2)) * 0.22;
      const scaleTint = mixRgb255(base, trim, smoothstep(0.32, 0.48, d) * 0.25);
      return shadeRgb255(scaleTint, grad + fold * 0.5 + edgeShadow + centerSpec + (fine - 0.5) * 0.03);
    }
  }
}

/**
 * Pure deterministic procedural hand-painted PS1 texture atlas generator.
 * Row y = 0 maps to v = 0 (bottom), row y = height - 1 maps to v = 1 (top),
 * matching Three.js DataTexture (flipY = false) directly.
 */
export function generateProceduralAtlas(def: CharacterDefinition): ProceduralAtlasData {
  const size = def.visual.atlasResolution;
  const rgba = new Uint8ClampedArray(size * size * 4);
  const pal = def.visual.palette;
  const f = def.facial;
  const vis = def.visual;

  const skin = hexToRgb255(pal.skin);
  const skinShadow = hexToRgb255(pal.skinShadow);
  const cloth1 = hexToRgb255(pal.primaryCloth);
  const cloth2 = hexToRgb255(pal.secondaryCloth);
  const clothTrim = hexToRgb255(pal.clothTrim);
  const hair = hexToRgb255(pal.hair);
  const eyebrowCol = hexToRgb255(pal.eyebrow);
  const eyeCol = hexToRgb255(pal.eye);
  const eyeCol2 = hexToRgb255(pal.eyeSecondary);
  const scleraCol = hexToRgb255(pal.sclera);
  const lipCol = hexToRgb255(pal.lip);
  const makeupCol = hexToRgb255(pal.makeup);
  const metal = hexToRgb255(pal.metal);
  const accent = hexToRgb255(pal.accent);

  const seedNum = fnv1a32(`${def.seed}|${f.headFamily}|${vis.clothPattern}`);
  const weathering = clamp(vis.weathering, 0, 1);
  const fabricDetail = clamp(vis.fabricDetail, 0, 1);
  const skinDetail = clamp(vis.skinDetail, 0, 1);

  const setPixel = (x: number, y: number, rgb: Rgb) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = clamp(rgb[0], 0, 255);
    rgba[idx + 1] = clamp(rgb[1], 0, 255);
    rgba[idx + 2] = clamp(rgb[2], 0, 255);
    rgba[idx + 3] = 255;
  };

  const paintRegion = (
    rect: { u0: number; v0: number; u1: number; v1: number },
    painter: (lu: number, lv: number, px: number, py: number) => Rgb,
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

  // =========================================================================
  // 1. SKIN & LIMBS REGION (anatomical muscle tone, warm subsurface, species pattern)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.skin.rect, (lu, lv) => {
    const grad = lerp(0.82, 1.07, lv);
    const sideAo = 1 - Math.abs(lu - 0.5) * 0.2;
    const fbm = fbm2D(lu * 14, lv * 14, seedNum + 5);
    const fine = valueNoise2D(lu * 44, lv * 44, seedNum + 19);

    // Subtle anatomical muscle highlight + elbow/knee crease AO
    const muscleHi = Math.exp(-Math.pow((lv - 0.72) / 0.16, 2)) * (1 - Math.abs(lu - 0.5) * 1.4) * 0.1 * (0.5 + def.proportions.musculature * 0.7);
    const jointCrease = Math.exp(-Math.pow((lv - 0.48) / 0.055, 2)) * 0.13;
    let col = mixRgb255(skinShadow, skin, clamp(0.38 + lv * 0.62, 0, 1));

    // Species skin finish
    if (f.headFamily === 'reptilian') {
      const row = Math.floor(lv * 22);
      const cu = ((lu * 18 + (row & 1) * 0.5) % 1) - 0.5;
      const cv = (lv * 22) % 1;
      const d = Math.hypot(cu * 1.1, cv - 0.25);
      col = shadeRgb255(col, 1.06 - smoothstep(0.32, 0.52, d) * 0.24);
    } else if (f.headFamily === 'bovine' || f.headFamily === 'feline') {
      const fur = (Math.sin(lu * 54 + fbm * 4) * 0.07 + (fine - 0.5) * 0.08) * (0.5 + skinDetail * 0.5);
      col = shadeRgb255(col, 1 + fur);
    } else if (f.headFamily === 'mechanical') {
      const panel = Math.abs(lv - 0.5) < 0.015 || Math.abs(lu - 0.25) < 0.014 || Math.abs(lu - 0.75) < 0.014;
      col = panel ? shadeRgb255(metal, 0.45) : shadeRgb255(mixRgb255(skin, metal, 0.4), 0.94 + Math.exp(-Math.pow((lv - 0.68) / 0.16, 2)) * 0.22);
    }

    const grain = (fbm - 0.5) * 0.07 * skinDetail + (fine - 0.5) * 0.04 * skinDetail;
    return shadeRgb255(col, grad * sideAo * (1 - jointCrease) + muscleHi + grain);
  });

  // =========================================================================
  // 2. HAIR / FUR REGION (multi-frequency painted locks + PS1 anisotropic specular halo!)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.hair.rect, (lu, lv) => {
    const macroLock = Math.sin(lu * Math.PI * 10 + valueNoise2D(lu * 6, lv * 2, seedNum + 41) * 1.6) * 0.11;
    const fineStrand = Math.sin(lu * Math.PI * 38 + valueNoise2D(lu * 24, lv * 6, seedNum + 47) * 2.2) * 0.075;
    const micro = (valueNoise2D(lu * 64, lv * 16, seedNum + 53) - 0.5) * 0.06;

    // Deep dark roots -> rich midtone -> subtle tip lightening
    const rootGrad = lerp(0.68, 1.08, smoothstep(0.0, 0.85, lv));
    // Classic JRPG / PS1 curved glossy highlight ribbon across upper-mid hair
    const haloWave = 0.7 + Math.sin(lu * Math.PI * 6) * 0.045;
    const halo = Math.exp(-Math.pow((lv - haloWave) / 0.085, 2)) * (0.28 + Math.max(0, macroLock) * 0.8);
    const secondHalo = Math.exp(-Math.pow((lv - (haloWave - 0.16)) / 0.05, 2)) * 0.09;

    let col = shadeRgb255(hair, rootGrad + macroLock + fineStrand + micro);
    // Warm sunlit shift in the anisotropic highlight
    if (halo + secondHalo > 0.04) {
      const hiCol: Rgb = [
        clamp(hair[0] * 1.35 + 42, 0, 255),
        clamp(hair[1] * 1.32 + 38, 0, 255),
        clamp(hair[2] * 1.28 + 34, 0, 255),
      ];
      col = mixRgb255(col, hiCol, clamp(halo + secondHalo, 0, 0.72));
    }
    return col;
  });

  // =========================================================================
  // 3. PRIMARY CLOTH REGION (10 patterns + folds + embroidered trim + placket + weathering)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.primaryCloth.rect, (lu, lv) => {
    let col = sampleClothPattern(
      vis.clothPattern,
      lu,
      lv,
      cloth1,
      clothTrim,
      metal,
      accent,
      fabricDetail,
      seedNum + 101,
    );

    // Refined hem & collar trim + dark piping seam
    if (lv < 0.068 || lv > 0.955) {
      const trimShine = lerp(0.86, 1.1, lv) + Math.sin(lu * Math.PI * 28) * 0.05;
      col = shadeRgb255(clothTrim, trimShine);
    } else if (lv < 0.085 || lv > 0.94) {
      col = shadeRgb255(cloth1, 0.52);
    }

    // Center front placket seam, stitching & small crisp buttons (lu ≈ 0.5)
    const centerD = Math.abs(lu - 0.5);
    if (centerD < 0.022 && lv > 0.2 && lv < 0.92) {
      col = mixRgb255(col, shadeRgb255(cloth1, 0.78), 0.45);
      if (centerD < 0.005) {
        col = shadeRgb255(col, 0.55);
      }
      const btn = ((lv * 9) % 1) - 0.5;
      if (Math.hypot(centerD * 22, btn * 1.6) < 0.16) {
        col = shadeRgb255(clothTrim, 1.12);
      }
    }

    // Subtle chest-pocket / seam contour lines
    if (Math.abs(lv - 0.64) < 0.01 && centerD > 0.08 && centerD < 0.2) {
      col = shadeRgb255(col, 0.68);
    }

    // Weathering: hem dirt/grime + subtle worn scuffs
    if (weathering > 0.01) {
      const dirtNoise = fbm2D(lu * 12, lv * 10, seedNum + 131);
      const hemDirt = smoothstep(0.32, 0.0, lv) * dirtNoise * weathering * 0.65;
      col = mixRgb255(col, [58, 46, 36], clamp(hemDirt, 0, 0.6));
      const wear = smoothstep(0.62, 0.85, fbm2D(lu * 16 + 2, lv * 16 + 5, seedNum + 137)) * weathering * 0.24;
      col = shadeRgb255(col, 1 + wear * 0.4 - hemDirt * 0.2);
    }

    return col;
  });

  // =========================================================================
  // 4. SECONDARY CLOTH REGION (pants/skirts/underlayers with twill, creases, cuff trim)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.secondaryCloth.rect, (lu, lv) => {
    const secPattern: ClothPattern =
      vis.clothPattern === 'plaid' || vis.clothPattern === 'camo' || vis.clothPattern === 'striped'
        ? vis.clothPattern
        : vis.clothPattern === 'chainmail'
          ? 'worn_leather'
          : 'woven_linen';

    let col = sampleClothPattern(
      secPattern,
      lu,
      1 - lv,
      cloth2,
      clothTrim,
      metal,
      accent,
      fabricDetail * 0.85,
      seedNum + 203,
    );

    // Subtle knee highlight / fade & outer seam stitch
    const kneeFade = Math.exp(-Math.pow((lv - 0.54) / 0.14, 2)) * (0.08 + weathering * 0.14);
    col = shadeRgb255(col, 1 + kneeFade);

    if (Math.abs(lu - 0.25) < 0.012 || Math.abs(lu - 0.75) < 0.012) {
      col = shadeRgb255(col, 0.72);
    }

    // Hem & waist edge trim
    if (lv < 0.07 || lv > 0.93) {
      col = mixRgb255(shadeRgb255(cloth2, 0.65), clothTrim, 0.35);
    }

    // Bottom cuff mud weathering
    if (weathering > 0.01) {
      const dirt = smoothstep(0.7, 1.0, lv) * fbm2D(lu * 14, lv * 14, seedNum + 223) * weathering * 0.6;
      col = mixRgb255(col, [54, 44, 34], clamp(dirt, 0, 0.58));
    }
    return col;
  });

  // =========================================================================
  // 5. METAL & ARMOR REGION (brushed steel reflection bands, beveled trim, 3D rivets, scratches)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.metal.rect, (lu, lv) => {
    // Classic painterly chrome/steel environment reflection bands
    const skySpec = Math.exp(-Math.pow((lv - 0.72) / 0.13, 2)) * 0.42;
    const horizonDark = Math.exp(-Math.pow((lv - 0.44) / 0.11, 2)) * 0.32;
    const groundBounce = Math.exp(-Math.pow((lv - 0.22) / 0.14, 2)) * 0.18;
    const brush = (valueNoise2D(lu * 46, lv * 8, seedNum + 307) - 0.5) * 0.11;
    let col = shadeRgb255(metal, 0.9 + skySpec - horizonDark + groundBounce + brush);

    // Gold/trim beveled border
    if (lv < 0.085 || lv > 0.915) {
      col = shadeRgb255(clothTrim, 0.95 + Math.exp(-Math.pow((lu - 0.5) / 0.3, 2)) * 0.18);
    } else if (lv < 0.105 || lv > 0.895) {
      col = shadeRgb255(metal, 0.38);
    }

    // Shaded 3D rivets along upper & lower armor borders
    for (const rV of [0.15, 0.85]) {
      const cellU = ((lu * 10) % 1) - 0.5;
      const cellV = (lv - rV) * 14;
      const r = Math.hypot(cellU, cellV);
      if (r < 0.24) {
        const rivetLit = 1.38 - cellU * 0.5 + cellV * 0.6;
        col = shadeRgb255(metal, clamp(rivetLit, 0.55, 1.55));
      } else if (r < 0.31 && cellV < 0) {
        col = shadeRgb255(col, 0.55); // tiny rivet drop shadow
      }
    }

    // Center armor ridge line
    if (Math.abs(lu - 0.5) < 0.022) {
      col = shadeRgb255(col, lu < 0.5 ? 1.18 : 0.84);
    }

    // Battle scratches & patina weathering
    if (weathering > 0.01) {
      const patina = smoothstep(0.55, 0.85, fbm2D(lu * 16, lv * 16, seedNum + 331)) * weathering * 0.45;
      col = mixRgb255(col, [78, 56, 38], patina);
      const scratch = valueNoise2D(lu * 42 + lv * 14, lv * 6, seedNum + 337);
      if (scratch > 0.88 - weathering * 0.08) {
        col = shadeRgb255(metal, 1.36);
      }
    }
    return col;
  });

  // =========================================================================
  // 6. ACCENT / LEATHER / BOOTS / HORNS REGION (stitched leather, straps & horn ridges)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.accent.rect, (lu, lv) => {
    const fbm = fbm2D(lu * 16, lv * 16, seedNum + 401);
    const grain = (valueNoise2D(lu * 48, lv * 48, seedNum + 409) - 0.5) * 0.1;
    const ridge = Math.sin(lv * Math.PI * 14) * 0.075;
    const sheen = Math.exp(-Math.pow((lv - 0.64) / 0.18, 2)) * 0.18;
    const grad = lerp(0.7, 1.12, lv);
    let col = shadeRgb255(accent, grad + ridge + sheen + (fbm - 0.5) * 0.14 + grain);

    // Subtle saddle stitching lines near borders
    if (Math.abs(lv - 0.12) < 0.016 || Math.abs(lv - 0.88) < 0.016) {
      const dash = ((lu * 28) % 1) < 0.55;
      if (dash) col = mixRgb255(col, clothTrim, 0.55);
    }
    return col;
  });

  // =========================================================================
  // 7. FACE & HEAD QUADRANT (u = 0.5 front center, v = 0 chin -> v = 1 crown)
  //    + Companion per-pixel animated blinkFace buffer (RGB closed lid, A sweep threshold)
  // =========================================================================
  const eyeCount = clamp(Math.round(f.eyeCount), 0, 6);
  const eyeScale = clamp(f.eyeScale, 0.65, 1.6);
  const irisSizeMult = clamp(f.irisSize ?? 1.0, 0.7, 1.35);
  const eyelidOpenness = clamp(f.eyelidOpenness ?? 1.0, 0.25, 1.15);
  const eyeshadowAmt = clamp(f.eyeshadow ?? 0, 0, 1);
  const eyeBagsAmt = clamp(f.eyeBags ?? 0, 0, 1);
  const eyeGlowAmt = clamp(f.eyeGlow ?? 0, 0, 1);
  const eyeHighlight: EyeHighlightStyle = f.eyeHighlight ?? 'dual';
  const eyeCenters = computeFaceUvEyes(eyeCount, f.headFamily, f.eyeSpacing, f.eyeHeight);

  const faceRect = ATLAS_REGIONS.face.rect;
  const faceX0 = Math.floor(faceRect.u0 * size);
  const faceX1 = Math.ceil(faceRect.u1 * size);
  const faceY0 = Math.floor(faceRect.v0 * size);
  const faceY1 = Math.ceil(faceRect.v1 * size);
  const faceW = Math.max(1, faceX1 - faceX0);
  const faceH = Math.max(1, faceY1 - faceY0);
  const blinkRgba = new Uint8ClampedArray(faceW * faceH * 4);

  const scaleMult = eyeCount > 2 ? 0.78 : 1.0;
  const rxBase = 0.046 * eyeScale * scaleMult;
  const ryBase = 0.058 * eyeScale * scaleMult;

  const evaluateOpenEyeSample = (
    slu: number,
    slv: number,
    baseCol: Rgb,
    ei: number,
    eu: number,
    ev: number,
    sideSign: -1 | 0 | 1,
  ): Rgb => {
    let col = baseCol;
    const rawX = (slu - eu) / rxBase;
    const rawY = (slv - ev) / ryBase;
    const tilt = f.eyeTilt * 0.65 * (sideSign === 0 ? 0 : sideSign);
    const cosA = Math.cos(tilt);
    const sinA = Math.sin(tilt);
    const rx = rawX * cosA + rawY * sinA;
    const ry = -rawX * sinA + rawY * cosA;
    const ex = sideSign < 0 ? -rx : rx; // +ex outer corner, -ex inner corner

    if (Math.abs(ex) > 1.75 || Math.abs(ry) > 1.95) return col;

    const { upper, lower, irisScale } = evaluateEyeShape(f.eyeShape, ex, eyelidOpenness);
    const inHoriz = Math.abs(ex) < 1.04;

    if (f.headFamily === 'mechanical') {
      const d = Math.hypot(ex * 0.9, ry * 1.05);
      if (d < 1.08) {
        if (d > 0.86) col = [26, 34, 44];
        else if (d > 0.32) {
          const irisBase = ei % 2 === 1 ? eyeCol2 : eyeCol;
          col = shadeRgb255(irisBase, 1.08 + eyeGlowAmt * 0.45 - d * 0.34);
          if (Math.abs(d - 0.58) < 0.07) col = [220, 248, 255];
        } else {
          col = [242, 254, 255];
        }
      }
      return col;
    }

    if (f.headFamily === 'skeletal') {
      const d = Math.hypot(ex * 0.92, ry * 0.92);
      if (d < 1.12) {
        col = [16, 13, 16];
        if (d < 0.38) {
          const glowCol = shadeRgb255(ei % 2 === 1 ? eyeCol2 : eyeCol, 1.0 + eyeGlowAmt * 0.65);
          col = mixRgb255(col, glowCol, smoothstep(0.38, 0.08, d));
        }
      }
      return col;
    }

    // Soft orbital ambient occlusion + eyeshadow wash above upper lid
    const upperDist = ry - upper;
    if (upperDist > -0.05 && upperDist < 0.72 && Math.abs(ex) < 1.38) {
      const socketShadow =
        smoothstep(0.72, 0.14, upperDist) *
        smoothstep(1.38, 0.42, Math.abs(ex)) *
        0.18;
      col = mixRgb255(col, shadeRgb255(skinShadow, 0.82), socketShadow);

      if (eyeshadowAmt > 0.01) {
        const esMask =
          smoothstep(0.68, 0.06, upperDist) *
          smoothstep(1.32, 0.35, Math.abs(ex)) *
          eyeshadowAmt *
          0.66;
        col = mixRgb255(col, makeupCol, clamp(esMask, 0, 0.72));
      }
    }

    // Under-eye shadow / bags (great for PS1 horror, Quake/HL1 veterans, tired expressions)
    if (eyeBagsAmt > 0.01 && ry < lower && ry > lower - 0.85 && Math.abs(ex) < 1.25) {
      const bagDist = lower - ry;
      const bagHollow =
        Math.exp(-Math.pow((bagDist - 0.36) / 0.24, 2)) *
        smoothstep(1.22, 0.28, Math.abs(ex)) *
        eyeBagsAmt;
      const bagCol = mixRgb255(shadeRgb255(skinShadow, 0.68), [78, 56, 74], 0.32);
      col = mixRgb255(col, bagCol, clamp(bagHollow * 0.58, 0, 0.62));
    }

    // Crisp anatomical double-eyelid crease above the eye opening
    const creaseY = upper + 0.34;
    if (Math.abs(ex) < 1.12 && Math.abs(ry - creaseY) < 0.1) {
      const creaseMask =
        smoothstep(1.12, 0.45, Math.abs(ex)) *
        smoothstep(0.1, 0.02, Math.abs(ry - creaseY));
      col = mixRgb255(col, shadeRgb255(skinShadow, 0.56), clamp(creaseMask * 0.58, 0, 0.62));
    }

    // Winged eyeliner & tapered outer lashes extending past outer canthus (+ex)
    if (ex > 0.72 && ex < 1.56) {
      const wingReach = 0.88 + f.eyeliner * 0.65;
      if (ex < wingReach) {
        const wingY = upper + (ex - 0.84) * (0.28 + f.eyeliner * 0.22);
        const wingT = (0.09 + f.eyeliner * 0.15) * clamp(1 - (ex - 0.78) / (wingReach - 0.76), 0, 1);
        if (Math.abs(ry - wingY) < wingT) {
          const linerCol = mixRgb255([18, 15, 22], makeupCol, 0.22);
          const alpha = smoothstep(wingT, wingT * 0.2, Math.abs(ry - wingY));
          col = mixRgb255(col, linerCol, clamp(alpha * (0.55 + f.eyeliner * 0.45), 0, 0.96));
        }
      }
    }

    if (inHoriz && upper > lower) {
      const distTop = upper - ry;
      const distBot = ry - lower;
      // Tapered lash thickness: fuller toward outer corner (+ex)
      const outerBoost = 1 + clamp((ex + 0.3) * 0.28, 0, 0.35);
      const lashThick =
        (0.155 + f.eyeliner * 0.125 + (f.eyeShape === 'anime_ps1' || f.eyeShape === 'doll' ? 0.075 : 0)) *
        outerBoost;
      const lowerLashThick = (0.065 + f.eyeliner * 0.06) * (0.85 + Math.max(0, ex) * 0.25);

      // Inside eye aperture
      if (distTop >= 0 && distBot >= 0) {
        // 1. Spherical Sclera Shading + Upper Lid Cast Shadow + Rosy Inner Caruncle
        const lidAo = smoothstep(0.0, 0.44, distTop);
        const sideCurve = smoothstep(1.04, 0.35, Math.abs(ex));
        const scleraShade = lerp(0.64, 1.03, lidAo) * lerp(0.86, 1.02, sideCurve);
        let eyePixel = shadeRgb255(scleraCol, scleraShade);

        // Warm inner corner (caruncle / tearduct at -ex) & subtle outer-corner tint
        if (ex < -0.68) {
          const caruncle = smoothstep(-0.68, -0.98, ex);
          eyePixel = mixRgb255(eyePixel, [216, 152, 148], caruncle * 0.42);
        } else if (ex > 0.72) {
          eyePixel = mixRgb255(eyePixel, [205, 178, 174], smoothstep(0.72, 1.02, ex) * 0.22);
        }

        // 2. High-Detail Multi-Layered Iris & Pupil
        const effIrisScale = irisScale * irisSizeMult;
        const ix = ex / (0.56 * effIrisScale);
        const iy = (ry - (upper + lower) * 0.38) / (0.68 * effIrisScale);
        const ir = Math.hypot(ix, iy);
        const baseIris = ei % 2 === 1 ? eyeCol2 : eyeCol;

        if (ir < 1.05) {
          const angle = Math.atan2(iy, ix);
          // Fine radial iris stroma fibers + concentric ring texture
          const fiber =
            Math.sin(angle * 18 + seedNum * 0.1) * 0.11 +
            Math.sin(angle * 32 - ir * 4.5) * 0.065 +
            Math.cos(angle * 9 + ir * 3.0) * 0.05;
          // Deep shaded upper third under upper lash -> bright luminous lower crescent!
          const upperShadow = smoothstep(0.62, -0.32, iy);
          const crescentGlow =
            Math.exp(-Math.pow((iy + 0.44) / 0.34, 2)) *
            (1 - ir * 0.38) *
            (0.46 + eyeGlowAmt * 0.45);
          const baseLight = lerp(0.54, 1.18, upperShadow) + fiber + crescentGlow + eyeGlowAmt * 0.28;
          let irisPix = shadeRgb255(baseIris, baseLight);

          // Inner warm/secondary collarette ring around pupil
          if (ir > 0.34 && ir < 0.62) {
            const collar = Math.exp(-Math.pow((ir - 0.47) / 0.11, 2));
            const collarTint =
              ei % 2 === 1 ? shadeRgb255(eyeCol, 1.24) : shadeRgb255(eyeCol2, 1.28);
            irisPix = mixRgb255(irisPix, collarTint, collar * 0.38);
          }

          // Deep outer limbal ring for ultra-clean readability at every resolution
          const limbal = smoothstep(0.75, 0.99, ir);
          irisPix = mixRgb255(irisPix, shadeRgb255(baseIris, 0.22), limbal * 0.92);

          // 10 Expressive Pupil Styles
          const { isPupil, pupilCol, irisOverride } = evaluatePupilStyle(
            f.pupilStyle,
            ix,
            iy,
            ir,
            angle,
            baseIris,
          );
          if (irisOverride) irisPix = irisOverride;
          if (isPupil) irisPix = pupilCol;

          const irisAlpha = smoothstep(1.05, 0.86, ir);
          eyePixel = mixRgb255(eyePixel, irisPix, irisAlpha);

          // Upper lid shadow cast onto top edge of iris
          const irisTopAo = smoothstep(0.0, 0.28, distTop);
          eyePixel = shadeRgb255(eyePixel, lerp(0.66, 1.0, irisTopAo));

          // 5 Specular Catchlight Styles
          eyePixel = applyEyeCatchlight(eyePixel, eyeHighlight, ix, iy, ir, baseIris, eyeGlowAmt);
        }

        col = eyePixel;
      }

      // Bold sculpted upper lash line & soft lower lash definition
      if (ry >= upper - 0.045 && ry <= upper + lashThick) {
        const lashDark: Rgb = [20, 16, 22];
        const topFade = smoothstep(upper + lashThick, upper + lashThick * 0.22, ry);
        const edgeFade = smoothstep(1.04, 0.86, Math.abs(ex));
        col = mixRgb255(col, lashDark, clamp(topFade * edgeFade * 0.96, 0, 0.97));
      } else if (ry <= lower + 0.025 && ry >= lower - lowerLashThick) {
        const lowerCol = shadeRgb255(eyebrowCol, 0.48);
        const botFade = smoothstep(lower - lowerLashThick, lower, ry);
        const edgeFade = smoothstep(1.02, 0.72, Math.abs(ex));
        col = mixRgb255(col, lowerCol, clamp(botFade * edgeFade * 0.68, 0, 0.74));
      }
    }

    return col;
  };

  paintRegion(faceRect, (lu, lv, px, py) => {
    const dx = lu - 0.5;
    const dxAbs = Math.abs(dx);
    const frontMask = clamp(1 - dxAbs / 0.34, 0, 1);

    const fbm = fbm2D(lu * 18, lv * 18, seedNum + 503);
    const fine = valueNoise2D(lu * 54, lv * 54, seedNum + 509);

    // --- A. Painterly anatomical facial base shading ---
    const chinAo = smoothstep(0.05, 0.25, lv);
    const underLipShadow = Math.exp(-Math.pow((lv - 0.21) / 0.032, 2)) * Math.exp(-Math.pow(dxAbs / 0.07, 2)) * 0.15;
    const cheekLight =
      Math.exp(-Math.pow((lv - 0.43) / 0.14, 2)) *
      Math.exp(-Math.pow((dxAbs - 0.115) / 0.085, 2)) *
      (0.11 + f.cheekboneProminence * 0.1);
    const foreheadLight = Math.exp(-Math.pow((lv - 0.72) / 0.12, 2)) * frontMask * 0.08;
    const templeShadow = Math.exp(-Math.pow((lv - 0.58) / 0.18, 2)) * smoothstep(0.15, 0.3, dxAbs) * 0.14;
    const browShadow =
      Math.exp(-Math.pow((lv - (0.57 + f.eyeHeight)) / 0.06, 2)) *
      Math.exp(-Math.pow(dxAbs / 0.19, 2)) *
      (0.06 + f.browRidge * 0.14);

    let col = mixRgb255(skinShadow, skin, clamp(0.32 + chinAo * 0.68, 0, 1));
    col = shadeRgb255(
      col,
      lerp(0.92, 1.05, lv) +
        cheekLight +
        foreheadLight -
        underLipShadow -
        templeShadow -
        browShadow +
        (fbm - 0.5) * 0.05 * skinDetail +
        (fine - 0.5) * 0.035 * skinDetail,
    );

    // --- B. Species-specific facial surface painting ---
    if (f.headFamily === 'bovine') {
      const fur = Math.sin(lu * 54 + lv * 16 + fbm * 3) * 0.08;
      col = shadeRgb255(col, 1 + fur);
      if (frontMask > 0.32 && lv > 0.13 && lv < 0.44) {
        col = mixRgb255(col, shadeRgb255(skinShadow, 0.74), 0.52);
        // Sculpted bovine nostrils
        for (const sign of [-1, 1] as const) {
          const nd = Math.hypot((dx - sign * 0.048) / 0.022, (lv - 0.34) / 0.018);
          if (nd < 1) col = mixRgb255(col, [24, 18, 16], smoothstep(1, 0.35, nd) * 0.85);
        }
      }
    } else if (f.headFamily === 'feline') {
      // Soft cream muzzle + tabby forehead M-stripes + subtle whiskers
      const muzzle = Math.exp(-Math.pow((lv - 0.29) / 0.11, 2)) * Math.exp(-Math.pow(dxAbs / 0.11, 2));
      col = mixRgb255(col, [242, 232, 218], muzzle * 0.45);
      // Forehead tabby stripes
      if (lv > 0.66 && lv < 0.84 && dxAbs < 0.16) {
        const stripe = Math.sin((dxAbs * 72 + Math.sin(lv * 26) * 0.8)) > 0.42;
        if (stripe) col = mixRgb255(col, shadeRgb255(skinShadow, 0.65), 0.55);
      }
      // Fine whiskers on cheeks
      if (dxAbs > 0.07 && dxAbs < 0.23 && lv > 0.23 && lv < 0.36) {
        const w1 = Math.abs((lv - 0.3) - (dxAbs - 0.07) * 0.12) < 0.005;
        const w2 = Math.abs((lv - 0.27) + (dxAbs - 0.07) * 0.1) < 0.005;
        if (w1 || w2) col = mixRgb255(col, [246, 242, 234], 0.55);
      }
    } else if (f.headFamily === 'reptilian') {
      const row = Math.floor(lv * 30);
      const cu = ((lu * 26 + (row & 1) * 0.5) % 1) - 0.5;
      const cv = (lv * 30) % 1;
      const d = Math.hypot(cu * 1.15, cv - 0.22);
      col = shadeRgb255(col, 1.07 - smoothstep(0.32, 0.54, d) * 0.28);
      // Lighter scaly jaw / chin underbelly
      if (lv < 0.32 && dxAbs < 0.14) {
        col = mixRgb255(col, shadeRgb255(skin, 1.24), smoothstep(0.32, 0.14, lv) * 0.42);
      }
    } else if (f.headFamily === 'mechanical') {
      // Precision metallic chassis plates + dark seam grooves + optic visor bay
      const spec = Math.exp(-Math.pow((lv - 0.7) / 0.18, 2)) * 0.24;
      col = shadeRgb255(mixRgb255(skin, metal, 0.45), 0.94 + spec + (fine - 0.5) * 0.06);
      const seam =
        Math.abs(lv - 0.74) < 0.012 ||
        Math.abs(lv - 0.35) < 0.012 ||
        Math.abs(dxAbs - 0.175) < 0.01 ||
        (dxAbs < 0.008 && lv > 0.74);
      if (seam) col = shadeRgb255(metal, 0.36);
      if (frontMask > 0.38 && lv > 0.46 + f.eyeHeight && lv < 0.66 + f.eyeHeight) {
        col = [20, 26, 34];
      }
      // Speaker grille vents at mouth
      if (dxAbs < 0.085 && lv > 0.2 && lv < 0.3) {
        const vent = Math.sin(lv * 190) > 0.2;
        col = vent ? [28, 34, 42] : shadeRgb255(metal, 0.76);
      }
    } else if (f.headFamily === 'skeletal') {
      // Deep temporal & zygomatic hollows, inverted-heart nasal cavity, sculpted teeth
      const hollow = Math.exp(-Math.pow((lv - 0.34) / 0.09, 2)) * Math.exp(-Math.pow((dxAbs - 0.13) / 0.055, 2));
      col = mixRgb255(col, [32, 26, 24], hollow * 0.78);
      // Nasal cavity
      const noseCav = Math.hypot(dxAbs / 0.036, (lv - 0.4) / 0.055);
      if (noseCav < 1) {
        col = mixRgb255(col, [22, 18, 18], smoothstep(1, 0.4, noseCav) * 0.94);
      }
      // Sculpted upper & lower teeth
      if (dxAbs < 0.11 && lv > 0.15 && lv < 0.28) {
        const toothBar = Math.sin(dx * 155) > -0.25;
        const biteLine = Math.abs(lv - 0.215) < 0.01;
        col = toothBar && !biteLine ? shadeRgb255(skin, 1.14) : [28, 22, 20];
      }
    }

    // --- C. Blush, Freckles, Wrinkles, Stubble ---
    if (f.blush > 0.01 && f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal') {
      const blushL = Math.exp(-Math.pow((dx + 0.115) / 0.055, 2) - Math.pow((lv - 0.43) / 0.042, 2));
      const blushR = Math.exp(-Math.pow((dx - 0.115) / 0.055, 2) - Math.pow((lv - 0.43) / 0.042, 2));
      const blushTint: Rgb = [
        clamp(lipCol[0] * 1.05 + 24, 0, 255),
        clamp(lipCol[1] * 0.75 + 10, 0, 255),
        clamp(lipCol[2] * 0.8 + 10, 0, 255),
      ];
      col = mixRgb255(col, blushTint, clamp((blushL + blushR) * f.blush * 0.52, 0, 0.55));
    }

    if (f.freckles > 0.01 && f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal') {
      const band = Math.exp(-Math.pow((lv - 0.44) / 0.065, 2)) * smoothstep(0.21, 0.04, dxAbs);
      if (band > 0.12) {
        const dot = valueNoise2D(lu * 86, lv * 86, seedNum + 541);
        if (dot > 0.76 - f.freckles * 0.12) {
          col = mixRgb255(col, shadeRgb255(skinShadow, 0.72), clamp(band * f.freckles * 0.8, 0, 0.65));
        }
      }
    }

    if (f.wrinkles > 0.01 && f.headFamily !== 'mechanical') {
      // Forehead lines + nasolabial smile folds + under-eye creases
      const fhBand = smoothstep(0.68, 0.73, lv) * smoothstep(0.84, 0.78, lv) * smoothstep(0.16, 0.05, dxAbs);
      const fhLines = Math.pow(Math.max(0, Math.sin(lv * Math.PI * 38)), 6) * fhBand;
      const nasoDist = Math.abs(dxAbs - (0.042 + (0.42 - lv) * 0.34));
      const naso = lv > 0.24 && lv < 0.42 ? smoothstep(0.014, 0.0, nasoDist) : 0;
      const wrAmt = clamp((fhLines * 0.55 + naso * 0.65) * f.wrinkles * 0.58, 0, 0.55);
      if (wrAmt > 0.01) col = mixRgb255(col, shadeRgb255(skinShadow, 0.62), wrAmt);
    }

    // Painted beard stubble / shadow under 3D facial hair
    if (f.facialHair !== 'none' && f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal') {
      const isStubble = f.facialHair === 'stubble';
      const isSideburns = f.facialHair === 'sideburns';
      if (isSideburns) {
        const sb = dxAbs > 0.18 && dxAbs < 0.28 && lv > 0.32 && lv < 0.64;
        if (sb) {
          const st = 0.55 + (fine - 0.5) * 0.3;
          col = mixRgb255(col, shadeRgb255(hair, 0.85), clamp(st, 0, 0.75));
        }
      } else {
        const jawMask =
          smoothstep(0.36, 0.26, lv) *
          smoothstep(0.04, 0.14, lv) *
          smoothstep(0.2, 0.11, dxAbs);
        const stacheMask =
          Math.exp(-Math.pow((lv - (0.315 + f.mouthHeight)) / 0.026, 2)) *
          smoothstep(0.095, 0.02, dxAbs);
        const area = f.facialHair === 'mustache' ? stacheMask : Math.max(jawMask, stacheMask * 0.9);
        if (area > 0.08) {
          const grainDot = isStubble ? smoothstep(0.32, 0.68, fine) * 0.42 : 0.48;
          col = mixRgb255(col, shadeRgb255(hair, 0.72), clamp(area * grainDot, 0, 0.62));
        }
      }
    }

    // --- D. Hairline / scalp tone near top & back of cranium ---
    if (f.hairStyle !== 'none' && f.headFamily !== 'skeletal' && f.headFamily !== 'mechanical') {
      const isBuzz = f.hairStyle === 'buzz_cut';
      const backHair = dxAbs > 0.26 && lv > 0.34;
      const topHair = lv > (isBuzz ? 0.76 : 0.81) - dxAbs * 0.28;
      if (backHair || topHair) {
        const strand = Math.sin(lu * 62 + fbm * 2.5) * 0.07;
        const hCol = shadeRgb255(hair, lerp(0.76, 1.06, lv) + strand);
        col = isBuzz ? mixRgb255(col, hCol, 0.78) : hCol;
      }
    }

    // --- E. Face Paint & Markings (6 active styles) ---
    if (f.facePaint !== 'none') {
      let paintMask = 0;
      if (f.facePaint === 'tribal_brow') {
        const d = Math.abs(lv - (0.71 - dxAbs * 0.32));
        paintMask = dxAbs < 0.17 ? smoothstep(0.018, 0.004, d) : 0;
        if (dxAbs < 0.018 && lv > 0.64 && lv < 0.78) paintMask = 1;
      } else if (f.facePaint === 'war_stripes') {
        if (dxAbs > 0.07 && dxAbs < 0.22 && (Math.abs(lv - 0.44) < 0.018 || Math.abs(lv - 0.39) < 0.015)) {
          paintMask = 0.92;
        }
      } else if (f.facePaint === 'rune_cheek') {
        const rc = Math.abs(dx - 0.12);
        const rv = Math.abs(lv - 0.43);
        const diamond = Math.abs(rc + rv - 0.032) < 0.008;
        const cross = (rc < 0.006 && rv < 0.042) || (rv < 0.006 && rc < 0.03);
        if (diamond || cross) paintMask = 0.9;
      } else if (f.facePaint === 'jester_diamond') {
        for (const [eu, ev] of eyeCenters.slice(0, 2)) {
          const jx = Math.abs(lu - eu);
          const jy = Math.abs(lv - ev);
          if (jx * 1.45 + jy < 0.095 && jy > 0.032) paintMask = Math.max(paintMask, 0.85);
        }
      } else if (f.facePaint === 'cyber_circuit') {
        const trace1 = Math.abs(dxAbs - 0.18) < 0.006 && lv > 0.3 && lv < 0.68;
        const trace2 = Math.abs(lv - 0.42) < 0.006 && dxAbs > 0.12 && dxAbs < 0.24;
        const node = Math.hypot(dxAbs - 0.18, lv - 0.42) < 0.016;
        if (trace1 || trace2 || node) paintMask = 0.92;
      } else if (f.facePaint === 'under_eye_goth') {
        for (const [eu, ev] of eyeCenters.slice(0, 2)) {
          const tear = Math.exp(-Math.pow((lu - eu) / 0.012, 2)) * smoothstep(ev - 0.14, ev - 0.02, lv) * smoothstep(ev + 0.01, ev - 0.02, lv);
          paintMask = Math.max(paintMask, tear * 0.9);
        }
      }
      if (paintMask > 0.02) {
        col = mixRgb255(col, makeupCol, clamp(paintMask * 0.88, 0, 0.92));
      }
    }

    // --- F. Painted Nose Contour (synchronized with 3D sculpted nose!) ---
    if (f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal') {
      const nW = 0.024 * clamp(f.noseWidth, 0.6, 1.5);
      const nTop = 0.54 + f.eyeHeight * 0.6;
      const nBot = 0.385 - (f.noseLength - 1) * 0.04;
      if (lv > nBot - 0.02 && lv < nTop + 0.02 && dxAbs < nW * 2.4) {
        // Highlight down bridge
        const bridge = Math.exp(-Math.pow(dxAbs / (nW * 0.55), 2)) * smoothstep(nBot, nBot + 0.04, lv) * smoothstep(nTop + 0.02, nTop - 0.02, lv);
        col = shadeRgb255(col, 1 + bridge * 0.11);
        // Lateral nose shadow
        const lat = Math.exp(-Math.pow((dxAbs - nW * 0.95) / (nW * 0.5), 2)) * smoothstep(nBot - 0.01, nBot + 0.04, lv) * smoothstep(nTop, nTop - 0.04, lv);
        col = mixRgb255(col, skinShadow, clamp(lat * 0.34, 0, 0.38));
        // Soft underside shadow + two subtle nostrils
        const under = Math.exp(-Math.pow((lv - nBot) / 0.015, 2)) * Math.exp(-Math.pow(dxAbs / (nW * 1.1), 2));
        col = mixRgb255(col, shadeRgb255(skinShadow, 0.72), clamp(under * 0.45, 0, 0.5));
        if (f.headFamily === 'feline') {
          const catNose = Math.hypot(dxAbs / (nW * 0.9), (lv - (nBot + 0.016)) / 0.018);
          if (catNose < 1) col = mixRgb255(col, lipCol, smoothstep(1, 0.3, catNose) * 0.88);
        } else {
          for (const sign of [-1, 1] as const) {
            const nd = Math.hypot((dx - sign * nW * 0.62) / (nW * 0.32), (lv - (nBot + 0.008)) / 0.008);
            if (nd < 1) col = mixRgb255(col, shadeRgb255(skinShadow, 0.46), smoothstep(1, 0.25, nd) * 0.72);
          }
        }
      }
    }

    // --- G. Expressive Mouth & Sculpted Lips (9 styles!) ---
    if (f.mouthStyle !== 'none' && f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal') {
      const mY = 0.265 + f.mouthHeight;
      const mW = 0.072 * clamp(f.mouthWidth, 0.65, 1.45);
      const lipT = 0.017 * clamp(f.lipThickness, 0.5, 1.6);

      if (dxAbs < mW * 1.35 && Math.abs(lv - mY) < lipT * 3.4) {
        const nx = dx / mW; // -1..1
        // Mouth expression curve
        let curve = 0;
        if (f.mouthStyle === 'smile') curve = 0.018 * nx * nx;
        else if (f.mouthStyle === 'grin' || f.mouthStyle === 'fangs') curve = 0.022 * nx * nx;
        else if (f.mouthStyle === 'frown') curve = -0.018 * nx * nx;
        else if (f.mouthStyle === 'smirk') curve = 0.016 * nx + 0.01 * nx * nx;
        else if (f.mouthStyle === 'serious') curve = -0.005 * nx * nx;

        const ly = lv - (mY + curve);
        const spanMask = smoothstep(1.06, 0.76, Math.abs(nx));

        // Cupid's bow upper lip + fuller lower lip silhouette
        const cupidsBow = lipT * (0.72 + 0.28 * Math.cos(nx * Math.PI * 2.2)) * spanMask;
        const lowerLipH = lipT * 1.15 * Math.sqrt(Math.max(0, 1 - nx * nx * 0.92));

        // Open mouth interior (grin / fangs)
        const openAmt = f.mouthStyle === 'grin' || f.mouthStyle === 'fangs' ? lipT * 0.85 * Math.sqrt(Math.max(0, 1 - nx * nx)) : 0;

        if (openAmt > 0.002 && ly > -openAmt * 0.65 && ly < openAmt * 0.55) {
          // Dark oral cavity + gleaming white tooth row / fangs
          col = [38, 18, 22];
          if (ly > 0 || f.mouthStyle === 'grin') {
            const toothEdge = smoothstep(0.82, 0.65, Math.abs(nx));
            if (toothEdge > 0.2) {
              const fangTip =
                f.mouthStyle === 'fangs' &&
                Math.abs(Math.abs(nx) - 0.48) < 0.14 &&
                ly > -openAmt * 0.42;
              if (ly > -openAmt * 0.08 || fangTip) {
                col = [244, 240, 232];
              }
            }
          }
        } else if (ly > 0 && ly < cupidsBow) {
          // Upper lip (slightly cooler/darker plane facing down)
          const t = 1 - ly / (cupidsBow || 1);
          const upperCol = shadeRgb255(lipCol, lerp(0.92, 0.78, t));
          col = mixRgb255(col, upperCol, clamp(spanMask * 0.88, 0, 0.92));
        } else if (ly < 0 && -ly < lowerLipH) {
          // Lower lip (fuller with soft catchlight in the center!)
          const t = -ly / (lowerLipH || 1);
          const hi = Math.exp(-Math.pow((t - 0.42) / 0.26, 2)) * Math.exp(-Math.pow(nx / 0.45, 2)) * 0.24;
          const lowerCol = shadeRgb255(lipCol, lerp(0.96, 1.06, 1 - t) + hi);
          col = mixRgb255(col, lowerCol, clamp(spanMask * 0.86, 0, 0.9));
        }

        // Crisp mouth parting line & corner dimples
        const partLine = Math.exp(-Math.pow(ly / (0.0045 + lipT * 0.14), 2)) * spanMask;
        if (partLine > 0.15) {
          col = mixRgb255(col, shadeRgb255(lipCol, 0.36), clamp(partLine * 0.88, 0, 0.92));
        }

        // Stitched horror mouth cross-sutures
        if (f.mouthStyle === 'stitched' && Math.abs(nx) < 1.02) {
          const stitch = Math.abs(((nx * 5) % 1 + 1) % 1 - 0.5) < 0.11 && Math.abs(ly) < lipT * 1.35;
          if (stitch) col = [26, 20, 22];
        }
      }
    }

    // --- H. Sculpted Tapered Eyebrows (8 styles!) ---
    if (f.browStyle !== 'none' && eyeCount > 0 && f.headFamily !== 'skeletal') {
      const browBaseCol =
        f.headFamily === 'mechanical' ? shadeRgb255(metal, 0.45) : eyebrowCol;
      const browCenters =
        eyeCount === 1
          ? [[0.5, 0.655 + f.eyeHeight + f.browHeight, 0] as const]
          : [
              [0.5 - 0.112 * f.eyeSpacing, 0.648 + f.eyeHeight + f.browHeight, -1] as const,
              [0.5 + 0.112 * f.eyeSpacing, 0.648 + f.eyeHeight + f.browHeight, 1] as const,
            ];

      const halfW = (eyeCount === 1 ? 0.088 : 0.068) * (0.85 + f.eyeScale * 0.16);
      const baseH =
        (f.browStyle === 'thick'
          ? 0.017
          : f.browStyle === 'bushy'
            ? 0.022
            : f.browStyle === 'thin'
              ? 0.008
              : 0.013) * clamp(f.browThickness, 0.5, 1.6);

      for (const [bu, bv, sideSign] of browCenters) {
        const bxRaw = (lu - bu) / halfW; // -1..1
        // Mirror so +1 is outer tail, -1 is inner brow
        const bx = sideSign < 0 ? -bxRaw : bxRaw;
        if (Math.abs(bx) <= 1.15) {
          let arch = 0;
          if (f.browStyle === 'arched') {
            arch = 0.016 * Math.sin((bx + 1) * 0.5 * Math.PI) - 0.005 * Math.max(0, bx);
          } else if (f.browStyle === 'stern') {
            arch = 0.014 * bx; // lower inside, higher outside
          } else {
            arch = 0.009 * (1 - bx * bx);
          }
          // Apply user browAngle (negative = angry/inner down, positive = worried/outer down)
          arch += -f.browAngle * 0.024 * bx;

          const by = lv - (bv + arch);
          // Natural taper: fuller at inner head (-1..0), gracefully pointed at outer tail (+1)
          const taper = clamp(1 - smoothstep(0.15, 1.05, bx) * 0.85 - smoothstep(-0.7, -1.05, bx) * 0.45, 0.05, 1);
          const bushyJitter = f.browStyle === 'bushy' ? (valueNoise2D(lu * 72, lv * 72, seedNum + 611) - 0.5) * 0.008 : 0;
          const localH = baseH * taper + bushyJitter;

          // Scarred brow notch on right brow
          const isNotched = f.browStyle === 'scarred' && sideSign > 0 && Math.abs(bx - 0.15) < 0.16;

          if (!isNotched && Math.abs(by) < localH) {
            const edgeSoft = smoothstep(localH, localH * 0.35, Math.abs(by));
            const hairStroke = 0.88 + valueNoise2D(lu * 92, lv * 36, seedNum + 619) * 0.24;
            col = mixRgb255(col, shadeRgb255(browBaseCol, hairStroke), clamp(edgeSoft * 0.92, 0, 0.95));
          }
        }
      }
    }

    // --- I. Ultra-Expressive 2×2 Supersampled Eyes + Per-Pixel Animated Blink Map ---
    const du = 0.25 / faceW;
    const dv = 0.25 / faceH;
    const blinkIdx = ((py - faceY0) * faceW + (px - faceX0)) * 4;

    for (let ei = 0; ei < eyeCenters.length; ei++) {
      const [eu, ev, sideSign] = eyeCenters[ei];
      if (Math.abs(lu - eu) > rxBase * 1.95 || Math.abs(lv - ev) > ryBase * 2.15) continue;

      // 2×2 subpixel supersampling inside eye bounds for razor-sharp lashes, irises & glints!
      const s0 = evaluateOpenEyeSample(lu - du, lv - dv, col, ei, eu, ev, sideSign);
      const s1 = evaluateOpenEyeSample(lu + du, lv - dv, col, ei, eu, ev, sideSign);
      const s2 = evaluateOpenEyeSample(lu - du, lv + dv, col, ei, eu, ev, sideSign);
      const s3 = evaluateOpenEyeSample(lu + du, lv + dv, col, ei, eu, ev, sideSign);
      const baseBeforeEye = col;
      col = [
        (s0[0] + s1[0] + s2[0] + s3[0]) * 0.25,
        (s0[1] + s1[1] + s2[1] + s3[1]) * 0.25,
        (s0[2] + s1[2] + s2[2] + s3[2]) * 0.25,
      ];

      // Encode closed-eyelid RGB + downward eyelid sweep threshold (alpha) into blinkRgba
      const rawX = (lu - eu) / rxBase;
      const rawY = (lv - ev) / ryBase;
      const tilt = f.eyeTilt * 0.65 * (sideSign === 0 ? 0 : sideSign);
      const cosA = Math.cos(tilt);
      const sinA = Math.sin(tilt);
      const rx = rawX * cosA + rawY * sinA;
      const ry = -rawX * sinA + rawY * cosA;
      const ex = sideSign < 0 ? -rx : rx;

      if (Math.abs(ex) < 1.12) {
        const { upper, lower } = evaluateEyeShape(f.eyeShape, ex, eyelidOpenness);
        const topBound = upper + 0.26 + f.eyeliner * 0.12;
        const botBound = lower - 0.14 - f.eyeliner * 0.06;
        if (upper > lower && ry <= topBound && ry >= botBound) {
          // Per-pixel top-to-bottom eyelid sweep progress in [0.02..0.96]
          const sweepT = clamp((topBound - ry) / Math.max(0.08, topBound - botBound), 0.02, 0.96);
          let closedCol: Rgb = baseBeforeEye;

          if (f.headFamily === 'mechanical') {
            closedCol = shadeRgb255(metal, 0.62 + sweepT * 0.14);
            if (Math.abs(ry - (upper + lower) * 0.5) < 0.09) closedCol = [22, 28, 36];
          } else if (f.headFamily === 'skeletal') {
            closedCol = [16, 13, 16];
          } else {
            // Smooth warm closed eyelid skin + optional eyeshadow + graceful curved closed lash line
            const lidCurve = lerp(0.95, 0.88, sweepT);
            closedCol = shadeRgb255(baseBeforeEye, lidCurve);
            if (eyeshadowAmt > 0.01) {
              closedCol = mixRgb255(closedCol, makeupCol, clamp(eyeshadowAmt * 0.42 * (1 - sweepT * 0.5), 0, 0.48));
            }
            // Resting closed lash arc gracefully follows the lower contour
            const closedArcY = lower + (upper - lower) * 0.16 - 0.06 * (1 - ex * ex);
            const lashBand = 0.14 + f.eyeliner * 0.1;
            const dLash = Math.abs(ry - closedArcY);
            if (dLash < lashBand && Math.abs(ex) < 1.02) {
              const lashMask = smoothstep(lashBand, lashBand * 0.22, dLash) * smoothstep(1.02, 0.78, Math.abs(ex));
              closedCol = mixRgb255(closedCol, [22, 18, 24], clamp(lashMask * 0.95, 0, 0.96));
            }
          }

          if (blinkIdx >= 0 && blinkIdx + 3 < blinkRgba.length) {
            blinkRgba[blinkIdx] = clamp(Math.round(closedCol[0]), 0, 255);
            blinkRgba[blinkIdx + 1] = clamp(Math.round(closedCol[1]), 0, 255);
            blinkRgba[blinkIdx + 2] = clamp(Math.round(closedCol[2]), 0, 255);
            blinkRgba[blinkIdx + 3] = clamp(Math.round(sweepT * 255), 5, 246);
          }
        }
      }
    }

    // --- J. Facial Scars (4 active styles, drawn cleanly over skin/brows) ---
    if (f.scar !== 'none') {
      let scarDist = 99;
      if (f.scar === 'eye_slash') {
        scarDist = distToSegment(lu, lv, 0.5 + 0.08, 0.69, 0.5 + 0.14, 0.39);
      } else if (f.scar === 'cheek_cross') {
        const d1 = distToSegment(lu, lv, 0.35, 0.45, 0.42, 0.37);
        const d2 = distToSegment(lu, lv, 0.35, 0.37, 0.42, 0.45);
        scarDist = Math.min(d1, d2);
      } else if (f.scar === 'bridge_scar') {
        scarDist = distToSegment(lu, lv, 0.44, 0.49, 0.56, 0.47);
      } else if (f.scar === 'lip_scar') {
        scarDist = distToSegment(lu, lv, 0.54, 0.32, 0.56, 0.2);
      }
      if (scarDist < 0.014) {
        const scarCol = mixRgb255(shadeRgb255(skinShadow, 0.78), [158, 86, 82], 0.55);
        const edgeHi = scarDist > 0.007 ? 1.15 : 0.88;
        col = mixRgb255(col, shadeRgb255(scarCol, edgeHi), smoothstep(0.014, 0.004, scarDist) * 0.85);
      }
    }

    return col;
  });

  // Optional baked subtle 15-bit + Bayer pass ONLY if colorQuantize15Bit is active AND resolution <= 128
  if (def.visual.shader.enabled && def.visual.shader.colorQuantize15Bit && size <= 128) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const bayer = def.visual.shader.bayerDither
          ? (BAYER_4X4[y & 3][x & 3] / 16 - 0.5) * 6.0
          : 0;
        for (let c = 0; c < 3; c++) {
          const v = clamp(rgba[idx + c] + bayer, 0, 255);
          rgba[idx + c] = Math.round((v / 255) * 31) * (255 / 31);
        }
      }
    }
  }

  // Deterministic full-buffer FNV-1a checksum over all RGBA pixels
  let h = fnv1a32(`${size}|${def.seed}|${vis.clothPattern}`);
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
    blinkFace: {
      width: faceW,
      height: faceH,
      rgba: blinkRgba,
    },
    hash: (h >>> 0).toString(16).padStart(8, '0'),
    regions: ATLAS_REGION_LIST.map((r) => ({
      id: r.id,
      label: r.label,
      ...r.rect,
    })),
  };
}

function evaluatePupilStyle(
  style: PupilStyle,
  ix: number,
  iy: number,
  ir: number,
  angle: number,
  baseIris: Rgb,
): { isPupil: boolean; pupilCol: Rgb; irisOverride: Rgb | null } {
  const dark: Rgb = [12, 13, 20];
  switch (style) {
    case 'slit':
      return {
        isPupil: Math.abs(ix) < 0.16 * (1 - iy * iy * 0.45) && Math.abs(iy) < 0.84,
        pupilCol: dark,
        irisOverride: null,
      };
    case 'ring':
      return {
        isPupil: ir < 0.48 && ir > 0.26,
        pupilCol: dark,
        irisOverride: ir <= 0.26 ? shadeRgb255(baseIris, 1.52) : null,
      };
    case 'cross':
      return {
        isPupil:
          (Math.abs(ix) < 0.15 && Math.abs(iy) < 0.72) ||
          (Math.abs(iy) < 0.15 && Math.abs(ix) < 0.72),
        pupilCol: dark,
        irisOverride: null,
      };
    case 'star': {
      // 4-point arcane star pupil
      const starR = 0.26 + 0.34 * Math.pow(Math.abs(Math.cos(angle * 2)), 2.2);
      return {
        isPupil: ir < starR,
        pupilCol: dark,
        irisOverride: Math.abs(ir - starR) < 0.08 ? shadeRgb255(baseIris, 1.48) : null,
      };
    }
    case 'heart': {
      const hx = ix * 1.9;
      const hy = (iy - 0.06) * 1.9;
      const eq = Math.pow(hx * hx + hy * hy - 0.52, 3) - hx * hx * hy * hy * hy * 1.25;
      return {
        isPupil: eq < 0,
        pupilCol: [28, 12, 24],
        irisOverride: null,
      };
    }
    case 'diamond':
      return {
        isPupil: Math.abs(ix) * 1.25 + Math.abs(iy) * 0.85 < 0.56,
        pupilCol: dark,
        irisOverride: null,
      };
    case 'goat':
      return {
        isPupil: Math.abs(iy) < 0.2 * (1 - ix * ix * 0.25) && Math.abs(ix) < 0.68,
        pupilCol: dark,
        irisOverride: null,
      };
    case 'void':
      return { isPupil: ir < 0.84, pupilCol: [9, 9, 14], irisOverride: null };
    case 'cyber':
      return {
        isPupil: ir < 0.3,
        pupilCol: dark,
        irisOverride: Math.abs(ir - 0.62) < 0.08 ? [225, 250, 255] : null,
      };
    case 'round':
    default:
      return { isPupil: ir < 0.41, pupilCol: dark, irisOverride: null };
  }
}

function applyEyeCatchlight(
  eyePixel: Rgb,
  style: EyeHighlightStyle,
  ix: number,
  iy: number,
  ir: number,
  baseIris: Rgb,
  glowAmt: number,
): Rgb {
  if (style === 'none') return eyePixel;

  if (style === 'anime_sparkle') {
    const g1 = Math.hypot((ix + 0.36) * 0.92, (iy - 0.4) * 0.92);
    const g2 = Math.hypot(ix - 0.34, iy + 0.34);
    const g3 = Math.hypot(ix + 0.14, iy - 0.16);
    if (g1 < 0.32) {
      eyePixel = mixRgb255(eyePixel, [255, 255, 255], smoothstep(0.32, 0.1, g1));
    }
    if (g2 < 0.18) {
      eyePixel = mixRgb255(eyePixel, [242, 250, 255], smoothstep(0.18, 0.05, g2) * 0.9);
    }
    if (g3 < 0.11) {
      eyePixel = mixRgb255(eyePixel, [255, 255, 255], smoothstep(0.11, 0.03, g3) * 0.72);
    }
    return eyePixel;
  }

  if (style === 'soft') {
    const g1 = Math.hypot(ix + 0.3, iy - 0.36);
    if (g1 < 0.34) {
      eyePixel = mixRgb255(eyePixel, [250, 252, 255], smoothstep(0.34, 0.04, g1) * 0.78);
    }
    return eyePixel;
  }

  if (style === 'ring') {
    // Luminous bottom crescent arc + top point
    const arc = Math.abs(ir - 0.68) < 0.11 && iy < -0.1;
    if (arc) {
      const tint = mixRgb255(shadeRgb255(baseIris, 1.65), [255, 255, 255], 0.55 + glowAmt * 0.3);
      eyePixel = mixRgb255(eyePixel, tint, 0.85);
    }
    const g1 = Math.hypot(ix + 0.3, iy - 0.38);
    if (g1 < 0.2) {
      eyePixel = mixRgb255(eyePixel, [255, 255, 255], smoothstep(0.2, 0.05, g1));
    }
    return eyePixel;
  }

  // Default: 'dual' crisp classic catchlights
  const g1 = Math.hypot(ix + 0.33, iy - 0.38);
  const g2 = Math.hypot(ix - 0.32, iy + 0.35);
  if (g1 < 0.25) {
    eyePixel = mixRgb255(eyePixel, [255, 255, 255], smoothstep(0.25, 0.07, g1));
  } else if (g2 < 0.14) {
    eyePixel = mixRgb255(eyePixel, [242, 248, 255], smoothstep(0.14, 0.04, g2) * 0.84);
  }
  return eyePixel;
}

function evaluateEyeShape(
  shape: EyeShape,
  ex: number,
  openness = 1.0,
): { upper: number; lower: number; irisScale: number } {
  const x2 = ex * ex;
  const arch = Math.sqrt(Math.max(0, 1 - x2 * 0.96));
  const open = clamp(openness, 0.25, 1.15);

  let upper = arch * 0.82 + ex * 0.06;
  let lower = -arch * 0.62 + ex * 0.04;
  let irisScale = 1.0;

  switch (shape) {
    case 'round':
      upper = arch * 0.96;
      lower = -arch * 0.88;
      irisScale = 1.06;
      break;
    case 'sharp':
      upper = arch * 0.72 + ex * 0.18;
      lower = -arch * 0.46 + ex * 0.14;
      irisScale = 0.92;
      break;
    case 'anime_ps1':
      upper = arch * 1.14;
      lower = -arch * 0.96;
      irisScale = 1.22;
      break;
    case 'heroic':
      upper = arch * 0.78 + ex * 0.1 - 0.06 * Math.max(0, -ex);
      lower = -arch * 0.56 + ex * 0.08;
      irisScale = 0.96;
      break;
    case 'fox':
      upper = arch * 0.74 + ex * 0.32;
      lower = -arch * 0.44 + ex * 0.26;
      irisScale = 0.98;
      break;
    case 'sleepy':
      upper = arch * 0.44 - ex * 0.08;
      lower = -arch * 0.64 - ex * 0.04;
      irisScale = 1.02;
      break;
    case 'doll':
      upper = arch * 1.24;
      lower = -arch * 1.08;
      irisScale = 1.28;
      break;
    case 'droopy':
      upper = arch * 0.82 - ex * 0.22;
      lower = -arch * 0.66 - ex * 0.08;
      irisScale = 1.0;
      break;
    case 'wide':
      upper = arch * 1.08;
      lower = -arch * 0.92;
      irisScale = 0.88;
      break;
    case 'narrow':
      upper = arch * 0.46;
      lower = -arch * 0.38;
      irisScale = 0.9;
      break;
    case 'cat':
      upper = arch * 0.84 + ex * 0.26;
      lower = -arch * 0.62 + ex * 0.22;
      irisScale = 1.08;
      break;
    case 'almond':
    default:
      break;
  }

  // Apply user eyelid openness around the lower eyelid baseline
  const span = Math.max(0.06, upper - lower);
  const adjustedUpper = lower + span * open;
  return { upper: adjustedUpper, lower, irisScale };
}

/**
 * Returns [eu, ev, sideSign] for 0..6 eyes, honoring eyeSpacing & eyeHeight.
 * sideSign: -1 (left of UV center), +1 (right of UV center), 0 (centered cyclops/third eye).
 */
function computeFaceUvEyes(
  eyeCount: number,
  family: HeadFamily,
  eyeSpacing: number,
  eyeHeight: number,
): Array<[number, number, -1 | 0 | 1]> {
  const baseSpread = family === 'bovine' ? 0.14 : family === 'reptilian' ? 0.125 : 0.106;
  const spread = baseSpread * clamp(eyeSpacing, 0.7, 1.35);
  const baseV = (family === 'bovine' ? 0.58 : 0.545) + clamp(eyeHeight, -0.08, 0.08);
  switch (eyeCount) {
    case 0:
      return [];
    case 1:
      return [[0.5, baseV + 0.02, 0]];
    case 2:
      return [
        [0.5 - spread, baseV, -1],
        [0.5 + spread, baseV, 1],
      ];
    case 3:
      return [
        [0.5 - spread, baseV - 0.02, -1],
        [0.5 + spread, baseV - 0.02, 1],
        [0.5, baseV + 0.105, 0],
      ];
    case 4:
      return [
        [0.5 - spread, baseV - 0.03, -1],
        [0.5 + spread, baseV - 0.03, 1],
        [0.5 - spread * 0.72, baseV + 0.095, -1],
        [0.5 + spread * 0.72, baseV + 0.095, 1],
      ];
    case 5:
      return [
        [0.5 - spread, baseV - 0.03, -1],
        [0.5 + spread, baseV - 0.03, 1],
        [0.5 - spread * 0.84, baseV + 0.085, -1],
        [0.5 + spread * 0.84, baseV + 0.085, 1],
        [0.5, baseV + 0.125, 0],
      ];
    default:
      return [
        [0.5 - spread, baseV - 0.04, -1],
        [0.5 + spread, baseV - 0.04, 1],
        [0.5 - spread * 0.88, baseV + 0.055, -1],
        [0.5 + spread * 0.88, baseV + 0.055, 1],
        [0.5 - spread * 0.52, baseV + 0.135, -1],
        [0.5 + spread * 0.52, baseV + 0.135, 1],
      ];
  }
}
