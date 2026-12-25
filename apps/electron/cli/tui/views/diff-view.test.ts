import { describe, expect, it } from "vitest";
import { visibleWidth } from "../ansi";
import {
  applyDiffPayload,
  createDiffState,
  handleDiffKey,
  markDiffReviewed,
  selectDiffFile,
  toggleDiffFiles,
  toggleDiffFocus,
  toggleDiffLayout,
} from "../hooks/use-diff";
import type { KeyEvent, TuiTheme } from "../types";
import { renderDiffView } from "./diff-view";

const THEME: TuiTheme = {
  id: "test-dark",
  name: "Test Dark",
  mode: "dark",
  depth: "truecolor",
  bg: "#2b3339",
  canvas: "#2b3339",
  bgDim: "#232a2e",
  surface: "#323c41",
  elevated: "#3a454a",
  border: "#445055",
  gutter: "#445055",
  fg: "#d3c6aa",
  fgMuted: "#9da9a0",
  fgDim: "#7a8478",
  accent: "#a7c080",
  red: "#e67e80",
  orange: "#e69875",
  yellow: "#ddbc7f",
  green: "#a7c080",
  cyan: "#83c092",
  blue: "#7fbbb3",
  purple: "#d699b6",
  diffAddBg: "#314233",
  diffDelBg: "#493236",
  diffAddWordBg: "#425e42",
  diffDelWordBg: "#6a3d42",
  diffHunkBg: "#323d43",
};

const PATCH = [
  "diff --git a/src/index.ts b/src/index.ts",
  "--- a/src/index.ts",
  "+++ b/src/index.ts",
  "@@ -1,4 +1,4 @@ export function main()",
  " const title = \"northwind\";",
  "-const retries = 2;",
  "+const retries = 5;",
  " export default title;",
  "diff --git a/src/util.ts b/src/util.ts",
  "new file mode 100644",
  "--- /dev/null",
  "+++ b/src/util.ts",
  "@@ -0,0 +1,2 @@",
  "+export const ok = true;",
  "+export const slug = \"retail-app\";",
].join("\n");

