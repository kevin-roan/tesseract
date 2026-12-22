import { PROJECT_TINT_COUNT, projectTints, themeById } from '@tesseract/protocol/themes';

import type { ColorSchemeName, SystemScheme } from './semantic';

export type TintState = 'rest' | 'pressed' | 'selected';

const TintAlpha: Record<SystemScheme, Record<TintState, number>> = {
  dark: { rest: 0.05, pressed: 0.09, selected: 0.14 },
  light: { rest: 0.06, pressed: 0.1, selected: 0.16 },
};

/** Row wash for a project tint; undefined without a project. */
export function tintWash(tint: number | null | undefined, scheme: ColorSchemeName, state: TintState = 'rest'): string | undefined {
  if (tint === null || tint === undefined) return undefined;
  const theme = themeById(scheme);
  const alpha = Math.round(TintAlpha[theme.mode][state] * 255);
  return `${projectTints(theme)[tint % PROJECT_TINT_COUNT]}${alpha.toString(16).padStart(2, '0')}`;
}

function crc32(text: string): number {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export const hashedTint = (projectId: string): number => crc32(projectId) % PROJECT_TINT_COUNT;

/** Tint index per project: the hashed hue, or the next free one when an earlier id (sorted) already took it. */
export function assignProjectTints(projectIds: readonly string[]): ReadonlyMap<string, number> {
  const taken = new Set<number>();
  const tints = new Map<string, number>();
  for (const id of [...projectIds].sort()) {
    const base = hashedTint(id);
    const steps = Array.from({ length: PROJECT_TINT_COUNT }, (_, step) => (base + step) % PROJECT_TINT_COUNT);
    const tint = steps.find((candidate) => !taken.has(candidate)) ?? base;
    taken.add(tint);
    tints.set(id, tint);
  }
  return tints;
}
