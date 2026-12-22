import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { ChildProcess } from "node:child_process";
import { DESKTOP_KEYS } from "@tesseract/protocol";
import { describe, expect, it, vi } from "vitest";
import { displayRect, pointIn, windowsAbsolute } from "./coords";
import { RemoteInputInjector, textActions } from "./injector";
import { EVDEV_CODES, MAC_KEYCODES, WINDOWS_VK, X_KEYSYMS } from "./keys";
import { asciiJson, JsonHelper, LineProcess } from "./line-process";
import { macActions } from "./macos";
import type { InputAction, InputBackend, InputTarget } from "./types";
import { WaylandBackend, ydotoolCalls, ydotoolSocket } from "./wayland";
import { powershellArgs, WINDOWS_MAX_COMMAND_LINE, windowsActions } from "./windows";
import { parseGeometry, X11Backend, xdotoolLines, xdotoolTypeArgs } from "./x11";

const HOSTILE = `"; exec rm -rf / $(id) \`id\` ' --window 1`;

function result(code: number | null, stdout = "") {
  return { code, stdout, stderr: "", timedOut: false };
}

function fakeChild(reply: (line: string) => string | null) {
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: vi.fn() });
  const lines: string[] = [];
  let buffer = "";
  child.stdin.on("data", (chunk: Buffer) => {
    buffer += chunk.toString();
    const parts = buffer.split("\n");
    buffer = parts.pop() ?? "";
    for (const line of parts) {
      lines.push(line);
      const answer = reply(line);
      if (answer !== null) child.stdout.write(`${answer}\n`);
    }
  });
  return { child: child as unknown as ChildProcess, lines };
}

describe("key tables", () => {
  it("map every protocol key on every platform, without collisions", () => {
    for (const codes of [X_KEYSYMS, EVDEV_CODES, MAC_KEYCODES, WINDOWS_VK]) {
      expect(codes.size).toBe(DESKTOP_KEYS.length);
      expect(new Set<string | number>(codes.values()).size).toBe(DESKTOP_KEYS.length);
    }
  });

  it("use the platforms' documented codes", () => {
    expect([X_KEYSYMS.get("pageup"), X_KEYSYMS.get("meta"), X_KEYSYMS.get("f12")]).toEqual(["Prior", "Super_L", "F12"]);
    expect([EVDEV_CODES.get("a"), EVDEV_CODES.get("0"), EVDEV_CODES.get("f10"), EVDEV_CODES.get("f11")]).toEqual([30, 11, 68, 87]);
    expect([MAC_KEYCODES.get("a"), MAC_KEYCODES.get("6"), MAC_KEYCODES.get("f1"), MAC_KEYCODES.get("meta")]).toEqual([0, 22, 122, 55]);
    expect([WINDOWS_VK.get("a"), WINDOWS_VK.get("f1"), WINDOWS_VK.get("slash")]).toEqual([0x41, 0x70, 0xbf]);
  });
});

