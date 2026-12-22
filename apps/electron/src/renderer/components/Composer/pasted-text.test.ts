import { describe, expect, it } from "vitest";
import { deletePastedToken, expandPastedText, pasteCollapsed } from "./pasted-text";

const script = (lines: number, word = "echo") => Array.from({ length: lines }, (_, index) => `${word} $& ${index}`).join("\n");

describe("pasted text", () => {
  it("leaves short pastes to the browser", () => {
    expect(pasteCollapsed("", 0, 0, script(3))).toBeNull();
  });

  it("collapses a long paste at the selection and expands it unchanged", () => {
    const edit = pasteCollapsed("see OLD now", 4, 7, script(130));
    expect(edit).toEqual({ text: "see [Pasted 130 lines] now", caret: 22 });
    expect(expandPastedText(edit!.text)).toBe(`see ${script(130)} now`);
  });

  it("counts characters for long text on few lines", () => {
    expect(pasteCollapsed("", 0, 0, "x".repeat(2400))?.text).toBe("[Pasted 2400 characters]");
  });

  it("normalizes line endings and ignores the trailing newline in the count", () => {
    const edit = pasteCollapsed("", 0, 0, `${script(40, "crlf").replaceAll("\n", "\r\n")}\r\n`);
    expect(edit?.text).toBe("[Pasted 40 lines]");
    expect(expandPastedText(edit!.text)).toBe(`${script(40, "crlf")}\n`);
  });

  it("numbers different pastes of the same length", () => {
    const first = pasteCollapsed("", 0, 0, script(50, "a"))!;
    const both = pasteCollapsed(first.text, first.caret, first.caret, script(50, "b"))!;
    expect(both.text).toBe("[Pasted 50 lines][Pasted 50 lines #2]");
    expect(expandPastedText(both.text)).toBe(script(50, "a") + script(50, "b"));
  });

  it("opens the token when the same text is pasted again", () => {
    const first = pasteCollapsed("", 0, 0, script(60))!;
    expect(pasteCollapsed(first.text, first.caret, first.caret, script(60))?.text).toBe(script(60));
  });

  it("deletes a token as a whole and leaves typed lookalikes alone", () => {
    const { text, caret } = pasteCollapsed("a ", 2, 2, script(70))!;
    expect(deletePastedToken(text, caret, "Backspace")).toEqual({ text: "a ", caret: 2 });
    expect(deletePastedToken(text, 2, "Delete")).toEqual({ text: "a ", caret: 2 });
    expect(deletePastedToken(text, 2, "Backspace")).toBeNull();
    expect(deletePastedToken("[Pasted 9999 lines]", 19, "Backspace")).toBeNull();
    expect(expandPastedText("[Pasted 9999 lines]")).toBe("[Pasted 9999 lines]");
  });
});
