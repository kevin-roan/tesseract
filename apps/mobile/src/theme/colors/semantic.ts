import { Palette } from './palette';

const { graphite: g, linear: l, linearLight: ll } = Palette;

/** Semantic colors, shared with the desktop app (docs/electron/spec/theme.md §2.1). Both schemes declare the same keys. */
const graphite = {
  background: g[950],
  backgroundPattern: 'rgba(255, 255, 255, 0)',
  backgroundElement: g[800],
  backgroundSelected: g[750],
  surface: g[900],
  surfaceElevated: g[850],
  surfaceSunken: g[950],
  overlay: 'rgba(0, 0, 0, 0.55)',
  /** Hex only: react-native-fast-shimmer cannot parse rgba(). */
  shimmer: '#FFFFFF0F',

  text: g[100],
  textSecondary: g[400],
  textTertiary: g[500],
  textInverse: g[950],
  textOnAccent: Palette.white,

  border: 'rgba(255, 255, 255, 0.06)',
  borderStrong: 'rgba(255, 255, 255, 0.12)',
  divider: 'rgba(255, 255, 255, 0.05)',

  accent: l[500],
  accentInk: Palette.white,
  accentPressed: l[600],
  accentMuted: l.muted,
  /** Accent that reads as text: links and selected marks. */
  accentStrong: l.ink,
  focusRing: l[500],
  highlight: l.ink,

  brand: l[500],
  brandMuted: l.muted,
  selection: l[500],
  badge: g[750],
  badgeText: g[200],

  success: l.green,
  successMuted: l.greenMuted,
  successSolid: l.green,
  warning: l.yellow,
  warningMuted: l.yellowMuted,
  warningSolid: l.yellow,
  danger: l.red,
  dangerMuted: l.redMuted,
  dangerSolid: l.red,
  info: l.blue,
  infoMuted: l.blueMuted,
  infoSolid: l.blue,

  /** GitHub-style diff colors (lines, gutters, changed words, hunk headers). */
  diffAddBg: 'rgba(46, 160, 67, 0.15)',
  diffAddGutter: 'rgba(63, 185, 80, 0.3)',
  diffAddWord: 'rgba(46, 160, 67, 0.4)',
  diffAddFg: '#3FB950',
  diffDelBg: 'rgba(248, 81, 73, 0.1)',
  diffDelGutter: 'rgba(248, 81, 73, 0.3)',
  diffDelWord: 'rgba(248, 81, 73, 0.4)',
  diffDelFg: '#F85149',
  diffHunkBg: 'rgba(56, 139, 253, 0.1)',
  diffHunkGutter: 'rgba(56, 139, 253, 0.25)',
  diffHunkFg: '#8B949E',
  diffEmptyBg: 'rgba(110, 118, 129, 0.1)',

  notification: l[500],
  textOnNotification: Palette.white,

  bubbleUser: g[850],
  bubbleUserText: g[100],
  bubbleAssistant: g[900],
  bubbleAssistantText: g[100],
  codeBackground: g[950],
  streamingCursor: l[500],
  voiceActive: l[500],
  auraWarm: g[600],
  auraCool: g[800],
} as const;

const graphiteLight: Record<keyof typeof graphite, string> = {
  background: ll.window,
  backgroundPattern: 'rgba(0, 0, 0, 0)',
  backgroundElement: ll.hover,
  backgroundSelected: ll.selected,
  surface: Palette.white,
  surfaceElevated: Palette.white,
  surfaceSunken: ll.window,
  overlay: 'rgba(0, 0, 0, 0.28)',
  shimmer: '#0000000D',

  text: ll.text,
  textSecondary: ll.textSecondary,
  textTertiary: ll.textTertiary,
  textInverse: Palette.white,
  textOnAccent: Palette.white,

  border: 'rgba(0, 0, 0, 0.05)',
  borderStrong: 'rgba(0, 0, 0, 0.12)',
  divider: 'rgba(0, 0, 0, 0.05)',

  accent: l[500],
  accentInk: Palette.white,
  accentPressed: l[600],
  accentMuted: ll.muted,
  accentStrong: l[600],
  focusRing: l[500],
  highlight: l[600],

  brand: l[500],
  brandMuted: ll.muted,
  selection: l[500],
  badge: ll.selected,
  badgeText: ll.textSecondary,

  success: ll.green,
  successMuted: ll.greenMuted,
  successSolid: l.green,
  warning: ll.yellow,
  warningMuted: ll.yellowMuted,
  warningSolid: ll.yellowSolid,
  danger: ll.red,
  dangerMuted: ll.redMuted,
  dangerSolid: l.red,
  info: ll.blue,
  infoMuted: ll.blueMuted,
  infoSolid: l.blue,

  diffAddBg: '#DAFBE1',
  diffAddGutter: '#ACEEBB',
  diffAddWord: '#ACEEBB',
  diffAddFg: '#1A7F37',
  diffDelBg: '#FFEBE9',
  diffDelGutter: '#FFCECB',
  diffDelWord: 'rgba(255, 129, 130, 0.4)',
  diffDelFg: '#D1242F',
  diffHunkBg: '#DDF4FF',
  diffHunkGutter: 'rgba(84, 174, 255, 0.4)',
  diffHunkFg: '#59636E',
  diffEmptyBg: 'rgba(234, 238, 242, 0.5)',

  notification: l[500],
  textOnNotification: Palette.white,

  bubbleUser: ll.hover,
  bubbleUserText: ll.text,
  bubbleAssistant: Palette.white,
  bubbleAssistantText: ll.text,
  codeBackground: ll.window,
  streamingCursor: l[500],
  voiceActive: l[500],
  auraWarm: g[300],
  auraCool: g[100],
};

export const Colors = { graphite, graphiteLight } as const;

export type ColorSchemeName = keyof typeof Colors;
/** The schemes the OS knows about — what native materials (blur, glass) accept. */
export type SystemScheme = 'light' | 'dark';
export type ThemeColor = keyof typeof graphite;
export type ColorScheme = Record<ThemeColor, string>;
