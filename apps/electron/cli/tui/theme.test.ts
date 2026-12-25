import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { THEME_IDS, mix } from "@tesseract/protocol/themes";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EVERFOREST_HARD_FALLBACK, NVIM_THEME_ID, PALETTE_ENV, TERMINAL_THEME_ID } from "./constants";
import {
  buildNvimTheme,
  buildTuiTheme,
  listThemeChoices,
  parseLuaPalette,
  resolveActiveTheme,
  resolvePaletteFilePath,
  watchPaletteFile,
} from "./theme";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "tesseract-theme-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.useRealTimers();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("resolvePaletteFilePath", () => {
  it("prefers TESSERACT_PALETTE_FILE, then XDG_STATE_HOME, then home", () => {
    expect(resolvePaletteFilePath({ [PALETTE_ENV]: "/home/me/custom.lua" }, "/home/me")).toBe("/home/me/custom.lua");
    expect(resolvePaletteFilePath({ XDG_STATE_HOME: "/home/me/state" }, "/home/me")).toBe(
      "/home/me/state/quickshell/user/generated/nvim-palette.lua",
    );
    expect(resolvePaletteFilePath({}, "/home/me")).toBe(
      "/home/me/.local/state/quickshell/user/generated/nvim-palette.lua",
    );
  });
});

describe("parseLuaPalette", () => {
  it("parses valid hex entries and ignores comments and non-hex expressions", () => {
    const lua = `
      -- bg = "#000000"
      return {
        bg = "#1e2326",
        fg = '#d3c6aa', -- comment with fg = "#ffffff"
        ["aqua"] = "#83c092",
        bad = os.execute("echo nope"),
        short = "#fff",
      }
    `;
    expect(parseLuaPalette(lua)).toEqual({
      bg: "#1e2326",
      fg: "#d3c6aa",
      aqua: "#83c092",
    });
  });
});

describe("buildNvimTheme and buildTuiTheme", () => {
  it("falls back to Everforest Hard when palette file is missing", () => {
    const theme = buildNvimTheme("truecolor", "/home/me/does-not-exist/nvim-palette.lua");
    expect(theme.id).toBe(NVIM_THEME_ID);
    expect(theme.mode).toBe("dark");
    expect(theme.bg).toBe(EVERFOREST_HARD_FALLBACK.bg);
    expect(theme.fg).toBe(EVERFOREST_HARD_FALLBACK.fg);
    expect(theme.diffAddBg).toBe(mix(EVERFOREST_HARD_FALLBACK.bg, EVERFOREST_HARD_FALLBACK.green, 0.16));
    expect(theme.diffDelBg).toBe(mix(EVERFOREST_HARD_FALLBACK.bg, EVERFOREST_HARD_FALLBACK.red, 0.16));
  });

  it("reads overrides from palette file and detects light mode", () => {
    const dir = makeTempDir();
    const file = join(dir, "nvim-palette.lua");
    writeFileSync(file, `return { bg = "#fdf6e3", fg = "#5c6a72", green = "#8da101", red = "#f85552" }\n`);
    const theme = buildNvimTheme("256", file);
    expect(theme.mode).toBe("light");
    expect(theme.depth).toBe("256");
    expect(theme.bg).toBe("#fdf6e3");
    expect(theme.green).toBe("#8da101");
    expect(theme.diffAddBg).toBe(mix("#fdf6e3", "#8da101", 0.14));
  });

  it("builds all protocol themes plus nvim", () => {
    const choices = listThemeChoices();
    expect(choices[0]).toMatchObject({ id: TERMINAL_THEME_ID });
    expect(choices[1]).toEqual({ id: NVIM_THEME_ID, name: "Wallpaper / Everforest Hard", mode: "dark" });
    expect(choices.length).toBe(THEME_IDS.length + 2);

    for (const id of THEME_IDS) {
      const t = buildTuiTheme(id, "truecolor");
      expect(t.id).toBe(id);
      expect(t.bg).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(t.diffAddBg).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(t.diffDelBg).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(t.diffHunkBg).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
    expect(buildTuiTheme(NVIM_THEME_ID, "none").id).toBe(NVIM_THEME_ID);
  });
});

describe("resolveActiveTheme", () => {
  it("handles override, nvim flags, appearance, and COLORFGBG", () => {
    expect(
      resolveActiveTheme({
        appearance: "dark",
        darkTheme: "graphite",
        lightTheme: "graphite-light",
        override: "tokyo-night",
        depth: "truecolor",
      }).id,
    ).toBe("tokyo-night");

    expect(
      resolveActiveTheme({
        appearance: "light",
        darkTheme: "graphite",
        lightTheme: "graphite-light",
        nvimTheme: true,
        env: { [PALETTE_ENV]: "/home/me/missing.lua" },
        depth: "truecolor",
      }).id,
    ).toBe(NVIM_THEME_ID);

    expect(
      resolveActiveTheme({
        appearance: "light",
        darkTheme: "graphite",
        lightTheme: "nord-light",
        depth: "truecolor",
      }).id,
    ).toBe("nord-light");

    expect(
      resolveActiveTheme({
        appearance: "system",
        darkTheme: "gruvbox-dark",
        lightTheme: "gruvbox-light",
        env: { COLORFGBG: "0;15" },
        depth: "truecolor",
      }).id,
    ).toBe("gruvbox-light");
  });
});

describe("terminal theme", () => {
  const input = {
    appearance: "dark",
    darkTheme: "graphite",
    lightTheme: "graphite-light",
    depth: "truecolor",
    terminalTheme: true,
    env: {},
  } as const;

  it("leaves the background to the terminal and uses its colors", () => {
    const theme = resolveActiveTheme({
      ...input,
      terminalColors: { bg: "#101418", fg: "#e0e0e0", palette: { 1: "#ff5555", 4: "#0000aa", 12: "#88aaff" } },
    });
    expect(theme).toMatchObject({ id: TERMINAL_THEME_ID, mode: "dark", bg: "#101418", canvas: "", bgDim: "", surface: "", fg: "#e0e0e0", red: "#ff5555", blue: "#88aaff" });
    expect(theme.green).toBe(buildTuiTheme("graphite", "truecolor").green);
  });

  it("follows a light terminal, falls back without replies, and yields to an override or nvim", () => {
    expect(resolveActiveTheme({ ...input, terminalColors: { bg: "#ffffff", fg: "#111111", palette: {} } }).mode).toBe("light");
    expect(resolveActiveTheme(input)).toMatchObject({ canvas: "", fg: "", mode: "dark" });
    expect(resolveActiveTheme({ ...input, override: "nord-light" }).id).toBe("nord-light");
    expect(resolveActiveTheme({ ...input, nvimTheme: true }).id).toBe(NVIM_THEME_ID);
  });
});

describe("watchPaletteFile", () => {
  it("returns safe no-op cleanup when directory is missing", () => {
    const stop = watchPaletteFile("/home/me/definitely-missing-dir-xyz/nvim-palette.lua", () => {});
    expect(() => stop()).not.toThrow();
  });

  it("debounces palette file updates and cleans up", async () => {
    const dir = makeTempDir();
    const file = join(dir, "nvim-palette.lua");
    writeFileSync(file, `return { bg = "#2b3339" }\n`);

    const onChange = vi.fn();
    const stop = watchPaletteFile(file, onChange);
    try {
      writeFileSync(file, `return { bg = "#1e2326" }\n`);
      writeFileSync(file, `return { bg = "#232a2e" }\n`);
      await new Promise((resolve) => setTimeout(resolve, 260));
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      stop();
    }
  });
});
