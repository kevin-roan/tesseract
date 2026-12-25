import { describe, expect, it } from "vitest";
import {
  bg,
  detectColorDepth,
  enterAltScreen,
  fg,
  leaveAltScreen,
  padEnd,
  padStart,
  paintDiff,
  sliceColumns,
  stripAnsi,
  style,
  truncate,
  visibleWidth,
  wrapText,
} from "./ansi";
import { ANSI } from "./constants";
import {
  clampScroll,
  fillLine,
  renderBadge,
  renderBox,
  renderInputLine,
  renderOverlay,
  renderScrollbar,
  renderSelectableList,
  renderStatusline,
  scrollPercentLabel,
} from "./primitives";
import { buildTuiTheme } from "./theme";

describe("detectColorDepth", () => {
  it("respects NO_COLOR and dumb terminals", () => {
    expect(detectColorDepth({ NO_COLOR: "1", COLORTERM: "truecolor" }, true)).toBe("none");
    expect(detectColorDepth({ TERM: "dumb", COLORTERM: "truecolor" }, true)).toBe("none");
    expect(detectColorDepth({ FORCE_COLOR: "0", COLORTERM: "truecolor" }, true)).toBe("none");
  });

  it("ignores empty NO_COLOR and detects truecolor vs 256", () => {
    expect(detectColorDepth({ NO_COLOR: "", COLORTERM: "truecolor" }, true)).toBe("truecolor");
    expect(detectColorDepth({ COLORTERM: "24bit" }, true)).toBe("truecolor");
    expect(detectColorDepth({ TERM: "xterm-kitty" }, true)).toBe("truecolor");
    expect(detectColorDepth({ TERM: "xterm-ghostty" }, true)).toBe("truecolor");
    expect(detectColorDepth({ TERM_PROGRAM: "WezTerm" }, true)).toBe("truecolor");
    expect(detectColorDepth({ TERM: "xterm-256color" }, true)).toBe("256");
    expect(detectColorDepth({}, true)).toBe("256");
  });

  it("returns none when not a TTY unless forced", () => {
    expect(detectColorDepth({ COLORTERM: "truecolor" }, false)).toBe("none");
    expect(detectColorDepth({ FORCE_COLOR: "3" }, false)).toBe("truecolor");
    expect(detectColorDepth({ FORCE_COLOR: "2" }, false)).toBe("256");
  });
});

describe("colors and style", () => {
  it("formats truecolor, 256-color, and none sequences", () => {
    expect(fg("#FF8000", "truecolor")).toBe("\x1b[38;2;255;128;0m");
    expect(bg("#102030", "truecolor")).toBe("\x1b[48;2;16;32;48m");
    expect(fg("#FF8000", "256")).toMatch(/^\x1b\[38;5;\d+m$/);
    expect(bg("#102030", "256")).toMatch(/^\x1b\[48;5;\d+m$/);
    expect(fg("#FF8000", "none")).toBe("");
    expect(bg("#102030", "none")).toBe("");
    expect(fg("not-a-hex", "truecolor")).toBe("");
  });

  it("styles text with attributes and strips cleanly", () => {
    const out = style("hello", {
      fg: "#a7c080",
      bg: "#2b3339",
      bold: true,
      dim: true,
      italic: true,
      underline: true,
      strike: true,
      inverse: true,
      depth: "truecolor",
    });
    expect(out.startsWith(ANSI.bold)).toBe(true);
    expect(out.endsWith(ANSI.reset)).toBe(true);
    expect(stripAnsi(out)).toBe("hello");
    expect(style("plain", { fg: "#a7c080", bold: true, depth: "none" })).toBe("plain");
    expect(style("", { fg: "#a7c080", depth: "truecolor" })).toBe("");
  });
});

describe("width, truncate, pad, slice, wrap", () => {
  it("measures ANSI, combining marks, CJK, and emoji widths", () => {
    expect(visibleWidth("abc")).toBe(3);
    expect(visibleWidth(style("abc", { fg: "#ff0000", depth: "truecolor" }))).toBe(3);
    expect(visibleWidth("e\u0301")).toBe(1);
    expect(visibleWidth("漢字")).toBe(4);
    expect(visibleWidth("🚀")).toBe(2);
    expect(visibleWidth("◆ ▸ • ✓ ○ ●")).toBe(11);
    expect(visibleWidth("👨‍👩‍👧")).toBe(2);
    expect(visibleWidth("❤️")).toBe(2);
  });

  it("truncates ANSI-safely and resets opened SGR", () => {
    const styled = style("hello world", { fg: "#7fbbb3", bold: true, depth: "truecolor" });
    const cut = truncate(styled, 6);
    expect(stripAnsi(cut)).toBe("hello…");
    expect(cut.endsWith(ANSI.reset)).toBe(true);
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("漢字test", 5)).toBe("漢字…");
    expect(truncate("abcdef", 1, "…")).toBe("…");
    expect(truncate("abcdef", 0)).toBe("");
  });

  it("pads start and end respecting visible width", () => {
    const s = style("hi", { fg: "#a7c080", depth: "truecolor" });
    expect(visibleWidth(padEnd(s, 6))).toBe(6);
    expect(visibleWidth(padStart(s, 6, "."))).toBe(6);
    expect(stripAnsi(padStart(s, 5, "."))).toBe("...hi");
    expect(visibleWidth(padEnd("漢字", 6))).toBe(6);
  });

  it("slices columns preserving active styles and handling wide chars", () => {
    const styled = style("abcdefgh", { fg: "#e67e80", depth: "truecolor" });
    const slice = sliceColumns(styled, 2, 4);
    expect(stripAnsi(slice)).toBe("cdef");
    expect(slice).toContain("\x1b[38;2;230;126;128m");
    expect(slice.endsWith(ANSI.reset)).toBe(true);

    expect(sliceColumns("漢字a", 1, 3)).toBe(" 字");
    expect(sliceColumns("a漢字", 0, 2)).toBe("a");
    expect(sliceColumns("abc", 0, 0)).toBe("");
  });

  it("wraps text by words and preserves styles across lines", () => {
    const styled = style("one two three four", { fg: "#7fbbb3", depth: "truecolor" });
    const lines = wrapText(styled, 8);
    expect(lines.map(stripAnsi)).toEqual(["one two", "three", "four"]);
    for (const line of lines) {
      expect(line).toContain("\x1b[38;2;127;187;179m");
      expect(line.endsWith(ANSI.reset)).toBe(true);
    }

    const hard = wrapText("abcdefghij", 4);
    expect(hard).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapText("a\n\nb", 10)).toEqual(["a", "", "b"]);
  });
});

