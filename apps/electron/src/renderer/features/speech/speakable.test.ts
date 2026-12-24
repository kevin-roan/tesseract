import { describe, expect, it } from "vitest";
import { MAX_SPOKEN_LENGTH } from "./constants";
import { toSentences } from "./speakable";

describe("toSentences", () => {
  it("reads markdown as plain sentences", () => {
    expect(toSentences("## What changed\nI **fixed** the `parser`. It works\nnow.\n\n---\n\nSee [the docs](https://a.dev) or https://b.dev/x")).toEqual([
      "What changed.",
      "I fixed the parser.",
      "It works now.",
      "See the docs or link.",
    ]);
  });

  it("names code blocks and reads lists and tables", () => {
    expect(toSentences("```ts\nconst a = 1;\n```\n\n1. First\n2. Second\n\n- [x] Tests\n- [ ] Docs\n\n| Host | Accel |\n|---|---|\n| Linux | KVM |")).toEqual([
      "Code block, ts.",
      "1, First.",
      "2, Second.",
      "Done: Tests.",
      "To do: Docs.",
      "Host, Accel.",
      "Linux, KVM.",
    ]);
  });

  it("splits long sentences without losing words", () => {
    const text = `${"word ".repeat(300).trim()}.`;
    const pieces = toSentences(text);
    expect(pieces.length).toBeGreaterThan(3);
    expect(pieces.every((piece) => piece.length <= MAX_SPOKEN_LENGTH)).toBe(true);
    expect(pieces.join(" ")).toBe(text);
  });

  it("has nothing to say for text without words", () => {
    expect(toSentences("---\n\n…")).toEqual([]);
  });
});
