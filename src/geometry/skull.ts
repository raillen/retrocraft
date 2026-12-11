import type { HeadFamily, Vec3 } from '../domain/types';
import { ATLAS_REGIONS, computeFaceUvEyes, faceUvToLoft } from '../textures/atlasLayout';
import type { LoftRing, ProceduralMeshBuilder } from './loft';
import { clamp, lerp, smoothstep } from './math';

/**
 * R16 / fase A: crânio construído por estações (dados, não cadeias de ternários).
 * Cada linha da tabela é uma estação horizontal do crânio:
 *   [y/ry, meia-largura/rx, frente z/rz, trás z/rz]
 * O anel é elíptico com centro z = (frente+trás)/2 e meia-profundidade (frente-trás)/2,
 * então a largura (bizigomática ≈ 1.0 rx) fica menor que a profundidade (≈ 2.0 rz) e o
 * occipital se projeta para trás. As colunas são concentradas no hemisfério frontal
 * (columnWarp) para o rosto ter amostragem angular densa, e o AO vai no vertex color.
 */
export type SkullFamily = Exclude<HeadFamily, 'bovine' | 'skeletal' | 'mechanical'>;
type Row = readonly [y: number, wx: number, zf: number, zb: number];

export const SKULL_STATIONS: Record<SkullFamily, readonly Row[]> = {
  // queixo, pogônio, sulco mentolabial, ângulo goníaco, barril da boca, subnasal,
  // plano zigomático, órbita rebaixada, prateleira da sobrancelha/glabela, testa, calvário.
  human: [
    [-0.97, 0.16, 0.5, 0.14],
    [-0.9, 0.34, 0.8, -0.02],
    [-0.78, 0.52, 0.78, -0.3],
    [-0.64, 0.76, 0.86, -0.56],
    [-0.46, 0.8, 0.97, -0.72],
    [-0.3, 0.9, 0.94, -0.86],
    [-0.14, 1.0, 0.95, -0.95],
    [0.06, 0.98, 0.9, -1.0],
    [0.28, 1.0, 1.03, -1.0],
    [0.5, 0.97, 0.95, -0.98],
    [0.72, 0.88, 0.84, -0.94],
    [0.88, 0.7, 0.62, -0.8],
    [0.96, 0.46, 0.38, -0.55],
    [0.995, 0.16, 0.12, -0.2],
  ],
  // Perfil "grego" (R16 §2.3): testa inclinada contínua ao dorso nasal, sem prateleira
  // de sobrancelha nem depressão no násio, boca recuada e queixo fino projetado.
  elf: [
    [-0.98, 0.12, 0.62, 0.16],
    [-0.92, 0.26, 0.9, 0.02],
    [-0.8, 0.42, 0.8, -0.3],
    [-0.64, 0.64, 0.8, -0.56],
    [-0.46, 0.72, 0.88, -0.72],
    [-0.3, 0.82, 0.88, -0.86],
    [-0.14, 0.94, 0.96, -0.95],
    [0.06, 0.92, 0.97, -1.0],
    [0.28, 0.94, 0.98, -1.0],
    [0.5, 0.92, 0.9, -0.98],
    [0.72, 0.84, 0.78, -0.94],
    [0.88, 0.68, 0.56, -0.8],
    [0.96, 0.44, 0.34, -0.55],
    [0.995, 0.15, 0.12, -0.2],
  ],
  orc: [
    [-0.97, 0.3, 0.62, 0.1],
    [-0.9, 0.62, 0.98, -0.1],
    [-0.78, 0.82, 1.04, -0.36],
    [-0.64, 0.98, 1.02, -0.6],
    [-0.46, 1.0, 1.06, -0.74],
    [-0.3, 0.98, 1.02, -0.86],
    [-0.14, 1.0, 0.98, -0.95],
    [0.06, 0.98, 0.9, -1.0],
    [0.22, 1.02, 1.08, -1.0],
    [0.42, 0.98, 0.94, -0.98],
    [0.62, 0.9, 0.82, -0.94],
    [0.8, 0.76, 0.62, -0.82],
    [0.92, 0.56, 0.42, -0.62],
    [0.995, 0.18, 0.12, -0.2],
  ],
  // Felino (R16 §2.3): queixo pequeno e recuado sob o focinho, "stop" fundo entre os
  // olhos, testa em domo sem prateleira; o focinho em si é o loft de heads.ts.
  feline: [
    [-0.97, 0.2, 0.48, 0.12],
    [-0.9, 0.3, 0.7, 0.0],
    [-0.78, 0.5, 0.8, -0.3],
    [-0.64, 0.74, 0.92, -0.56],
    [-0.46, 0.84, 1.0, -0.72],
    [-0.3, 0.94, 1.02, -0.86],
    [-0.14, 1.02, 0.98, -0.95],
    [0.06, 1.0, 0.86, -1.0],
    [0.28, 1.0, 0.96, -1.0],
    [0.5, 0.96, 0.96, -0.98],
    [0.72, 0.88, 0.88, -0.94],
    [0.88, 0.72, 0.66, -0.8],
    [0.96, 0.48, 0.4, -0.55],
    [0.995, 0.16, 0.12, -0.2],
  ],
  reptilian: [
    [-0.97, 0.22, 0.6, 0.1],
    [-0.9, 0.36, 0.96, -0.1],
    [-0.78, 0.54, 1.02, -0.36],
    [-0.64, 0.74, 1.04, -0.58],
    [-0.46, 0.8, 1.04, -0.74],
    [-0.3, 0.86, 1.0, -0.86],
    [-0.14, 0.92, 0.96, -0.95],
    [0.06, 0.96, 0.88, -1.0],
    [0.26, 0.98, 0.94, -1.0],
    [0.44, 0.96, 0.84, -0.98],
    [0.64, 0.92, 0.72, -0.94],
    [0.8, 0.84, 0.56, -0.88],
    [0.9, 0.66, 0.4, -0.74],
    [0.99, 0.3, 0.18, -0.4],
  ],
};