describe("coordinates", () => {
  it("maps a normalised point into a rectangle, including the far edge", () => {
    const rect = { x: 1920, y: -100, width: 1000, height: 500 };
    expect(pointIn(rect, { x: 0, y: 0 })).toEqual({ x: 1920, y: -100 });
    expect(pointIn(rect, { x: 1, y: 1 })).toEqual({ x: 2919, y: 399 });
    expect(pointIn(rect, { x: 7, y: -1 })).toEqual({ x: 2919, y: -100 });
  });

  it("scales displays to physical pixels on X11 only", () => {
    const bounds = { x: 1280, y: 0, width: 1280, height: 720 };
    expect(displayRect("linux", false, bounds, 1.5)).toEqual({ x: 1920, y: 0, width: 1920, height: 1080 });
    expect(displayRect("linux", true, bounds, 1.5)).toEqual(bounds);
    expect(displayRect("darwin", false, bounds, 2)).toEqual(bounds);
  });

  it("normalises Windows points over a virtual screen with a negative origin", () => {
    const screen = { x: -1920, y: 0, width: 3840, height: 1080 };
    expect(windowsAbsolute(screen, { x: -1920, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(windowsAbsolute(screen, { x: 1919, y: 1079 })).toEqual({ x: 65535, y: 65535 });
    expect(windowsAbsolute(screen, { x: 0, y: 0 }).x).toBe(32776);
  });
});

describe("serialization", () => {
  it("builds xdotool script lines from numbers and table names only", () => {
    expect(xdotoolLines({ op: "move", x: 10, y: 20 })).toEqual(["mousemove 10 20"]);
    expect(xdotoolLines({ op: "button", button: "right", down: true, x: 0, y: 0, count: 1 })).toEqual(["mousedown 3"]);
    expect(xdotoolLines({ op: "scroll", dx: -1, dy: 3 })).toEqual(["click --repeat 3 --delay 0 5", "click --repeat 1 --delay 0 6"]);
    expect(xdotoolLines({ op: "key", key: "enter", down: false })).toEqual(["keyup Return"]);
  });

  it("types hostile text as one argument, outside the script", async () => {
    const { child, lines } = fakeChild((line) => (line === "getmouselocation" ? "x:0 y:0" : null));
    const run = vi.fn().mockResolvedValue(result(0));
    const backend = new X11Backend({ env: { DISPLAY: ":0" }, run, spawn: () => child });
    await backend.perform([{ op: "text", text: HOSTILE }]);
    expect(run).toHaveBeenCalledWith("xdotool", ["type", "--clearmodifiers", "--delay", "0", "--", HOSTILE], expect.anything());
    expect(lines.every((line) => line === "getmouselocation")).toBe(true);
    expect(xdotoolTypeArgs("--help").at(-2)).toBe("--");
  });

  it("ignores window ids that are not numbers", async () => {
    const run = vi.fn();
    const backend = new X11Backend({ env: {}, run });
    await backend.activate("1; exec id");
    expect(await backend.bounds("--help")).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  it("reads xdotool geometry", () => {
    expect(parseGeometry("WINDOW=5\nX=-3\nY=40\nWIDTH=800\nHEIGHT=600\nSCREEN=0\n")).toEqual({ x: -3, y: 40, width: 800, height: 600 });
    expect(parseGeometry("")).toBeNull();
  });

  it("builds ydotool calls, with text on stdin and escapes off", () => {
    const calls = ydotoolCalls([
      { op: "move", x: 5, y: 6 },
      { op: "button", button: "left", down: true, x: 5, y: 6, count: 1 },
      { op: "button", button: "left", down: false, x: 5, y: 6, count: 1 },
      { op: "scroll", dx: 0, dy: 2 },
      { op: "key", key: "ctrl", down: true },
      { op: "key", key: "c", down: true },
      { op: "text", text: HOSTILE },
    ]);
    expect(calls.map((call) => call.args.join(" "))).toEqual([
      "mousemove --absolute -x 5 -y 6",
      "click 0x40",
      "click 0x80",
      "mousemove --wheel -x 0 -y -2",
      "key --key-delay 2 29:1 46:1",
      "type --key-delay 2 -e 0 -f -",
    ]);
    expect(calls.at(-1)?.input).toBe(HOSTILE);
  });

  it("turns actions into mac key codes and SendInput records", () => {
    expect(macActions([{ op: "key", key: "c", down: true }])).toEqual([{ op: "key", code: 8, down: true }]);
    const screen = { x: 0, y: 0, width: 101, height: 101 };
    expect(
      windowsActions(
        [
          { op: "move", x: 100, y: 0 },
          { op: "button", button: "middle", down: false, x: 0, y: 0, count: 1 },
          { op: "scroll", dx: 0, dy: 1 },
          { op: "key", key: "left", down: false },
        ],
        screen,
      ),
    ).toEqual([
      { op: "mouse", x: 65535, y: 0, data: 0, flags: 0xc001 },
      { op: "mouse", x: 0, y: 0, data: 0, flags: 0x40 },
      { op: "mouse", x: 0, y: 0, data: -120, flags: 0x800 },
      { op: "key", vk: 0x25, flags: 3 },
    ]);
  });

  it("keeps helper commands on one ASCII line and PowerShell under the command line limit", () => {
    const line = asciiJson({ text: `a\nb\u2028é😀${HOSTILE}` });
    expect(line).toMatch(/^[\x20-\x7e]+$/);
    expect(JSON.parse(line)).toEqual({ text: `a\nb\u2028é😀${HOSTILE}` });
    expect(powershellArgs().join(" ").length).toBeLessThan(WINDOWS_MAX_COMMAND_LINE);
    const script = new LineProcess({ file: "x", args: [], onLine: () => undefined, onExit: () => undefined });
    expect(() => script.write("mousemove 1 1\nexec id")).toThrow();
  });
});

describe("helpers", () => {
  it("matches replies to requests and reports helper errors", async () => {
    const { child } = fakeChild((line) => {
      const { id, op } = JSON.parse(line) as { id: number; op: string };
      return JSON.stringify(op === "bad" ? { id, ok: false, error: "nope" } : { id, ok: true, rect: 1 });
    });
    const helper = new JsonHelper({ file: "helper", args: [], spawn: () => child });
    await expect(helper.request({ op: "good" })).resolves.toMatchObject({ rect: 1 });
    await expect(helper.request({ op: "bad" })).rejects.toThrow("nope");
    const waiting = helper.request({ op: "silent" }).catch((error: Error) => error.message);
    await expect(waiting).resolves.toBeDefined();
  });

  it("rejects what is pending when the helper dies, and starts it again", async () => {
    const children = [fakeChild(() => null), fakeChild((line) => JSON.stringify({ id: (JSON.parse(line) as { id: number }).id, ok: true }))];
    let started = 0;
    const helper = new JsonHelper({ file: "helper", args: [], spawn: () => children[started++]!.child });
    const first = helper.request({ op: "a" });
    children[0]!.child.emit("close", 1);
    await expect(first).rejects.toThrow();
    await expect(helper.request({ op: "b" })).resolves.toMatchObject({ ok: true });
  });
});

describe("Wayland availability", () => {
  const env = { XDG_RUNTIME_DIR: "/run/user/1" };

  it("needs ydotool and a writable ydotoold socket", async () => {
    expect(ydotoolSocket(env, 1)).toBe("/run/user/1/.ydotool_socket");
    const probe = (code: number | null, writable: boolean) =>
      new WaylandBackend({ env, uid: 1, run: vi.fn().mockResolvedValue(result(code)), writable: () => Promise.resolve(writable) }).probe();
    expect(await probe(0, true)).toEqual({ available: true, reason: null });
    expect((await probe(null, true)).reason).toContain("ydotool");
    expect((await probe(0, false)).reason).toContain("/run/user/1/.ydotool_socket");
  });
});

describe("RemoteInputInjector", () => {
  const screen: InputTarget = { kind: "screen", rect: { x: 0, y: 0, width: 101, height: 101 } };

  function setup(overrides: Partial<InputBackend> = {}) {
    const performed: InputAction[] = [];
    const granted = new Set(["a", "b"]);
    const backend: InputBackend = {
      probe: () => Promise.resolve({ available: true, reason: null }),
      perform: async (actions) => void performed.push(...actions),
      bounds: vi.fn().mockResolvedValue({ x: 1000, y: 0, width: 11, height: 11 }),
      activate: vi.fn().mockResolvedValue(undefined),
      dispose: () => undefined,
      ...overrides,
    };
    const injector = new RemoteInputInjector({ backend, allowed: (id) => granted.has(id), now: () => 0 });
    return { performed, granted, backend, injector };
  }

  it("injects exactly one click per message, whatever its count", async () => {
    const { injector, performed } = setup();
    injector.inject("a", screen, { type: "click", button: "left", count: 1, x: 0.5, y: 0.5 });
    injector.inject("a", screen, { type: "click", button: "left", count: 2, x: 0.5, y: 0.5 });
    await injector.idle();
    const downs = performed.filter((action) => action.op === "button" && action.down);
    expect(downs).toEqual([
      { op: "button", button: "left", down: true, x: 50, y: 50, count: 1 },
      { op: "button", button: "left", down: true, x: 50, y: 50, count: 2 },
    ]);
  });

  it("never types into another window when the viewed one cannot be raised", async () => {
    const activate = vi.fn().mockRejectedValue(new Error("gone"));
    const { injector, performed } = setup({ activate });
    injector.inject("a", { kind: "window", nativeId: "9" }, { type: "text", text: "secret" });
    injector.inject("a", { kind: "window", nativeId: "9" }, { type: "text", text: "more" });
    await injector.idle();
    expect(activate).toHaveBeenCalledTimes(2);
    expect(performed).toEqual([]);
  });

  it("rejects invalid events and viewers without control", async () => {
    const { injector, performed } = setup();
    expect(injector.inject("a", screen, { type: "move", x: 2, y: 0 })).toBe(false);
    expect(injector.inject("a", screen, { type: "key", key: "rm", action: "press", modifiers: [] })).toBe(false);
    expect(injector.inject("nobody", screen, { type: "move", x: 0, y: 0 })).toBe(false);
    await injector.idle();
    expect(performed).toEqual([]);
  });

  it("drops queued input of a revoked viewer and lifts what it held", async () => {
    let resume: () => void = () => undefined;
    const performed: InputAction[] = [];
    const { injector, granted } = setup({
      perform: async (actions) => {
        performed.push(...actions);
        if (performed.length === actions.length) await new Promise<void>((resolve) => (resume = resolve));
      },
    });
    injector.inject("a", screen, { type: "button", action: "down", button: "left", x: 0, y: 0 });
    injector.inject("a", screen, { type: "text", text: "secret" });
    injector.inject("a", screen, { type: "key", key: "a", action: "press", modifiers: ["ctrl"] });
    await vi.waitFor(() => expect(performed.length).toBe(2));
    granted.delete("a");
    const released = injector.release("a");
    resume();
    await released;
    expect(performed.slice(2)).toEqual([{ op: "button", button: "left", down: false, x: 0, y: 0, count: 1 }]);
  });

  it("coalesces waiting moves and keeps modifiers around a key", async () => {
    const { injector, performed } = setup();
    for (const x of [0.1, 0.2, 0.3, 1]) injector.inject("a", screen, { type: "move", x, y: 0 });
    injector.inject("a", screen, { type: "key", key: "c", action: "press", modifiers: ["ctrl", "shift"] });
    await injector.idle();
    expect(performed.filter((action) => action.op === "move").length).toBeLessThanOrEqual(2);
    expect(performed.filter((action) => action.op === "key").map((action) => (action.op === "key" ? `${action.key}${action.down ? "+" : "-"}` : ""))).toEqual([
      "ctrl+",
      "shift+",
      "c+",
      "c-",
      "shift-",
      "ctrl-",
    ]);
  });

  it("raises a window once per burst and maps into its bounds", async () => {
    const { injector, performed, backend } = setup();
    const target: InputTarget = { kind: "window", nativeId: "42" };
    injector.inject("a", target, { type: "click", button: "left", count: 1, x: 1, y: 1 });
    injector.inject("a", target, { type: "scroll", x: 0, y: 0, dx: 0, dy: 0.6 });
    injector.inject("a", target, { type: "scroll", x: 0, y: 0, dx: 0, dy: 0.6 });
    await injector.idle();
    expect(backend.activate).toHaveBeenCalledOnce();
    expect(performed[0]).toEqual({ op: "move", x: 1010, y: 10 });
    expect(performed.filter((action) => action.op === "scroll")).toEqual([{ op: "scroll", dx: 0, dy: 1 }]);
  });

  it("skips pointer input for a window that is gone", async () => {
    const { injector, performed } = setup({ bounds: () => Promise.resolve(null) });
    injector.inject("a", { kind: "window", nativeId: "42" }, { type: "move", x: 0, y: 0 });
    await injector.idle();
    expect(performed).toEqual([]);
  });

  it("types line breaks and tabs as keys and drops other control characters", () => {
    expect(textActions("a\u0007b\r\n\tc").map((action) => (action.op === "text" ? action.text : action.op === "key" ? action.key : ""))).toEqual([
      "ab",
      "enter",
      "enter",
      "tab",
      "tab",
      "c",
    ]);
  });
});
