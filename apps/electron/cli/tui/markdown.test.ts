import { describe, expect, it } from "vitest";
import { stripAnsi, visibleWidth } from "./ansi";
import { renderMarkdown } from "./markdown";
import { buildTuiTheme } from "./theme";

const theme = buildTuiTheme("everforest-dark", "truecolor");
const plainTheme = buildTuiTheme("everforest-dark", "none");

describe("renderMarkdown", () => {
  it("returns empty list for empty source", () => {
    expect(renderMarkdown("", 40, theme)).toEqual([]);
  });

  it("renders headings, bold, italic, strikethrough, inline code, and links", () => {
    const lines = renderMarkdown(
      "# Title\n\n**bold** __also__ *em* _it_ ~~old~~ `code` [docs](https://example.com)",
      80,
      theme,
    );
    const plain = lines.map(stripAnsi).join("\n");
    expect(plain).toContain("Title");
    expect(plain).toContain("bold");
    expect(plain).toContain("also");
    expect(plain).toContain("em");
    expect(plain).toContain("it");
    expect(plain).toContain("old");
    expect(plain).toContain("code");
    expect(plain).toContain("docs (https://example.com)");
    expect(lines.join("")).toContain("\x1b[1m");
    expect(lines.join("")).toContain("\x1b[3m");
    expect(lines.join("")).toContain("\x1b[9m");
    expect(lines.join("")).toContain("\x1b[4m");
  });

  it("renders fenced code blocks and handles unclosed streaming fences", () => {
    const closed = renderMarkdown("```ts\nconst x = 1;\n```", 30, theme);
    expect(closed.length).toBe(3);
    expect(stripAnsi(closed[0]!)).toContain("ts");
    expect(stripAnsi(closed[1]!)).toContain("const x = 1;");
    for (const line of closed) {
      expect(visibleWidth(line)).toBe(30);
    }

    const streaming = renderMarkdown("```bash\necho hi\nstill typing", 28, theme);
    expect(streaming.length).toBe(4);
    expect(stripAnsi(streaming[0]!)).toContain("bash");
    expect(stripAnsi(streaming[1]!)).toContain("echo hi");
    expect(stripAnsi(streaming[2]!)).toContain("still typing");
    for (const line of streaming) {
      expect(visibleWidth(line)).toBe(28);
    }
  });

  it("renders lists, task checkboxes, blockquotes, horizontal rules, and tables", () => {
    const md = [
      "- bullet item",
      "1. numbered item",
      "- [x] done task",
      "- [ ] open task",
      "> quoted text",
      "---",
      "| Name | Status |",
      "| :--- | ---: |",
      "| northwind | ok |",
    ].join("\n");

    const lines = renderMarkdown(md, 40, plainTheme);
    const joined = lines.join("\n");
    expect(joined).toContain("• bullet item");
    expect(joined).toContain("1. numbered item");
    expect(joined).toContain("[x] done task");
    expect(joined).toContain("[ ] open task");
    expect(joined).toContain("▌ quoted text");
    expect(joined).toContain("─".repeat(40));
    expect(joined).toContain("Name");
    expect(joined).toContain("northwind");
    expect(joined).toContain("┼");
    for (const line of lines) {
      expect(visibleWidth(line)).toBeLessThanOrEqual(40);
    }
  });

  it("preserves intraword underscores and unclosed inline markers", () => {
    const lines = renderMarkdown("foo_bar_baz and **unclosed", 40, plainTheme);
    expect(lines).toEqual(["foo_bar_baz and **unclosed"]);
  });
});
