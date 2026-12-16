import { Palette } from './palette';
import type { ColorSchemeName, SystemScheme, ThemeColor } from './semantic';

/** Card fills. Every tone is the flat inset panel; a tone only changes the highlight ink inside it. */
export type SurfaceTone =
  | 'neutral'
  | 'brand'
  | 'violet'
  | 'indigo'
  | 'yellow'
  | 'lavender'
  | 'mint'
  | 'rose'
  | 'sky'
  | 'sand'
  | 'ink';

export type SurfaceFill = { inner: string; outer: string; cx: number; cy: number; r: number };

export type SurfaceGlass = { fill: string; border: string; sheen: string; scheme: SystemScheme };

export type SurfaceStyle = {
  fill: SurfaceFill;
  border: string;
  ink: Partial<Record<ThemeColor, string>>;
  glass: SurfaceGlass;
};

type SurfaceBase = { fill: string; border: string; scheme: SystemScheme; wash: Partial<Record<ThemeColor, string>> };

type ToneHighlights = Record<SurfaceTone, string>;

const bases: Record<ColorSchemeName, SurfaceBase> = {
  graphite: {
    fill: Palette.graphite[900],
    border: 'rgba(255, 255, 255, 0.08)',
    scheme: 'dark',
    wash: {
      surfaceElevated: 'rgba(255, 255, 255, 0.06)',
      backgroundElement: 'rgba(255, 255, 255, 0.06)',
      backgroundSelected: 'rgba(255, 255, 255, 0.12)',
    },
  },
  graphiteLight: {
    fill: Palette.white,
    border: 'rgba(0, 0, 0, 0.09)',
    scheme: 'light',
    wash: {
      surfaceElevated: 'rgba(0, 0, 0, 0.03)',
      backgroundElement: 'rgba(0, 0, 0, 0.04)',
      backgroundSelected: 'rgba(0, 0, 0, 0.08)',
    },
  },
};

const highlightsFrom = (neutral: string, purple: string, indigo: string, yellow: string, green: string, red: string): ToneHighlights => ({
  neutral,
  brand: indigo,
  violet: purple,
  indigo,
  yellow,
  lavender: purple,
  mint: green,
  rose: red,
  sky: indigo,
  sand: neutral,
  ink: neutral,
});

const highlights: Record<ColorSchemeName, ToneHighlights> = {
  graphite: highlightsFrom(
    Palette.graphite[100],
    Palette.linear.purple,
    Palette.linear.ink,
    Palette.linear.yellow,
    Palette.linear.green,
    Palette.linear.red,
  ),
  graphiteLight: highlightsFrom(
    Palette.linearLight.text,
    Palette.linearLight.purple,
    Palette.linear[600],
    Palette.linearLight.yellow,
    Palette.linearLight.green,
    Palette.linearLight.red,
  ),
};

function build(scheme: ColorSchemeName): Record<SurfaceTone, SurfaceStyle> {
  const { fill, border, scheme: mode, wash } = bases[scheme];
  const entries = Object.entries(highlights[scheme]).map(([tone, highlight]) => [
    tone,
    {
      fill: { inner: fill, outer: fill, cx: 0.5, cy: 0, r: 1 },
      border,
      ink: { ...wash, highlight },
      glass: { fill, border, sheen: 'rgba(255, 255, 255, 0)', scheme: mode },
    },
  ]);
  return Object.fromEntries(entries) as Record<SurfaceTone, SurfaceStyle>;
}

export const Surfaces = { graphite: build('graphite'), graphiteLight: build('graphiteLight') } as const;

export function surfacesFor(scheme: ColorSchemeName): Record<SurfaceTone, SurfaceStyle> {
  return Surfaces[scheme];
}
