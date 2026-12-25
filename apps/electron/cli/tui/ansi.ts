import { parseHex } from "@tesseract/protocol/themes";
import { ANSI } from "./constants";
import type { ColorDepth } from "./types";

const ANSI_ESCAPE_SOURCE =
  "\\x1b\\[[0-?]*[ -/]*[@-~]|\\x1b\\][^\\x07\\x1b]*(?:\\x07|\\x1b\\\\)|\\x1b[@-Z\\\\-_]";
const ANSI_GLOBAL_RE = new RegExp(ANSI_ESCAPE_SOURCE, "g");
const ANSI_PREFIX_RE = new RegExp(`^(?:${ANSI_ESCAPE_SOURCE})`);
const SGR_RE = /^\x1b\[([0-9;]*)m$/;
const TRUECOLOR_TERM_RE = /truecolor|24bit|direct|kitty|alacritty|ghostty|wezterm|foot|rio|contour/i;
const TRUECOLOR_TERM_PROGRAM_RE = /iTerm\.app|WezTerm|ghostty|vscode|kitty|Alacritty|Hyper|WarpTerminal/i;

const CUBE_LEVELS = [0, 95, 135, 175, 215, 255] as const;
const ansi256Cache = new Map<string, number>();

function isZeroWidthCodePoint(cp: number): boolean {
  if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) return true;
  if (
    cp === 0x00ad ||
    cp === 0x034f ||
    cp === 0x061c ||
    cp === 0x0e31 ||
    (cp >= 0x0300 && cp <= 0x036f) ||
    (cp >= 0x0483 && cp <= 0x0489) ||
    (cp >= 0x0591 && cp <= 0x05bd) ||
    cp === 0x05bf ||
    (cp >= 0x05c1 && cp <= 0x05c2) ||
    (cp >= 0x05c4 && cp <= 0x05c5) ||
    cp === 0x05c7 ||
    (cp >= 0x0610 && cp <= 0x061a) ||
    (cp >= 0x064b && cp <= 0x065f) ||
    cp === 0x0670 ||
    (cp >= 0x06d6 && cp <= 0x06dc) ||
    (cp >= 0x06df && cp <= 0x06e4) ||
    (cp >= 0x06e7 && cp <= 0x06e8) ||
    (cp >= 0x06ea && cp <= 0x06ed) ||
    (cp >= 0x0711 && cp <= 0x0711) ||
    (cp >= 0x0730 && cp <= 0x074a) ||
    (cp >= 0x0e34 && cp <= 0x0e3a) ||
    (cp >= 0x0e47 && cp <= 0x0e4e) ||
    (cp >= 0x1ab0 && cp <= 0x1aff) ||
    (cp >= 0x1dc0 && cp <= 0x1dff) ||
    (cp >= 0x200b && cp <= 0x200f) ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2060 && cp <= 0x206f) ||
    (cp >= 0x20d0 && cp <= 0x20ff) ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xfe20 && cp <= 0xfe2f) ||
    cp === 0xfeff ||
    (cp >= 0x1f3fb && cp <= 0x1f3ff) ||
    (cp >= 0xe0100 && cp <= 0xe01ef)
  ) {
    return true;
  }
  return false;
}

function isWideCodePoint(cp: number): boolean {
  if (cp < 0x1100) return false;
  return (
    cp <= 0x115f ||
    cp === 0x231a ||
    cp === 0x231b ||
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x23e9 && cp <= 0x23ec) ||
    cp === 0x23f0 ||
    cp === 0x23f3 ||
    (cp >= 0x25fd && cp <= 0x25fe) ||
    (cp >= 0x2614 && cp <= 0x2615) ||
    (cp >= 0x2648 && cp <= 0x2653) ||
    cp === 0x267f ||
    cp === 0x2693 ||
    cp === 0x26a1 ||
    (cp >= 0x26aa && cp <= 0x26ab) ||
    (cp >= 0x26bd && cp <= 0x26be) ||
    (cp >= 0x26c4 && cp <= 0x26c5) ||
    cp === 0x26ce ||
    cp === 0x26d4 ||
    cp === 0x26ea ||
    (cp >= 0x26f2 && cp <= 0x26f3) ||
    cp === 0x26f5 ||
    cp === 0x26fa ||
    cp === 0x26fd ||
    cp === 0x2705 ||
    (cp >= 0x270a && cp <= 0x270b) ||
    cp === 0x2728 ||
    cp === 0x274c ||
    cp === 0x274e ||
    (cp >= 0x2753 && cp <= 0x2755) ||
    cp === 0x2757 ||
    (cp >= 0x2795 && cp <= 0x2797) ||
    cp === 0x27b0 ||
    cp === 0x27bf ||
    (cp >= 0x2b1b && cp <= 0x2b1c) ||
    cp === 0x2b50 ||
    cp === 0x2b55 ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0x4e00 && cp <= 0xa4cf) ||
    (cp >= 0xa960 && cp <= 0xa97c) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6b) ||
    (cp >= 0xff01 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    cp === 0x1f004 ||
    cp === 0x1f0cf ||
    cp === 0x1f18e ||
    (cp >= 0x1f191 && cp <= 0x1f19a) ||
    (cp >= 0x1f1e6 && cp <= 0x1f1ff) ||
    (cp >= 0x1f200 && cp <= 0x1f2ff) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f680 && cp <= 0x1f6ff) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x1fa70 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x2fffd) ||
    (cp >= 0x30000 && cp <= 0x3fffd)
  );
}

