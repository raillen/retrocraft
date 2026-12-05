import { resolveItemMaterial } from '../domain/headgearRules';
import { fnv1a32 } from '../domain/prng';
import type {
  CharacterDefinition,
  ClothPattern,
  EyeHighlightStyle,
  EyeShape,
  HeadFamily,
  MaterialSlotId,
  ProceduralAtlasData,
  PupilStyle,
} from '../domain/types';
import { clamp, hexToRgb255, lerp, mixRgb255, shadeRgb255 } from '../geometry/math';
import {
  ATLAS_REGION_LIST,
  ATLAS_REGIONS,
  ORGANIC_SKIN_SUBREGIONS,
  SKELETAL_SKIN_SUBREGIONS,
} from './atlasLayout';

type Rgb = [number, number, number];
type RgbaPixel = Rgb | [number, number, number, number];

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
 * Supports 27 patterns (matching & exceeding CharsCraft's cloth diversity) with configurable patternScale.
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
  scale = 1.0,
): Rgb {
  const sc = clamp(scale, 0.45, 2.4);
  const su = lu * sc;
  const sv = lv * sc;
  const fbm = fbm2D(su * 18, sv * 18, seed);
  const fine = valueNoise2D(su * 58, sv * 58, seed + 13);
  const fold = Math.sin(lu * Math.PI * 10 + fbm * 1.4) * 0.08 * (1 - lv * 0.4);
  const grad = lerp(0.76, 1.09, lv);
  const weaveAmt = 0.03 + detail * 0.06;

  switch (pattern) {
    case 'solid_shaded': {
      const micro = (fine - 0.5) * weaveAmt;
      return shadeRgb255(base, grad + fold + micro);
    }

    case 'woven_linen': {
      const warp = Math.sin(su * Math.PI * 64) * 0.5;
      const weft = Math.sin(sv * Math.PI * 64) * 0.5;
      const weave = warp * weft * (0.06 + detail * 0.08);
      const slub = (fbm - 0.5) * 0.09 * detail;
      return shadeRgb255(base, grad + fold + weave + slub);
    }

    case 'quilted': {
      const du = (((su * 10 + sv * 10) % 1) + 1) % 1;
      const dv = (((su * 10 - sv * 10) % 1) + 1) % 1;
      const edge = Math.min(Math.min(du, 1 - du), Math.min(dv, 1 - dv));
      const puff = smoothstep(0.0, 0.24, edge);
      const seamDark = edge < 0.06 ? -0.26 * (0.5 + detail * 0.5) : 0;
      const puffLight = puff * 0.14 * (0.5 + detail * 0.5);
      return shadeRgb255(base, grad + fold * 0.6 + puffLight + seamDark + (fine - 0.5) * 0.03);
    }

    case 'striped': {
      // Horizontal stripes
      const stripe = Math.sin(sv * Math.PI * 14) > 0.1 ? 1 : 0;
      const c = stripe ? mixRgb255(base, trim, 0.55) : base;
      return shadeRgb255(c, grad + fold + (fine - 0.5) * weaveAmt);
    }

    case 'vertical_stripes': {
      const stripe = Math.sin(su * Math.PI * 16) > 0.1 ? 1 : 0;
      const c = stripe ? mixRgb255(base, trim, 0.55) : base;
      return shadeRgb255(c, grad + fold + (fine - 0.5) * weaveAmt);
    }

    case 'pinstripe': {
      const line = Math.abs((((su * 22) % 1) + 1) % 1 - 0.5) < 0.08 ? 1 : 0;
      const c = line ? mixRgb255(base, trim, 0.72) : base;
      return shadeRgb255(c, grad + fold * 0.8 + (fine - 0.5) * weaveAmt);
    }

    case 'plaid': {
      const bandU = Math.abs((((su * 6) % 1) + 1) % 1 - 0.5) < 0.14 ? 1 : 0;
      const bandV = Math.abs((((sv * 6) % 1) + 1) % 1 - 0.5) < 0.14 ? 1 : 0;
      const thinU = Math.abs((((su * 6 + 0.5) % 1) + 1) % 1 - 0.5) < 0.035 ? 1 : 0;
      const thinV = Math.abs((((sv * 6 + 0.5) % 1) + 1) % 1 - 0.5) < 0.035 ? 1 : 0;
      let c = base;
      if (bandU || bandV) c = mixRgb255(c, shadeRgb255(base, 0.62), bandU && bandV ? 0.68 : 0.42);
      if (thinU || thinV) c = mixRgb255(c, trim, 0.68);
      return shadeRgb255(c, grad + fold * 0.8 + (fine - 0.5) * weaveAmt);
    }

    case 'gingham': {
      const cu = Math.floor(su * 12) & 1;
      const cv = Math.floor(sv * 12) & 1;
      const c =
        cu && cv
          ? shadeRgb255(base, 0.72)
          : cu || cv
            ? mixRgb255(base, trim, 0.45)
            : mixRgb255(base, [244, 244, 240], 0.58);
      return shadeRgb255(c, grad + fold * 0.7 + (fine - 0.5) * 0.03);
    }

    case 'polka': {
      const row = Math.floor(sv * 10);
      const uOff = (row & 1) * 0.5;
      const dx = ((((su * 10 + uOff) % 1) + 1) % 1) - 0.5;
      const dy = ((((sv * 10) % 1) + 1) % 1) - 0.5;
      const d = Math.hypot(dx, dy);
      const dot = 1 - smoothstep(0.2, 0.27, d);
      const c = mixRgb255(base, trim, dot * 0.82);
      return shadeRgb255(c, grad + fold * 0.8 + (fine - 0.5) * weaveAmt);
    }

    case 'denim': {
      // Diagonal 3:1 denim twill + faded vertical slub
      const twill = Math.sin((su * 52 + sv * 26) * Math.PI) * 0.065;
      const slub = (valueNoise2D(su * 14, sv * 60, seed + 61) - 0.5) * 0.1;
      const wash = smoothstep(0.25, 0.75, fbm) * 0.08;
      return shadeRgb255(base, grad + fold + twill + slub + wash);
    }

    case 'knit': {
      // Ribbed V-stitch sweater knit
      const colIdx = Math.floor(su * 20);
      const cu = ((((su * 20) % 1) + 1) % 1) - 0.5;
      const vShift = Math.abs(cu) * 0.6;
      const loop = Math.sin((sv * 24 + vShift) * Math.PI * 2);
      const rib = (colIdx & 1) ? 0.05 : -0.04;
      const bump = loop * (0.08 + detail * 0.06) + rib;
      return shadeRgb255(base, grad + fold * 0.7 + bump + (fine - 0.5) * 0.03);
    }

    case 'herringbone': {
      const col = Math.floor(su * 12);
      const dir = (col & 1) ? 1 : -1;
      const wave = Math.sin((sv * 28 + dir * su * 28) * Math.PI) > 0 ? 1 : 0;
      const c = wave ? mixRgb255(base, trim, 0.24) : shadeRgb255(base, 0.86);
      return shadeRgb255(c, grad + fold * 0.7 + (fine - 0.5) * 0.04);
    }

    case 'houndstooth': {
      const x = (((su * 10) % 1) + 1) % 1;
      const y = (((sv * 10) % 1) + 1) % 1;
      const hit =
        (x < 0.5 && y < 0.5) ||
        (x >= 0.5 && y < 0.5 && x + y < 1.0) ||
        (x < 0.5 && y >= 0.5 && x + y < 1.0);
      const c = hit ? base : mixRgb255(base, trim, 0.74);
      return shadeRgb255(c, grad + fold * 0.7 + (fine - 0.5) * 0.03);
    }

    case 'chevron': {
      const zig = Math.abs(((((su * 8) % 1) + 1) % 1) - 0.5) * 2;
      const band = Math.sin((sv * 10 + zig * 0.85) * Math.PI * 2) > 0 ? 1 : 0;
      const c = band ? mixRgb255(base, trim, 0.58) : base;
      return shadeRgb255(c, grad + fold * 0.75 + (fine - 0.5) * weaveAmt);
    }

    case 'argyle': {
      const ux = ((((su * 7) % 1) + 1) % 1) - 0.5;
      const vy = ((((sv * 7) % 1) + 1) % 1) - 0.5;
      const diamond = Math.abs(ux) + Math.abs(vy);
      let c = diamond < 0.44 ? mixRgb255(base, accent, 0.52) : base;
      // Thin criss-cross overstitch lines
      if (Math.abs(Math.abs(ux) - Math.abs(vy)) < 0.045) {
        c = mixRgb255(c, trim, 0.78);
      }
      return shadeRgb255(c, grad + fold * 0.7 + (fine - 0.5) * 0.03);
    }

    case 'floral': {
      const cellU = ((((su * 7) % 1) + 1) % 1) - 0.5;
      const cellV = ((((sv * 7) % 1) + 1) % 1) - 0.5;
      const r = Math.hypot(cellU, cellV);
      const ang = Math.atan2(cellV, cellU);
      const petalR = 0.24 + 0.1 * Math.cos(ang * 5);
      let c = base;
      if (r < 0.1) c = mixRgb255(trim, [245, 215, 110], 0.5);
      else if (r < petalR) c = mixRgb255(base, trim, 0.72);
      else if (Math.hypot(cellU - 0.26, cellV + 0.22) < 0.12) c = mixRgb255(base, accent, 0.52);
      return shadeRgb255(c, grad + fold * 0.75 + (fine - 0.5) * 0.03);
    }

    case 'stars': {
      const row = Math.floor(sv * 8);
      const cu = ((((su * 8 + (row & 1) * 0.5) % 1) + 1) % 1) - 0.5;
      const cv = ((((sv * 8) % 1) + 1) % 1) - 0.5;
      const r = Math.hypot(cu, cv);
      const ang = Math.atan2(cv, cu);
      const starR = 0.16 + 0.12 * Math.cos(ang * 5);
      const star = 1 - smoothstep(starR - 0.03, starR + 0.02, r);
      const c = mixRgb255(base, trim, star * 0.88);
      return shadeRgb255(c, grad + fold * 0.75 + (fine - 0.5) * 0.03);
    }

    case 'marble': {
      const vein = Math.abs(Math.sin((su * 7 + sv * 4 + fbm * 5.2) * Math.PI));
      const streak = smoothstep(0.0, 0.18, 1 - vein);
      const c = mixRgb255(base, trim, streak * 0.65);
      return shadeRgb255(c, grad + fold * 0.6 + (fbm - 0.5) * 0.14);
    }

    case 'tie_dye': {
      const dx = lu - 0.5;
      const dy = lv - 0.5;
      const r = Math.hypot(dx, dy) * sc;
      const ang = Math.atan2(dy, dx);
      const swirl = Math.sin(r * 18 + ang * 3 + fbm * 4.5);
      let c = base;
      if (swirl > 0.35) c = mixRgb255(base, trim, (swirl - 0.35) * 1.25);
      else if (swirl < -0.35) c = mixRgb255(base, accent, (-swirl - 0.35) * 1.25);
      return shadeRgb255(c, grad + fold * 0.65);
    }

    case 'circuit': {
      const gx = (((su * 12) % 1) + 1) % 1;
      const gy = (((sv * 12) % 1) + 1) % 1;
      const cx = Math.floor(su * 12);
      const cy = Math.floor(sv * 12);
      const h = hash2(cx, cy, seed + 83);
      const trace =
        (h > 0.45 && Math.abs(gx - 0.5) < 0.09) ||
        (h < 0.62 && Math.abs(gy - 0.5) < 0.09);
      const node = Math.hypot(gx - 0.5, gy - 0.5) < 0.17 && h > 0.65;
      let c = shadeRgb255(base, 0.88);
      if (trace) c = mixRgb255(c, trim, 0.65);
      if (node) c = mixRgb255(trim, [235, 250, 255], 0.45);
      return shadeRgb255(c, grad + fold * 0.55);
    }

    case 'terrazzo': {
      const n1 = valueNoise2D(su * 22, sv * 22, seed + 91);
      const n2 = valueNoise2D(su * 26 + 5.1, sv * 26 + 2.3, seed + 97);
      let c = base;
      if (n1 > 0.78) c = mixRgb255(base, trim, 0.78);
      else if (n2 > 0.79) c = mixRgb255(base, accent, 0.72);
      else if (n1 < 0.2) c = shadeRgb255(base, 0.7);
      return shadeRgb255(c, grad + fold * 0.65 + (fine - 0.5) * 0.04);
    }

    case 'center_emblem': {
      let c = shadeRgb255(base, grad + fold + (fine - 0.5) * weaveAmt);
      const dx = (lu - 0.5) * 2.2;
      const dy = (lv - 0.64) * 2.4;
      const r = Math.hypot(dx, dy);
      const diamond = Math.abs(dx) + Math.abs(dy);
      if (diamond < 0.34 && diamond > 0.24) {
        c = mixRgb255(c, trim, 0.88);
      } else if (r < 0.18) {
        c = mixRgb255(c, accent, 0.85);
      }
      return c;
    }

    case 'ornate_trim': {
      const brocade = Math.sin(su * Math.PI * 26) * Math.cos(sv * Math.PI * 26);
      const brocadeAmt = smoothstep(0.55, 0.92, Math.abs(brocade)) * 0.1 * (0.4 + detail * 0.6);
      let c = mixRgb255(base, trim, brocadeAmt);
      c = shadeRgb255(c, grad + fold + (fine - 0.5) * 0.03);
      if ((lv > 0.09 && lv < 0.13) || (lv > 0.87 && lv < 0.91)) {
        const diamond = Math.abs(((su * 18) % 1) - 0.5) + Math.abs((((sv - 0.09) * 18) % 1) - 0.5);
        if (diamond < 0.28) c = mixRgb255(c, trim, 0.78);
      }
      return c;
    }

    case 'camo': {
      const n1 = fbm2D(su * 7.5, sv * 7.5, seed + 21);
      const n2 = fbm2D(su * 12 + 4.3, sv * 12 + 1.7, seed + 55);
      let c = base;
      if (n1 > 0.57) c = shadeRgb255(base, 0.66);
      else if (n2 > 0.6) c = mixRgb255(base, accent, 0.58);
      else if (n1 < 0.36) c = shadeRgb255(base, 1.18);
      return shadeRgb255(c, grad + fold * 0.7 + (fine - 0.5) * 0.04);
    }

    case 'chainmail': {
      const row = Math.floor(sv * 26);
      const uOff = (row & 1) * 0.5;
      const cellU = ((((su * 24 + uOff) % 1) + 1) % 1) - 0.5;
      const cellV = ((((sv * 26) % 1) + 1) % 1) - 0.5;
      const r = Math.hypot(cellU, cellV);
      const isRing = r > 0.24 && r < 0.48;
      const ringSpec = isRing ? 1.15 - Math.abs(r - 0.36) * 2.5 + (cellV > 0 ? 0.15 : -0.15) : 0.42;
      const mailBase = mixRgb255(metal, base, 0.28);
      return shadeRgb255(mailBase, clamp(ringSpec, 0.35, 1.38) * lerp(0.84, 1.08, lv));
    }

    case 'worn_leather': {
      const pebble = valueNoise2D(su * 38, sv * 38, seed + 31) * 0.12 * (0.4 + detail * 0.6);
      const grain = (fbm - 0.5) * 0.16;
      const sheen = Math.exp(-Math.pow((lv - 0.65) / 0.22, 2)) * 0.16;
      const c = mixRgb255(base, accent, 0.22);
      return shadeRgb255(c, grad + fold * 0.75 + pebble + grain + sheen);
    }

    case 'scales': {
      const row = Math.floor(sv * 18);
      const uOff = (row & 1) * 0.5;
      const cu = ((((su * 16 + uOff) % 1) + 1) % 1) - 0.5;
      const cv = (((sv * 18) % 1) + 1) % 1;
      const d = Math.hypot(cu * 1.15, (cv - 0.18) * 1.05);
      const edgeShadow = smoothstep(0.42, 0.54, d) * -0.34;
      const centerSpec = Math.exp(-Math.pow(d / 0.26, 2)) * 0.22;
      const scaleTint = mixRgb255(base, trim, smoothstep(0.32, 0.48, d) * 0.25);
      return shadeRgb255(scaleTint, grad + fold * 0.5 + edgeShadow + centerSpec + (fine - 0.5) * 0.03);
    }

    default:
      return shadeRgb255(base, grad + fold * 0.75 + (fine - 0.5) * 0.05);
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

  let hasAlphaCutout = false;

  const setPixel = (x: number, y: number, px: RgbaPixel) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    const a = px.length === 4 ? clamp(Math.round(px[3]), 0, 255) : 255;
    if (a < 128) hasAlphaCutout = true;
    rgba[idx] = clamp(px[0], 0, 255);
    rgba[idx + 1] = clamp(px[1], 0, 255);
    rgba[idx + 2] = clamp(px[2], 0, 255);
    rgba[idx + 3] = a;
  };

  const paintRegion = (
    rect: { u0: number; v0: number; u1: number; v1: number },
    painter: (lu: number, lv: number, px: number, py: number) => RgbaPixel,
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
  // 1. SKIN & LIMBS REGION (anatomical muscle tone, OR hollow alpha-cutout PS1 bone atlas)
  // =========================================================================
  if (f.headFamily === 'skeletal') {
    // Warm bone shadow RGB placed on alpha=0 texels so bilinear/mipmap filtering never creates black fringes
    const cutoutRgb = shadeRgb255(skinShadow, 0.72);
    const boneAt = (u: number, v: number, light: number, seedOff: number): Rgb => {
      const n1 = fbm2D(u * 14, v * 14, seedNum + seedOff);
      const n2 = valueNoise2D(u * 42, v * 42, seedNum + seedOff + 17);
      const dirty = smoothstep(0.5, 0.86, n1) * (0.26 + weathering * 0.44);
      const base = mixRgb255(skinShadow, skin, clamp(0.24 + light * 0.76 - dirty * 0.45, 0, 1));
      const grain = (n1 - 0.5) * 0.16 * (0.5 + skinDetail * 0.5) + (n2 - 0.5) * 0.08;
      return shadeRgb255(base, clamp(0.54 + light * 0.54 + grain, 0.28, 1.24));
    };

    // Safe solid bone gutter fill across entire skin tile
    paintRegion(ATLAS_REGIONS.skin.rect, (lu, lv) => boneAt(lu, lv, 0.52, 3));

    // 1A. RIBCAGE SUB-TILE: 360° thoracic cage with crisp alpha-cutout intercostal gaps & subcostal arch
    // Mapping: lu = 0.5 is FRONT sternum (twist = PI), lu = 0/1 is BACK thoracic spine
    paintRegion(SKELETAL_SKIN_SUBREGIONS.ribcage.rect, (lu, lv) => {
      const frontDist = Math.abs(lu - 0.5) * 2; // 0 = front center sternum, 0.5 = lateral flank, 1 = back center spine
      const xWave = Math.sin(frontDist * Math.PI);

      // Inverted-V anterior subcostal arch cutout revealing exposed lumbar spine & inner back ribs
      const archLine = Math.max(0, 0.35 - frontDist * 0.74);
      if (lv < archLine) {
        return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
      }

      // Solid central sternum (manubrium widens near lv > 0.76, tapers to xiphoid at lv ~ 0.34)
      const sternumW = lv > 0.76 ? 0.125 : lv < 0.44 ? 0.068 : 0.092;
      if (frontDist < sternumW && lv >= 0.33 && lv <= 0.94) {
        const segDip = Math.abs(Math.sin(lv * Math.PI * 6.5)) < 0.12 ? -0.18 : 0;
        const edgeAo = smoothstep(sternumW, sternumW * 0.45, frontDist);
        const light = 0.78 + edgeAo * 0.28 + segDip;
        return boneAt(lu, lv, light, 11);
      }

      // Posterior thoracic vertebral spine column along back center (frontDist > 0.89)
      if (frontDist > 0.885) {
        const vertWave = Math.sin(lv * Math.PI * 16);
        const ridge = smoothstep(0.885, 0.97, frontDist) * 0.22;
        const light = 0.62 + ridge + vertWave * 0.16;
        return boneAt(lu, lv, light, 19);
      }

      // Upper posterior triangular scapulae (shoulder blades visible in back view)
      if (frontDist > 0.58 && frontDist < 0.86 && lv > 0.6 && lv < 0.94) {
        const normV = (lv - 0.6) / 0.34;
        const normU = (0.86 - frontDist) / 0.28; // 0 near spine, 1 near outer shoulder
        if (normV > normU * 0.74) {
          const spineRidge = Math.exp(-Math.pow((lv - 0.84) / 0.035, 2)) * 0.28;
          const rimAo = Math.min(normV - normU * 0.74, 0.22) * 1.4;
          return boneAt(lu, lv, clamp(0.64 + rimAo * 0.3 + spineRidge, 0.42, 1.15), 29);
        }
      }

      // Anterior costal cartilage arch border hugging the inverted-V opening
      if (archLine > 0.01 && lv - archLine < 0.062) {
        const t = (lv - archLine) / 0.062;
        const round = Math.sin(t * Math.PI);
        return boneAt(lu, lv, 0.56 + round * 0.42, 37);
      }

      // First-rib / shoulder-girdle rim at very top (leave front suprasternal notch open!)
      if (lv > 0.935 && frontDist > 0.22) {
        return boneAt(lu, lv, 0.74, 43);
      }

      // 6.5 Curved Thoracic Rib Bands with crisp 50% transparent alpha-cutout intercostal slots!
      const ribCurve = lv + 0.125 * xWave + 0.035 * frontDist;
      const ribCycle = ribCurve * 6.4;
      const phase = ((ribCycle % 1) + 1) % 1;
      const solidDuty = 0.5;
      if (phase >= solidDuty) {
        return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
      }

      // Cylindrical bone cross-section across each rib band + costal cartilage darkening near sternum
      const ribNorm = phase / solidDuty; // 0 = bottom edge of rib, 1 = top edge of rib
      const cylinder = Math.sin(ribNorm * Math.PI);
      const topBias = lerp(0.84, 1.1, ribNorm);
      const cartilageShade = frontDist < 0.22 ? lerp(0.76, 1.0, (frontDist - sternumW) / 0.14) : 1.0;
      const flankLight = 0.86 + 0.18 * (1 - xWave * 0.45);
      const light = (0.36 + cylinder * 0.68) * topBias * cartilageShade * flankLight;
      return boneAt(lu, lv, light, 53);
    });

    // 1B. PELVIS SUB-TILE: Flared ilium wings + curved anterior iliac scoop + twin oval obturator foramina
    paintRegion(SKELETAL_SKIN_SUBREGIONS.pelvis.rect, (lu, lv) => {
      const theta = lu * Math.PI * 2;
      const xCoord = -Math.sin(theta); // 0 at front/back center, +-1 at left/right sides
      const absX = Math.abs(xCoord);
      const frontBack = Math.cos(theta); // +1 front pubic symphysis, -1 back sacrum

      // Open curved anterior scoop between left & right iliac crests
      const notchFloor = 0.56 + Math.pow(absX / 0.54, 1.45) * 0.42;
      if (frontBack > 0.16 && absX < 0.54 && lv > notchFloor) {
        return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
      }

      // Twin clean rounded-oval obturator foramina flanking a solid central pubic symphysis
      const obDist = Math.hypot((absX - 0.34) / 0.145, (lv - 0.27) / 0.125);
      if (obDist < 1.0 && absX > 0.13) {
        return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
      }

      // Rim darkening around obturator holes and deep iliac fossae shading
      let light = lerp(0.5, 0.96, lv);
      if (obDist < 1.42) {
        light *= lerp(0.52, 1.0, clamp((obDist - 1.0) / 0.42, 0, 1));
      }
      // Subtle concave shadow inside front iliac wings
      const fossa = Math.exp(-Math.pow((absX - 0.68) / 0.22, 2)) * Math.exp(-Math.pow((lv - 0.72) / 0.18, 2));
      if (frontBack > 0.0) {
        light *= 1 - fossa * 0.34;
      }
      // Iliac crest top highlight
      if (lv > 0.85) {
        light += smoothstep(0.85, 0.98, lv) * 0.22;
      }
      // Posterior sacrum vertebrae & dark sacral foramina dots
      if (frontBack < -0.52) {
        const sacrumSeg = Math.sin(lv * Math.PI * 10) * 0.16;
        const hole = Math.hypot((absX - 0.15) / 0.055, (((lv * 4.5) % 1) - 0.5) / 0.22);
        light = light * 0.84 + sacrumSeg - (hole < 1 ? 0.36 : 0);
      }
      // Pubic symphysis center seam on front bottom
      if (frontBack > 0.65 && absX < 0.045 && lv < 0.44) {
        light *= 0.56;
      }
      return boneAt(lu, lv, light, 67);
    });

    // 1C. DUAL-BONE SUB-TILE: Radius+Ulna (forearm) & Tibia+Fibula (shin) with aligned vertical alpha slit
    paintRegion(SKELETAL_SKIN_SUBREGIONS.dualBone.rect, (lu, lv) => {
      const xCoord = -Math.sin(lu * Math.PI * 2); // aligned identically on front & back faces!
      const absX = Math.abs(xCoord);

      // Interosseous transparent slit between the two parallel bones
      if (lv > 0.16 && lv < 0.84) {
        const span = Math.sin(((lv - 0.16) / 0.68) * Math.PI);
        const gapHalf = 0.36 * (0.58 + 0.42 * span);
        if (absX < gapHalf) {
          return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
        }
        // Cylindrical shading on each individual bone shaft + dark inner edge along gap
        const shaftT = clamp((absX - gapHalf) / Math.max(0.08, 1 - gapHalf), 0, 1);
        const shaftRound = Math.sin(shaftT * Math.PI * 0.88 + 0.12);
        const jointAo = 1 - Math.exp(-Math.pow((lv - 0.16) / 0.08, 2)) * 0.18 - Math.exp(-Math.pow((lv - 0.84) / 0.08, 2)) * 0.18;
        return boneAt(lu, lv, (0.38 + shaftRound * 0.66) * jointAo, 79);
      }

      // Solid flared condyle / wrist / ankle epiphysis ends with subtle medial groove
      const epiphysisLight = 0.72 + (1 - Math.abs(absX - 0.52)) * 0.24 - (absX < 0.14 ? 0.2 : 0);
      return boneAt(lu, lv, epiphysisLight, 83);
    });

    // 1D. SOLID LONG-BONE SUB-TILE: Humerus, femur, clavicles, patella, mandible
    paintRegion(SKELETAL_SKIN_SUBREGIONS.solidBone.rect, (lu, lv) => {
      const sideAo = 0.74 + 0.3 * Math.sin(lu * Math.PI);
      const jointShadow =
        Math.exp(-Math.pow((lv - 0.08) / 0.075, 2)) * 0.28 +
        Math.exp(-Math.pow((lv - 0.92) / 0.075, 2)) * 0.28;
      const epiphysisRim =
        Math.exp(-Math.pow(lv / 0.04, 2)) * 0.18 +
        Math.exp(-Math.pow((1 - lv) / 0.04, 2)) * 0.18;
      const shaftHighlight = Math.exp(-Math.pow((lu - 0.5) / 0.24, 2)) * 0.2;
      const striation = Math.sin(lu * Math.PI * 22) * 0.04;
      const light = sideAo * (1 - jointShadow) + epiphysisRim + shaftHighlight + striation;
      return boneAt(lu, lv, light, 97);
    });

    // 1D-2. SEGMENTED VERTEBRAL SPINE SUB-TILE: 15 stacked cervical/thoracic/lumbar vertebrae!
    paintRegion(SKELETAL_SKIN_SUBREGIONS.spine.rect, (lu, lv) => {
      const vertCycle = lv * 15;
      const phase = ((vertCycle % 1) + 1) % 1;
      // Dark sepia intervertebral disc groove between each vertebra
      const isDisc = phase < 0.22 || phase > 0.92;
      const vertCenter = Math.sin(clamp((phase - 0.18) / 0.74, 0, 1) * Math.PI);
      const sideAo = 0.66 + 0.34 * Math.sin(lu * Math.PI);
      // Spinous dorsal ridge highlight along back (lu ~ 0/1) + anterior body highlight (lu ~ 0.5)
      const frontHi = Math.exp(-Math.pow((lu - 0.5) / 0.2, 2)) * 0.22;
      const backRidge = Math.exp(-Math.pow(Math.min(lu, 1 - lu) / 0.12, 2)) * 0.24;
      const light = isDisc
        ? 0.24 * sideAo
        : (0.48 + vertCenter * 0.52) * sideAo + frontHi + backRidge;
      return boneAt(lu, lv, light, 103);
    });

    // 1E. HAND & FOOT FAN SUB-TILE: 4 distinct alpha-cutout finger/toe rays + metacarpal/tarsal base
    paintRegion(SKELETAL_SKIN_SUBREGIONS.handFoot.rect, (lu, lv) => {
      const xCoord = -Math.sin(lu * Math.PI * 2); // -1..+1, identically aligned front/back & top/bottom!
      const rayCenters = [-0.74, -0.25, 0.25, 0.74];
      const rayLens = [0.89, 1.0, 0.98, 0.87];

      let minDist = 99;
      let nearestIdx = 0;
      for (let i = 0; i < rayCenters.length; i++) {
        const d = Math.abs(xCoord - rayCenters[i]);
        if (d < minDist) {
          minDist = d;
          nearestIdx = i;
        }
      }

      if (lv > 0.34) {
        if (lv > rayLens[nearestIdx]) {
          return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
        }
        const knucklePulse =
          Math.exp(-Math.pow((lv - 0.44) / 0.045, 2)) * 0.025 +
          Math.exp(-Math.pow((lv - 0.7) / 0.04, 2)) * 0.02;
        const rayHalfW = lerp(0.15, 0.1, (lv - 0.34) / 0.66) + knucklePulse;
        if (minDist > rayHalfW) {
          return [cutoutRgb[0], cutoutRgb[1], cutoutRgb[2], 0];
        }
        const cyl = Math.cos((minDist / rayHalfW) * Math.PI * 0.5);
        const jointRing =
          Math.exp(-Math.pow((lv - 0.44) / 0.024, 2)) * 0.22 +
          Math.exp(-Math.pow((lv - 0.7) / 0.022, 2)) * 0.2;
        return boneAt(lu, lv, 0.42 + cyl * 0.62 - jointRing, 109);
      }

      // Carpal / tarsal base with dark grooves radiating into the 4 metacarpals/metatarsals
      const groove = smoothstep(0.11, 0.22, minDist) * smoothstep(0.06, 0.34, lv);
      const wristShadow = smoothstep(0.0, 0.14, lv);
      return boneAt(lu, lv, (0.58 + wristShadow * 0.32) * (1 - groove * 0.52), 113);
    });
  } else {
    const chestDef = clamp(def.proportions.chestDefinition ?? 0.25, 0, 1);
    const abDef = clamp(def.proportions.abDefinition ?? 0.2, 0, 1);
    const muscAmt = clamp(def.proportions.musculature ?? 0.35, 0, 1);

    const paintBaseSkin = (lu: number, lv: number): Rgb => {
      const grad = lerp(0.84, 1.06, lv);
      const sideAo = 1 - Math.abs(lu - 0.5) * 0.18;
      const fbm = fbm2D(lu * 14, lv * 14, seedNum + 5);
      const fine = valueNoise2D(lu * 44, lv * 44, seedNum + 19);
      let col = mixRgb255(skinShadow, skin, clamp(0.4 + lv * 0.6, 0, 1));

      if (f.headFamily === 'reptilian') {
        const row = Math.floor(lv * 22);
        const cu = ((lu * 18 + (row & 1) * 0.5) % 1) - 0.5;
        const cv = (lv * 22) % 1;
        const d = Math.hypot(cu * 1.1, cv - 0.25);
        col = shadeRgb255(col, 1.06 - smoothstep(0.32, 0.52, d) * 0.24);
      } else if (f.headFamily === 'feline') {
        const fur = (Math.sin(lu * 54 + fbm * 4) * 0.07 + (fine - 0.5) * 0.08) * (0.5 + skinDetail * 0.5);
        col = shadeRgb255(col, 1 + fur);
      } else if (f.headFamily === 'mechanical') {
        const panel = Math.abs(lv - 0.5) < 0.015 || Math.abs(lu - 0.25) < 0.014 || Math.abs(lu - 0.75) < 0.014;
        col = panel
          ? shadeRgb255(metal, 0.45)
          : shadeRgb255(mixRgb255(skin, metal, 0.4), 0.94 + Math.exp(-Math.pow((lv - 0.68) / 0.16, 2)) * 0.22);
      }

      const grain = (fbm - 0.5) * 0.07 * skinDetail + (fine - 0.5) * 0.04 * skinDetail;
      return shadeRgb255(col, grad * sideAo + grain);
    };

    // Base fill across entire skin tile (clean fallback for any legacy UV sample)
    paintRegion(ATLAS_REGIONS.skin.rect, (lu, lv) => paintBaseSkin(lu, lv));

    // 1A. DEDICATED ANATOMICAL TORSO SKIN (u = 0.5 front chest/6-pack abs, u = 0/1 back spine/lats)
    paintRegion(ORGANIC_SKIN_SUBREGIONS.torso.rect, (lu, lv) => {
      let col = paintBaseSkin(lu, lv);
      const dx = lu - 0.5;
      const dxAbs = Math.abs(dx);
      const isOrganic = f.headFamily !== 'mechanical';

      if (isOrganic) {
        let shadowAmt = 0;
        let hiAmt = 0;

        // --- PECTORAL DEFINITION (chestDefinition, lv ~ 0.57..0.82, dxAbs < 0.22) ---
        if (chestDef > 0.02 && dxAbs < 0.25 && lv > 0.52 && lv < 0.87) {
          // Curved under-pectoral shadow arc separating lower pec shelf from upper abs
          const pecBottomV = 0.595 + Math.pow(dxAbs / 0.18, 2) * 0.048 - 0.012 * Math.exp(-Math.pow(dxAbs / 0.04, 2));
          const underPec =
            Math.exp(-Math.pow((lv - pecBottomV) / 0.022, 2)) *
            smoothstep(0.22, 0.14, dxAbs) *
            smoothstep(0.008, 0.032, dxAbs);
          // Central sternal cleavage furrow between left & right pectorals
          const sternum =
            Math.exp(-Math.pow(dxAbs / 0.022, 2)) *
            smoothstep(0.56, 0.62, lv) *
            smoothstep(0.8, 0.72, lv);
          // Upper-pectoral sculpted highlight dome (sunlit top of pec block)
          const pecDome =
            Math.exp(-Math.pow((dxAbs - 0.092) / 0.064, 2)) *
            Math.exp(-Math.pow((lv - 0.705) / 0.056, 2));
          // Subtle clavicle shadow line at top of chest
          const clavV = 0.815 + dxAbs * 0.14;
          const clavicle =
            Math.exp(-Math.pow((lv - clavV) / 0.014, 2)) *
            smoothstep(0.2, 0.08, dxAbs) *
            smoothstep(0.015, 0.045, dxAbs);

          shadowAmt += (underPec * 0.42 + sternum * 0.34 + clavicle * 0.2) * chestDef;
          hiAmt += pecDome * 0.2 * chestDef;
        }

        // --- 6-PACK ABDOMINAL BLOCKS ("gomos") & OBLIQUES (abDefinition, lv ~ 0.16..0.58) ---
        if (abDef > 0.02 && dxAbs < 0.26 && lv > 0.14 && lv < 0.6) {
          // Vertical central linea alba groove
          const lineaAlba =
            Math.exp(-Math.pow(dxAbs / 0.015, 2)) *
            smoothstep(0.18, 0.24, lv) *
            smoothstep(0.58, 0.51, lv);
          // Outer linea semilunaris grooves framing the 6-pack rectus column
          const semilunaris =
            Math.exp(-Math.pow((dxAbs - 0.092) / 0.018, 2)) *
            smoothstep(0.18, 0.25, lv) *
            smoothstep(0.57, 0.5, lv);

          // 3 horizontal tendinous intersections carving 3 pairs of sculpted 6-pack "gomos"
          const abRows = [0.515, 0.415, 0.315];
          let rowGroove = 0;
          let gomoHi = 0;
          const colMask = smoothstep(0.1, 0.068, dxAbs) * smoothstep(0.008, 0.024, dxAbs);
          for (const rv of abRows) {
            // Slight natural upward outer curve on each tendinous intersection
            const curvedV = rv + dxAbs * 0.12;
            rowGroove = Math.max(rowGroove, Math.exp(-Math.pow((lv - curvedV) / 0.015, 2)) * colMask);
            // Warm highlight pillow on the upper-center of each abdominal block
            const blockCenterV = rv + 0.046 + dxAbs * 0.06;
            const blockHi =
              Math.exp(-Math.pow((dxAbs - 0.048) / 0.032, 2)) *
              Math.exp(-Math.pow((lv - blockCenterV) / 0.028, 2));
            gomoHi = Math.max(gomoHi, blockHi);
          }
          // Lowermost tapered abs highlight (below third groove)
          const lowAbHi =
            Math.exp(-Math.pow((dxAbs - 0.042) / 0.032, 2)) *
            Math.exp(-Math.pow((lv - 0.245) / 0.032, 2));
          gomoHi = Math.max(gomoHi, lowAbHi * 0.8);

          // Subtle umbilicus / navel dip at center (dx = 0, lv = 0.285)
          const navel = Math.exp(-Math.pow(Math.hypot(dxAbs / 0.014, (lv - 0.285) / 0.014), 2)) * 0.45;

          // External oblique / Apollo's belt V-line sloping from waist to pelvis
          const obliqueV = 0.17 + (dxAbs - 0.06) * 1.15;
          const obliqueLine =
            dxAbs > 0.075 && dxAbs < 0.18
              ? Math.exp(-Math.pow((lv - obliqueV) / 0.017, 2)) * 0.26
              : 0;

          // Subtle serratus rib ridges on lateral ribcage
          const serratus =
            dxAbs > 0.115 && dxAbs < 0.21 && lv > 0.44 && lv < 0.58
              ? Math.pow(Math.max(0, Math.sin((lv - dxAbs * 0.4) * Math.PI * 34)), 4) * 0.16
              : 0;

          shadowAmt += (lineaAlba * 0.34 + semilunaris * 0.3 + rowGroove * 0.38 + navel + obliqueLine + serratus) * abDef;
          hiAmt += gomoHi * 0.22 * abDef;
        }

        // --- MUSCULAR BACK SPINAL FURROW & TRAPS (dxAbs > 0.36) ---
        if (muscAmt > 0.25 && dxAbs > 0.34 && lv > 0.2 && lv < 0.88) {
          const backCenter = Math.abs(dxAbs - 0.5); // 0 right at back spine
          const spineFurrow = Math.exp(-Math.pow(backCenter / 0.025, 2)) * 0.32 * muscAmt;
          const trapHi =
            Math.exp(-Math.pow((backCenter - 0.08) / 0.06, 2)) *
            Math.exp(-Math.pow((lv - 0.74) / 0.12, 2)) *
            0.16 *
            muscAmt;
          shadowAmt += spineFurrow;
          hiAmt += trapHi;
        }

        if (shadowAmt > 0.005) {
          col = mixRgb255(col, shadeRgb255(skinShadow, 0.72), clamp(shadowAmt, 0, 0.72));
        }
        if (hiAmt > 0.005) {
          col = shadeRgb255(col, 1 + clamp(hiAmt, 0, 0.24));
        }
      }
      return col;
    });

    // 1B. DEDICATED LIMB SKIN (arms, legs, hands, feet — muscular tone + joint crease, ZERO torso abs!)
    paintRegion(ORGANIC_SKIN_SUBREGIONS.limbs.rect, (lu, lv) => {
      const base = paintBaseSkin(lu, lv);
      const muscleHi =
        Math.exp(-Math.pow((lv - 0.28) / 0.16, 2)) *
        (1 - Math.abs(lu - 0.5) * 1.4) *
        0.12 *
        (0.4 + muscAmt * 0.8);
      const jointCrease = Math.exp(-Math.pow((lv - 0.48) / 0.055, 2)) * 0.13;
      return shadeRgb255(base, (1 - jointCrease) + muscleHi);
    });
  }

  // =========================================================================
  // 2. HAIR / FUR REGION (multicolor modes: solid, ombre, split, streaks, tips + specular halo!)
  // =========================================================================
  const hc = f.hairColor;
  const hairMode = hc?.mode ?? 'solid';
  const hairSec = hexToRgb255(hc?.secondary ?? pal.hair);
  const hairRootCol = hexToRgb255(hc?.root ?? pal.hair);
  const hairTipCol = hexToRgb255(hc?.tip ?? pal.clothTrim);
  const hairHiAmt = clamp(hc?.highlightStrength ?? 0.55, 0, 1);

  paintRegion(ATLAS_REGIONS.hair.rect, (lu, lv) => {
    const macroLock = Math.sin(lu * Math.PI * 10 + valueNoise2D(lu * 6, lv * 2, seedNum + 41) * 1.6) * 0.11;
    const fineStrand = Math.sin(lu * Math.PI * 38 + valueNoise2D(lu * 24, lv * 6, seedNum + 47) * 2.2) * 0.075;
    const micro = (valueNoise2D(lu * 64, lv * 16, seedNum + 53) - 0.5) * 0.06;

    let baseHair = hair;
    if (hairMode === 'ombre') {
      baseHair = mixRgb255(hairRootCol, mixRgb255(hair, hairTipCol, smoothstep(0.45, 0.95, 1 - lv)), smoothstep(0.08, 0.55, 1 - lv));
    } else if (hairMode === 'split') {
      baseHair = lu < 0.5 ? hair : hairSec;
    } else if (hairMode === 'streaks') {
      const streak = smoothstep(0.35, 0.72, Math.sin(lu * Math.PI * 12 + valueNoise2D(lu * 8, lv * 3, seedNum + 59) * 2.1));
      baseHair = mixRgb255(hair, hairSec, streak * 0.82);
    } else if (hairMode === 'tips') {
      baseHair = mixRgb255(hair, hairTipCol, smoothstep(0.55, 0.92, 1 - lv));
    }

    const rootGrad = lerp(0.68, 1.08, smoothstep(0.0, 0.85, lv));
    const haloWave = 0.7 + Math.sin(lu * Math.PI * 6) * 0.045;
    const halo = Math.exp(-Math.pow((lv - haloWave) / 0.085, 2)) * (0.28 + Math.max(0, macroLock) * 0.8) * (0.35 + hairHiAmt * 0.85);
    const secondHalo = Math.exp(-Math.pow((lv - (haloWave - 0.16)) / 0.05, 2)) * 0.09 * hairHiAmt;

    let col = shadeRgb255(baseHair, rootGrad + macroLock + fineStrand + micro);
    if (halo + secondHalo > 0.04) {
      const hiCol: Rgb = [
        clamp(baseHair[0] * 1.35 + 42, 0, 255),
        clamp(baseHair[1] * 1.32 + 38, 0, 255),
        clamp(baseHair[2] * 1.28 + 34, 0, 255),
      ];
      col = mixRgb255(col, hiCol, clamp(halo + secondHalo, 0, 0.72));
    }
    return col;
  });

  // =========================================================================
  // 3. TOP GARMENT REGION (primaryCloth — own color, secondary, trim, pattern & scale!)
  // =========================================================================
  const topMat = resolveItemMaterial(def, 'top');
  const topBase = hexToRgb255(topMat.color);
  const topSec = hexToRgb255(topMat.secondaryColor);
  const topTrim = hexToRgb255(topMat.trimColor);
  const hasTopPocket = def.style.topPocket !== false;

  paintRegion(ATLAS_REGIONS.primaryCloth.rect, (lu, lv) => {
    let col = sampleClothPattern(
      topMat.pattern,
      lu,
      lv,
      topBase,
      topTrim,
      metal,
      topSec,
      fabricDetail,
      seedNum + 101,
      topMat.patternScale,
    );

    if (lv < 0.068 || lv > 0.955) {
      const trimShine = lerp(0.86, 1.1, lv) + Math.sin(lu * Math.PI * 28) * 0.05;
      col = shadeRgb255(topTrim, trimShine);
    } else if (lv < 0.085 || lv > 0.94) {
      col = shadeRgb255(topBase, 0.52);
    }

    const centerD = Math.abs(lu - 0.5);
    if (centerD < 0.022 && lv > 0.2 && lv < 0.92) {
      col = mixRgb255(col, shadeRgb255(topBase, 0.78), 0.45);
      if (centerD < 0.005) col = shadeRgb255(col, 0.55);
      const btn = ((lv * 9) % 1) - 0.5;
      if (Math.hypot(centerD * 22, btn * 1.6) < 0.16) {
        col = shadeRgb255(topTrim, 1.12);
      }
    }

    if (hasTopPocket && Math.abs(lv - 0.64) < 0.01 && centerD > 0.08 && centerD < 0.2) {
      col = shadeRgb255(col, 0.68);
    }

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
  // 4. BOTTOM GARMENT REGION (secondaryCloth — own color, secondary, trim, pattern & scale!)
  // =========================================================================
  const botMat = resolveItemMaterial(def, 'bottom');
  const botBase = hexToRgb255(botMat.color);
  const botSec = hexToRgb255(botMat.secondaryColor);
  const botTrim = hexToRgb255(botMat.trimColor);

  paintRegion(ATLAS_REGIONS.secondaryCloth.rect, (lu, lv) => {
    let col = sampleClothPattern(
      botMat.pattern,
      lu,
      1 - lv,
      botBase,
      botTrim,
      metal,
      botSec,
      fabricDetail * 0.85,
      seedNum + 203,
      botMat.patternScale,
    );

    const kneeFade = Math.exp(-Math.pow((lv - 0.54) / 0.14, 2)) * (0.08 + weathering * 0.14);
    col = shadeRgb255(col, 1 + kneeFade);

    if (Math.abs(lu - 0.25) < 0.012 || Math.abs(lu - 0.75) < 0.012) {
      col = shadeRgb255(col, 0.72);
    }

    if (lv < 0.07 || lv > 0.93) {
      col = mixRgb255(shadeRgb255(botBase, 0.65), botTrim, 0.45);
    }

    if (weathering > 0.01) {
      const dirt = smoothstep(0.7, 1.0, lv) * fbm2D(lu * 14, lv * 14, seedNum + 223) * weathering * 0.6;
      col = mixRgb255(col, [54, 44, 34], clamp(dirt, 0, 0.58));
    }
    return col;
  });

  // =========================================================================
  // 5. DEDICATED PER-ACCESSORY MATERIAL TILES (each updates live in the atlas!)
  // =========================================================================
  const paintAccessoryTile = (slot: MaterialSlotId, region: { u0: number; v0: number; u1: number; v1: number }, seedOffset: number) => {
    const mat = resolveItemMaterial(def, slot);
    const mBase = hexToRgb255(mat.color);
    const mSec = hexToRgb255(mat.secondaryColor);
    const mTrim = hexToRgb255(mat.trimColor);
    const isMet = mat.metallic > 0.45;

    paintRegion(region, (lu, lv) => {
      if (slot === 'eyewear') {
        // Upper band: frame color (mBase); lower/center band: lens tint (mSec) with diagonal reflection
        const isLens = lv > 0.22 && lv < 0.78;
        const spec = Math.exp(-Math.pow((lu + lv - 1.15) / 0.16, 2)) * 0.45;
        const baseC = isLens ? mSec : mBase;
        return shadeRgb255(baseC, lerp(0.84, 1.14, lv) + spec);
      }

      if (slot === 'earrings') {
        const spec = Math.exp(-Math.pow((lv - 0.7) / 0.16, 2)) * 0.42;
        const col = lv < 0.35 ? mSec : mBase;
        return shadeRgb255(col, 0.88 + spec);
      }

      let col = sampleClothPattern(
        mat.pattern,
        lu,
        lv,
        mBase,
        mSec,
        mBase,
        mTrim,
        fabricDetail,
        seedNum + seedOffset,
        mat.patternScale,
      );

      if (isMet) {
        const skySpec = Math.exp(-Math.pow((lv - 0.72) / 0.14, 2)) * 0.36;
        const horizonDark = Math.exp(-Math.pow((lv - 0.42) / 0.12, 2)) * 0.24;
        col = shadeRgb255(col, 0.96 + skySpec - horizonDark);
      }

      if (lv < 0.08 || lv > 0.92) {
        col = mixRgb255(col, mSec, 0.55);
      }
      return col;
    });
  };

  paintAccessoryTile('footwear', ATLAS_REGIONS.footwear.rect, 501);
  paintAccessoryTile('helmet', ATLAS_REGIONS.helmet.rect, 521);
  paintAccessoryTile('cape', ATLAS_REGIONS.cape.rect, 541);
  paintAccessoryTile('belt', ATLAS_REGIONS.belt.rect, 561);
  paintAccessoryTile('neckwear', ATLAS_REGIONS.neckwear.rect, 581);
  paintAccessoryTile('gloves', ATLAS_REGIONS.gloves.rect, 601);
  paintAccessoryTile('pauldrons', ATLAS_REGIONS.pauldrons.rect, 621);
  paintAccessoryTile('backpack', ATLAS_REGIONS.backpack.rect, 641);
  paintAccessoryTile('eyewear', ATLAS_REGIONS.eyewear.rect, 661);
  paintAccessoryTile('faceMask', ATLAS_REGIONS.faceMask.rect, 681);
  paintAccessoryTile('earrings', ATLAS_REGIONS.earrings.rect, 701);

  // =========================================================================
  // 6. SHARED METAL & ACCENT REGIONS (buckles, rivets, horns, trims)
  // =========================================================================
  paintRegion(ATLAS_REGIONS.metal.rect, (lu, lv) => {
    const skySpec = Math.exp(-Math.pow((lv - 0.72) / 0.13, 2)) * 0.42;
    const horizonDark = Math.exp(-Math.pow((lv - 0.44) / 0.11, 2)) * 0.32;
    const groundBounce = Math.exp(-Math.pow((lv - 0.22) / 0.14, 2)) * 0.18;
    const brush = (valueNoise2D(lu * 46, lv * 8, seedNum + 307) - 0.5) * 0.11;
    let col = shadeRgb255(metal, 0.9 + skySpec - horizonDark + groundBounce + brush);

    if (lv < 0.085 || lv > 0.915) {
      col = shadeRgb255(clothTrim, 0.95 + Math.exp(-Math.pow((lu - 0.5) / 0.3, 2)) * 0.18);
    } else if (lv < 0.105 || lv > 0.895) {
      col = shadeRgb255(metal, 0.38);
    }

    if (Math.abs(lu - 0.5) < 0.022) {
      col = shadeRgb255(col, lu < 0.5 ? 1.18 : 0.84);
    }

    if (weathering > 0.01) {
      const patina = smoothstep(0.55, 0.85, fbm2D(lu * 16, lv * 16, seedNum + 331)) * weathering * 0.45;
      col = mixRgb255(col, [78, 56, 38], patina);
    }
    return col;
  });

  paintRegion(ATLAS_REGIONS.accent.rect, (lu, lv) => {
    const fbm = fbm2D(lu * 16, lv * 16, seedNum + 401);
    const grain = (valueNoise2D(lu * 48, lv * 48, seedNum + 409) - 0.5) * 0.1;
    const ridge = Math.sin(lv * Math.PI * 14) * 0.075;
    const sheen = Math.exp(-Math.pow((lv - 0.64) / 0.18, 2)) * 0.18;
    const grad = lerp(0.7, 1.12, lv);
    let col = shadeRgb255(accent, grad + ridge + sheen + (fbm - 0.5) * 0.14 + grain);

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
  const expr = f.expression ?? 'auto';
  const exprOpenMult =
    expr === 'surprised' || expr === 'shock'
      ? 1.15
      : expr === 'angry' || expr === 'determined'
        ? 0.78
        : expr === 'sad'
          ? 0.84
          : 1.0;
  const exprIrisMult =
    expr === 'shock'
      ? 0.74
      : expr === 'surprised'
        ? 0.86
        : expr === 'happy'
          ? 1.06
          : 1.0;
  const exprTiltOffset =
    expr === 'angry' || expr === 'determined'
      ? 0.14
      : expr === 'sad'
        ? -0.18
        : 0;
  const exprBrowAngleOffset =
    expr === 'angry'
      ? -0.26
      : expr === 'determined'
        ? -0.16
        : expr === 'sad'
          ? 0.24
          : expr === 'surprised' || expr === 'shock'
            ? 0.12
            : 0;
  const exprBrowHeightOffset =
    expr === 'surprised' || expr === 'shock'
      ? 0.016
      : expr === 'angry' || expr === 'determined'
        ? -0.01
        : 0;
  const effectiveMouthStyle =
    expr === 'happy' || expr === 'wink'
      ? 'smile'
      : expr === 'angry'
        ? 'frown'
        : expr === 'sad'
          ? 'frown'
          : expr === 'surprised' || expr === 'shock'
            ? 'grin'
            : expr === 'determined'
              ? 'serious'
              : expr === 'neutral'
                ? 'neutral'
                : f.mouthStyle;

  const eyeCount = clamp(Math.round(f.eyeCount), 0, 6);
  const eyeScale = clamp(f.eyeScale, 0.65, 1.6);
  const irisSizeMult = clamp((f.irisSize ?? 1.0) * exprIrisMult, 0.6, 1.35);
  const eyelidOpenness = clamp((f.eyelidOpenness ?? 1.0) * exprOpenMult, 0.25, 1.15);
  const effectiveEyeTilt = clamp(f.eyeTilt + exprTiltOffset, -0.45, 0.45);
  const effectiveBrowAngle = clamp(f.browAngle + exprBrowAngleOffset, -0.45, 0.45);
  const effectiveBrowHeight = clamp(f.browHeight + exprBrowHeightOffset, -0.06, 0.07);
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
  const rxBase = (f.headFamily === 'bovine' ? 0.042 : 0.046) * eyeScale * scaleMult;
  const ryBase = (f.headFamily === 'bovine' ? 0.088 : 0.058) * eyeScale * scaleMult;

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
    const tilt = effectiveEyeTilt * 0.65 * (sideSign === 0 ? 0 : sideSign);
    const cosA = Math.cos(tilt);
    const sinA = Math.sin(tilt);
    const rx = rawX * cosA + rawY * sinA;
    const ry = -rawX * sinA + rawY * cosA;
    const ex = sideSign < 0 ? -rx : rx; // +ex outer corner, -ex inner corner

    if (Math.abs(ex) > 1.75 || Math.abs(ry) > 1.95) return col;

    const perEyeOpen = expr === 'wink' && sideSign > 0 ? 0.25 : eyelidOpenness;
    const { upper, lower, irisScale } = evaluateEyeShape(f.eyeShape, ex, perEyeOpen);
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
      // Classic PS1 rounded-trapezoidal skull orbital sockets with sculpted umber bevel + optional ember glow
      const sx = ex * 0.88;
      // Subtle anatomical outer-lower orbital droop (+ex is outer corner)
      const sy = (ry + ex * 0.12) * 0.84;
      const sqD = Math.pow(Math.abs(sx), 2.5) + Math.pow(Math.abs(sy), 2.5);
      const d = Math.pow(sqD, 1 / 2.5);
      if (d < 1.44) {
        const rimAo = smoothstep(1.44, 1.06, d);
        col = mixRgb255(col, shadeRgb255(skinShadow, 0.52), rimAo * 0.78);
      }
      if (d < 1.08) {
        const upperDark = smoothstep(-0.6, 0.7, sy);
        const cavityDeep: Rgb = [18, 13, 10];
        const cavityFloor = shadeRgb255(skinShadow, 0.42);
        const innerBase = mixRgb255(cavityFloor, cavityDeep, clamp(0.45 + upperDark * 0.55, 0, 1));
        const rimBlend = smoothstep(0.76, 1.08, d);
        col = mixRgb255(innerBase, shadeRgb255(skinShadow, 0.46), rimBlend * 0.62);
        if (eyeGlowAmt > 0.04 && d < 0.44) {
          const glowCol = shadeRgb255(ei % 2 === 1 ? eyeCol2 : eyeCol, 1.05 + eyeGlowAmt * 0.8);
          col = mixRgb255(col, glowCol, smoothstep(0.44, 0.08, d) * clamp(eyeGlowAmt * 1.4, 0, 1));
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
      // Minoan Knossos Bull's Head hide: dark furred coat (pal.hair) with directional chamfron streaks,
      // curly bull forehead poll texture, and iconic ivory-rimmed W-shaped nostrils & dark wet rhinarium!
      const hideBase = hair;
      const hideShadow = shadeRgb255(hair, 0.52);
      const hideHighlight = [
        clamp(hair[0] * 1.45 + 34, 0, 255),
        clamp(hair[1] * 1.45 + 34, 0, 255),
        clamp(hair[2] * 1.48 + 38, 0, 255),
      ] as Rgb;

      // Directional vertical fur streaks flowing down the chamfron & cheeks
      const furStreak =
        Math.sin((lu * 78 + (dx * lv * 14)) + fbm * 4.2) * 0.1 +
        Math.sin(lu * 145 + fine * 5.0) * 0.055 +
        (fbm - 0.5) * 0.16;
      // Organic sculpted curly forehead lock texture on upper poll (lv > 0.72) like Knossos bull rhyton
      let pollCurls = 0;
      if (lv > 0.72 && lv < 0.96 && dxAbs < 0.22) {
        const curlNoise = fbm2D(lu * 38, lv * 34, seedNum + 601);
        const curlWave = Math.sin(lu * 62 + curlNoise * 5.2) * Math.sin(lv * 54 - curlNoise * 4.4);
        pollCurls = curlWave * 0.12 * smoothstep(0.72, 0.8, lv);
      }

      // Sculpted chamfron bridge highlight down front-center (dx ~ 0, lv 0.34..0.74)
      const bridgeHi =
        Math.exp(-Math.pow(dxAbs / 0.062, 2)) *
        smoothstep(0.32, 0.44, lv) *
        smoothstep(0.82, 0.64, lv) *
        0.22;
      // Subtle dark orbital socket depth directly around the forward-facing bull eyes (v ~ 0.60, dx ~ ±0.088)
      const eyeSocketAo =
        Math.exp(-Math.pow((dxAbs - 0.088) / 0.042, 2)) *
        Math.exp(-Math.pow((lv - 0.6) / 0.038, 2)) *
        0.28;
      // Cheek hollow darkening & jaw AO
      const cheekShade =
        Math.exp(-Math.pow((dxAbs - 0.135) / 0.065, 2)) *
        smoothstep(0.18, 0.36, lv) *
        smoothstep(0.56, 0.4, lv) *
        0.2;
      const underJawAo = smoothstep(0.18, 0.04, lv) * 0.36;
      const backPollShade = smoothstep(0.24, 0.44, dxAbs) * 0.16;

      col = mixRgb255(hideShadow, hideBase, clamp(0.48 + smoothstep(0.06, 0.34, lv) * 0.52, 0, 1));
      const litFactor = clamp(
        0.92 + furStreak + pollCurls + bridgeHi - eyeSocketAo - cheekShade - underJawAo - backPollShade,
        0.34,
        1.38,
      );
      col = shadeRgb255(col, litFactor);
      if (bridgeHi + Math.max(0, pollCurls) > 0.09) {
        col = mixRgb255(col, hideHighlight, clamp((bridgeHi + Math.max(0, pollCurls)) * 0.48, 0, 0.4));
      }

      // --- Iconic Minoan Knossos Ivory-Rimmed Bovine Muzzle & Flared Dark Nostrils (smooth SDF!) ---
      if (dxAbs < 0.14 && lv > 0.13 && lv < 0.36) {
        const vCenter = 0.246;
        const halfW = 0.082;
        const halfH = 0.043;
        // Gentle shallow Minoan top-center dip (soft "∪" / wide "w" arch — zero tall sharp "M" spikes!)
        const topDip = -0.011 * Math.exp(-Math.pow(dxAbs / 0.036, 2));
        const uNorm = dxAbs / halfW;
        const vRel = lv - (vCenter + (lv > vCenter ? topDip : 0));
        const vNorm = vRel / halfH;
        const padDist = Math.pow(Math.pow(Math.abs(uNorm), 3.4) + Math.pow(Math.abs(vNorm), 3.4), 1 / 3.4);

        // Inside dark wet glossy rhinarium leather pad
        if (padDist < 0.94) {
          const wetSpec =
            Math.exp(-Math.pow((lv - (vCenter + 0.012)) / 0.016, 2)) *
            Math.exp(-Math.pow(dxAbs / 0.055, 2)) *
            0.3;
          const padCol: Rgb = [
            clamp(26 + wetSpec * 74, 0, 255),
            clamp(25 + wetSpec * 72, 0, 255),
            clamp(29 + wetSpec * 76, 0, 255),
          ];
          col = mixRgb255(col, padCol, smoothstep(0.96, 0.78, padDist) * 0.94);

          // Subtle central dark philtrum groove between nostrils
          if (dxAbs < 0.01 && lv < vCenter + 0.008 && lv > vCenter - 0.034) {
            col = mixRgb255(col, [10, 10, 12], smoothstep(0.01, 0.002, dxAbs) * 0.65);
          }

          // Twin wide flared angled black bull nostrils
          for (const sign of [-1, 1] as const) {
            const localX = dx - sign * 0.043;
            const localY = lv - (vCenter - 0.002);
            const rotX = localX * 0.92 + sign * localY * 0.39;
            const rotY = -sign * localX * 0.39 + localY * 0.92;
            const nd = Math.hypot(rotX / 0.024, rotY / 0.015);
            if (nd < 1.38) {
              if (nd < 0.94) {
                col = mixRgb255(col, [6, 6, 8], smoothstep(0.94, 0.3, nd) * 0.96);
              } else {
                col = mixRgb255(col, [96, 94, 98], smoothstep(1.38, 0.94, nd) * 0.42);
              }
            }
          }
        }

        // Smooth creamy ivory-white Minoan muzzle border wrapping top arch & upper outer nostril cheeks
        const rimRing = Math.abs(padDist - 0.98);
        const upperMask = smoothstep(vCenter - 0.036, vCenter - 0.004, lv);
        const rimAlpha = smoothstep(0.16, 0.03, rimRing) * upperMask;
        if (rimAlpha > 0.03) {
          const ivoryRim: Rgb = [234, 226, 208];
          col = mixRgb255(col, ivoryRim, clamp(rimAlpha * 0.95, 0, 0.96));
        }

        // Compact dark lower-lip shadow cleft right beneath the rhinarium pad
        if (dxAbs < 0.064 && Math.abs(lv - 0.184) < 0.012) {
          const cleft = smoothstep(0.012, 0.002, Math.abs(lv - 0.184)) * smoothstep(0.064, 0.018, dxAbs);
          col = mixRgb255(col, [8, 8, 10], cleft * 0.88);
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
      // Aged bone mottling, cranial sutures, deep zygomatic hollows, piriform nasal cavity & maxilla teeth
      const boneMottle = (fbm - 0.5) * 0.2 * (0.5 + skinDetail * 0.5) + (fine - 0.5) * 0.08;
      col = shadeRgb255(col, 1 + boneMottle);

      // Coronal & sagittal cranial suture cracks across upper cranium
      const sutureWave = Math.sin(lu * 85 + fbm * 6) * 0.006;
      const coronalDist = Math.abs(lv - (0.76 - dxAbs * 0.14 + sutureWave));
      if (coronalDist < 0.0055 && dxAbs < 0.36) {
        col = mixRgb255(col, shadeRgb255(skinShadow, 0.48), smoothstep(0.0055, 0.001, coronalDist) * 0.58);
      }

      // Deep temporal fossa & sub-zygomatic cheek hollows
      const cheekHollow =
        Math.exp(-Math.pow((lv - 0.35) / 0.075, 2)) *
        Math.exp(-Math.pow((dxAbs - 0.135) / 0.06, 2));
      const tempHollow =
        Math.exp(-Math.pow((lv - 0.58) / 0.12, 2)) *
        Math.exp(-Math.pow((dxAbs - 0.24) / 0.06, 2));
      col = mixRgb255(col, shadeRgb255(skinShadow, 0.38), clamp(cheekHollow * 0.82 + tempHollow * 0.65, 0, 0.88));

      // Pronounced zygomatic bone ridge highlight right under orbits
      const zygoRidge =
        Math.exp(-Math.pow((lv - 0.445) / 0.032, 2)) *
        Math.exp(-Math.pow((dxAbs - 0.135) / 0.055, 2));
      col = shadeRgb255(col, 1 + zygoRidge * 0.22);

      // Inverted-heart piriform nasal cavity with thin central bony nasal septum
      const noseY = (lv - 0.405) / 0.058; // -1 bottom, +1 top apex
      const noseHalfW = 0.04 * clamp(1 - Math.max(0, noseY) * 0.64, 0.2, 1.0);
      const noseCav = Math.hypot(dxAbs / noseHalfW, noseY);
      if (noseCav < 1.3 && noseY > -1.05 && noseY < 1.08) {
        if (noseCav < 0.98) {
          col = mixRgb255(col, [22, 15, 11], smoothstep(0.98, 0.4, noseCav) * 0.94);
          // Thin bony nasal septum down center
          if (dxAbs < 0.0055 && noseY > -0.82 && noseY < 0.74) {
            col = mixRgb255(col, shadeRgb255(skinShadow, 0.82), 0.76);
          }
        } else {
          col = mixRgb255(col, shadeRgb255(skinShadow, 0.56), smoothstep(1.3, 0.98, noseCav) * 0.56);
        }
      }

      // Sculpted upper maxilla teeth row (compact natural height + fine warm-sepia vertical tooth fissures)
      if (dxAbs < 0.115 && lv > 0.205 && lv < 0.305) {
        const toothWave = Math.sin(dx * 175);
        const toothGap = smoothstep(-0.62, -0.88, toothWave);
        const gumArc = 0.285 - dxAbs * 0.16 + Math.max(0, toothWave) * 0.005;
        if (lv < gumArc) {
          const toothLight = lerp(1.14, 0.94, smoothstep(0.21, gumArc, lv));
          let tCol = shadeRgb255(skin, toothLight);
          if (toothGap > 0.08) {
            tCol = mixRgb255(tCol, shadeRgb255(skinShadow, 0.38), toothGap * 0.82);
          }
          col = tCol;
        } else if (lv < gumArc + 0.016) {
          col = mixRgb255(col, shadeRgb255(skinShadow, 0.6), 0.55);
        }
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
    if (f.hairStyle !== 'none' && f.headFamily !== 'skeletal' && f.headFamily !== 'mechanical' && f.headFamily !== 'bovine') {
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
    if (f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal' && f.headFamily !== 'bovine') {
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

    // --- G. Expressive Mouth & Sculpted Lips (9 styles + OoT expression state!) ---
    if (effectiveMouthStyle !== 'none' && f.headFamily !== 'mechanical' && f.headFamily !== 'skeletal' && f.headFamily !== 'bovine') {
      const mY = 0.265 + f.mouthHeight;
      const mW = 0.072 * clamp(f.mouthWidth, 0.65, 1.45);
      const lipT = 0.017 * clamp(f.lipThickness, 0.5, 1.6);

      if (dxAbs < mW * 1.35 && Math.abs(lv - mY) < lipT * 3.4) {
        const nx = dx / mW; // -1..1
        // Mouth expression curve
        let curve = 0;
        if (effectiveMouthStyle === 'smile') curve = 0.018 * nx * nx;
        else if (effectiveMouthStyle === 'grin' || effectiveMouthStyle === 'fangs') curve = 0.022 * nx * nx;
        else if (effectiveMouthStyle === 'frown') curve = -0.018 * nx * nx;
        else if (effectiveMouthStyle === 'smirk') curve = 0.016 * nx + 0.01 * nx * nx;
        else if (effectiveMouthStyle === 'serious') curve = -0.005 * nx * nx;

        const ly = lv - (mY + curve);
        const spanMask = smoothstep(1.06, 0.76, Math.abs(nx));

        // Cupid's bow upper lip + fuller lower lip silhouette
        const cupidsBow = lipT * (0.72 + 0.28 * Math.cos(nx * Math.PI * 2.2)) * spanMask;
        const lowerLipH = lipT * 1.15 * Math.sqrt(Math.max(0, 1 - nx * nx * 0.92));

        // Open mouth interior (grin / fangs)
        const openAmt = effectiveMouthStyle === 'grin' || effectiveMouthStyle === 'fangs' ? lipT * 0.85 * Math.sqrt(Math.max(0, 1 - nx * nx)) : 0;

        if (openAmt > 0.002 && ly > -openAmt * 0.65 && ly < openAmt * 0.55) {
          // Dark oral cavity + gleaming white tooth row / fangs
          col = [38, 18, 22];
          if (ly > 0 || effectiveMouthStyle === 'grin') {
            const toothEdge = smoothstep(0.82, 0.65, Math.abs(nx));
            if (toothEdge > 0.2) {
              const fangTip =
                effectiveMouthStyle === 'fangs' &&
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
        if (effectiveMouthStyle === 'stitched' && Math.abs(nx) < 1.02) {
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
          ? [[0.5, 0.655 + f.eyeHeight + effectiveBrowHeight, 0] as const]
          : [
              [0.5 - 0.112 * f.eyeSpacing, 0.648 + f.eyeHeight + effectiveBrowHeight, -1] as const,
              [0.5 + 0.112 * f.eyeSpacing, 0.648 + f.eyeHeight + effectiveBrowHeight, 1] as const,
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
          arch += -effectiveBrowAngle * 0.024 * bx;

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

          if (f.headFamily !== 'skeletal' && blinkIdx >= 0 && blinkIdx + 3 < blinkRgba.length) {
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

  // Deterministic full-buffer FNV-1a checksum over all RGBA pixels (including alpha cutout channel)
  let h = fnv1a32(`${size}|${def.seed}|${vis.clothPattern}|${hasAlphaCutout ? 'mask' : 'opaque'}`);
  for (let i = 0; i < rgba.length; i += 4) {
    h ^= rgba[i];
    h = Math.imul(h, 0x01000193);
    h ^= rgba[i + 1];
    h = Math.imul(h, 0x01000193);
    h ^= rgba[i + 2];
    h = Math.imul(h, 0x01000193);
    h ^= rgba[i + 3];
    h = Math.imul(h, 0x01000193);
  }

  return {
    width: size,
    height: size,
    rgba,
    hasAlphaCutout,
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
  const isBovine = family === 'bovine';
  const baseSpread = isBovine ? 0.102 : family === 'reptilian' ? 0.125 : 0.106;
  const spread = baseSpread * clamp(eyeSpacing, 0.7, 1.35);
  const baseV = (isBovine ? 0.585 : 0.545) + clamp(eyeHeight, -0.08, 0.08);
  const upperLift = isBovine ? 0.072 : 0.095;
  const thirdLift = isBovine ? 0.082 : 0.105;
  switch (eyeCount) {
    case 0:
      return [];
    case 1:
      return [[0.5, baseV + 0.015, 0]];
    case 2:
      return [
        [0.5 - spread, baseV, -1],
        [0.5 + spread, baseV, 1],
      ];
    case 3:
      return [
        [0.5 - spread, baseV - 0.02, -1],
        [0.5 + spread, baseV - 0.02, 1],
        [0.5, baseV + thirdLift, 0],
      ];
    case 4:
      return [
        [0.5 - spread, baseV - 0.03, -1],
        [0.5 + spread, baseV - 0.03, 1],
        [0.5 - spread * 0.72, baseV + upperLift, -1],
        [0.5 + spread * 0.72, baseV + upperLift, 1],
      ];
    case 5:
      return [
        [0.5 - spread, baseV - 0.03, -1],
        [0.5 + spread, baseV - 0.03, 1],
        [0.5 - spread * 0.84, baseV + upperLift * 0.88, -1],
        [0.5 + spread * 0.84, baseV + upperLift * 0.88, 1],
        [0.5, baseV + upperLift * 1.24, 0],
      ];
    default:
      return [
        [0.5 - spread, baseV - 0.04, -1],
        [0.5 + spread, baseV - 0.04, 1],
        [0.5 - spread * 0.88, baseV + upperLift * 0.52, -1],
        [0.5 + spread * 0.88, baseV + upperLift * 0.52, 1],
        [0.5 - spread * 0.52, baseV + upperLift * 1.28, -1],
        [0.5 + spread * 0.52, baseV + upperLift * 1.28, 1],
      ];
  }
}
