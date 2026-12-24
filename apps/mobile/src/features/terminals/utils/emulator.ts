import type { IBufferCell, IBufferLine } from "@xterm/headless";

import { loadHeadless } from "./load-headless";
import { paletteColor, rgbColor, TERMINAL_COLORS } from "./palette";

export type RunStyle = {
  color?: string;
  backgroundColor?: string;
  fontWeight?: "700";
  fontStyle?: "italic";
  textDecorationLine?: "underline" | "line-through";
  opacity?: number;
};

export type TerminalRun = { text: string; style: RunStyle };

export type TerminalLine = TerminalRun[];

export type TerminalSnapshot = {
  lines: TerminalLine[];
  /** The program scrolls itself, so swipes are sent to it as wheel input. */
  takesWheel: boolean;
};

export const SCROLLBACK_LINES = 3000;
/** Only the newest lines are drawn: one selectable text block gets slow beyond this. */
export const RENDERED_LINES = 600;

const CURSOR_MODE = 25;
const SGR_MOUSE_MODE = 1006;

function cellStyle(cell: IBufferCell, cursor: boolean): RunStyle {
  let color = cell.isFgRGB() ? rgbColor(cell.getFgColor()) : cell.isFgPalette() ? paletteColor(cell.getFgColor()) : undefined;
  let background = cell.isBgRGB() ? rgbColor(cell.getBgColor()) : cell.isBgPalette() ? paletteColor(cell.getBgColor()) : undefined;
  if (cell.isInverse()) {
    [color, background] = [background ?? TERMINAL_COLORS.background, color ?? TERMINAL_COLORS.foreground];
  }
  if (cursor) [color, background] = [TERMINAL_COLORS.background, TERMINAL_COLORS.cursor];
  const style: RunStyle = {};
  if (color) style.color = color;
  if (background) style.backgroundColor = background;
  if (cell.isBold()) style.fontWeight = "700";
  if (cell.isItalic()) style.fontStyle = "italic";
  if (cell.isUnderline()) style.textDecorationLine = "underline";
  else if (cell.isStrikethrough()) style.textDecorationLine = "line-through";
  if (cell.isDim()) style.opacity = 0.6;
  return style;
}

function sameStyle(a: RunStyle, b: RunStyle): boolean {
  return (
    a.color === b.color &&
    a.backgroundColor === b.backgroundColor &&
    a.fontWeight === b.fontWeight &&
    a.fontStyle === b.fontStyle &&
    a.textDecorationLine === b.textDecorationLine &&
    a.opacity === b.opacity
  );
}

function readLine(line: IBufferLine, cell: IBufferCell, cursorX: number): TerminalLine {
  const runs: TerminalLine = [];
  for (let x = 0; x < line.length; x += 1) {
    if (!line.getCell(x, cell) || cell.getWidth() === 0) continue;
    const text = cell.isInvisible() ? " " : cell.getChars() || " ";
    const style = cellStyle(cell, x === cursorX);
    const last = runs[runs.length - 1];
    if (last && sameStyle(last.style, style)) last.text += text;
    else runs.push({ text, style });
  }
  const tail = runs[runs.length - 1];
  if (tail && !tail.style.backgroundColor) {
    tail.text = tail.text.replace(/ +$/, "");
    if (!tail.text) runs.pop();
  }
  return runs;
}

export type TerminalEmulatorOptions = {
  cols: number;
  rows: number;
  /** Answers the emulator owes the program, such as cursor position reports. */
  onReply: (data: string) => void;
};

export function createEmulator({ cols, rows, onReply }: TerminalEmulatorOptions) {
  const { Terminal } = loadHeadless();
  const term = new Terminal({ cols, rows, scrollback: SCROLLBACK_LINES, allowProposedApi: true });
  let cursorVisible = true;
  let sgrMouse = false;
  let muted = false;

  const track = (enabled: boolean) => (params: (number | number[])[]) => {
    if (params.includes(CURSOR_MODE)) cursorVisible = enabled;
    if (params.includes(SGR_MOUSE_MODE)) sgrMouse = enabled;
    return false;
  };
  term.parser.registerCsiHandler({ prefix: "?", final: "h" }, track(true));
  term.parser.registerCsiHandler({ prefix: "?", final: "l" }, track(false));
  term.onData((data) => {
    if (!muted) onReply(data);
  });

  const takesWheel = () => term.buffer.active.type === "alternate" || term.modes.mouseTrackingMode !== "none";

  return {
    /** `replay` is scrollback sent again on attach: its queries were answered the first time. */
    write(data: string, done: () => void, replay = false) {
      if (replay) term.write("", () => (muted = true));
      term.write(data, () => {
        muted = false;
        done();
      });
    },
    resize(nextCols: number, nextRows: number) {
      term.resize(nextCols, nextRows);
    },
    reset() {
      cursorVisible = true;
      sgrMouse = false;
      term.reset();
    },
    snapshot(): TerminalSnapshot {
      const buffer = term.buffer.active;
      const cell = buffer.getNullCell();
      const cursorRow = buffer.baseY + buffer.cursorY;
      const lines: TerminalLine[] = [];
      for (let y = Math.max(0, buffer.length - RENDERED_LINES); y < buffer.length; y += 1) {
        const line = buffer.getLine(y);
        if (line) lines.push(readLine(line, cell, cursorVisible && y === cursorRow ? buffer.cursorX : -1));
      }
      while (lines.length > 0 && lines[lines.length - 1]?.length === 0) lines.pop();
      return { lines, takesWheel: takesWheel() };
    },
    /** The whole buffer as plain text, with soft-wrapped rows joined back together. */
    text(): string {
      const buffer = term.buffer.active;
      let text = "";
      for (let y = 0; y < buffer.length; y += 1) {
        const line = buffer.getLine(y);
        if (!line) continue;
        const wraps = buffer.getLine(y + 1)?.isWrapped ?? false;
        if (y > 0 && !line.isWrapped) text += "\n";
        text += line.translateToString(!wraps);
      }
      return text.replace(/\n+$/, "");
    },
    paste(data: string): string {
      const normalized = data.replace(/\r?\n/g, "\r");
      return term.modes.bracketedPasteMode ? `\x1b[200~${normalized.replaceAll("\x1b", "")}\x1b[201~` : normalized;
    },
    arrow(final: "A" | "B" | "C" | "D"): string {
      return `${term.modes.applicationCursorKeysMode ? "\x1bO" : "\x1b["}${final}`;
    },
    /** One wheel notch in the middle of the screen, as the program asked to receive it. */
    wheel(direction: "up" | "down"): string {
      if (term.modes.mouseTrackingMode === "none") return this.arrow(direction === "up" ? "A" : "B");
      const button = direction === "up" ? 64 : 65;
      const col = Math.max(1, Math.floor(term.cols / 2));
      const row = Math.max(1, Math.floor(term.rows / 2));
      if (sgrMouse) return `\x1b[<${button};${col};${row}M`;
      return `\x1b[M${String.fromCharCode(32 + button, 32 + Math.min(col, 95), 32 + Math.min(row, 95))}`;
    },
    dispose() {
      term.dispose();
    },
  };
}

export type TerminalEmulator = ReturnType<typeof createEmulator>;
