import { alpha, mix, themeById } from '@tesseract/protocol/themes';

import { legible } from './legible';
import { perScheme } from './per-scheme';
import { colorsFor } from './semantic';

/** Data-viz colors. Keep `categorical` in this order; a seventh series folds into "Other". */
export type ChartPalette = {
  categorical: readonly [string, string, string, string, string, string];
  named: { indigo: string; teal: string; coral: string; blue: string; rose: string; amber: string };
  sequential: readonly [string, string, string, string, string];
  diverging: { negative: string; neutral: string; positive: string };
  status: { success: string; warning: string; danger: string; info: string };
  grid: string;
  axis: string;
  label: string;
  bar: string;
  barEmpty: string;
  barEmptyStroke: string;
};

/** Hues that read on the canvas; one a theme uses twice is moved toward its ink so every series stays distinct. */
function seriesHues(hues: readonly string[], ink: string, background: string): string[] {
  return hues.reduce<string[]>((used, hue) => {
    const color = legible(hue, ink, [background]);
    return [...used, used.includes(color) ? mix(color, ink, 0.4) : color];
  }, []);
}

export const chartFor = perScheme((scheme): ChartPalette => {
  const theme = themeById(scheme);
  const colors = colorsFor(scheme);
  const dark = theme.mode === 'dark';
  const ink = (light: number, darkAmount: number) => alpha(theme.text, dark ? darkAmount : light);
  const ramp = (amount: number) => mix(colors.background, theme.accent, amount);
  const [indigo, teal, coral, blue, rose, amber] = seriesHues(
    [theme.purple, theme.cyan, theme.orange, theme.blue, theme.red, theme.yellow],
    theme.text,
    colors.background,
  );
  const named = { indigo, teal, coral, blue, rose, amber };
  return {
    named,
    categorical: [indigo, teal, coral, blue, rose, amber],
    sequential: [ramp(0.15), ramp(0.35), ramp(0.55), ramp(0.75), ramp(1)],
    diverging: { negative: theme.red, neutral: colors.backgroundSelected, positive: theme.green },
    status: { success: colors.success, warning: colors.warning, danger: colors.danger, info: colors.info },
    grid: ink(0.07, 0.06),
    axis: ink(0.1, 0.09),
    label: theme.textSecondary,
    bar: theme.accent,
    barEmpty: ink(0.04, 0.06),
    barEmptyStroke: ink(0.14, 0.16),
  };
});

export type ChartSeriesName = keyof ChartPalette['named'];
