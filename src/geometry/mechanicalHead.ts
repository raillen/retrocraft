import type { Vec3 } from '../domain/types';
import type { SkinInfluence } from '../rigging/skeleton';
import {
  ATLAS_REGIONS,
  computeMechanicalVisorBand,
  MECHANICAL_PLATE_HALF_LU,
} from '../textures/atlasLayout';
import type { ProceduralMeshBuilder, UvRect } from './loft';
import { clamp, cross3, dot3, lerp, normalize3, sub3 } from './math';
import { applySkullShape, faceVOfY, type SkullShape, yOfFaceV } from './skull';

/** One lattice point of a faceted loft: position, atlas UV and AO gray. */
export interface FacetPoint {
  pos: Vec3;
  u: number;
  v: number;
  gray: number;
}

/**
 * Hard-surface loft (R16 §2.1.6 "duro é duro"): every triangle gets its own three
 * vertices with the face normal, so `build()` keeps the shading flat. Rows are
 * stations; each row is closed (last column repeats the first position). Caps fan
 * from the row centroid. Orientation is fixed by the signed volume of the closed
 * shell, which stays right where a per-triangle check would fail (recess walls).
 */
export function addFacetedLoft(
  builder: ProceduralMeshBuilder,
  grid: FacetPoint[][],
  influences: SkinInfluence[],
  fallbackBoneIndex: number,
  caps = true,
): void {
  const tris: [FacetPoint, FacetPoint, FacetPoint][] = [];
  for (let r = 0; r + 1 < grid.length; r++) {
    const lo = grid[r];
    const up = grid[r + 1];
    for (let j = 0; j + 1 < lo.length; j++) {
      tris.push([lo[j], lo[j + 1], up[j + 1]], [lo[j], up[j + 1], up[j]]);
    }
  }
  const capCenter = (row: FacetPoint[]): FacetPoint => {
    const n = row.length - 1;
    const pos: Vec3 = [0, 0, 0];
    let gray = 0;
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < 3; k++) pos[k] += row[j].pos[k] / n;
      gray += row[j].gray / n;
    }
    return { pos, u: (row[0].u + row[n].u) / 2, v: row[0].v, gray };
  };
  if (caps && grid.length >= 2) {
    const first = grid[0];
    const last = grid[grid.length - 1];
    const c0 = capCenter(first);
    const c1 = capCenter(last);
    for (let j = 0; j + 1 < first.length; j++) tris.push([c0, first[j + 1], first[j]]);
    for (let j = 0; j + 1 < last.length; j++) tris.push([c1, last[j], last[j + 1]]);
  }

  const areaNormals = tris.map(([a, b, c]) => cross3(sub3(b.pos, a.pos), sub3(c.pos, a.pos)));
  const mid: Vec3 = [0, 0, 0];
  for (const [a] of tris) for (let k = 0; k < 3; k++) mid[k] += a.pos[k] / tris.length;
  let volume = 0;
  tris.forEach(([a], i) => (volume += dot3(sub3(a.pos, mid), areaNormals[i])));
  const flip = volume < 0;

  tris.forEach(([a, b, c], i) => {
    const an = areaNormals[i];
    if (Math.hypot(an[0], an[1], an[2]) < 1e-10) return;
    const n = normalize3(flip ? [-an[0], -an[1], -an[2]] : an);
    const ordered = flip ? [a, c, b] : [a, b, c];
    const idx = ordered.map((p) =>
      builder.addVertex(p.pos, n, p.u, p.v, influences, fallbackBoneIndex, [p.gray, p.gray, p.gray]),
    );
    builder.addTriangle(idx[0], idx[1], idx[2]);
  });
}

export interface MechanicalHeadContext {
  center: Vec3;
  radii: Vec3;
  headBoneIndex: number;
  eyeCount: number;
  eyeSpacing: number;
  eyeHeight: number;
  eyeScale: number;
  shape: SkullShape;
}

