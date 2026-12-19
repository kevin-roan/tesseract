import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "../src/shared/themes/color";
import { activeThemeId, DEFAULT_THEME, resolveThemeId, THEMES, themesFor } from "../src/shared/themes/catalog";
import { inkOn, themeLayers, themeTokens } from "../src/shared/themes/tokens";

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return path.endsWith(".css") ? [path] : [];
  });
}

const RENDERER = join(import.meta.dirname, "../src/renderer");
const STATIC_TOKENS = new Set(readFileSync(join(RENDERER, "theme/tokens.css"), "utf8").match(/--to-[a-z0-9-]+(?=:)/g) ?? []);
const LAYOUT_PREFIXES = ["--to-pref-"];

describe("themes", () => {
  it("has unique ids and both modes", () => {
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length);
    expect(themesFor("dark").length).toBeGreaterThan(5);
    expect(themesFor("light").length).toBeGreaterThan(5);
  });

  it.each(THEMES.map((theme) => [theme.id, theme] as const))("%s keeps text readable", (_id, theme) => {
    const layers = themeLayers(theme);
    for (const background of [layers.background, layers.surface, layers.elevated]) {
      expect(contrast(theme.text, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.textSecondary, background)).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(inkOn(theme, theme.accent), theme.accent)).toBeGreaterThanOrEqual(3);
  });

  it("defines every color token the stylesheets use", () => {
    const defined = new Set([...STATIC_TOKENS, ...Object.keys(themeTokens(THEMES[0])).map((name) => `--to-${name}`)]);
    const used = new Set(cssFiles(RENDERER).flatMap((file) => readFileSync(file, "utf8").match(/var\(--to-[a-z0-9-]+[a-z0-9]/g) ?? []).map((ref) => ref.slice(4)));
    const missing = [...used].filter((name) => !defined.has(name) && !LAYOUT_PREFIXES.some((prefix) => name.startsWith(prefix)));
    expect(missing).toEqual([]);
  });

  it("falls back to the default theme of the right mode", () => {
    expect(resolveThemeId("nope", "dark")).toBe(DEFAULT_THEME.dark);
    expect(resolveThemeId("gruvbox-dark", "light")).toBe(DEFAULT_THEME.light);
    expect(activeThemeId({ darkTheme: "nord", lightTheme: "github-light" }, true)).toBe("nord");
    expect(activeThemeId({ darkTheme: "nord", lightTheme: "github-light" }, false)).toBe("github-light");
  });
});