function stripAnsi(input: string): string {
  return input.replace(/\x1b\[[0-9;]*m/g, "");
}

function key(name: string, extra: Partial<KeyEvent> = {}): KeyEvent {
  return { raw: name, name, ctrl: false, alt: false, shift: false, meta: false, ...extra };
}

function populatedState() {
  return applyDiffPayload(createDiffState("split"), {
    patch: PATCH,
    truncated: false,
    branch: "main",
    ahead: 2,
    behind: 1,
    source: "working",
  });
}

describe("use-diff state and key handling", () => {
  it("toggles layout, files panel, and focus cleanly", () => {
    let state = populatedState();
    expect(state.layout).toBe("split");
    state = toggleDiffLayout({ ...state, patchScroll: 4 });
    expect(state.layout).toBe("unified");
    expect(state.patchScroll).toBe(0);

    expect(state.focus).toBe("patch");
    state = toggleDiffFocus(state);
    expect(state.focus).toBe("files");

    state = toggleDiffFiles(state);
    expect(state.showFiles).toBe(false);
    expect(state.focus).toBe("patch");
  });

  it("marks files reviewed and advances to the next unreviewed file", () => {
    let state = populatedState();
    state = markDiffReviewed(state, true);
    expect(state.reviewed.has("src/index.ts")).toBe(true);
    expect(state.selectedIndex).toBe(1);

    state = markDiffReviewed(state, true);
    expect(state.reviewed.has("src/util.ts")).toBe(true);
    expect(state.selectedIndex).toBe(1);

    state = markDiffReviewed(state, true);
    expect(state.reviewed.has("src/util.ts")).toBe(false);
  });

  it("handles navigation, gg/G, layout, source, git actions, and mouse wheel keys", () => {
    let state = populatedState();

    const toggled = handleDiffKey(state, key("v"), 10);
    expect(toggled.action).toBe("layout-changed");
    expect(toggled.state.layout).toBe("unified");

    expect(handleDiffKey(state, key("d"), 10).action).toBe("toggle-source");
    expect(handleDiffKey(state, key("r"), 10).action).toBe("refresh");
    expect(handleDiffKey(state, key("c"), 10).action).toBe("commit");
    expect(handleDiffKey(state, key("s"), 10).action).toBe("push");
    expect(handleDiffKey(state, key("l"), 10).action).toBe("pull");
    expect(handleDiffKey(state, key("q"), 10).action).toBe("close");
    expect(handleDiffKey(state, key("escape"), 10).action).toBe("close");

    state = handleDiffKey(state, key("n"), 10).state;
    expect(state.selectedIndex).toBe(1);
    state = handleDiffKey(state, key("p"), 10).state;
    expect(state.selectedIndex).toBe(0);

    state = handleDiffKey(state, key("h"), 10).state;
    expect(state.focus).toBe("files");
    state = handleDiffKey(state, key("j"), 10).state;
    expect(state.selectedIndex).toBe(1);
    state = handleDiffKey(state, key("k"), 10).state;
    expect(state.selectedIndex).toBe(0);

    state = handleDiffKey(state, key("tab"), 10).state;
    expect(state.focus).toBe("patch");

    state = handleDiffKey(state, key("G", { shift: true }), 2).state;
    expect(state.patchScroll).toBeGreaterThan(0);

    const g1 = handleDiffKey(state, key("g"), 2);
    expect(g1.state.patchScroll).toBeGreaterThan(0);
    const g2 = handleDiffKey(g1.state, key("g"), 2);
    expect(g2.state.patchScroll).toBe(0);

    const wheel = handleDiffKey(
      state,
      key("mouse", { mouse: { kind: "wheel_down", button: 65, x: 50, y: 5 } }),
      2,
      { sidebarWidth: 28 },
    );
    expect(wheel.handled).toBe(true);
    expect(wheel.state.patchScroll).toBeGreaterThan(0);
  });
});

describe("renderDiffView", () => {
  it("renders exact height in split mode with sidebar, branch, intraline markers, and reviewed badge", () => {
    const state = selectDiffFile(markDiffReviewed(populatedState(), false), 0);
    const lines = renderDiffView(state, "northwind", {
      width: 120,
      height: 18,
      theme: THEME,
      tick: 0,
      incognito: false,
    });
    expect(lines).toHaveLength(18);
    for (const line of lines) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(120);
    }
    const plain = stripAnsi(lines.join("\n"));
    expect(plain).toContain("DIFF VIEW");
    expect(plain).toContain("northwind");
    expect(plain).toContain("(main ↑2 ↓1)");
    expect(plain).toContain("split");
    expect(plain).toContain("src/index.ts");
    expect(plain).toContain("src/util.ts");
    expect(plain).toContain("reviewed");
    expect(plain).toContain("1/2 rev");
    expect(plain).toContain("const retries = 2;");
    expect(plain).toContain("const retries = 5;");
  });

  it("renders unified mode and falls back from split when patch pane is narrow", () => {
    const unifiedState = toggleDiffLayout(populatedState());
    const unifiedLines = renderDiffView(unifiedState, "retail-app", {
      width: 100,
      height: 14,
      theme: THEME,
      tick: 0,
      incognito: false,
    });
    expect(unifiedLines).toHaveLength(14);
    expect(stripAnsi(unifiedLines[0]!)).toContain("unified");

    const sidebarFallbackLines = renderDiffView(populatedState(), "retail-app", {
      width: 88,
      height: 14,
      theme: THEME,
      tick: 0,
      incognito: false,
    });
    expect(sidebarFallbackLines).toHaveLength(14);
    for (const line of sidebarFallbackLines) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(88);
    }
    expect(stripAnsi(sidebarFallbackLines[0]!)).toContain("unified");
    expect(stripAnsi(sidebarFallbackLines.join("\n"))).toContain("FILES (2)");

    const narrowSplitLines = renderDiffView(populatedState(), "retail-app", {
      width: 58,
      height: 14,
      theme: THEME,
      tick: 0,
      incognito: false,
    });
    expect(narrowSplitLines).toHaveLength(14);
    for (const line of narrowSplitLines) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(58);
    }
    const narrowPlain = stripAnsi(narrowSplitLines.join("\n"));
    expect(narrowPlain).not.toContain("FILES (2)");
    expect(narrowPlain).toMatch(/\s+2\s+│\s+-\s+const retries = 2;/);
    expect(narrowPlain).toMatch(/\s+2\s+│\s+\+\s+const retries = 5;/);
  });

  it("renders loading, error, empty, and binary states at exact height", () => {
    const ctx = { width: 90, height: 12, theme: THEME, tick: 1, incognito: false };

    const loading = renderDiffView({ ...createDiffState(), loading: true }, "northwind", ctx);
    expect(loading).toHaveLength(12);
    expect(stripAnsi(loading.join("\n"))).toContain("Loading diff");

    const errored = renderDiffView({ ...createDiffState(), error: "Not a git repo" }, "northwind", ctx);
    expect(errored).toHaveLength(12);
    expect(stripAnsi(errored.join("\n"))).toContain("Not a git repo");

    const empty = renderDiffView(createDiffState(), "northwind", ctx);
    expect(empty).toHaveLength(12);
    expect(stripAnsi(empty.join("\n"))).toContain("No changes to display.");

    const binaryState = applyDiffPayload(createDiffState(), {
      patch: "diff --git a/a.png b/a.png\nBinary files a/a.png and b/a.png differ\n",
      truncated: false,
      source: "working",
    });
    const binary = renderDiffView(binaryState, "northwind", ctx);
    expect(binary).toHaveLength(12);
    expect(stripAnsi(binary.join("\n"))).toContain("Binary file");
  });
});
