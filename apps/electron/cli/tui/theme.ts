import { readFileSync, watch } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
  DEFAULT_THEME,
  THEMES,
  activeThemeId,
  contrast,
  isThemeId,
  luminance,
  mix,
  themeById,
  themeLayers,
  type ThemeId,
} from "@tesseract/protocol/themes";
import { detectColorDepth } from "./ansi";
import {
  EMPTY_TERMINAL_COLORS,
  EVERFOREST_HARD_FALLBACK,
  NVIM_THEME_ID,
  PALETTE_ENV,
  TERMINAL_BRIGHT_OFFSET,
  TERMINAL_COLOR_INDEX,
  TERMINAL_MIN_CONTRAST,
  TERMINAL_THEME_ID,
} from "./constants";
import type { ColorDepth, TerminalColors, TuiTheme, TuiThemeId } from "./types";

const PALETTE_WATCH_DEBOUNCE_MS = 150;
const NVIM_THEME_NAME = "Wallpaper / Everforest Hard";
const DEFAULT_THEME_CHOICE = { darkTheme: DEFAULT_THEME.dark, lightTheme: DEFAULT_THEME.light };
const TERMINAL_THEME_NAME = "Terminal (own background and colors)";
const LUA_ENTRY_RE =
  /(?:^|[{,;\s])(?:([a-zA-Z_][a-zA-Z0-9_]*)|\[["']([a-zA-Z_][a-zA-Z0-9_]*)["']\])\s*=\s*["'](#[0-9a-fA-F]{6})["']/g;

function stripLuaLineComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quote) {
      if (ch === "\\" && i + 1 < line.length) {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "-" && line[i + 1] === "-") {
      return line.slice(0, i);
    }
  }
  return line;
}

export function resolvePaletteFilePath(env: NodeJS.ProcessEnv = process.env, home: string = homedir()): string {
  const explicit = env[PALETTE_ENV]?.trim();
  if (explicit) return explicit;
  const stateHome = env.XDG_STATE_HOME?.trim() || join(home, ".local", "state");
  return join(stateHome, "quickshell", "user", "generated", "nvim-palette.lua");
}

export function parseLuaPalette(source: string): Partial<Record<string, string>> {
  const palette: Partial<Record<string, string>> = {};
  const cleaned = source.split(/\r?\n/).map(stripLuaLineComment).join("\n");
  LUA_ENTRY_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = LUA_ENTRY_RE.exec(cleaned)) !== null) {
    const key = match[1] ?? match[2];
    const hex = match[3];
    if (key && hex) {
      palette[key] = hex;
    }
  }
  return palette;
}

export function buildNvimTheme(depth: ColorDepth, paletteFile?: string): TuiTheme {
  let overrides: Partial<Record<string, string>> = {};
  const target = paletteFile ?? resolvePaletteFilePath();
  try {
    overrides = parseLuaPalette(readFileSync(target, "utf8"));
  } catch {
    overrides = {};
  }

  const pick = (key: keyof typeof EVERFOREST_HARD_FALLBACK): string =>
    overrides[key] ?? EVERFOREST_HARD_FALLBACK[key];

  const bgHex = pick("bg");
  const green = pick("green");
  const red = pick("red");
  const blue = pick("blue");
  const mode: "dark" | "light" = luminance(bgHex) > 0.5 ? "light" : "dark";
  const dark = mode === "dark";

  return {
    id: NVIM_THEME_ID,
    name: NVIM_THEME_NAME,
    mode,
    depth,
    bg: bgHex,
    canvas: bgHex,
    bgDim: pick("bg_dim"),
    surface: pick("bg1"),
    elevated: pick("bg_hl"),
    border: pick("gutter"),
    gutter: pick("gutter"),
    fg: pick("fg"),
    fgMuted: pick("silver"),
    fgDim: pick("comment"),
    accent: green,
    red,
    orange: pick("orange"),
    yellow: pick("yellow"),
    green,
    cyan: pick("aqua"),
    blue,
    purple: pick("purple"),
    diffAddBg: mix(bgHex, green, dark ? 0.16 : 0.14),
    diffDelBg: mix(bgHex, red, dark ? 0.16 : 0.14),
    diffAddWordBg: mix(bgHex, green, dark ? 0.34 : 0.28),
    diffDelWordBg: mix(bgHex, red, dark ? 0.34 : 0.28),
    diffHunkBg: mix(bgHex, blue, dark ? 0.16 : 0.12),
  };
}

