import { alpha, themeById } from '@tesseract/protocol/themes';

import { perScheme } from './per-scheme';
import { colorsFor, type SystemScheme, type ThemeColor } from './semantic';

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

type ToneHighlights = Record<SurfaceTone, string>;

function highlightsFor(neutral: string, indigo: string, purple: string, yellow: string, green: string, red: string): ToneHighlights {
  return {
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
  };
}

export const surfacesFor = perScheme((scheme): Record<SurfaceTone, SurfaceStyle> => {
  const theme = themeById(scheme);
  const { surface: fill, border, accentStrong } = colorsFor(scheme);
  const dark = theme.mode === 'dark';
  const wash = {
    surfaceElevated: alpha(theme.text, dark ? 0.06 : 0.03),
    backgroundElement: alpha(theme.text, dark ? 0.06 : 0.04),
    backgroundSelected: alpha(theme.text, dark ? 0.12 : 0.08),
  };
  const highlights = highlightsFor(theme.text, accentStrong, theme.purple, theme.yellow, theme.green, theme.red);
  const entries = Object.entries(highlights).map(([tone, highlight]) => [
    tone,
    {
      fill: { inner: fill, outer: fill, cx: 0.5, cy: 0, r: 1 },
      border,
      ink: { ...wash, highlight },
      glass: { fill, border, sheen: 'rgba(255, 255, 255, 0)', scheme: theme.mode },
    },
  ]);
  return Object.fromEntries(entries) as Record<SurfaceTone, SurfaceStyle>;
});