function canUpgradeWithEmojiPresentation(cp: number): boolean {
  return (
    cp === 0x00a9 ||
    cp === 0x00ae ||
    cp === 0x203c ||
    cp === 0x2049 ||
    (cp >= 0x2194 && cp <= 0x2199) ||
    (cp >= 0x21a9 && cp <= 0x21aa) ||
    (cp >= 0x2600 && cp <= 0x26ff) ||
    (cp >= 0x2700 && cp <= 0x27bf) ||
    (cp >= 0x2934 && cp <= 0x2935) ||
    (cp >= 0x2b05 && cp <= 0x2b07)
  );
}

function isRegionalIndicator(cp: number): boolean {
  return cp >= 0x1f1e6 && cp <= 0x1f1ff;
}

interface TextToken {
  kind: "ansi" | "cluster";
  value: string;
  width: number;
}

function tokenize(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  let i = 0;
  while (i < text.length) {
    if (text.charCodeAt(i) === 0x1b) {
      const match = ANSI_PREFIX_RE.exec(text.slice(i));
      if (match) {
        tokens.push({ kind: "ansi", value: match[0], width: 0 });
        i += match[0].length;
        continue;
      }
    }

    const firstCp = text.codePointAt(i)!;
    const firstLen = firstCp > 0xffff ? 2 : 1;
    let cluster = text.slice(i, i + firstLen);
    i += firstLen;

    let width = isZeroWidthCodePoint(firstCp) ? 0 : isWideCodePoint(firstCp) ? 2 : 1;
    let prevCp = firstCp;

    if (isRegionalIndicator(firstCp) && i < text.length) {
      const nextCp = text.codePointAt(i)!;
      if (isRegionalIndicator(nextCp)) {
        const nextLen = nextCp > 0xffff ? 2 : 1;
        cluster += text.slice(i, i + nextLen);
        i += nextLen;
        width = 2;
        prevCp = nextCp;
      }
    }

    while (i < text.length) {
      if (text.charCodeAt(i) === 0x1b) break;
      const nextCp = text.codePointAt(i)!;
      const nextLen = nextCp > 0xffff ? 2 : 1;
      if (nextCp === 0x200d) {
        cluster += text.slice(i, i + nextLen);
        i += nextLen;
        if (i < text.length && text.charCodeAt(i) !== 0x1b) {
          const joinedCp = text.codePointAt(i)!;
          const joinedLen = joinedCp > 0xffff ? 2 : 1;
          cluster += text.slice(i, i + joinedLen);
          i += joinedLen;
          prevCp = joinedCp;
          if (width < 2 && isWideCodePoint(joinedCp)) width = 2;
        }
        continue;
      }
      if (nextCp === 0xfe0f && canUpgradeWithEmojiPresentation(prevCp)) {
        width = 2;
        cluster += text.slice(i, i + nextLen);
        i += nextLen;
        prevCp = nextCp;
        continue;
      }
      if (nextCp === 0xfe0e && width === 2 && canUpgradeWithEmojiPresentation(prevCp)) {
        width = 1;
        cluster += text.slice(i, i + nextLen);
        i += nextLen;
        prevCp = nextCp;
        continue;
      }
      if (isZeroWidthCodePoint(nextCp)) {
        cluster += text.slice(i, i + nextLen);
        i += nextLen;
        continue;
      }
      break;
    }

    if (width === 0 && tokens.length > 0 && tokens[tokens.length - 1]!.kind === "cluster") {
      tokens[tokens.length - 1]!.value += cluster;
    } else {
      tokens.push({ kind: "cluster", value: cluster, width });
    }
  }
  return tokens;
}