/** Base hull stations: y, half-width W (rx), front zF / back zB (rz), front and back chamfers. */
const HULL_STATIONS: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [-1.0, 0.48, 0.58, -0.12, 0.1, 0.08],
  [-0.86, 0.64, 0.8, -0.44, 0.14, 0.12],
  [-0.6, 0.86, 0.9, -0.8, 0.18, 0.16],
  [-0.3, 0.96, 0.94, -0.94, 0.2, 0.2],
  [0.2, 0.99, 0.96, -1.0, 0.2, 0.22],
  [0.72, 0.94, 0.88, -0.96, 0.2, 0.22],
  [0.9, 0.8, 0.68, -0.84, 0.2, 0.2],
  [1.0, 0.58, 0.42, -0.62, 0.14, 0.14],
];

function hullAt(y: number): readonly number[] {
  const s = HULL_STATIONS;
  if (y <= s[0][0]) return s[0];
  for (let i = 1; i < s.length; i++) {
    if (y <= s[i][0]) {
      const t = (y - s[i - 1][0]) / (s[i][0] - s[i - 1][0]);
      return s[i].map((val, k) => lerp(s[i - 1][k], val, t));
    }
  }
  return s[s.length - 1];
}

const PLATE_RECESS = 0.06;
const VISOR_RECESS = 0.2;
const CHIN_STEP_Y = -0.848;
/** Painter lu ↔ loft uFrac (atlas.ts paints with lu = 0.024 + 0.952·uFrac). */
const loftOfLu = (lu: number): number => (lu - 0.024) / 0.952;

/**
 * Mechanical cranium (R16 Fase C): faceted octagonal hull with a recessed face
 * plate, a real visor slot carved where the painter puts the eyes, and a
 * separate grille box. Shares the face UV/v-stops with the organic skull so the
 * painter's plate seam and visor band land on the carved edges.
 */
