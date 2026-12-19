import type { CSSProperties } from "react";
import { alpha } from "../../../shared/themes/color";
import { themeLayers, type ThemePalette } from "../../../shared/themes";

export function swatchStyle(theme: ThemePalette): CSSProperties {
  const layers = themeLayers(theme);
  return {
    "--swatch-background": layers.background,
    "--swatch-sidebar": layers.sunken,
    "--swatch-surface": layers.surface,
    "--swatch-border": alpha(theme.text, 0.1),
    "--swatch-text": theme.text,
    "--swatch-text-secondary": theme.textSecondary,
    "--swatch-text-tertiary": theme.textTertiary,
    "--swatch-accent": theme.accent,
  } as CSSProperties;
}

export function swatchHues(theme: ThemePalette): readonly string[] {
  return [theme.red, theme.yellow, theme.green, theme.cyan, theme.blue, theme.purple];
}
