import type { AccelerometerSample, ShakeState } from "../types";
import { SHAKE } from "./constants";

export const RESTING: ShakeState = { peaks: [], firedAt: Number.NEGATIVE_INFINITY };

/** Feeds one sample; `shaken` is true once enough hard swings follow each other, then stays quiet for the cooldown. */
export function detectShake(state: ShakeState, { x, y, z }: AccelerometerSample, now: number): { state: ShakeState; shaken: boolean } {
  const force = Math.abs(Math.sqrt(x * x + y * y + z * z) - 1);
  if (force < SHAKE.threshold || now - state.firedAt < SHAKE.cooldownMs) return { state, shaken: false };
  const recent = state.peaks.filter((peak) => now - peak <= SHAKE.windowMs);
  const last = recent.at(-1);
  if (last !== undefined && now - last < SHAKE.gapMs) return { state, shaken: false };
  const peaks = [...recent, now];
  if (peaks.length < SHAKE.swings) return { state: { ...state, peaks }, shaken: false };
  return { state: { peaks: [], firedAt: now }, shaken: true };
}