function isSgrReset(seq: string): boolean {
  const match = SGR_RE.exec(seq);
  if (!match) return false;
  const params = match[1];
  return params === "" || params === "0";
}

function isSgrSequence(seq: string): boolean {
  return SGR_RE.test(seq);
}

function updateActiveSgr(active: string[], seq: string): void {
  if (!isSgrSequence(seq)) return;
  if (isSgrReset(seq)) {
    active.length = 0;
  } else {
    active.push(seq);
  }
}

function nearestCubeIndex(channel: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < CUBE_LEVELS.length; i++) {
    const dist = Math.abs(channel - CUBE_LEVELS[i]!);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

function rgbToAnsi256(r: number, g: number, b: number): number {
  const ri = nearestCubeIndex(r);
  const gi = nearestCubeIndex(g);
  const bi = nearestCubeIndex(b);
  const cr = CUBE_LEVELS[ri]!;
  const cg = CUBE_LEVELS[gi]!;
  const cb = CUBE_LEVELS[bi]!;
  const cubeDist = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;

  const avg = (r + g + b) / 3;
  const grayIdx = Math.max(0, Math.min(23, Math.round((avg - 8) / 10)));
  const gv = 8 + grayIdx * 10;
  const grayDist = (r - gv) ** 2 + (g - gv) ** 2 + (b - gv) ** 2;

  if (grayDist < cubeDist) {
    return 232 + grayIdx;
  }
  return 16 + 36 * ri + 6 * gi + bi;
}

function hexToRgb(hex: string): readonly [number, number, number] | null {
  const clean = hex.trim();
  if (!/^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(clean)) {
    return null;
  }
  return parseHex(clean);
}

function hexToAnsi256(hex: string): number | null {
  const key = hex.trim().toLowerCase();
  const cached = ansi256Cache.get(key);
  if (cached !== undefined) return cached;
  const rgb = hexToRgb(key);
  if (!rgb) return null;
  const code = rgbToAnsi256(rgb[0], rgb[1], rgb[2]);
  ansi256Cache.set(key, code);
  return code;
}

export function detectColorDepth(env: NodeJS.ProcessEnv = process.env, isTTY: boolean = Boolean(process.stdout.isTTY)): ColorDepth {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") return "none";
  const forceColor = env.FORCE_COLOR;
  if (forceColor === "0") return "none";
  if (env.TERM === "dumb") return "none";
  if (!isTTY && (forceColor === undefined || forceColor === "")) return "none";
  if (forceColor === "3") return "truecolor";
  if (forceColor === "2" || forceColor === "1") return "256";

  const colorTerm = env.COLORTERM ?? "";
  if (/truecolor|24bit/i.test(colorTerm)) return "truecolor";
  if (TRUECOLOR_TERM_RE.test(env.TERM ?? "")) return "truecolor";
  if (TRUECOLOR_TERM_PROGRAM_RE.test(env.TERM_PROGRAM ?? "")) return "truecolor";
  if (env.WT_SESSION || env.KONSOLE_VERSION) return "truecolor";
  return "256";
}

export function fg(hex: string, depth: ColorDepth): string {
  if (depth === "none" || !hex) return "";
  if (depth === "truecolor") {
    const rgb = hexToRgb(hex);
    return rgb ? `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m` : "";
  }
  const idx = hexToAnsi256(hex);
  return idx === null ? "" : `\x1b[38;5;${idx}m`;
}

export function bg(hex: string, depth: ColorDepth): string {
  if (depth === "none" || !hex) return "";
  if (depth === "truecolor") {
    const rgb = hexToRgb(hex);
    return rgb ? `\x1b[48;2;${rgb[0]};${rgb[1]};${rgb[2]}m` : "";
  }
  const idx = hexToAnsi256(hex);
  return idx === null ? "" : `\x1b[48;5;${idx}m`;
}

export function style(
  text: string,
  opts: {
    fg?: string;
    bg?: string;
    bold?: boolean;
    dim?: boolean;
    italic?: boolean;
    underline?: boolean;
    strike?: boolean;
    inverse?: boolean;
    depth: ColorDepth;
  },
): string {
  if (!text || opts.depth === "none") return text;
  let prefix = "";
  if (opts.bold) prefix += ANSI.bold;
  if (opts.dim) prefix += ANSI.dim;
  if (opts.italic) prefix += ANSI.italic;
  if (opts.underline) prefix += ANSI.underline;
  if (opts.inverse) prefix += ANSI.inverse;
  if (opts.strike) prefix += ANSI.strike;
  if (opts.fg) prefix += fg(opts.fg, opts.depth);
  if (opts.bg) prefix += bg(opts.bg, opts.depth);
  return prefix ? `${prefix}${text}${ANSI.reset}` : text;
}

export function stripAnsi(text: string): string {
  ANSI_GLOBAL_RE.lastIndex = 0;
  return text.replace(ANSI_GLOBAL_RE, "");
}

export function visibleWidth(text: string): number {
  let total = 0;
  for (const token of tokenize(text)) {
    if (token.kind === "cluster") total += token.width;
  }
  return total;
}

export function truncate(text: string, maxWidth: number, ellipsis = "…"): string {
  if (maxWidth <= 0) return "";
  if (visibleWidth(text) <= maxWidth) return text;
  const ellipsisWidth = visibleWidth(ellipsis);
  if (maxWidth <= ellipsisWidth) {
    return sliceColumns(ellipsis, 0, maxWidth);
  }
  const target = maxWidth - ellipsisWidth;
  const activeSgr: string[] = [];
  let out = "";
  let col = 0;
  for (const token of tokenize(text)) {
    if (token.kind === "ansi") {
      updateActiveSgr(activeSgr, token.value);
      out += token.value;
      continue;
    }
    if (col + token.width > target) break;
    out += token.value;
    col += token.width;
  }
  out += ellipsis;
  if (activeSgr.length > 0) out += ANSI.reset;
  return out;
}

function buildFill(needed: number, fillChar: string): string {
  if (needed <= 0) return "";
  const unit = fillChar || " ";
  const unitWidth = visibleWidth(unit);
  if (unitWidth <= 0) return " ".repeat(needed);
  const full = Math.floor(needed / unitWidth);
  const rem = needed - full * unitWidth;
  return unit.repeat(full) + (rem > 0 ? " ".repeat(rem) : "");
}

export function padEnd(text: string, width: number, fillChar = " "): string {
  const needed = width - visibleWidth(text);
  return needed > 0 ? text + buildFill(needed, fillChar) : text;
}

export function padStart(text: string, width: number, fillChar = " "): string {
  const needed = width - visibleWidth(text);
  return needed > 0 ? buildFill(needed, fillChar) + text : text;
}

export function sliceColumns(text: string, start: number, width: number): string {
  if (width <= 0) return "";
  const sliceStart = Math.max(0, start);
  const sliceEnd = sliceStart + width;
  const pendingSgr: string[] = [];
  const emittedSgr: string[] = [];
  let started = false;
  let col = 0;
  let out = "";

  for (const token of tokenize(text)) {
    if (token.kind === "ansi") {
      if (!started) {
        updateActiveSgr(pendingSgr, token.value);
      } else {
        updateActiveSgr(emittedSgr, token.value);
        out += token.value;
      }
      continue;
    }

    const tokenEnd = col + token.width;
    if (token.width === 0) {
      if (started && col <= sliceEnd) {
        out += token.value;
      }
      continue;
    }

    if (tokenEnd <= sliceStart) {
      col = tokenEnd;
      continue;
    }
    if (col >= sliceEnd) break;

    if (!started) {
      started = true;
      if (pendingSgr.length > 0) {
        out += pendingSgr.join("");
        emittedSgr.push(...pendingSgr);
      }
    }

    if (col < sliceStart && tokenEnd > sliceStart) {
      out += " ".repeat(Math.min(tokenEnd, sliceEnd) - sliceStart);
    } else if (tokenEnd > sliceEnd) {
      break;
    } else {
      out += token.value;
    }
    col = tokenEnd;
  }

  if (emittedSgr.length > 0) out += ANSI.reset;
  return out;
}

function splitParagraphWords(paragraph: string): TextToken[][] {
  const tokens = tokenize(paragraph);
  const runs: TextToken[][] = [];
  let current: TextToken[] = [];
  let currentSpace: boolean | null = null;

  for (const token of tokens) {
    if (token.kind === "ansi") {
      current.push(token);
      continue;
    }
    const isSpace = /^\s+$/.test(token.value);
    if (currentSpace !== null && isSpace !== currentSpace && current.some((t) => t.kind === "cluster")) {
      runs.push(current);
      current = [];
    }
    currentSpace = isSpace;
    current.push(token);
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

function trimTrailingWhitespace(line: string): string {
  return line.replace(/(?:\s|\x1b\[[0-9;]*m)+$/g, (tail) => {
    ANSI_GLOBAL_RE.lastIndex = 0;
    const codes = tail.match(ANSI_GLOBAL_RE);
    return codes ? codes.join("") : "";
  });
}

function runWidth(run: readonly TextToken[]): number {
  let w = 0;
  for (const token of run) {
    if (token.kind === "cluster") w += token.width;
  }
  return w;
}

function runIsSpace(run: readonly TextToken[]): boolean {
  let sawCluster = false;
  for (const token of run) {
    if (token.kind === "cluster") {
      sawCluster = true;
      if (!/^\s+$/.test(token.value)) return false;
    }
  }
  return sawCluster;
}

function wrapParagraph(paragraph: string, width: number): string[] {
  if (!paragraph) return [""];
  const runs = splitParagraphWords(paragraph);
  const lines: string[] = [];
  const activeSgr: string[] = [];
  let line = "";
  let lineWidth = 0;

  const flushLine = (trimEnd: boolean): void => {
    const content = trimEnd ? trimTrailingWhitespace(line) : line;
    lines.push(activeSgr.length > 0 && visibleWidth(content) > 0 ? `${content}${ANSI.reset}` : content);
    line = activeSgr.length > 0 ? activeSgr.join("") : "";
    lineWidth = 0;
  };

  for (const run of runs) {
    const isSpace = runIsSpace(run);
    const rw = runWidth(run);

    if (rw === 0) {
      for (const token of run) {
        if (token.kind === "ansi") {
          updateActiveSgr(activeSgr, token.value);
          line += token.value;
        }
      }
      continue;
    }

    if (isSpace) {
      if (lineWidth + rw <= width) {
        for (const token of run) {
          if (token.kind === "ansi") updateActiveSgr(activeSgr, token.value);
          line += token.value;
        }
        lineWidth += rw;
      } else if (lineWidth > 0) {
        for (const token of run) {
          if (token.kind === "ansi") updateActiveSgr(activeSgr, token.value);
        }
        flushLine(true);
      }
      continue;
    }

    if (lineWidth > 0 && lineWidth + rw > width) {
      flushLine(true);
    }

    if (lineWidth === 0 && rw > width) {
      for (const token of run) {
        if (token.kind === "ansi") {
          updateActiveSgr(activeSgr, token.value);
          line += token.value;
          continue;
        }
        if (lineWidth > 0 && lineWidth + token.width > width) {
          flushLine(false);
        }
        line += token.value;
        lineWidth += token.width;
      }
      continue;
    }

    for (const token of run) {
      if (token.kind === "ansi") updateActiveSgr(activeSgr, token.value);
      line += token.value;
    }
    lineWidth += rw;
  }

  if (lineWidth > 0 || lines.length === 0) {
    lines.push(activeSgr.length > 0 && lineWidth > 0 ? `${line}${ANSI.reset}` : line);
  }
  return lines;
}

export function wrapText(text: string, width: number): string[] {
  if (width <= 0) return [""];
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const paragraph of paragraphs) {
    out.push(...wrapParagraph(paragraph, width));
  }
  return out;
}

export function paintDiff(
  prevLines: readonly string[],
  nextLines: readonly string[],
  width: number,
  height: number,
): string {
  const rows = Math.max(0, height);
  let buf = "";
  for (let r = 0; r < rows; r++) {
    const prev = prevLines[r];
    const next = nextLines[r] ?? "";
    if (prev === next) continue;
    const safe = width > 0 && visibleWidth(next) > width ? truncate(next, width, "") : next;
    buf += `\x1b[${r + 1};1H${safe}${ANSI.reset}\x1b[K`;
  }
  return buf ? `${ANSI.syncStart}${buf}${ANSI.syncEnd}` : "";
}

export function enterAltScreen(): string {
  return `${ANSI.altEnter}${ANSI.cursorHide}${ANSI.pasteOn}${ANSI.mouseOn}${ANSI.clearScreen}`;
}

export function leaveAltScreen(): string {
  return `${ANSI.mouseOff}${ANSI.pasteOff}${ANSI.cursorShow}${ANSI.reset}${ANSI.altLeave}`;
}