/** Expoente superelíptico da seção, por família (menor = mais caixa). */
const SKULL_EXPONENT: Record<SkullFamily, number> = {
  human: 0.96,
  elf: 0.96,
  orc: 0.84,
  feline: 0.96,
  reptilian: 0.88,
};

/** Contrato com o pintor do rosto: y/ry → vCoord (ver atlas.ts). */
const FACE_V_STOPS: ReadonlyArray<readonly [number, number]> = [
  [-1.0, 0.0],
  [-0.94, 0.04],
  [-0.74, 0.14],
  [-0.46, 0.27],
  [-0.18, 0.41],
  [0.06, 0.54],
  [0.28, 0.66],
  [0.54, 0.78],
  [0.8, 0.9],
  [0.99, 0.99],
  [1.0, 1.0],
];

export function faceVOfY(y: number): number {
  if (y <= FACE_V_STOPS[0][0]) return FACE_V_STOPS[0][1];
  for (let i = 1; i < FACE_V_STOPS.length; i++) {
    const [y1, v1] = FACE_V_STOPS[i];
    if (y <= y1) {
      const [y0, v0] = FACE_V_STOPS[i - 1];
      return lerp(v0, v1, (y - y0) / (y1 - y0 || 1));
    }
  }
  return 1;
}

/** Inversa de `faceVOfY` (vCoord → y/ry); as estações são monótonas. */
export function yOfFaceV(v: number): number {
  if (v <= FACE_V_STOPS[0][1]) return FACE_V_STOPS[0][0];
  for (let i = 1; i < FACE_V_STOPS.length; i++) {
    const [y1, v1] = FACE_V_STOPS[i];
    if (v <= v1) {
      const [y0, v0] = FACE_V_STOPS[i - 1];
      return lerp(y0, y1, (v - v0) / (v1 - v0 || 1));
    }
  }
  return 1;
}

/**
 * Colunas densas no hemisfério frontal (±75° de +Z): ~74% das colunas caem em 42% do ângulo.
 * t = fração de coluna, retorno = fração angular (0 = costas, 0.5 = frente).
 */
const FRONT_KNOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.13, 0.2917],
  [0.87, 0.7083],
  [1, 1],
];

export function skullColumnWarp(t: number): number {
  for (let i = 1; i < FRONT_KNOTS.length; i++) {
    const [t1, u1] = FRONT_KNOTS[i];
    if (t <= t1) {
      const [t0, u0] = FRONT_KNOTS[i - 1];
      return lerp(u0, u1, (t - t0) / (t1 - t0 || 1));
    }
  }
  return 1;
}

