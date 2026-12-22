import { describe, expect, it } from "vitest";
import type { VimState } from "../types";
import { createVimState, pressKey, syncState } from "./engine";

const NAMED: Record<string, string> = { "<Esc>": "Escape", "<C-r>": "Ctrl+r", "<C-a>": "Ctrl+a", "<BS>": "Backspace" };

/** Presses keys written like a Vim mapping; plain keys type in insert mode as the browser would. */
function press(start: VimState, keys: string): VimState {
  let state = start;
  for (const part of keys.match(/<[A-Z][\w-]*>|./gsu) ?? []) {
    const key = NAMED[part] ?? part;
    const { state: next, handled } = pressKey(state, key);
    state = handled ? next : syncState(state, state.text.slice(0, state.cursor) + key + state.text.slice(state.cursor), state.cursor + key.length, false);
  }
  return state;
}

/** The cursor is written as `|` before its character. */
function field(marked: string, multiline = true): VimState {
  return createVimState(marked.replace("|", ""), Math.max(0, marked.indexOf("|")), { multiline, mode: "normal" });
}

const shown = ({ text, cursor }: VimState) => `${text.slice(0, cursor)}|${text.slice(cursor)}`;
const run = (marked: string, keys: string, multiline = true) => shown(press(field(marked, multiline), keys));

describe("vim motions", () => {
  it.each([
    ["|foo bar.baz", "w", "foo |bar.baz"],
    ["|foo bar.baz", "2w", "foo bar|.baz"],
    ["|foo bar.baz", "W", "foo |bar.baz"],
    ["|foo bar", "2e", "foo ba|r"],
    ["foo ba|r", "b", "foo |bar"],
    ["foo ba|r", "ge", "fo|o bar"],
    ["  foo ba|r", "0", "|  foo bar"],
    ["  foo ba|r", "^", "  |foo bar"],
    ["|foo bar", "$", "foo ba|r"],
    ["abc|d\nx\nefgh", "jj", "abcd\nx\nefg|h"],
    ["|one\ntwo\nthree", "G", "one\ntwo\n|three"],
    ["|one\ntwo\nthree", "2G", "one\n|two\nthree"],
    ["one\ntwo\n|three", "gg", "|one\ntwo\nthree"],
    ["|a,b,c", "f,;", "a,b|,c"],
    ["|a,b,c", "t,;", "a,|b,c"],
    ["a,b,|c", "2F,,", "a,b|,c"],
    ["|one\ntwo\n\nthree", "}", "one\ntwo\n|\nthree"],
    ["one\n\ntwo\nthre|e", "{", "one\n|\ntwo\nthree"],
    ["|a (b) c", "%", "a (b|) c"],
    ["|👍🏽 ok", "l", "👍🏽| ok"],
  ])("%j %s", (before, keys, after) => expect(run(before, keys)).toBe(after));
});

describe("vim operators", () => {
  it.each([
    ["|foo bar baz", "dw", "|bar baz"],
    ["|foo bar baz", "2dw", "|baz"],
    ["|foo bar baz", "d2w", "|baz"],
    ["|foo bar", "cwnew<Esc>", "ne|w bar"],
    ["one\n|two\nthree", "dd", "one\n|three"],
    ["one\ntw|o", "dd", "on|e"],
    ["foo |bar baz", "D", "foo| "],
    ["foo |bar baz", "Cx<Esc>", "foo |x"],
    ["foo b|ar", "diw", "foo| "],
    ["foo b|ar baz", "daw", "foo |baz"],
    ['say "a |b" now', 'ci"x<Esc>', 'say "|x" now'],
    ["f(a, |b)", "di(", "f(|)"],
    ["f(a, |b)", "dab", "|f"],
    ["|a\nb\n\nc", "dap", "|c"],
    ["|one\ntwo", ">>", "|  one\ntwo"],
    ["  on|e", "<<", "on|e"],
    ["|foo bar", "gUiw", "|FOO bar"],
    ["|foo", "g~~", "|FOO"],
    ["|abc", "x", "|bc"],
    ["|abc", "2x", "|c"],
    ["ab|c", "X", "a|c"],
    ["|abc", "sx<Esc>", "|xbc"],
    ["a|bc", "Sx<Esc>", "|x"],
    ["|abc", "rz", "|zbc"],
    ["|abc", "2~", "AB|c"],
    ["|one\n  two", "J", "one| two"],
    ["|one\n  two", "gJ", "one|  two"],
    ["|ab cd", "ylp", "a|ab cd"],
    ["|one\ntwo", "yyp", "one\n|one\ntwo"],
    ["one\n|two", "ddP", "|two\none"],
    ["|abc", "3ix<Esc>", "xx|xabc"],
    ["|one", "otwo<Esc>", "one\ntw|o"],
    ["|one", "Otwo<Esc>", "tw|o\none"],
    ["  o|ne", "Ix<Esc>", "  |xone"],
    ["|one", "Ax<Esc>", "one|x"],
    ["|abcd", "Rxy<Esc>", "x|ycd"],
    ["|abcd", "Rxy<BS><Esc>", "|xbcd"],
  ])("%j %s", (before, keys, after) => expect(run(before, keys)).toBe(after));

  it("keeps `x` out of the register", () => expect(run("foo b|ar", "yiwxP")).toBe("foo ba|rar"));

  it("reports what was yanked, with a break for lines", () => {
    expect(pressKey(pressKey(field("|one\ntwo"), "y").state, "y").yanked).toBe("one\n");
    expect(pressKey(pressKey(field("|one two"), "d").state, "w").yanked).toBeNull();
  });
});

