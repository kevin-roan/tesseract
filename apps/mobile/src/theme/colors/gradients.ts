import { Palette } from './palette';
import { Colors, type ColorSchemeName } from './semantic';

export type Gradient = {
  colors: readonly [string, string, ...string[]];
  locations: readonly [number, number, ...number[]];
  start: { x: number; y: number };
  end: { x: number; y: number };
};

export type GradientName = 'brand' | 'scrim' | 'wash';

const Vertical = { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } } as const;
const Horizontal = { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } } as const;

const gradients = (background: string, rgb: string): Record<GradientName, Gradient> => ({
  brand: { colors: [Palette.linear[500], Palette.linear[500]], locations: [0, 1], ...Horizontal },
  scrim: { colors: [`rgba(${rgb}, 0)`, `rgba(${rgb}, 0.85)`, background], locations: [0, 0.6, 1], ...Vertical },
  wash: { colors: [background, background], locations: [0, 1], ...Vertical },
});

export const Gradients = {
  graphite: gradients(Colors.graphite.background, '9, 9, 10'),
  graphiteLight: gradients(Colors.graphiteLight.background, '245, 245, 246'),
} as const;

export function gradientsFor(scheme: ColorSchemeName): Record<GradientName, Gradient> {
  return Gradients[scheme];
}
