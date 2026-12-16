import { moderateScale } from '../responsive';

export const Radius = {
  none: 0,
  xs: 4,
  sm: 6,
  md: 12,
  lg: 14,
  xl: 16,
  '2xl': 16,
  '3xl': 20,
  card: 20,
  sheet: 28,
  pill: 999,
  full: 999,
} as const;

export type RadiusToken = keyof typeof Radius;

export const BorderWidth = {
  none: 0,
  /** Sub-pixel divider — resolved against the device pixel ratio at use site. */
  hairline: 0.5,
  thin: 1,
  thick: 2,
  focus: 3,
} as const;

export function createRadius(width: number, height: number) {
  const entries = Object.entries(Radius).map(([key, value]) => [
    key,
    value >= 999 || value === 0 ? value : moderateScale(value, width, height, 0.3),
  ]);
  return Object.fromEntries(entries) as Record<RadiusToken, number>;
}
