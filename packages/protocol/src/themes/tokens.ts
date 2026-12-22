import { alpha, mix, readableOn, rgbTriplet } from "./color";
import type { ThemePalette } from "./types";

const BLACK = "#000000";
const WHITE = "#FFFFFF";

export interface ThemeLayers {
  background: string;
  element: string;
  selected: string;
  surface: string;
  elevated: string;
  nested: string;
  sunken: string;
  terminal: string;
}

export function themeLayers(theme: ThemePalette): ThemeLayers {
  const dark = theme.mode === "dark";
  const toward = (amount: number) => mix(theme.background, theme.text, amount);
  const surface = theme.surface ?? (dark ? toward(0.05) : mix(theme.background, WHITE, 0.7));
  return {
    background: theme.background,
    element: toward(dark ? 0.045 : 0.05),
    selected: toward(0.09),
    surface,
    elevated: theme.elevated ?? (dark ? toward(0.08) : surface),
    nested: dark ? toward(0.025) : toward(0.035),
    sunken: theme.sunken,
    terminal: theme.terminal ?? theme.sunken,
  };
}

export function inkOn(theme: ThemePalette, color: string): string {
  return readableOn(color, mix(theme.sunken, BLACK, theme.mode === "dark" ? 0.35 : 0.85), WHITE);
}

export function themeTokens(theme: ThemePalette): Record<string, string> {
  const dark = theme.mode === "dark";
  const layers = themeLayers(theme);
  const ink = (light: number, darkAmount: number) => alpha(theme.text, dark ? darkAmount : light);
  const tint = (color: string) => alpha(color, dark ? 0.16 : 0.13);
  const accentMuted = mix(layers.background, theme.accent, dark ? 0.18 : 0.13);
  const accentInk = inkOn(theme, theme.accent);
  const tokens: Record<string, string> = {
    background: layers.background,
    "background-pattern": alpha(layers.background, 0),
    "background-element": layers.element,
    "background-selected": layers.selected,
    surface: layers.surface,
    "surface-elevated": layers.elevated,
    "surface-nested": layers.nested,
    "surface-sunken": layers.sunken,
    "surface-hover": layers.element,
    overlay: alpha(BLACK, dark ? 0.55 : 0.28),
    "overlay-blur": "8px",
    shimmer: ink(0.05, 0.06),
    text: theme.text,
    "text-secondary": theme.textSecondary,
    "text-tertiary": theme.textTertiary,
    "text-inverse": dark ? layers.sunken : layers.surface,
    "text-on-accent": accentInk,
    border: ink(0.12, 0.1),
    "border-strong": ink(0.2, 0.16),
    divider: ink(0.08, 0.07),
    "sheet-outline": ink(0.07, 0.2),
    "dialog-outline": ink(0.1, 0.14),
    accent: theme.accent,
    "accent-ink": accentInk,
    "accent-pressed": dark ? mix(theme.accent, layers.background, 0.2) : mix(theme.accent, BLACK, 0.12),
    "accent-muted": accentMuted,
    "accent-strong": dark ? mix(theme.accent, WHITE, 0.3) : mix(theme.accent, BLACK, 0.15),
    "primary-hover": mix(theme.accent, WHITE, dark ? 0.15 : 0.12),
    "focus-ring": theme.accent,
    highlight: theme.purple,
    brand: theme.accent,
    "brand-muted": accentMuted,
    selection: theme.accent,
    "text-selection": alpha(theme.accent, 0.3),
    badge: layers.selected,
    "badge-text": theme.textSecondary,
    success: theme.green,
    "success-muted": tint(theme.green),
    "success-solid": theme.green,
    warning: theme.yellow,
    "warning-muted": tint(theme.yellow),
    "warning-solid": theme.yellow,
    done: theme.purple,
    danger: theme.red,
    "danger-muted": tint(theme.red),
    "danger-solid": theme.red,
    info: theme.blue,
    "info-muted": tint(theme.blue),
    "info-solid": theme.blue,
    notification: theme.red,
    "text-on-notification": inkOn(theme, theme.red),
    "bubble-user": accentMuted,
    "bubble-user-text": theme.text,
    "bubble-assistant": "transparent",
    "bubble-assistant-text": theme.text,
    "code-background": dark ? layers.sunken : layers.nested,
    "streaming-cursor": theme.accent,
    "voice-active": theme.accent,
    "aura-warm": theme.textTertiary,
    "aura-cool": layers.element,
    "chart-0": theme.accent,
    "chart-1": theme.green,
    "chart-2": theme.orange,
    "chart-3": theme.purple,
    "chart-4": theme.red,
    "chart-5": theme.textSecondary,
    "chart-grid": ink(0.07, 0.06),
    "chart-axis": ink(0.1, 0.09),
    "chart-label": theme.textSecondary,
    "chart-bar": theme.accent,
    "chart-bar-empty": ink(0.04, 0.06),
    "chart-bar-empty-stroke": ink(0.14, 0.16),
    "ink-12": ink(0.12, 0.12),
    "ink-20": ink(0.2, 0.2),
    "ink-22": ink(0.22, 0.22),
    "gradient-scrim": `linear-gradient(to bottom, ${alpha(layers.background, 0)} 0%, ${alpha(layers.background, 0.85)} 60%, ${layers.background} 100%)`,
    "tint-rest": "0.06",
    "tint-hover": "0.10",
    "tint-selected": "0.16",
    "surface-tone-fill": "transparent",
    "surface-tone-border": ink(0.12, 0.1),
    "diff-add-bg": alpha(theme.green, 0.15),
    "diff-add-gutter": alpha(theme.green, 0.3),
    "diff-add-word": alpha(theme.green, 0.4),
    "diff-add-fg": theme.green,
    "diff-del-bg": alpha(theme.red, 0.13),
    "diff-del-gutter": alpha(theme.red, 0.3),
    "diff-del-word": alpha(theme.red, 0.4),
    "diff-del-fg": theme.red,
    "diff-hunk-bg": alpha(theme.accent, 0.12),
    "diff-hunk-gutter": alpha(theme.accent, 0.25),
    "diff-hunk-fg": theme.textSecondary,
    "diff-empty-bg": alpha(theme.textTertiary, 0.1),
  };
  projectTints(theme).forEach((color, index) => {
    tokens[`tint-${index}`] = rgbTriplet(color);
  });
  return tokens;
}

export function projectTints(theme: ThemePalette): readonly string[] {
  return [
    theme.blue,
    theme.green,
    theme.purple,
    theme.orange,
    theme.red,
    theme.cyan,
    theme.yellow,
    mix(theme.blue, theme.purple, 0.5),
    mix(theme.green, theme.cyan, 0.5),
  ];
}

export const PROJECT_TINT_COUNT = 9;

export function themeStylesheet(theme: ThemePalette): string {
  const body = Object.entries(themeTokens(theme))
    .map(([name, value]) => `  --to-${name}: ${value};`)
    .join("\n");
  return `:root {\n${body}\n  color-scheme: ${theme.mode};\n}\n`;
}
