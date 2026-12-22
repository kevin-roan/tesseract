import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CODE_FONTS, DEFAULT_CODE_FONT, DEFAULT_INTERFACE_FONT, fontTokens, INTERFACE_FONTS } from "../src/shared/fonts";

const THEME = join(import.meta.dirname, "../src/renderer/theme");
const FACES = readFileSync(join(THEME, "fonts.css"), "utf8");
const TOKENS = readFileSync(join(THEME, "tokens.css"), "utf8");
const DECLARED = new Set([...FACES.matchAll(/font-family: "([^"]+)"/g)].map((match) => match[1]));

describe("fonts", () => {
  it("bundles every family the settings and the brand offer", () => {
    const families = [...INTERFACE_FONTS, ...CODE_FONTS].flatMap((font) => font.family ?? []);
    expect(["Sansation", ...families].filter((family) => !DECLARED.has(family))).toEqual([]);
    const files = [...FACES.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1] ?? "");
    expect(files.filter((file) => !existsSync(join(THEME, file)))).toEqual([]);
  });

  it("starts from the default fonts before the settings load", () => {
    for (const [token, stack] of Object.entries(fontTokens(DEFAULT_INTERFACE_FONT, DEFAULT_CODE_FONT))) {
      expect(TOKENS).toContain(`${token}: ${stack};`);
    }
  });

  it("uses Inter Display for headings only with Inter", () => {
    expect(fontTokens("inter", "system")["--to-font-display"]).toContain('"Inter Display"');
    expect(fontTokens("google-sans-flex", "system")["--to-font-display"]).not.toContain("Inter");
  });
});