const bell = (x: number, c: number, w: number): number => Math.exp(-(((x - c) / w) ** 2));
const angDiff = (a: number, b: number): number => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export interface SkullShape {
  jawScale: number;
  chinScale: number;
  cheek: number;
  brow: number;
}

interface ResolvedRow {
  y: number;
  v: number;
  wx: number;
  zf: number;
  zb: number;
}

/** Deformação de estação pelos sliders de rosto; compartilhada com o casco mecânico. */
export function applySkullShape(
  y0: number,
  wx0: number,
  zf0: number,
  shape: SkullShape,
): { y: number; wx: number; zf: number } {
  const jawFactor = 0.72 + clamp(shape.jawScale, 0.6, 1.45) * 0.28;
  const jaw = smoothstep(-0.2, -0.55, y0);
  const chin = smoothstep(-0.78, -0.95, y0);
  const cheekDelta = (clamp(shape.cheek, 0, 1) - 0.38) * 0.12 * bell(y0, -0.14, 0.2);
  const browDelta = (clamp(shape.brow, 0, 1) - 0.4) * 0.12 * bell(y0, 0.26, 0.16);
  return {
    y: Math.max(-1.04, y0 - (clamp(shape.chinScale, 0.65, 1.4) - 1) * 0.2 * chin),
    wx: wx0 * lerp(1, jawFactor, jaw) + cheekDelta,
    zf: zf0 + browDelta + cheekDelta * 0.5,
  };
}

function resolveRows(family: SkullFamily, shape: SkullShape): ResolvedRow[] {
  return SKULL_STATIONS[family].map(([y0, wx0, zf0, zb0]) => ({
    ...applySkullShape(y0, wx0, zf0, shape),
    v: faceVOfY(y0),
    zb: zb0,
  }));
}

export interface SkullContext {
  family: SkullFamily;
  shape: SkullShape;
  center: Vec3;
  radii: Vec3;
  headBoneIndex: number;
  eyeCount: number;
  eyeSpacing: number;
  eyeHeight: number;
}

export interface SkullSurface {
  /** z mundial da linha central frontal à altura mundial `worldY`. */
  frontZ(worldY: number): number;
}

/** Ambient occlusion pintada nas cores de vértice: órbitas, sob a sobrancelha, sob o nariz, sob o queixo. */
function skullAo(y: number, alpha: number, eyeAlphas: readonly number[]): number {
  const front = Math.max(0, Math.cos(alpha));
  let ao = 1 - 0.3 * smoothstep(-0.7, -0.97, y);
  ao *= 1 - 0.1 * Math.pow(front, 1.5) * bell(y, 0.06, 0.12);
  for (const a of eyeAlphas) ao *= 1 - 0.2 * bell(angDiff(alpha, a), 0, 0.32) * bell(y, 0.06, 0.14);
  ao *= 1 - 0.2 * bell(alpha, 0, 0.3) * bell(y, -0.3, 0.1);
  return clamp(ao, 0.55, 1);
}

export function addSkull(
  builder: ProceduralMeshBuilder,
  ctx: SkullContext,
  radialSegments: number,
): SkullSurface {
  const { family, shape, center, radii, headBoneIndex } = ctx;
  const [cx, cy, cz] = center;
  const [rx, ry, rz] = radii;
  const rows = resolveRows(family, shape);
  const exponent = SKULL_EXPONENT[family];
  const headInf = [{ boneIndex: headBoneIndex, weight: 1 }];

  const eyes = computeFaceUvEyes(ctx.eyeCount, family, ctx.eyeSpacing, ctx.eyeHeight).map(
    ([eu, ev]) => {
      const { uFrac, vCoord } = faceUvToLoft(eu, ev);
      return { alpha: (uFrac - 0.5) * Math.PI * 2, v: vCoord };
    },
  );
  const eyeAlphas = eyes.map((e) => e.alpha);
  const orbitDepth = 0.09;

  const rings: LoftRing[] = rows.map((row, i) => {
    const zc = ((row.zf + row.zb) / 2) * rz;
    const ao = (alpha: number): [number, number, number] => {
      const g = skullAo(row.y, alpha, eyeAlphas);
      return [g, g, g];
    };
    const edge = i === 0 || i === rows.length - 1;
    return {
      center: [cx, cy + ry * row.y, cz + zc],
      rx: rx * row.wx,
      rz: ((row.zf - row.zb) / 2) * rz,
      exponent,
      twist: Math.PI,
      vCoord: row.v,
      influences: headInf,
      color: edge ? ao(0) : undefined,
      colorAt: (theta) => ao(angDiff(theta, 0)),
      profileMod:
        eyes.length > 0
          ? (theta) => {
              const alpha = angDiff(theta, 0);
              let recess = 0;
              for (const e of eyes) {
                recess += bell(angDiff(alpha, e.alpha), 0, 0.3) * bell(row.v, e.v, 0.07);
              }
              return 1 - orbitDepth * Math.min(1, recess);
            }
          : undefined,
    };
  });

  builder.addLoft({
    rings,
    radialSegments,
    uvRect: ATLAS_REGIONS.face.uv,
    capStart: true,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: headBoneIndex,
    horizontalRings: true,
    columnWarp: skullColumnWarp,
  });

  return {
    frontZ(worldY: number): number {
      const y = (worldY - cy) / ry;
      for (let i = 1; i < rows.length; i++) {
        if (y <= rows[i].y) {
          const a = rows[i - 1];
          const b = rows[i];
          return cz + rz * lerp(a.zf, b.zf, clamp((y - a.y) / (b.y - a.y || 1), 0, 1));
        }
      }
      return cz + rz * rows[rows.length - 1].zf;
    },
  };
}

