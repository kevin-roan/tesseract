import { describe, expect, test } from "bun:test";
import { splitArgs } from "../src";

describe("splitArgs", () => {
  test("splits on whitespace", () => {
    expect(splitArgs("  --a   b\tc\n")).toEqual(["--a", "b", "c"]);
    expect(splitArgs("")).toEqual([]);
    expect(splitArgs("   ")).toEqual([]);
  });
  test("quotes keep spaces", () => {
    expect(splitArgs(`--name="my app" 'it''s ok'`)).toEqual(["--name=my app", "its ok"]);
    expect(splitArgs(`'a "b" c'`)).toEqual([`a "b" c`]);
    expect(splitArgs(`"a 'b' c"`)).toEqual([`a 'b' c`]);
  });
  test("empty quoted argument is kept", () => {
    expect(splitArgs(`a "" b ''`)).toEqual(["a", "", "b", ""]);
  });
  test("backslash escapes", () => {
    expect(splitArgs(String.raw`a\ b c`)).toEqual(["a b", "c"]);
    expect(splitArgs(String.raw`"a \"b\" \\ \n"`)).toEqual([String.raw`a "b" \ \n`]);
    expect(splitArgs(String.raw`'a\b'`)).toEqual([String.raw`a\b`]);
  });
  test("no expansion", () => {
    expect(splitArgs("$HOME ~ * `x`")).toEqual(["$HOME", "~", "*", "`x`"]);
  });
  test("errors", () => {
    expect(() => splitArgs(`"abc`)).toThrow("Unterminated double quote");
    expect(() => splitArgs(`'abc`)).toThrow("Unterminated single quote");
    expect(() => splitArgs("abc\\")).toThrow("Trailing backslash");
  });
});
