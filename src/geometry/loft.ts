import { hashFloat32Array } from '../domain/prng';
import type {
  CapsuleCollider,
  ProceduralMeshData,
  SubmeshPart,
  Vec3,
} from '../domain/types';
import { packSkinInfluences, type SkinInfluence } from '../rigging/skeleton';
import {
  add3,
  capsuleSdf,
  cross3,
  dot3,
  makeOrthonormalFrame,
  normalize3,
  rotateAroundAxis,
  scale3,
  signedPow,
  sub3,
} from './math';

export interface LoftRing {
  center: Vec3;
  rx: number;
  rz: number;
  exponent?: number; // superellipse exponent (1 = ellipse, <1 = boxy/squircle, >1 = pinched)
  twist?: number;
  vCoord: number; // 0..1 along tube
  influences: SkinInfluence[];
  color?: [number, number, number];
  /** Optional per-azimuth vertex colour (baked AO); overrides `color` for that column */
  colorAt?: (theta: number) => [number, number, number];
  /** Optional directional profile deformation (angle -> radial multiplier) */
  profileMod?: (theta: number) => number;
  /** Optional per-azimuth skin weights (theta -> bone influences) for multi-panel drapes */
  vertexInfluences?: (theta: number) => SkinInfluence[];
  /** Optional axial tilt (oblique anatomical cut per docs/04-geometry.md) */
  tiltZ?: number;
  tiltX?: number;
  /** Optional parabolic arch along frame normal N (curves capes/mantles around shoulders) */
  archN?: number;
  /** Skip auxiliary capsule SDF conforming on this specific ring (preserves tailored necklines/waists) */
  skipConform?: boolean;
}

export interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface LoftOptions {
  rings: LoftRing[];
  radialSegments: number;
  uvRect: UvRect;
  capStart?: boolean;
  capEnd?: boolean;
  hintNormal?: Vec3;
  fallbackBoneIndex?: number;
  flipWinding?: boolean;
  conformCapsules?: CapsuleCollider[];
  conformOffset?: number;
  taubinIterations?: number;
  /** Lock ring frames strictly horizontal (world XZ plane) even when centers slope in X/Z */
  horizontalRings?: boolean;
  /**
   * Monotone map from column fraction (0..1) to angle fraction (0..1). Lets a loft concentrate
   * columns where detail lives (the face) while u stays proportional to the real angle.
   */
  columnWarp?: (t: number) => number;
}

export interface MeshBuilderLodConfig {
  level: 0 | 1 | 2;
  radialScale: number;
  minRadialSegments: number;
  decimateInteriorRings: boolean;
}

/**
 * Accumulates parametric geometry with strict per-part tracking,
 * guaranteed normalized LBS skin weights, and zero Three.js dependencies.
 */
