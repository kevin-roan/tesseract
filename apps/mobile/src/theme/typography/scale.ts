import { Platform, type TextStyle } from 'react-native';

import { scaleFont } from '../responsive';
import { FontWeights, Fonts, LetterSpacing, monoFor, sansFor } from './fonts';

/** Text variants at the phone baseline (390dp wide): the desktop scale, one step up. */
export const TextVariants = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.tighter },
  title: { fontSize: 26, lineHeight: 32, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.tight },
  greeting: { fontSize: 22, lineHeight: 28, fontWeight: FontWeights.medium, letterSpacing: LetterSpacing.tight },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.tight },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.snug },
  h3: { fontSize: 17, lineHeight: 22, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.snug },
  h4: { fontSize: 15, lineHeight: 20, fontWeight: FontWeights.medium },
  metric: { fontSize: 28, lineHeight: 32, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.tight, fontVariant: ['tabular-nums'] },
  metricSmall: { fontSize: 20, lineHeight: 24, fontWeight: FontWeights.semibold, letterSpacing: LetterSpacing.snug, fontVariant: ['tabular-nums'] },
  bodyLarge: { fontSize: 17, lineHeight: 24, fontWeight: FontWeights.regular },
  body: { fontSize: 15, lineHeight: 22, fontWeight: FontWeights.regular },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: FontWeights.medium },
  bodySmall: { fontSize: 13, lineHeight: 18, fontWeight: FontWeights.regular },
  label: { fontSize: 14, lineHeight: 20, fontWeight: FontWeights.medium },
  button: { fontSize: 15, lineHeight: 20, fontWeight: FontWeights.medium },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: FontWeights.regular },
  overline: { fontSize: 13, lineHeight: 18, fontWeight: FontWeights.medium },
  code: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: 20, fontWeight: FontWeights.regular },
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof TextVariants;

/** Android pads the fonts' tall ascent/descent on top of the line height; drop it so text boxes and icon alignment match iOS. */
const AndroidTextMetrics: TextStyle =
  Platform.OS === 'android' ? { includeFontPadding: false, textAlignVertical: 'center' } : {};

/**
 * iOS measures a paragraph and then draws it in a box of that height. Line heights on whole pixels fill the box exactly,
 * so a rounding error of the layout can make it a hair too short: the last line is dropped and the one before it is cut
 * off instead of wrapping. Slightly shorter lines leave room, since the measured height is rounded up to a pixel.
 */
const LineHeightSlack = Platform.OS === 'ios' ? 0.007 : 0;

/** Scales every variant for the window and resolves its weight to a face; the system font stands in until `fonts` is true. */
export function createTextStyles(width: number, height: number, fonts = true): Record<TextVariant, TextStyle> {
  const entries = Object.entries(TextVariants).map(([key, variant]) => {
    const { fontSize, lineHeight, fontWeight, fontFamily, ...rest } = variant as TextStyle;
    const face = fontFamily ? { fontFamily: monoFor(fontWeight) } : { fontFamily: sansFor(fontWeight) };
    return [
      key,
      {
        ...rest,
        ...AndroidTextMetrics,
        ...(fonts ? face : { fontWeight }),
        ...(fontSize !== undefined && { fontSize: scaleFont(fontSize, width, height) }),
        ...(lineHeight !== undefined && { lineHeight: scaleFont(lineHeight, width, height) - LineHeightSlack }),
      },
    ];
  });
  return Object.fromEntries(entries) as Record<TextVariant, TextStyle>;
}
