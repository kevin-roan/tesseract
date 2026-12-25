import { describe, expect, it } from "vitest";
import { createKeyDecoder, isKey, isPrintable, parseKeys } from "./keys";

describe("parseKeys", () => {
  it("parses ASCII, uppercase, space, enter, tab, backspace, escape", () => {
    expect(parseKeys("a")).toEqual([
      { raw: "a", name: "a", ctrl: false, alt: false, shift: false, meta: false },
    ]);
    expect(parseKeys("A")[0]).toMatchObject({ raw: "A", name: "a", shift: true, ctrl: false });
    expect(parseKeys(" ")[0]).toMatchObject({ raw: " ", name: "space" });
    expect(parseKeys("\r")[0]).toMatchObject({ name: "return" });
    expect(parseKeys("\n")[0]).toMatchObject({ name: "return" });
    expect(parseKeys("\r\n")).toHaveLength(1);
    expect(parseKeys("\t")[0]).toMatchObject({ name: "tab", shift: false });
    expect(parseKeys("\x1b[Z")[0]).toMatchObject({ name: "tab", shift: true });
    expect(parseKeys("\x7f")[0]).toMatchObject({ name: "backspace" });
    expect(parseKeys("\x08")[0]).toMatchObject({ name: "backspace" });
    expect(parseKeys("\x1b")[0]).toMatchObject({ name: "escape" });
  });

  it("parses Ctrl+A..Z including Ctrl+X", () => {
    expect(parseKeys("\x01")[0]).toMatchObject({ name: "a", ctrl: true });
    expect(parseKeys("\x18")[0]).toMatchObject({ name: "x", ctrl: true });
    expect(parseKeys("\x1a")[0]).toMatchObject({ name: "z", ctrl: true });
    expect(parseKeys("\x0e")[0]).toMatchObject({ name: "n", ctrl: true });
    expect(parseKeys("\x00")[0]).toMatchObject({ name: "space", ctrl: true });
  });

  it("parses CSI and SS3 navigation and function keys", () => {
    expect(parseKeys("\x1b[A")[0]).toMatchObject({ name: "up" });
    expect(parseKeys("\x1b[B")[0]).toMatchObject({ name: "down" });
    expect(parseKeys("\x1b[C")[0]).toMatchObject({ name: "right" });
    expect(parseKeys("\x1b[D")[0]).toMatchObject({ name: "left" });
    expect(parseKeys("\x1b[H")[0]).toMatchObject({ name: "home" });
    expect(parseKeys("\x1b[F")[0]).toMatchObject({ name: "end" });
    expect(parseKeys("\x1b[5~")[0]).toMatchObject({ name: "pageup" });
    expect(parseKeys("\x1b[6~")[0]).toMatchObject({ name: "pagedown" });
    expect(parseKeys("\x1b[3~")[0]).toMatchObject({ name: "delete" });
    expect(parseKeys("\x1bOA")[0]).toMatchObject({ name: "up" });
    expect(parseKeys("\x1bOP")[0]).toMatchObject({ name: "f1" });
    expect(parseKeys("\x1b[15~")[0]).toMatchObject({ name: "f5" });
    expect(parseKeys("\x1b[1;5C")[0]).toMatchObject({ name: "right", ctrl: true });
  });

  it("parses Alt combos, kitty CSI u, and modifyOtherKeys", () => {
    expect(parseKeys("\x1bx")[0]).toMatchObject({ name: "x", alt: true, shift: false });
    expect(parseKeys("\x1b\r")[0]).toMatchObject({ name: "return", alt: true });
    expect(parseKeys("\x1b[1;3A")[0]).toMatchObject({ name: "up", alt: true });
    expect(parseKeys("\x1b[1;3B")[0]).toMatchObject({ name: "down", alt: true });
    expect(parseKeys("\x1b\x1b[A")[0]).toMatchObject({ name: "up", alt: true });

    expect(parseKeys("\x1b[13;2u")[0]).toMatchObject({ name: "return", shift: true, ctrl: false });
    expect(parseKeys("\x1b[13;5u")[0]).toMatchObject({ name: "return", ctrl: true, shift: false });
    expect(parseKeys("\x1b[27;2;13~")[0]).toMatchObject({ name: "return", shift: true });
    expect(parseKeys("\x1b[27;5;13~")[0]).toMatchObject({ name: "return", ctrl: true });
  });

  it("parses bracketed paste and SGR mouse events", () => {
    const pasted = parseKeys("\x1b[200~hello\nworld\x1b[201~x");
    expect(pasted).toHaveLength(2);
    expect(pasted[0]).toMatchObject({ name: "paste", paste: "hello\nworld" });
    expect(pasted[1]).toMatchObject({ name: "x" });

    expect(parseKeys("\x1b[<64;12;8M")[0]).toMatchObject({
      name: "mouse",
      mouse: { kind: "wheel_up", button: 64, x: 12, y: 8 },
    });
    expect(parseKeys("\x1b[<65;12;8M")[0]).toMatchObject({
      name: "mouse",
      mouse: { kind: "wheel_down", button: 65, x: 12, y: 8 },
    });
    expect(parseKeys("\x1b[<0;5;3M")[0]).toMatchObject({
      name: "mouse",
      mouse: { kind: "press", button: 0, x: 5, y: 3 },
    });
    expect(parseKeys("\x1b[<0;5;3m")[0]).toMatchObject({
      name: "mouse",
      mouse: { kind: "release", button: 0, x: 5, y: 3 },
    });
  });
});