export class ProceduralMeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private skinIndices: number[] = [];
  private skinWeights: number[] = [];
  private parts: SubmeshPart[] = [];
  private lodConfig: MeshBuilderLodConfig | null;

  private activePart: {
    id: string;
    label: string;
    nodeId: string;
    category: SubmeshPart['category'];
    vertexStart: number;
    indexStart: number;
  } | null = null;

  /** LOD level (0 = full); manual faceted geometry reads it to drop its own segments. */
  public get lodLevel(): number {
    return this.lodConfig?.level ?? 0;
  }

  constructor(lodConfig: MeshBuilderLodConfig | null = null) {
    this.lodConfig = lodConfig;
  }

  public beginPart(
    id: string,
    label: string,
    nodeId: string,
    category: SubmeshPart['category'],
  ): void {
    if (this.activePart) this.endPart();
    this.activePart = {
      id,
      label,
      nodeId,
      category,
      vertexStart: this.positions.length / 3,
      indexStart: this.indices.length,
    };
  }

  public endPart(): void {
    if (!this.activePart) return;
    const vertexEnd = this.positions.length / 3;
    const indexEnd = this.indices.length;
    const vCount = vertexEnd - this.activePart.vertexStart;
    const iCount = indexEnd - this.activePart.indexStart;

    if (vCount > 0 && iCount > 0) {
      const slice = new Float32Array(
        this.positions.slice(this.activePart.vertexStart * 3, vertexEnd * 3),
      );
      this.parts.push({
        id: this.activePart.id,
        label: this.activePart.label,
        nodeId: this.activePart.nodeId,
        category: this.activePart.category,
        vertexStart: this.activePart.vertexStart,
        vertexCount: vCount,
        indexStart: this.activePart.indexStart,
        indexCount: iCount,
        positionHash: hashFloat32Array(slice),
      });
    }
    this.activePart = null;
  }

  public addVertex(
    pos: Vec3,
    normal: Vec3,
    u: number,
    v: number,
    influences: SkinInfluence[],
    fallbackBoneIndex = 0,
    color: [number, number, number] = [1, 1, 1],
  ): number {
    const idx = this.positions.length / 3;
    const n = normalize3(normal, [0, 1, 0]);
    this.positions.push(pos[0], pos[1], pos[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uvs.push(u, v);
    this.colors.push(color[0], color[1], color[2]);

    const packed = packSkinInfluences(influences, fallbackBoneIndex);
    this.skinIndices.push(
      packed.indices[0],
      packed.indices[1],
      packed.indices[2],
      packed.indices[3],
    );
    this.skinWeights.push(
      packed.weights[0],
      packed.weights[1],
      packed.weights[2],
      packed.weights[3],
    );
    return idx;
  }

  public addTriangle(a: number, b: number, c: number): void {
    if (a === b || b === c || a === c) return;
    this.indices.push(a, b, c);
  }

  /**
   * Parallel-transport superelliptical ring lofting (ADR-02 / docs/04-geometry.md).
   * Minimizes twisting along curved limbs/horns/tails and supports optional SDF conform + Taubin smoothing.
   */
  public addLoft(opts: LoftOptions): void {
    const {
      uvRect,
      capStart = true,
      capEnd = true,
      hintNormal = [0, 0, 1],
      fallbackBoneIndex = 0,
      flipWinding = false,
      conformCapsules,
      conformOffset = 0.01,
      taubinIterations = 0,
      horizontalRings = false,
      columnWarp,
    } = opts;

    let rings = opts.rings;
    let radialSegments = opts.radialSegments;

    if (this.lodConfig && this.lodConfig.level > 0) {
      const scaledRadial = Math.round(radialSegments * this.lodConfig.radialScale);
      const maxReduced =
        radialSegments > this.lodConfig.minRadialSegments ? radialSegments - 1 : radialSegments;
      radialSegments = Math.max(
        this.lodConfig.minRadialSegments,
        Math.min(maxReduced, scaledRadial),
      );

      if (this.lodConfig.decimateInteriorRings && rings.length >= 4) {
        const filtered: LoftRing[] = [rings[0]];
        for (let r = 1; r < rings.length - 1; r++) {
          if (r % 2 === 1) {
            filtered.push(rings[r]);
          }
        }
        filtered.push(rings[rings.length - 1]);
        rings = filtered;
      } else if (this.lodConfig.level === 1 && rings.length >= 6) {
        const dropIdx = Math.floor(rings.length / 2);
        rings = rings.filter((_, idx) => idx !== dropIdx);
      }
    }

    if (rings.length < 2 || radialSegments < 3) return;

    // 1. Compute tangents and parallel-transport frames along the curve
    const frames: Array<{ T: Vec3; N: Vec3; B: Vec3 }> = [];
    if (horizontalRings) {
      const goingUp = rings[rings.length - 1].center[1] >= rings[0].center[1];
      const T: Vec3 = goingUp ? [0, 1, 0] : [0, -1, 0];
      const N: Vec3 = [0, 0, 1];
      const B: Vec3 = goingUp ? [1, 0, 0] : [-1, 0, 0];
      for (let i = 0; i < rings.length; i++) {
        frames.push({ T, N, B });
      }
    } else {
      const tangents: Vec3[] = [];
      for (let i = 0; i < rings.length; i++) {
        const prev = rings[Math.max(0, i - 1)].center;
        const next = rings[Math.min(rings.length - 1, i + 1)].center;
        tangents.push(normalize3(sub3(next, prev), [0, 1, 0]));
      }

      const first = makeOrthonormalFrame(tangents[0], hintNormal);
      frames.push({ T: first.tangent, N: first.normal, B: first.binormal });

      for (let i = 1; i < rings.length; i++) {
        const prev = frames[i - 1];
        const T = tangents[i];
        const axis = cross3(prev.T, T);
        const sinA = Math.hypot(axis[0], axis[1], axis[2]);
        const cosA = dot3(prev.T, T);
        let N = prev.N;
        if (sinA > 1e-5) {
          const angle = Math.atan2(sinA, cosA);
          N = rotateAroundAxis(prev.N, axis, angle);
        }
        // Re-orthogonalize
        N = normalize3(sub3(N, scale3(T, dot3(N, T))), prev.N);
        const B = normalize3(cross3(T, N), prev.B);
        frames.push({ T, N, B });
      }
    }

    // 2. Generate grid of ring points (radialSegments + 1 for clean UV seam)
    const cols = radialSegments + 1;
    const gridPos: Vec3[][] = [];

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const f = frames[r];
      const exp = ring.exponent ?? 1.0;
      const twist = ring.twist ?? 0;
      const row: Vec3[] = [];

      for (let c = 0; c < cols; c++) {
        const uFrac = columnWarp ? columnWarp(c / radialSegments) : c / radialSegments;
        const theta = uFrac * Math.PI * 2 + twist;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const mod = ring.profileMod ? ring.profileMod(theta) : 1.0;

        // N corresponds to +Z/front-ish or outward normal, B to lateral X
        const localB = ring.rx * signedPow(sinT, exp) * mod;
        const archShift = (ring.archN ?? 0) * sinT * sinT;
        const localN = ring.rz * signedPow(cosT, exp) * mod + archShift;
        const axialShift =
          (ring.tiltZ ?? 0) * cosT * ring.rz + (ring.tiltX ?? 0) * sinT * ring.rx;

        let pos = add3(
          ring.center,
          add3(add3(scale3(f.B, localB), scale3(f.N, localN)), scale3(f.T, axialShift)),
        );

        // Optional auxiliary capsule SDF conforming (ADR-02 / ADR-05)
        if (!ring.skipConform && conformCapsules && conformCapsules.length > 0) {
          for (const cap of conformCapsules) {
            const sdf = capsuleSdf(pos, cap);
            if (sdf.dist < conformOffset) {
              pos = add3(pos, scale3(sdf.normal, conformOffset - sdf.dist));
            }
          }
        }

        row.push(pos);
      }
      gridPos.push(row);
    }

    // 3. Optional Taubin smoothing pass on interior garment rings to prevent shrinkage
    if (taubinIterations > 0 && rings.length > 2) {
      const lambda = 0.35;
      const mu = -0.37;
      for (let iter = 0; iter < taubinIterations; iter++) {
        for (const factor of [lambda, mu]) {
          const nextGrid = gridPos.map((row) => row.map((p) => [...p] as Vec3));
          for (let r = 1; r < rings.length - 1; r++) {
            for (let c = 0; c < radialSegments; c++) {
              const left = gridPos[r][(c - 1 + radialSegments) % radialSegments];
              const right = gridPos[r][(c + 1) % radialSegments];
              const up = gridPos[r + 1][c];
              const down = gridPos[r - 1][c];
              const avg: Vec3 = [
                (left[0] + right[0] + up[0] + down[0]) * 0.25,
                (left[1] + right[1] + up[1] + down[1]) * 0.25,
                (left[2] + right[2] + up[2] + down[2]) * 0.25,
              ];
              const cur = gridPos[r][c];
              let moved: Vec3 = [
                cur[0] + (avg[0] - cur[0]) * factor,
                cur[1] + (avg[1] - cur[1]) * factor,
                cur[2] + (avg[2] - cur[2]) * factor,
              ];
              if (conformCapsules && conformCapsules.length > 0) {
                for (const cap of conformCapsules) {
                  const sdf = capsuleSdf(moved, cap);
                  if (sdf.dist < conformOffset) {
                    moved = add3(moved, scale3(sdf.normal, conformOffset - sdf.dist));
                  }
                }
              }
              nextGrid[r][c] = moved;
            }
            nextGrid[r][radialSegments] = [...nextGrid[r][0]] as Vec3;
          }
          for (let r = 1; r < rings.length - 1; r++) {
            gridPos[r] = nextGrid[r];
          }
        }
      }
    }

    // 4. Emit vertices with smooth outward normals
    const ringIndices: number[][] = [];
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const v = uvRect.v0 + (uvRect.v1 - uvRect.v0) * ring.vCoord;
      const idxRow: number[] = [];

      const twist = ring.twist ?? 0;
      for (let c = 0; c < cols; c++) {
        const uFrac = columnWarp ? columnWarp(c / radialSegments) : c / radialSegments;
        const u = uvRect.u0 + (uvRect.u1 - uvRect.u0) * uFrac;
        const theta = uFrac * Math.PI * 2 + twist;
        const pos = gridPos[r][c];
        const radial = normalize3(sub3(pos, ring.center), frames[r].N);
        const influences = ring.vertexInfluences ? ring.vertexInfluences(theta) : ring.influences;
        const idx = this.addVertex(
          pos,
          radial,
          u,
          v,
          influences,
          fallbackBoneIndex,
          ring.colorAt ? ring.colorAt(theta) : (ring.color ?? [1, 1, 1]),
        );
        idxRow.push(idx);
      }
      ringIndices.push(idxRow);
    }

    // 5. Connect adjacent rings with outward winding
    for (let r = 0; r < rings.length - 1; r++) {
      for (let c = 0; c < radialSegments; c++) {
        const a = ringIndices[r][c];
        const b = ringIndices[r][c + 1];
        const d = ringIndices[r + 1][c];
        const e = ringIndices[r + 1][c + 1];
        if (!flipWinding) {
          this.addTriangle(a, b, e);
          this.addTriangle(a, e, d);
        } else {
          this.addTriangle(a, e, b);
          this.addTriangle(a, d, e);
        }
      }
    }

    // 6. Optional end caps
    if (capStart) {
      const firstRing = rings[0];
      const capN = scale3(frames[0].T, -1);
      const centerIdx = this.addVertex(
        firstRing.center,
        capN,
        (uvRect.u0 + uvRect.u1) * 0.5,
        uvRect.v0,
        firstRing.influences,
        fallbackBoneIndex,
        firstRing.color ?? [1, 1, 1],
      );
      for (let c = 0; c < radialSegments; c++) {
        if (!flipWinding) {
          this.addTriangle(centerIdx, ringIndices[0][c + 1], ringIndices[0][c]);
        } else {
          this.addTriangle(centerIdx, ringIndices[0][c], ringIndices[0][c + 1]);
        }
      }
    }

    if (capEnd) {
      const lastIdx = rings.length - 1;
      const lastRing = rings[lastIdx];
      const capN = frames[lastIdx].T;
      const centerIdx = this.addVertex(
        lastRing.center,
        capN,
        (uvRect.u0 + uvRect.u1) * 0.5,
        uvRect.v1,
        lastRing.influences,
        fallbackBoneIndex,
        lastRing.color ?? [1, 1, 1],
      );
      for (let c = 0; c < radialSegments; c++) {
        if (!flipWinding) {
          this.addTriangle(centerIdx, ringIndices[lastIdx][c], ringIndices[lastIdx][c + 1]);
        } else {
          this.addTriangle(centerIdx, ringIndices[lastIdx][c + 1], ringIndices[lastIdx][c]);
        }
      }
    }
  }

  /**
   * Adds a parametric rounded box/prism (used for accessories like backpacks, visors, shoulder plates).
   */
  public addBox(
    center: Vec3,
    halfSize: Vec3,
    uvRect: UvRect,
    influences: SkinInfluence[],
    fallbackBoneIndex = 0,
    color: [number, number, number] = [1, 1, 1],
  ): void {
    const [cx, cy, cz] = center;
    const [hx, hy, hz] = halfSize;
    const { u0, v0, u1, v1 } = uvRect;

    const faces: Array<{ n: Vec3; verts: [Vec3, Vec3, Vec3, Vec3] }> = [
      // +Z front
      {
        n: [0, 0, 1],
        verts: [
          [cx - hx, cy - hy, cz + hz],
          [cx + hx, cy - hy, cz + hz],
          [cx + hx, cy + hy, cz + hz],
          [cx - hx, cy + hy, cz + hz],
        ],
      },
      // -Z back
      {
        n: [0, 0, -1],
        verts: [
          [cx + hx, cy - hy, cz - hz],
          [cx - hx, cy - hy, cz - hz],
          [cx - hx, cy + hy, cz - hz],
          [cx + hx, cy + hy, cz - hz],
        ],
      },
      // +X left
      {
        n: [1, 0, 0],
        verts: [
          [cx + hx, cy - hy, cz + hz],
          [cx + hx, cy - hy, cz - hz],
          [cx + hx, cy + hy, cz - hz],
          [cx + hx, cy + hy, cz + hz],
        ],
      },
      // -X right
      {
        n: [-1, 0, 0],
        verts: [
          [cx - hx, cy - hy, cz - hz],
          [cx - hx, cy - hy, cz + hz],
          [cx - hx, cy + hy, cz + hz],
          [cx - hx, cy + hy, cz - hz],
        ],
      },
      // +Y top
      {
        n: [0, 1, 0],
        verts: [
          [cx - hx, cy + hy, cz + hz],
          [cx + hx, cy + hy, cz + hz],
          [cx + hx, cy + hy, cz - hz],
          [cx - hx, cy + hy, cz - hz],
        ],
      },
      // -Y bottom
      {
        n: [0, -1, 0],
        verts: [
          [cx - hx, cy - hy, cz - hz],
          [cx + hx, cy - hy, cz - hz],
          [cx + hx, cy - hy, cz + hz],
          [cx - hx, cy - hy, cz + hz],
        ],
      },
    ];

    for (const face of faces) {
      const i0 = this.addVertex(face.verts[0], face.n, u0, v0, influences, fallbackBoneIndex, color);
      const i1 = this.addVertex(face.verts[1], face.n, u1, v0, influences, fallbackBoneIndex, color);
      const i2 = this.addVertex(face.verts[2], face.n, u1, v1, influences, fallbackBoneIndex, color);
      const i3 = this.addVertex(face.verts[3], face.n, u0, v1, influences, fallbackBoneIndex, color);
      this.addTriangle(i0, i1, i2);
      this.addTriangle(i0, i2, i3);
    }
  }

  /**
   * Recomputes area-weighted smooth vertex normals per welded position within each part,
   * fixing any loft cap/slope normal seams cleanly.
   */
  public build(): ProceduralMeshData {
    if (this.activePart) this.endPart();

    const positions = new Float32Array(this.positions);
    const normals = new Float32Array(this.normals);
    const uvs = new Float32Array(this.uvs);
    const colors = new Float32Array(this.colors);
    const indices = new Uint32Array(this.indices);
    const skinIndices = new Uint16Array(this.skinIndices);
    const skinWeights = new Float32Array(this.skinWeights);

    // Recompute smooth face-weighted normals per vertex while keeping outward winding valid
    const acc = new Float32Array(normals.length);
    for (let i = 0; i < indices.length; i += 3) {
      const ia = indices[i] * 3;
      const ib = indices[i + 1] * 3;
      const ic = indices[i + 2] * 3;

      const ax = positions[ia], ay = positions[ia + 1], az = positions[ia + 2];
      const bx = positions[ib], by = positions[ib + 1], bz = positions[ib + 2];
      const cx = positions[ic], cy = positions[ic + 1], cz = positions[ic + 2];

      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;

      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;

      acc[ia] += nx; acc[ia + 1] += ny; acc[ia + 2] += nz;
      acc[ib] += nx; acc[ib + 1] += ny; acc[ib + 2] += nz;
      acc[ic] += nx; acc[ic + 1] += ny; acc[ic + 2] += nz;
    }

    for (let i = 0; i < acc.length; i += 3) {
      const l = Math.hypot(acc[i], acc[i + 1], acc[i + 2]);
      if (l > 1e-7) {
        normals[i] = acc[i] / l;
        normals[i + 1] = acc[i + 1] / l;
        normals[i + 2] = acc[i + 2] / l;
      }
    }

    const boundsMin: Vec3 = [Infinity, Infinity, Infinity];
    const boundsMax: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i], y = positions[i + 1], z = positions[i + 2];
      if (x < boundsMin[0]) boundsMin[0] = x;
      if (y < boundsMin[1]) boundsMin[1] = y;
      if (z < boundsMin[2]) boundsMin[2] = z;
      if (x > boundsMax[0]) boundsMax[0] = x;
      if (y > boundsMax[1]) boundsMax[1] = y;
      if (z > boundsMax[2]) boundsMax[2] = z;
    }

    if (!Number.isFinite(boundsMin[0])) {
      boundsMin[0] = boundsMin[1] = boundsMin[2] = 0;
      boundsMax[0] = boundsMax[1] = boundsMax[2] = 1;
    }

    return {
      positions,
      normals,
      uvs,
      colors,
      indices,
      skinIndices,
      skinWeights,
      parts: this.parts,
      vertexCount: positions.length / 3,
      triangleCount: indices.length / 3,
      boundsMin,
      boundsMax,
    };
  }
}
