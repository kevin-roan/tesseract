import { contrast, mix } from '@tesseract/protocol/themes';

const MIN_CONTRAST = 3;
const STEP = 0.1;

/** `color` as it is, or moved toward `ink` just far enough to read on every background. */
export function legible(color: string, ink: string, backgrounds: readonly string[]): string {
  const reads = (candidate: string) => backgrounds.every((background) => contrast(candidate, background) >= MIN_CONTRAST);
  for (let amount = 0; amount < 1; amount += STEP) {
    const candidate = amount === 0 ? color : mix(color, ink, amount);
    if (reads(candidate)) return candidate;
  }
  return ink;
}
