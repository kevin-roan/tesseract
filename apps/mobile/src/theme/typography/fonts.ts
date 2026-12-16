import '@/global.css';

import { Platform, type TextStyle } from 'react-native';

/** Inter for text and headings, Geist Mono for code. Each weight is its own registered face, so pick faces with `sansFor`. */
export const Fonts = Platform.select({
  ios: { sans: 'Inter_400Regular', display: 'Inter_400Regular', serif: 'ui-serif', rounded: 'Inter_500Medium', mono: 'GeistMono_400Regular' },
  default: { sans: 'Inter_400Regular', display: 'Inter_400Regular', serif: 'serif', rounded: 'Inter_500Medium', mono: 'GeistMono_400Regular' },
  web: { sans: 'Inter_400Regular', display: 'Inter_400Regular', serif: 'var(--font-serif)', rounded: 'Inter_500Medium', mono: 'var(--font-mono)' },
});

export type FontFamily = keyof typeof Fonts;

export const FontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
} as const satisfies Record<string, TextStyle['fontWeight']>;

export type FontWeight = keyof typeof FontWeights;

export const SansFaces: Record<string, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_600SemiBold',
  '800': 'Inter_600SemiBold',
};

export const SansItalicFaces: Record<string, string> = {
  '400': 'Inter_400Regular_Italic',
};

export const MonoFaces: Record<string, string> = {
  '400': 'GeistMono_400Regular',
  '500': 'GeistMono_500Medium',
  '600': 'GeistMono_500Medium',
  '700': 'GeistMono_500Medium',
  '800': 'GeistMono_500Medium',
};

export const DisplayFaces = SansFaces;

export function sansFor(weight: TextStyle['fontWeight']): string {
  return SansFaces[String(weight)] ?? SansFaces['400'];
}

export function sansItalicFor(_weight: TextStyle['fontWeight']): string {
  return SansItalicFaces['400'];
}

export const displayFor = sansFor;

/** Geist Mono face for a numeric weight, falling back to regular. */
export function monoFor(weight: TextStyle['fontWeight']): string {
  return MonoFaces[String(weight)] ?? MonoFaces['400'];
}

export const LetterSpacing = {
  tightest: -1.2,
  tighter: -0.8,
  tight: -0.4,
  snug: -0.2,
  normal: 0,
  wide: 0.4,
  wider: 1,
} as const;
