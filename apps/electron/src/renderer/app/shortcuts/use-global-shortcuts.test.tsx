import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../shared/defaults";
import { accelGuard } from "../../components/AccelGuard";
import { usePaletteStore } from "../palette/store";
import { resolveBindings } from "./bindings";
import { registerKeyCommands } from "./command-bus";
import { SHORTCUT_ORDER } from "./constants";
import { useKeySequence } from "./sequence-store";
import { useGlobalShortcuts } from "./use-global-shortcuts";
import type { ShortcutActions } from "./use-shortcut-actions";

const BINDINGS = resolveBindings(DEFAULT_SETTINGS, "linux");

function setup() {
  const spy = Object.fromEntries(SHORTCUT_ORDER.map((id) => [id, vi.fn()])) as unknown as Required<ShortcutActions>;
  renderHook(() => useGlobalShortcuts(BINDINGS, spy));
  return spy;
}

function key(init: KeyboardEventInit, target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

const prefix = (target?: EventTarget) => key({ key: "n", code: "KeyN", ctrlKey: true }, target);

function focused(html: string): HTMLElement {
  document.body.innerHTML = html;
  const element = document.body.querySelector<HTMLElement>("textarea")!;
  element.focus();
  return element;
}

describe("useGlobalShortcuts", () => {
  beforeEach(() => usePaletteStore.setState({ open: false, query: "" }));
  afterEach(() => {
    accelGuard.reset();
    document.body.innerHTML = "";
  });

  it("dispatches the matching action and prevents the default", () => {
    const spy = setup();
    expect(key({ key: "k", code: "KeyK", ctrlKey: true }).defaultPrevented).toBe(true);
    expect(spy.palette).toHaveBeenCalledTimes(1);
    key({ key: "F5", code: "F5" });
    expect(spy.refresh).toHaveBeenCalledTimes(1);
  });

  it("ignores repeats except for zoom", () => {
    const spy = setup();
    key({ key: "k", code: "KeyK", ctrlKey: true, repeat: true });
    expect(spy.palette).not.toHaveBeenCalled();
    key({ key: "=", code: "Equal", ctrlKey: true, repeat: true });
    expect(spy.zoomIn).toHaveBeenCalledTimes(1);
  });

  it("suspends shortcuts while a remote screen holds the accel guard", () => {
    const spy = setup();
    const release = accelGuard.acquire();
    key({ key: "r", code: "KeyR", ctrlKey: true });
    prefix();
    expect(spy.refresh).not.toHaveBeenCalled();
    expect(useKeySequence.getState().strokes).toEqual([]);
    release();
    key({ key: "r", code: "KeyR", ctrlKey: true });
    expect(spy.refresh).toHaveBeenCalledTimes(1);
  });

  it("skips events another handler already consumed", () => {
    const spy = setup();
    const stop = (event: KeyboardEvent) => event.preventDefault();
    window.addEventListener("keydown", stop, true);
    key({ key: "q", code: "KeyQ", ctrlKey: true });
    window.removeEventListener("keydown", stop, true);
    expect(spy.quit).not.toHaveBeenCalled();
  });

  it("runs a prefix sequence with Ctrl released or still held", () => {
    const spy = setup();
    expect(prefix().defaultPrevented).toBe(true);
    key({ key: "Control" });
    key({ key: "p", code: "KeyP" });
    expect(spy.shellOpen).toHaveBeenCalledTimes(1);
    prefix();
    key({ key: "p", code: "KeyP", ctrlKey: true });
    expect(spy.shellOpen).toHaveBeenCalledTimes(2);
    expect(spy.conversationSearch).not.toHaveBeenCalled();
  });

  it("swallows an unknown key after the prefix and starts over", () => {
    const spy = setup();
    prefix();
    expect(key({ key: "q" }).defaultPrevented).toBe(true);
    expect(useKeySequence.getState().strokes).toEqual([]);
    expect(key({ key: "p" }).defaultPrevented).toBe(false);
    expect(spy.shellOpen).not.toHaveBeenCalled();
  });

  it("takes the prefix before a terminal sees it and leaves the terminal its other keys", () => {
    const spy = setup();
    const terminal = focused('<div class="xterm"><textarea></textarea></div>');
    const seen = vi.fn();
    terminal.addEventListener("keydown", seen);
    prefix(terminal);
    key({ key: "h", code: "KeyH" }, terminal);
    expect(spy.paneLeft).toHaveBeenCalledTimes(1);
    expect(seen).not.toHaveBeenCalled();
    key({ key: "k", code: "KeyK", ctrlKey: true }, terminal);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(spy.palette).not.toHaveBeenCalled();
  });

  it("runs leader keys only from Vim normal mode", () => {
    const spy = setup();
    const field = focused("<textarea></textarea>");
    key({ key: " ", code: "Space" }, field);
    expect(useKeySequence.getState().strokes).toEqual([]);
    field.dataset.vimMode = "normal";
    for (const char of [" ", "s", "v"]) key({ key: char }, field);
    expect(spy.splitRight).toHaveBeenCalledTimes(1);
    field.dataset.vimPending = "f";
    expect(key({ key: " " }, field).defaultPrevented).toBe(false);
  });

  it("asks the screen's own handlers first", () => {
    const spy = setup();
    const own = vi.fn(() => undefined);
    const stop = registerKeyCommands(() => ({ shellOpen: own }));
    prefix();
    key({ key: "p" });
    expect(own).toHaveBeenCalledTimes(1);
    expect(spy.shellOpen).not.toHaveBeenCalled();
    stop();
  });
});
