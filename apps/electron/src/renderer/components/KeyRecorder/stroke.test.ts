import { describe, expect, it } from "vitest";
import type { Platform } from "../../../shared/runtime";
import { matchesAccelerator, parseAccelerator, type KeyInput } from "../../app/shortcuts/match";
import { strokeFromInput } from "./stroke";

const press = (key: string, code: string, modifiers: Partial<KeyInput> = {}): KeyInput => ({ key, code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers });
const ctrl = { ctrlKey: true };
const shift = { shiftKey: true };

const CASES: [string, KeyInput, Platform?][] = [
  ["K", press("k", "KeyK")],
  ["Ctrl+K", press("k", "KeyK", ctrl)],
  ["Shift+P", press("P", "KeyP", shift)],
  ["P", press("P", "KeyP")],
  ["Ctrl+Shift+N", press("N", "KeyN", { ...ctrl, ...shift })],
  ["Ctrl+Alt+Super+A", press("a", "KeyA", { ...ctrl, altKey: true, metaKey: true })],
  ["CmdOrCtrl+K", press("k", "KeyK", { metaKey: true }), "darwin"],
  ["Ctrl+K", press("k", "KeyK", ctrl), "darwin"],
  ["Alt+C", press("ç", "KeyC", { altKey: true }), "darwin"],
  ["?", press("?", "Slash", shift)],
  ["%", press("%", "Digit5", shift)],
  ["!", press("!", "Digit1", shift)],
  [":", press(":", "Semicolon", shift)],
  ["Ctrl+-", press("-", "Minus", ctrl)],
  ["Ctrl+`", press("`", "Backquote", ctrl)],
  ["Plus", press("+", "Equal", shift)],
  ["Ctrl+Plus", press("+", "Equal", { ...ctrl, ...shift })],
  ["7", press("7", "Digit7")],
  ["Shift+2", press("2", "Digit2", shift)],
  ["Space", press(" ", "Space")],
  ["Shift+Space", press(" ", "Space", shift)],
  ["Up", press("ArrowUp", "ArrowUp")],
  ["Ctrl+Shift+Right", press("ArrowRight", "ArrowRight", { ...ctrl, ...shift })],
  ["Down", press("ArrowDown", "ArrowDown")],
  ["Left", press("ArrowLeft", "ArrowLeft")],
  ["F5", press("F5", "F5")],
  ["Ctrl+Enter", press("Enter", "Enter", ctrl)],
  ["Shift+Escape", press("Escape", "Escape", shift)],
  ["Alt+Backspace", press("Backspace", "Backspace", { altKey: true })],
  ["Tab", press("Tab", "Tab")],
  ["Ctrl+NumpadAdd", press("+", "NumpadAdd", ctrl)],
  ["Numpad0", press("0", "Numpad0")],
  ["Ctrl+K", press("л", "KeyK", ctrl)],
  ["Ö", press("ö", "Semicolon")],
  ["Shift+Ö", press("Ö", "Semicolon", shift)],
];

describe("strokeFromInput", () => {
  it.each(CASES)("writes %s so that the same key press matches it", (expected, input, platform = "linux") => {
    const stroke = strokeFromInput(input, platform);
    expect(stroke).toBe(expected);
    expect(matchesAccelerator(parseAccelerator(stroke!, platform), input)).toBe(true);
  });

  it.each([press("Control", "ControlLeft", ctrl), press("Shift", "ShiftLeft", shift), press("Dead", "Quote"), press("Process", "KeyA"), press("5", "Numpad5")])("skips $key ($code)", (input) => {
    expect(strokeFromInput(input, "linux")).toBeNull();
  });
});
