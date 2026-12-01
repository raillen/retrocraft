import type { BlinkRate } from '../domain/types';

/**
 * Duration of a single organic eye blink in seconds:
 * fast closing (~65ms), brief closed hold (~35ms), smooth opening (~115ms).
 */
export const SINGLE_BLINK_DURATION_SEC = 0.215;

/**
 * Pure deterministic hash [0, 1) from an integer cycle index and seed offset.
 * Zero Math.random() — adheres strictly to RetroCraft determinism rules.
 */
function cycleHash01(cycleIndex: number, seedOffset: number): number {
  let x = (cycleIndex * 374761393 + seedOffset * 668265263) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x = x ^ (x >>> 16);
  return ((x >>> 0) % 10000) / 10000;
}

/**
 * Evaluates a single blink envelope over elapsed time t in [0, SINGLE_BLINK_DURATION_SEC].
 * Returns eyelid closure weight in [0, 1] (0 = open, 1 = fully closed).
 */
export function evaluateSingleBlinkCurve(t: number): number {
  if (t <= 0 || t >= SINGLE_BLINK_DURATION_SEC) return 0;
  const closeDur = 0.065;
  const holdDur = 0.035;
  const openDur = SINGLE_BLINK_DURATION_SEC - closeDur - holdDur;

  if (t < closeDur) {
    // Fast ease-in-out close
    const u = t / closeDur;
    return u * u * (3 - 2 * u);
  }
  if (t < closeDur + holdDur) {
    return 1.0;
  }
  // Slightly gentler organic opening
  const u = (t - closeDur - holdDur) / openDur;
  const inv = 1 - u;
  return inv * inv * (3 - 2 * inv);
}

/**
 * Evaluates continuous deterministic eyelid blink closure in [0, 1] for any playback timestamp.
 * Produces natural non-robotic blink spacing with occasional realistic double-blinks,
 * plus instant support for an on-demand forced blink preview (`forcedBlinkElapsed`).
 */
export function evaluateBlinkWeight(
  timeSec: number,
  rate: BlinkRate,
  seedOffset = 0,
  forcedBlinkElapsed: number | null = null,
): number {
  let forcedWeight = 0;
  if (forcedBlinkElapsed !== null && forcedBlinkElapsed >= 0 && forcedBlinkElapsed < SINGLE_BLINK_DURATION_SEC) {
    forcedWeight = evaluateSingleBlinkCurve(forcedBlinkElapsed);
  }

  if (timeSec < 0) return forcedWeight;

  // Base cycle window (seconds) per blink rate
  const slotSec = rate === 'calm' ? 4.8 : rate === 'alert' ? 2.5 : 3.5;
  const cycleIndex = Math.floor(timeSec / slotSec);
  const localT = timeSec - cycleIndex * slotSec;

  // Place blink start deterministically inside the middle 60% of each cycle slot
  const h1 = cycleHash01(cycleIndex, seedOffset + 17);
  const h2 = cycleHash01(cycleIndex, seedOffset + 97);
  const blinkStart = slotSec * (0.22 + h1 * 0.52);

  let weight = evaluateSingleBlinkCurve(localT - blinkStart);

  // ~22% of cycles include a crisp natural double-blink ~0.27s after the first blink
  if (h2 > 0.78) {
    const secondStart = blinkStart + SINGLE_BLINK_DURATION_SEC + 0.085;
    if (secondStart + SINGLE_BLINK_DURATION_SEC < slotSec) {
      weight = Math.max(weight, evaluateSingleBlinkCurve(localT - secondStart));
    }
  }

  return Math.max(weight, forcedWeight);
}