describe("vim undo and repeat", () => {
  it.each([
    ["|foo bar baz", "dw.", "|baz"],
    ["|a a a", "cwxy<Esc>w.", "xy x|y a"],
    ["|one\ntwo", "A!<Esc>j.", "one!\ntwo|!"],
    ["|abc", "xxu", "|bc"],
    ["|abc", "xxuu<C-r>", "|bc"],
    ["|abc", "ihello<Esc>u", "|abc"],
    ["|abcdef", "vld.", "|ef"],
    ["|foo bar", "ysiw)W.", "(foo) |(bar)"],
  ])("%j %s", (before, keys, after) => expect(run(before, keys)).toBe(after));

  it("undoes the text typed before the first Escape", () => {
    const typed = press(createVimState("", 0, { multiline: true }), "hey<Esc>");
    expect(shown(typed)).toBe("he|y");
    expect(press(typed, "u").text).toBe("");
  });
});

describe("vim visual mode", () => {
  it.each([
    ["|foo bar", "ved", "| bar"],
    ["|foo bar", "vwoy", "|foo bar"],
    ["|one\ntwo\nthree", "Vjd", "|three"],
    ["foo |bar", "viwU", "foo |BAR"],
    ["|foo bar", "yiwwviwp", "foo fo|o"],
    ["a |foo b", 'viwS"', 'a |"foo" b'],
    ["|one\ntwo", "Vj>", "|  one\n  two"],
    ["one\nt|wo", "<C-a>d", "|"],
    ["|f(a, b)", "f,vibd", "f(|)"],
    ["|abc", "vlrx", "|xxc"],
  ])("%j %s", (before, keys, after) => expect(run(before, keys)).toBe(after));
});

describe("vim surround", () => {
  it.each([
    ["|foo bar", "ysiw)", "|(foo) bar"],
    ["|foo bar", "ysiw(", "|( foo ) bar"],
    ["  fo|o bar", 'yss"', '  |"foo bar"'],
    ["(fo|o)", "ds)", "|foo"],
    ["( fo|o )", "ds(", "|foo"],
    ['"fo|o"', "cs\"'", "|'foo'"],
    ["(fo|o)", "csb{", "|{ foo }"],
    ["'fo|o'", "dsq", "|foo"],
  ])("%j %s", (before, keys, after) => expect(run(before, keys)).toBe(after));
});

describe("vim keys and modes", () => {
  it("shows unfinished commands and cancels them with Escape", () => {
    const pending = press(field("|foo"), "2d");
    expect(pending.keys.join("")).toBe("2d");
    const cancelled = pressKey(pending, "Escape");
    expect(cancelled.handled).toBe(true);
    expect(cancelled.state.keys).toEqual([]);
    expect(pressKey(cancelled.state, "Escape").handled).toBe(false);
  });

  it("moves the list of a single-line field with j and k", () => {
    expect(pressKey(press(field("|foo", false), "3"), "j").vertical).toBe(3);
    expect(pressKey(field("|foo", false), "k").vertical).toBe(-1);
  });

  it("keeps a single-line field on one line", () => {
    expect(run("|foo", "yyp", false)).toBe("ffo|ooo");
    expect(run("|foo", "o", false)).toBe("|foo");
  });

  it("forgets undo when the app replaces the text", () => {
    const sent = syncState(press(field("|foo"), "x"), "", 0, true);
    expect(sent.mode).toBe("normal");
    expect(press(sent, "u").text).toBe("");
  });
});
