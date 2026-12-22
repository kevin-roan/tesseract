import { alpha } from '@tesseract/protocol/themes';

import { perScheme } from './per-scheme';
import { colorsFor } from './semantic';

export type Gradient = {
  colors: readonly [string, string, ...string[]];
  locations: readonly [number, number, ...number[]];
  start: { x: number; y: number };
  end: { x: number; y: number };
};

export type GradientName = 'brand' | 'scrim' | 'wash';

const Vertical = { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } } as const;
const Horizontal = { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } } as const;

export const gradientsFor = perScheme((scheme): Record<GradientName, Gradient> => {
  const { accent, background } = colorsFor(scheme);
  return {
    brand: { colors: [accent, accent], locations: [0, 1], ...Horizontal },
    scrim: { colors: [alpha(background, 0), alpha(background, 0.85), background], locations: [0, 0.6, 1], ...Vertical },
    wash: { colors: [background, background], locations: [0, 1], ...Vertical },
  };
});