describe("paintDiff and alt screen", () => {
  it("emits minimal diff wrapped in synchronized output", () => {
    expect(paintDiff(["a", "b"], ["a", "b"], 20, 2)).toBe("");
    const diff = paintDiff(["a", "b", "c"], ["a", "B", "c"], 20, 3);
    expect(diff.startsWith(ANSI.syncStart)).toBe(true);
    expect(diff.endsWith(ANSI.syncEnd)).toBe(true);
    expect(diff).toContain("\x1b[2;1HB");
    expect(diff).not.toContain("\x1b[1;1H");
    expect(diff).not.toContain("\x1b[3;1H");

    const shrunk = paintDiff(["row1", "row2"], ["row1"], 20, 2);
    expect(shrunk).toContain("\x1b[2;1H");
    expect(shrunk).toContain("\x1b[K");
  });

  it("returns alt-screen enter and leave sequences", () => {
    expect(enterAltScreen()).toContain(ANSI.altEnter);
    expect(enterAltScreen()).toContain(ANSI.mouseOn);
    expect(enterAltScreen()).toContain(ANSI.pasteOn);
    expect(leaveAltScreen()).toContain(ANSI.altLeave);
    expect(leaveAltScreen()).toContain(ANSI.cursorShow);
    expect(leaveAltScreen()).toContain(ANSI.mouseOff);
  });
});

describe("primitives", () => {
  const theme = buildTuiTheme("everforest-dark", "truecolor");

  it("renders fillLine, badge, box, statusline, scrollbar, and scroll labels", () => {
    const filled = fillLine(style("ok", { fg: theme.green, depth: "truecolor" }), 10, theme.surface, "truecolor");
    expect(visibleWidth(filled)).toBe(10);
    expect(filled.endsWith(ANSI.reset)).toBe(true);

    expect(stripAnsi(renderBadge("RUN", theme.accent, theme))).toBe(" RUN ");

    const box = renderBox(["hello", "world wide text"], 14, theme, { title: "Title", rightTitle: "R" });
    expect(box.length).toBe(4);
    for (const row of box) {
      expect(visibleWidth(row)).toBe(14);
    }
    expect(stripAnsi(box[0]!)).toContain("Title");
    expect(stripAnsi(box[0]!)).toContain("R");

    const status = renderStatusline(["left", "item"], ["right"], 20, theme);
    expect(visibleWidth(status)).toBe(20);
    expect(stripAnsi(status)).toContain("right");

    expect(scrollPercentLabel(0, 5, 10)).toBe("All");
    expect(scrollPercentLabel(0, 50, 10)).toBe("Top");
    expect(scrollPercentLabel(40, 50, 10)).toBe("Bot");
    expect(scrollPercentLabel(20, 50, 10)).toBe("50%");
    expect(clampScroll(-5, 50, 10)).toBe(0);
    expect(clampScroll(99, 50, 10)).toBe(40);

    const bar = renderScrollbar(100, 20, 0, 10, theme);
    expect(bar.length).toBe(10);
    expect(renderScrollbar(5, 10, 0, 4, theme)).toEqual([" ", " ", " ", " "]);
  });

  it("renders overlay, input line, and selectable list", () => {
    const base = Array.from({ length: 6 }, (_, i) => `base row ${i} padding`);
    const modal = renderBox(["modal"], 11, theme);
    const overlaid = renderOverlay(base, modal, 20, 6, theme);
    expect(overlaid.length).toBe(6);
    for (const row of overlaid) {
      expect(visibleWidth(row)).toBe(20);
    }
    expect(overlaid.map(stripAnsi).join("\n")).toContain("modal");

    const input = renderInputLine("secret", 3, 14, theme, { prefix: "> ", mask: true });
    expect(visibleWidth(input)).toBe(14);
    expect(stripAnsi(input)).toContain("••••••");

    const list = renderSelectableList(
      [
        { primary: "alpha", secondary: "one", badge: "OK", checked: true },
        { primary: "beta", active: true, checked: false },
      ],
      1,
      30,
      5,
      theme,
    );
    expect(list.length).toBe(2);
    expect(visibleWidth(list[0]!)).toBe(30);
    expect(visibleWidth(list[1]!)).toBe(30);
    expect(stripAnsi(list[1]!)).toContain("▸");
  });
});
