import { mix, themeById, themeLayers, themeTokens, type ThemeId, type ThemeMode } from '@tesseract/protocol/themes';

import { legible } from './legible';
import { Palette } from './palette';
import { perScheme } from './per-scheme';

/** Themes shared with the desktop app (`@tesseract/protocol/themes`). */
export type ColorSchemeName = ThemeId;
/** The schemes the OS knows about — what native materials (blur, glass) accept. */
export type SystemScheme = ThemeMode;

/** Colors taken as they are from the desktop token of the same name. */
const SHARED_TOKENS = {
  background: 'background',
  backgroundPattern: 'background-pattern',
  backgroundElement: 'background-element',
  backgroundSelected: 'background-selected',
  surface: 'surface',
  surfaceElevated: 'surface-elevated',
  surfaceSunken: 'surface-sunken',
  overlay: 'overlay',

  text: 'text',
  textSecondary: 'text-secondary',
  textInverse: 'text-inverse',
  textOnAccent: 'text-on-accent',

  border: 'border',
  borderStrong: 'border-strong',
  divider: 'divider',

  accent: 'accent',
  accentInk: 'accent-ink',
  accentPressed: 'accent-pressed',
  accentMuted: 'accent-muted',
  focusRing: 'focus-ring',
  highlight: 'highlight',

  brand: 'brand',
  brandMuted: 'brand-muted',
  selection: 'selection',
  badge: 'badge',

  successSolid: 'success-solid',
  warningSolid: 'warning-solid',
  dangerSolid: 'danger-solid',
  infoSolid: 'info-solid',

  /** Diff colors: lines, gutters, changed words, hunk headers. */
  diffAddBg: 'diff-add-bg',
  diffAddGutter: 'diff-add-gutter',
  diffAddWord: 'diff-add-word',
  diffAddFg: 'diff-add-fg',
  diffDelBg: 'diff-del-bg',
  diffDelGutter: 'diff-del-gutter',
  diffDelWord: 'diff-del-word',
  diffDelFg: 'diff-del-fg',
  diffHunkBg: 'diff-hunk-bg',
  diffHunkGutter: 'diff-hunk-gutter',
  diffHunkFg: 'diff-hunk-fg',
  diffEmptyBg: 'diff-empty-bg',

  notification: 'notification',
  textOnNotification: 'text-on-notification',

  bubbleUser: 'bubble-user',
  bubbleUserText: 'bubble-user-text',
  bubbleAssistantText: 'bubble-assistant-text',
  codeBackground: 'code-background',
  streamingCursor: 'streaming-cursor',
  voiceActive: 'voice-active',
  auraWarm: 'aura-warm',
  auraCool: 'aura-cool',
} as const;

type SharedColor = keyof typeof SHARED_TOKENS;

/** Colors the phone draws differently from the desktop. */
function mobileColors(scheme: ThemeId, tokens: Record<string, string>) {
  const theme = themeById(scheme);
  const dark = theme.mode === 'dark';
  const { background, surface, selected } = themeLayers(theme);
  const muted = (hue: string) => mix(background, hue, dark ? 0.16 : 0.13);
  const ink = (color: string, ...fills: string[]) => legible(color, theme.text, [background, surface, ...fills]);
  return {
    /** Hex only: react-native-fast-shimmer cannot parse rgba(). */
    shimmer: `${theme.text}${dark ? '0F' : '0D'}`,
    textTertiary: ink(theme.textTertiary),
    /** Accent that reads as text: links and selected marks. */
    accentStrong: ink(tokens['accent-strong']),
    badgeText: legible(theme.textSecondary, theme.text, [selected]),
    success: ink(theme.green, muted(theme.green)),
    warning: ink(theme.yellow, muted(theme.yellow)),
    danger: ink(theme.red, muted(theme.red)),
    info: ink(theme.blue, muted(theme.blue)),
    /** Opaque: status fills also sit on top of other content. */
    successMuted: muted(theme.green),
    warningMuted: muted(theme.yellow),
    dangerMuted: muted(theme.red),
    infoMuted: muted(theme.blue),
    bubbleAssistant: surface,
    switchKnob: Palette.white,
  };
}

export type ThemeColor = SharedColor | keyof ReturnType<typeof mobileColors>;
export type ColorScheme = Record<ThemeColor, string>;

export const colorsFor = perScheme((scheme): ColorScheme => {
  const tokens = themeTokens(themeById(scheme));
  const shared = Object.fromEntries(Object.entries(SHARED_TOKENS).map(([color, token]) => [color, tokens[token]]));
  return { ...(shared as Record<SharedColor, string>), ...mobileColors(scheme, tokens) };
});

export const modeFor = (scheme: ColorSchemeName): SystemScheme => themeById(scheme).mode;