describe("createKeyDecoder", () => {
  it("buffers split escape sequences and flushes lone ESC", () => {
    const decoder = createKeyDecoder({ escapeTimeoutMs: 40 });
    expect(decoder.push("\x1b")).toEqual([]);
    expect(decoder.push("[")).toEqual([]);
    expect(decoder.push("A")).toMatchObject([{ name: "up" }]);

    expect(decoder.push("\x1b")).toEqual([]);
    expect(decoder.flush()).toMatchObject([{ name: "escape" }]);
    expect(decoder.flush()).toEqual([]);
  });

  it("buffers incomplete bracketed paste and split UTF-8 bytes", () => {
    const decoder = createKeyDecoder();
    expect(decoder.push("\x1b[200~part1 ")).toEqual([]);
    expect(decoder.push("part2\x1b[201~")).toMatchObject([{ name: "paste", paste: "part1 part2" }]);

    const emoji = Buffer.from("🚀", "utf8");
    expect(decoder.push(emoji.subarray(0, 2))).toEqual([]);
    expect(decoder.push(emoji.subarray(2))).toMatchObject([{ raw: "🚀", name: "🚀" }]);
  });
});

describe("terminal color replies", () => {
  it("swallows late OSC replies, whole or split, and keeps Alt+]", () => {
    expect(parseKeys("\x1b]11;rgb:1010/1414/1818\x1b\\a")).toMatchObject([{ name: "a" }]);
    const decoder = createKeyDecoder();
    expect(decoder.push("\x1b]4;1;rgb:ff")).toEqual([]);
    expect(decoder.push("/00/00\x07b")).toMatchObject([{ name: "b" }]);
    expect(parseKeys("\x1b]")).toMatchObject([{ name: "]", alt: true }]);
  });
});

describe("isKey and isPrintable", () => {
  it("matches key specs and distinguishes printable events", () => {
    const ctrlX = parseKeys("\x18")[0]!;
    expect(isKey(ctrlX, { name: "x", ctrl: true })).toBe(true);
    expect(isKey(ctrlX, { name: "x" })).toBe(false);
    expect(isPrintable(ctrlX)).toBe(false);

    const enter = parseKeys("\r")[0]!;
    expect(isKey(enter, { name: "return" })).toBe(true);
    expect(isKey(enter, { name: "enter" })).toBe(true);
    expect(isPrintable(enter)).toBe(false);

    const letter = parseKeys("q")[0]!;
    expect(isPrintable(letter)).toBe(true);
    expect(isPrintable(parseKeys(" ")[0]!)).toBe(true);
    expect(isPrintable(parseKeys("🚀")[0]!)).toBe(true);
    expect(isPrintable(parseKeys("\x1b[200~hi\x1b[201~")[0]!)).toBe(false);
    expect(isPrintable(parseKeys("\x1b[<64;1;1M")[0]!)).toBe(false);
  });
});
