import type { ITheme } from "@xterm/xterm";
import { alpha, mix } from "../../shared/themes/color";
import { themeById, themeLayers, type ThemeId } from "../../shared/themes";

export function terminalTheme(id: ThemeId): ITheme {
  const theme = themeById(id);
  const background = themeLayers(theme).terminal;
  const scrollbar = alpha(theme.text, theme.mode === "dark" ? 0.13 : 0.15);
  const selection = mix(background, theme.accent, theme.mode === "dark" ? 0.3 : 0.22);
  const [black, red, green, yellow, blue, magenta, cyan, white, brightBlack, brightRed, brightGreen, brightYellow, brightBlue, brightMagenta, brightCyan, brightWhite] =
    theme.ansi;
  return {
    foreground: theme.text,
    background,
    cursor: theme.accent,
    cursorAccent: background,
    selectionBackground: selection,
    selectionInactiveBackground: selection,
    scrollbarSliderBackground: scrollbar,
    scrollbarSliderHoverBackground: scrollbar,
    scrollbarSliderActiveBackground: scrollbar,
    black,
    red,
    green,
    yellow,
    blue,
    magenta,
    cyan,
    white,
    brightBlack,
    brightRed,
    brightGreen,
    brightYellow,
    brightBlue,
    brightMagenta,
    brightCyan,
    brightWhite,
  };
}
