import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { parseTerminalColor, probeTerminalColors } from "./terminal";

describe("parseTerminalColor", () => {
  it("scales channels of any width", () => {
    expect(parseTerminalColor("rgb:ffff/8080/0000")).toBe("#ff8000");
    expect(parseTerminalColor("rgb:f/0/f")).toBe("#ff00ff");
    expect(parseTerminalColor("rgba:10/14/18/ff")).toBe("#101418");
    expect(parseTerminalColor("red")).toBeNull();
  });
});

describe("probeTerminalColors", () => {
  it("collects split replies, stops at DA1 and hands back typed keys", async () => {
    const input = new EventEmitter();
    const probe = probeTerminalColors(input, { write: () => true }, 5000);
    input.emit("data", Buffer.from("h\x1b]10;rgb:eeee/eeee/eeee\x1b\\\x1b]11;rgb:10"));
    input.emit("data", Buffer.from("10/1414/1818\x07\x1b]4;1;rgb:ff/00/00\x07é\x1b[?62;4c"));
    const { colors, rest } = await probe;
    expect(colors).toEqual({ fg: "#eeeeee", bg: "#101418", palette: { 1: "#ff0000" } });
    expect(rest.toString("utf8")).toBe("hé");
    expect(input.listenerCount("data")).toBe(0);
  });

  it("gives up on a silent terminal", async () => {
    const { colors, rest } = await probeTerminalColors(new EventEmitter(), { write: () => true }, 5);
    expect(colors).toEqual({ fg: null, bg: null, palette: {} });
    expect(rest).toHaveLength(0);
  });
});
