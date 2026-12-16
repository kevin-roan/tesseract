import { Palette } from './palette';
import { Colors, type ColorSchemeName } from './semantic';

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

const { graphite: g } = Palette;

const named: Record<ColorSchemeName, ChartPalette['named']> = {
  graphite: { indigo: '#8A7BEB', teal: '#1FA595', coral: '#E36D45', blue: '#3F8FE0', rose: '#D65C8F', amber: '#B98200' },
  graphiteLight: { indigo: '#5E6AD2', teal: '#16968A', coral: '#DA6038', blue: '#3C87F7', rose: '#D5508A', amber: '#B98200' },
};

const shared = (scheme: ColorSchemeName) => {
  const hues = named[scheme];
  const colors = Colors[scheme];
  return {
    named: hues,
    categorical: [hues.indigo, hues.teal, hues.coral, hues.blue, hues.rose, hues.amber] as const,
    status: {
      success: colors.successSolid,
      warning: colors.warningSolid,
      danger: colors.dangerSolid,
      info: colors.infoSolid,
    },
    label: colors.textSecondary,
    bar: Palette.linear[500],
  };
};

export const ChartColors: Record<ColorSchemeName, ChartPalette> = {
  graphite: {
    ...shared('graphite'),
    sequential: [g[800], g[700], g[500], g[300], g[100]],
    diverging: { negative: '#FF6369', neutral: g[700], positive: '#3DD68C' },
    grid: 'rgba(255, 255, 255, 0.06)',
    axis: g[700],
    barEmpty: 'rgba(255, 255, 255, 0.06)',
    barEmptyStroke: 'rgba(255, 255, 255, 0.16)',
  },
  graphiteLight: {
    ...shared('graphiteLight'),
    sequential: [g[100], g[200], g[400], g[500], g[700]],
    diverging: { negative: Palette.linear.red, neutral: g[200], positive: Palette.linear.green },
    grid: 'rgba(0, 0, 0, 0.06)',
    axis: g[200],
    barEmpty: 'rgba(0, 0, 0, 0.04)',
    barEmptyStroke: 'rgba(0, 0, 0, 0.14)',
  },
};

export type ChartSeriesName = keyof ChartPalette['named'];

export function chartFor(scheme: ColorSchemeName): ChartPalette {
  return ChartColors[scheme];
}