export interface NoseSpec {
  width: number;
  length: number;
  projection: number;
  /** Fatores por estilo (ver heads.ts): 1 = nariz padrão. */
  styleProjection: number;
  styleWidth: number;
  styleLength: number;
  hump: number;
}

/**
 * Nariz como cunha integrada: raiz, dorso (2 estações), ponta com asas e columela.
 * Cada anel nasce da superfície real do crânio (frontZ) e se projeta `p` além dela, com
 * profundidade suficiente para a parte de trás ficar enterrada no rosto.
 */
export function addNoseWedge(
  builder: ProceduralMeshBuilder,
  ctx: SkullContext,
  surface: SkullSurface,
  spec: NoseSpec,
): void {
  const [cx, cy] = ctx.center;
  const [rx, ry, rz] = ctx.radii;
  const headInf = [{ boneIndex: ctx.headBoneIndex, weight: 1 }];
  const nW = clamp(spec.width, 0.6, 1.5) * spec.styleWidth;
  const nL = clamp(spec.length, 0.65, 1.45) * spec.styleLength;
  const P = 0.19 * clamp(spec.projection, 0.5, 1.6) * spec.styleProjection;

  const rootY = cy + ry * 0.1;
  const tipY = cy - ry * 0.2 * nL;
  const stations: Array<{ y: number; p: number; w: number; v: number }> = [
    { y: rootY, p: 0.02, w: 0.045, v: 1.0 },
    { y: lerp(rootY, tipY, 0.38), p: P * (0.5 + spec.hump * 0.3), w: 0.07, v: 0.74 },
    { y: lerp(rootY, tipY, 0.72), p: P * (0.8 + spec.hump * 0.1), w: 0.095, v: 0.5 },
    { y: tipY, p: P, w: 0.17 * nW, v: 0.25 },
    { y: tipY - ry * 0.07, p: P * 0.36, w: 0.08 * nW, v: 0.0 },
  ];

  const faceUv = ATLAS_REGIONS.face.uv;
  const fw = faceUv.u1 - faceUv.u0;
  const fh = faceUv.v1 - faceUv.v0;
  const noseUv = {
    u0: faceUv.u0 + fw * 0.475,
    u1: faceUv.u0 + fw * 0.525,
    v0: faceUv.v0 + fh * 0.38,
    v1: faceUv.v0 + fh * 0.53,
  };

  const rings: LoftRing[] = stations.map((s) => {
    const d = Math.max(0.04, s.p / 2 + 0.05) * rz;
    return {
      center: [cx, s.y, surface.frontZ(s.y) + s.p * rz - d],
      rx: rx * s.w,
      rz: d,
      exponent: 0.78,
      vCoord: s.v,
      influences: headInf,
    };
  });

  builder.addLoft({
    rings,
    radialSegments: 6,
    uvRect: noseUv,
    capStart: false,
    capEnd: true,
    hintNormal: [0, 0, 1],
    fallbackBoneIndex: ctx.headBoneIndex,
    horizontalRings: true,
  });
}
