import type { ITerminalOptions, ITheme } from "@xterm/xterm";
import type { ThemeId } from "../../../shared/themes";
import { terminalTheme } from "../../theme/palettes";
import { FONT_SIZE } from "./constants";

export const TERMINAL_FONT_FAMILY = '"Geist Mono", "JetBrains Mono", "Adwaita Mono", "Source Code Pro", "DejaVu Sans Mono", monospace';
export const TERMINAL_FONT_PROBE = (size: number) => `${size}px "Geist Mono"`;

export function xtermTheme(scheme: ThemeId): ITheme {
  return terminalTheme(scheme);
}

export function xtermOptions(scheme: ThemeId, fontSize: number = FONT_SIZE.default): ITerminalOptions {
  return {
    fontFamily: TERMINAL_FONT_FAMILY,
    fontSize,
    lineHeight: 1.12,
    letterSpacing: 0,
    fontWeight: "normal",
    fontWeightBold: "bold",
    drawBoldTextInBrightColors: false,
    minimumContrastRatio: 1,
    cursorStyle: "block",
    cursorBlink: false,
    cursorWidth: 2,
    cursorInactiveStyle: "outline",
    scrollback: 5000,
    scrollSensitivity: 1,
    fastScrollSensitivity: 5,
    smoothScrollDuration: 0,
    allowProposedApi: true,
    allowTransparency: false,
    customGlyphs: true,
    rightClickSelectsWord: false,
    macOptionIsMeta: false,
    macOptionClickForcesSelection: true,
    altClickMovesCursor: false,
    wordSeparator: " ()[]{}<>'\"`|;!$^*",
    convertEol: false,
    windowOptions: { getWinSizePixels: true, getCellSizePixels: true, getWinSizeChars: true },
    theme: xtermTheme(scheme),
  };
}
