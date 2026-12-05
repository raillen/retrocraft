/**
 * Deterministic seeded PRNG streams following ADR-01 / docs/10-architecture.md.
 * Zero Math.random() calls in the procedural core.
 */

export const GENERATOR_VERSION = '0.1.0';

export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface DeterministicRng {
  readonly seedInt: number;
  next(): number;
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  signed(): number;
}

export function createSeededStream(
  seed: string | number,
  moduleId: string,
  stableNodeId: string,
  purpose: string,
  generatorVersion: string = GENERATOR_VERSION,
): DeterministicRng {
  const key = `${generatorVersion}|${String(seed)}|${moduleId}|${stableNodeId}|${purpose}`;
  let state = fnv1a32(key) || 0x9e3779b9;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    seedInt: state >>> 0,
    next,
    range(min: number, max: number): number {
      return min + (max - min) * next();
    },
    int(min: number, maxInclusive: number): number {
      return Math.floor(min + (maxInclusive - min + 1) * next());
    },
    chance(probability: number): boolean {
      return next() < probability;
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error(`Cannot pick from empty list (${key})`);
      }
      return items[Math.floor(next() * items.length)];
    },
    signed(): number {
      return next() * 2 - 1;
    },
  };
}

/**
 * 128-bit sfc32 deterministic PRNG (passes PractRand & BigCrush per Dossier §15).
 * Recommended for high-draw streams such as dense procedural texture/noise synthesis.
 */
export function createSfc32Stream(
  seed: string | number,
  moduleId: string,
  stableNodeId: string,
  purpose: string,
  generatorVersion: string = GENERATOR_VERSION,
): DeterministicRng {
  const key = `${generatorVersion}|${String(seed)}|${moduleId}|${stableNodeId}|${purpose}`;
  let a = fnv1a32(`${key}|a`) || 0x9e3779b9;
  let b = fnv1a32(`${key}|b`) || 0x243f6a88;
  let c = fnv1a32(`${key}|c`) || 0xb7e15162;
  let d = fnv1a32(`${key}|d`) || 0xdeadbeef;
  const seedInt = a >>> 0;

  const step = (): number => {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };

  // Standard 15-round warmup to fully diffuse initial state across all 128 bits
  for (let i = 0; i < 15; i++) step();

  return {
    seedInt,
    next: step,
    range(min: number, max: number): number {
      return min + (max - min) * step();
    },
    int(min: number, maxInclusive: number): number {
      return Math.floor(min + (maxInclusive - min + 1) * step());
    },
    chance(probability: number): boolean {
      return step() < probability;
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error(`Cannot pick from empty list (${key})`);
      }
      return items[Math.floor(step() * items.length)];
    },
    signed(): number {
      return step() * 2 - 1;
    },
  };
}

export function hashFloat32Array(arr: Float32Array, precision = 10000): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < arr.length; i++) {
    const q = Math.round(arr[i] * precision) | 0;
    hash ^= q & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (q >>> 8) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (q >>> 16) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (q >>> 24) & 0xff;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function hashUint32Array(arr: Uint32Array | Uint16Array): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i] >>> 0;
    hash ^= v & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (v >>> 8) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (v >>> 16) & 0xff;
    hash = Math.imul(hash, 0x01000193);
    hash ^= (v >>> 24) & 0xff;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function formatSeedToken(raw: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let v = raw >>> 0;
  let out = 'RC-';
  for (let i = 0; i < 6; i++) {
    out += alphabet[v % alphabet.length];
    v = Math.floor(v / alphabet.length) ^ ((v * 31 + 17) >>> 0);
  }
  return out;
}