export interface TerminalThemeOptions {
  darkTheme: ThemeId;
  lightTheme: ThemeId;
  colors?: TerminalColors;
  env?: NodeJS.ProcessEnv;
}

export function buildTerminalTheme(depth: ColorDepth, options: TerminalThemeOptions): TuiTheme {
  const colors = options.colors ?? EMPTY_TERMINAL_COLORS;
  const dark = colors.bg ? luminance(colors.bg) <= 0.5 : detectSystemDark(options.env ?? process.env);
  const base = buildTuiTheme(activeThemeId(options, dark), depth);
  const bg = colors.bg ?? base.bg;
  const fg = colors.fg ?? base.fg;
  const color = (role: keyof typeof TERMINAL_COLOR_INDEX): string => {
    const index = TERMINAL_COLOR_INDEX[role];
    const normal = colors.palette[index];
    const bright = colors.palette[index + TERMINAL_BRIGHT_OFFSET];
    if (!normal) return bright ?? base[role];
    if (!bright || contrast(normal, bg) >= TERMINAL_MIN_CONTRAST) return normal;
    return contrast(bright, bg) > contrast(normal, bg) ? bright : normal;
  };
  const red = color("red");
  const green = color("green");
  const yellow = color("yellow");
  const blue = color("blue");

  return {
    ...base,
    id: TERMINAL_THEME_ID,
    name: TERMINAL_THEME_NAME,
    bg,
    canvas: "",
    bgDim: "",
    surface: "",
    elevated: mix(bg, fg, dark ? 0.12 : 0.08),
    border: mix(bg, fg, 0.3),
    gutter: mix(bg, fg, 0.4),
    fg: colors.fg ?? "",
    fgMuted: mix(fg, bg, 0.25),
    fgDim: mix(fg, bg, 0.42),
    accent: blue,
    red,
    orange: mix(red, yellow, 0.5),
    yellow,
    green,
    cyan: color("cyan"),
    blue,
    purple: color("purple"),
    diffAddBg: mix(bg, green, dark ? 0.16 : 0.14),
    diffDelBg: mix(bg, red, dark ? 0.16 : 0.14),
    diffAddWordBg: mix(bg, green, dark ? 0.34 : 0.28),
    diffDelWordBg: mix(bg, red, dark ? 0.34 : 0.28),
    diffHunkBg: mix(bg, blue, dark ? 0.16 : 0.12),
  };
}

export function buildTuiTheme(
  themeId: TuiThemeId,
  depth: ColorDepth,
  options?: { paletteFile?: string; terminal?: TerminalThemeOptions },
): TuiTheme {
  if (themeId === TERMINAL_THEME_ID) {
    return buildTerminalTheme(depth, options?.terminal ?? DEFAULT_THEME_CHOICE);
  }
  if (themeId === NVIM_THEME_ID) {
    return buildNvimTheme(depth, options?.paletteFile);
  }
  const palette = themeById(themeId);
  const layers = themeLayers(palette);
  const dark = palette.mode === "dark";
  const bgHex = palette.background;

  return {
    id: palette.id,
    name: palette.name,
    mode: palette.mode,
    depth,
    bg: bgHex,
    canvas: bgHex,
    bgDim: palette.sunken,
    surface: layers.surface,
    elevated: layers.elevated,
    border: mix(bgHex, palette.textTertiary, dark ? 0.45 : 0.42),
    gutter: mix(bgHex, palette.textTertiary, dark ? 0.6 : 0.55),
    fg: palette.text,
    fgMuted: palette.textSecondary,
    fgDim: palette.textTertiary,
    accent: palette.accent,
    red: palette.red,
    orange: palette.orange,
    yellow: palette.yellow,
    green: palette.green,
    cyan: palette.cyan,
    blue: palette.blue,
    purple: palette.purple,
    diffAddBg: mix(bgHex, palette.green, dark ? 0.16 : 0.14),
    diffDelBg: mix(bgHex, palette.red, dark ? 0.16 : 0.14),
    diffAddWordBg: mix(bgHex, palette.green, dark ? 0.34 : 0.28),
    diffDelWordBg: mix(bgHex, palette.red, dark ? 0.34 : 0.28),
    diffHunkBg: mix(bgHex, palette.accent, dark ? 0.16 : 0.12),
  };
}