export function buildMechanicalHead(
  builder: ProceduralMeshBuilder,
  ctx: MechanicalHeadContext,
  radialSegments: number,
): void {
  const [cx, cy, cz] = ctx.center;
  const [rx, ry, rz] = ctx.radii;
  const inf = [{ boneIndex: ctx.headBoneIndex, weight: 1 }];
  const uv = ATLAS_REGIONS.face.uv;
  const k = Math.max(1, (radialSegments >= 24 ? 3 : radialSegments >= 14 ? 2 : 1) - builder.lodLevel);

  const [lv0, lv1] = computeMechanicalVisorBand(ctx.eyeCount, ctx.eyeSpacing, ctx.eyeHeight, ctx.eyeScale);
  const ys0 = Math.max(-0.25, yOfFaceV(loftOfLu(lv0)));
  const ys1 = Math.min(0.52, yOfFaceV(loftOfLu(lv1)));
  const yb = Math.max(0.4, ys1 + 0.06);

  const stations: { y: number; inset: number }[] = [
    ...HULL_STATIONS.map(([y]) => y)
      .filter((y) => (y < ys0 - 0.05 || y > ys1 + 0.05) && (y < yb - 0.03 || y > yb + 0.05))
      .map((y) => ({ y, inset: y > CHIN_STEP_Y && y < yb ? PLATE_RECESS : 0 })),
    { y: CHIN_STEP_Y, inset: PLATE_RECESS },
    { y: ys0, inset: PLATE_RECESS },
    { y: ys0 + 0.015, inset: VISOR_RECESS },
    { y: ys1 - 0.015, inset: VISOR_RECESS },
    { y: ys1, inset: PLATE_RECESS },
    { y: yb, inset: PLATE_RECESS },
    { y: yb + 0.012, inset: 0 },
  ].sort((a, b) => a.y - b.y);

  const plateDu = loftOfLu(0.5 + MECHANICAL_PLATE_HALF_LU) - 0.5;
  const grid: FacetPoint[][] = stations.map(({ y: y0, inset }) => {
    const [, w0, zf0, zB, cf, cb] = hullAt(y0);
    const { y, wx: W, zf: zF } = applySkullShape(y0, w0, zf0, ctx.shape);
    const fw = W - cf;
    const bw = W - cb;
    const pw = Math.min(0.6 * W, fw - 0.1);
    // Half profile, front centre → back centre (x ≥ 0), with its uFrac offset from the front.
    const half: [number, number, number][] = [
      [0, zF - inset, 0],
      [pw, zF - inset, plateDu],
      [pw + 0.04, zF, plateDu + 0.012],
      [fw, zF, 0.29],
    ];
    for (let i = 1; i <= k; i++) {
      const a = (Math.PI / 2) * (i / k);
      half.push([fw + (W - fw) * Math.sin(a), zF - cf + cf * Math.cos(a), lerp(0.29, 0.34, i / k)]);
    }
    half.push([W, zB + cb, 0.42]);
    for (let i = 1; i <= k; i++) {
      const a = (Math.PI / 2) * (i / k);
      half.push([bw + (W - bw) * Math.cos(a), zB + cb - cb * Math.sin(a), lerp(0.42, 0.47, i / k)]);
    }
    half.push([0, zB, 0.5]);

    const v = uv.v0 + (uv.v1 - uv.v0) * faceVOfY(y0);
    const point = ([x, z, du]: [number, number, number], side: number, col: number): FacetPoint => ({
      pos: [cx + side * x * rx, cy + y * ry, cz + z * rz],
      u: uv.u0 + (uv.u1 - uv.u0) * (0.5 + side * du),
      v,
      gray: col <= 1 && inset >= VISOR_RECESS ? 0.5 : col <= 1 && inset > 0 ? 0.86 : y0 < -0.9 ? 0.78 : 1,
    });
    const row: FacetPoint[] = [];
    for (let i = half.length - 1; i >= 1; i--) row.push(point(half[i], -1, i));
    for (let i = 0; i < half.length; i++) row.push(point(half[i], 1, i));
    return row;
  });
  addFacetedLoft(builder, grid, inf, ctx.headBoneIndex);

  // Separate jaw/grille plate proud of the recessed face plate.
  const gy0 = -0.72;
  const gy1 = -0.34;
  const [, gw0, gzf0] = hullAt((gy0 + gy1) / 2);
  const g = applySkullShape((gy0 + gy1) / 2, gw0, gzf0, ctx.shape);
  const gz0 = g.zf - PLATE_RECESS - 0.02;
  const gz1 = g.zf - PLATE_RECESS + 0.07;
  const faceUv = (lu: number, lv: number): [number, number] => [
    uv.u0 + (uv.u1 - uv.u0) * loftOfLu(lu),
    uv.v0 + (uv.v1 - uv.v0) * loftOfLu(lv),
  ];
  const [gu0, gv0] = faceUv(0.415, 0.2);
  const [gu1, gv1] = faceUv(0.585, 0.3);
  const grilleUv: UvRect = { u0: gu0, v0: gv0, u1: gu1, v1: gv1 };
  builder.addBox(
    [cx, cy + ((gy0 + gy1) / 2) * ry, cz + ((gz0 + gz1) / 2) * rz],
    [0.3 * g.wx * rx, ((gy1 - gy0) / 2) * ry, ((gz1 - gz0) / 2) * rz],
    grilleUv,
    inf,
    ctx.headBoneIndex,
    [0.72, 0.72, 0.72],
  );
}

/**
 * Faceted prism between two centres (sensor pods, antennas). `sides` corners at
 * `phase + i·2π/sides` in the plane spanned by `ax`/`ay`.
 */
export function addFacetedPrism(
  builder: ProceduralMeshBuilder,
  from: Vec3,
  to: Vec3,
  r0: number,
  r1: number,
  sides: number,
  ax: Vec3,
  ay: Vec3,
  uvRect: UvRect,
  influences: SkinInfluence[],
  fallbackBoneIndex: number,
): void {
  const phase = Math.PI / sides;
  const ring = (c: Vec3, r: number, v: number): FacetPoint[] =>
    Array.from({ length: sides + 1 }, (_, i) => {
      const a = phase + (i % sides) * ((Math.PI * 2) / sides);
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r;
      return {
        pos: [c[0] + ax[0] * ca + ay[0] * sa, c[1] + ax[1] * ca + ay[1] * sa, c[2] + ax[2] * ca + ay[2] * sa],
        u: uvRect.u0 + (uvRect.u1 - uvRect.u0) * (i / sides),
        v: lerp(uvRect.v0, uvRect.v1, clamp(v, 0, 1)),
        gray: 1,
      };
    });
  addFacetedLoft(builder, [ring(from, r0, 0), ring(to, r1, 1)], influences, fallbackBoneIndex);
}
