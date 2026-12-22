import type { ITerminalOptions, ITheme } from "@xterm/xterm";
import { codeFont, type CodeFontId } from "../../../shared/fonts";
import type { ThemeId } from "../../../shared/themes";
import { terminalTheme } from "../../theme/palettes";
import { FONT_SIZE } from "./constants";

const FONT_WEIGHTS = { fontWeight: "normal", fontWeightBold: "bold" } as const;

export async function loadTerminalFont(id: CodeFontId, fontSize: number): Promise<void> {
  const { family } = codeFont(id);
  const fonts = globalThis.document?.fonts;
  if (!family || typeof fonts?.load !== "function") return;
  await Promise.allSettled(Object.values(FONT_WEIGHTS).map((weight) => fonts.load(`${weight} ${fontSize}px "${family}"`)));
}

export function xtermTheme(scheme: ThemeId): ITheme {
  return terminalTheme(scheme);
}

export function xtermOptions(scheme: ThemeId, font: CodeFontId, fontSize: number = FONT_SIZE.default): ITerminalOptions {
  return {
    fontFamily: codeFont(font).stack,
    fontSize,
    lineHeight: 1.12,
    letterSpacing: 0,
    ...FONT_WEIGHTS,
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