function detectSystemDark(env: NodeJS.ProcessEnv): boolean {
  const colorFgBg = env.COLORFGBG;
  if (colorFgBg) {
    const parts = colorFgBg.split(";");
    const bgIndex = Number.parseInt(parts[parts.length - 1] ?? "", 10);
    if (!Number.isNaN(bgIndex)) {
      if (bgIndex === 7 || bgIndex === 15) return false;
      if (bgIndex >= 0 && bgIndex <= 6) return true;
    }
  }
  return true;
}

export function resolveActiveTheme(input: {
  appearance: "system" | "light" | "dark";
  darkTheme: ThemeId;
  lightTheme: ThemeId;
  nvimTheme?: boolean;
  followNvimPalette?: boolean;
  terminalTheme?: boolean;
  terminalColors?: TerminalColors;
  override?: string;
  env?: NodeJS.ProcessEnv;
  depth?: ColorDepth;
}): TuiTheme {
  const env = input.env ?? process.env;
  const depth = input.depth ?? detectColorDepth(env);
  const paletteFile = resolvePaletteFilePath(env);

  const terminalOptions: TerminalThemeOptions = {
    darkTheme: input.darkTheme,
    lightTheme: input.lightTheme,
    colors: input.terminalColors,
    env,
  };

  if (input.override === TERMINAL_THEME_ID) {
    return buildTerminalTheme(depth, terminalOptions);
  }
  if (input.override === NVIM_THEME_ID) {
    return buildNvimTheme(depth, paletteFile);
  }
  if (input.override && isThemeId(input.override)) {
    return buildTuiTheme(input.override, depth, { paletteFile });
  }
  if (input.nvimTheme || input.followNvimPalette) {
    return buildNvimTheme(depth, paletteFile);
  }

  if (input.terminalTheme) {
    return buildTerminalTheme(depth, terminalOptions);
  }

  const dark =
    input.appearance === "dark"
      ? true
      : input.appearance === "light"
        ? false
        : detectSystemDark(env);
  const id = activeThemeId({ darkTheme: input.darkTheme, lightTheme: input.lightTheme }, dark);
  return buildTuiTheme(id, depth, { paletteFile });
}

export function listThemeChoices(): Array<{ id: TuiThemeId; name: string; mode: "dark" | "light" }> {
  const darkThemes = THEMES.filter((t) => t.mode === "dark").map((t) => ({ id: t.id, name: t.name, mode: t.mode }));
  const lightThemes = THEMES.filter((t) => t.mode === "light").map((t) => ({ id: t.id, name: t.name, mode: t.mode }));
  return [
    { id: TERMINAL_THEME_ID, name: TERMINAL_THEME_NAME, mode: "dark" },
    { id: NVIM_THEME_ID, name: NVIM_THEME_NAME, mode: "dark" },
    ...darkThemes,
    ...lightThemes,
  ];
}

export function watchPaletteFile(path: string, onChange: () => void): () => void {
  const dir = dirname(path);
  const target = basename(path);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const schedule = (): void => {
    if (closed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      if (!closed) onChange();
    }, PALETTE_WATCH_DEBOUNCE_MS);
  };

  try {
    const watcher = watch(dir, (_event, filename) => {
      if (!filename || filename === target) {
        schedule();
      }
    });
    watcher.on("error", () => {});
    return () => {
      closed = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      watcher.close();
    };
  } catch {
    return () => {
      closed = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
  }
}
