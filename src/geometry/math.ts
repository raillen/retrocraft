import type { CapsuleCollider, Quat, Vec3 } from '../domain/types';

export function vec3(x: number, y: number, z: number): Vec3 {
  return [x, y, z];
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale3(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function len3(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function normalize3(a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]);
  if (l < 1e-8) return [fallback[0], fallback[1], fallback[2]];
  return [a[0] / l, a[1] / l, a[2] / l];
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Signed power for superellipse cross-sections (ADR-02 / docs/04-geometry.md):
 * e < 1 -> squircle / boxy armor; e = 1 -> ellipse; e > 1 -> diamond / pinched.
 */
export function signedPow(v: number, exp: number): number {
  const s = v < 0 ? -1 : 1;
  return s * Math.pow(Math.abs(v), exp);
}

/**
 * Compute an orthonormal frame (tangent, normal, binormal) for a curve direction.
 */
export function makeOrthonormalFrame(tangentIn: Vec3, hintUp: Vec3 = [0, 0, 1]): {
  tangent: Vec3;
  normal: Vec3;
  binormal: Vec3;
} {
  const tangent = normalize3(tangentIn, [0, 1, 0]);
  let ref = hintUp;
  if (Math.abs(dot3(tangent, ref)) > 0.92) {
    ref = Math.abs(tangent[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  }
  const binormal = normalize3(cross3(tangent, ref), [1, 0, 0]);
  const normal = normalize3(cross3(binormal, tangent), [0, 0, 1]);
  return { tangent, normal, binormal };
}

/**
 * Rotate vector v by axis-angle (Rodrigues formula).
 */
export function rotateAroundAxis(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const k = normalize3(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const kv = dot3(k, v);
  const kxv = cross3(k, v);
  return [
    v[0] * c + kxv[0] * s + k[0] * kv * (1 - c),
    v[1] * c + kxv[1] * s + k[1] * kv * (1 - c),
    v[2] * c + kxv[2] * s + k[2] * kv * (1 - c),
  ];
}

/**
 * Quaternion from Euler XYZ (intrinsic/extrinsic matching Three.js Euler order 'XYZ').
 */
export function quatFromEulerXYZ(rx: number, ry: number, rz: number): Quat {
  const c1 = Math.cos(rx * 0.5);
  const c2 = Math.cos(ry * 0.5);
  const c3 = Math.cos(rz * 0.5);
  const s1 = Math.sin(rx * 0.5);
  const s2 = Math.sin(ry * 0.5);
  const s3 = Math.sin(rz * 0.5);

  const x = s1 * c2 * c3 + c1 * s2 * s3;
  const y = c1 * s2 * c3 - s1 * c2 * s3;
  const z = c1 * c2 * s3 + s1 * s2 * c3;
  const w = c1 * c2 * c3 - s1 * s2 * s3;

  const l = Math.hypot(x, y, z, w) || 1;
  return [x / l, y / l, z / l, w / l];
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/**
 * Signed distance from point p to capsule segment (a, b, r), plus outward push vector.
 * Used as auxiliary SDF for garment fitting and collision clearance (ADR-02 / ADR-05).
 */
export function capsuleSdf(p: Vec3, cap: CapsuleCollider): { dist: number; normal: Vec3; closest: Vec3 } {
  const ab = sub3(cap.b, cap.a);
  const ap = sub3(p, cap.a);
  const abLenSq = dot3(ab, ab);
  const t = abLenSq > 1e-8 ? clamp(dot3(ap, ab) / abLenSq, 0, 1) : 0;
  const closest = add3(cap.a, scale3(ab, t));
  const diff = sub3(p, closest);
  const d = len3(diff);
  const normal = d > 1e-6 ? scale3(diff, 1 / d) : ([0, 0, 1] as Vec3);
  return {
    dist: d - cap.radius,
    normal,
    closest,
  };
}

/**
 * Hex color (#rrggbb) to normalized linear-ish RGB [0..1] for vertex attributes / painting.
 */
export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0.7, 0.7, 0.7];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

export function hexToRgb255(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex);
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

export function shadeRgb255(rgb: [number, number, number], factor: number): [number, number, number] {
  return [
    clamp(Math.round(rgb[0] * factor), 0, 255),
    clamp(Math.round(rgb[1] * factor), 0, 255),
    clamp(Math.round(rgb[2] * factor), 0, 255),
  ];
}

export function mixRgb255(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    clamp(Math.round(lerp(a[0], b[0], t)), 0, 255),
    clamp(Math.round(lerp(a[1], b[1], t)), 0, 255),
    clamp(Math.round(lerp(a[2], b[2], t)), 0, 255),
  ];
}
