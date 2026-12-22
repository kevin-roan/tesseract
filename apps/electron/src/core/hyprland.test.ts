import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hyprland, isHyprland, parseMonitors, parseWindows } from "./hyprland";
import { FramePoller, grimTarget, HyprlandCapture } from "./remote-desktop";
import { HyprlandBackend } from "./remote-input/hyprland";

const result = (stdout = "", code: number | null = 0) => ({ code, stdout, stderr: "", timedOut: false });
const MONITOR = { name: "eDP-1", model: "Panel", x: 1920, y: 0, width: 1920, height: 1080, scale: 1.5, transform: 0, focused: true, disabled: false };
const WINDOW = { stableId: "180000c5", address: "0x55e1", title: "Editor", class: "code", pid: 7, mapped: true, hidden: false, at: [10, 20], size: [300, 200] };

function fake(options: { windows?: unknown[]; legacy?: boolean; noWtype?: boolean } = {}) {
  const calls: string[][] = [];
  const run = vi.fn(async (file: string, args: readonly string[]) => {
    calls.push([file, ...args]);
    if (file === "wtype") return result("", options.noWtype ? null : 0);
    if (file === "ydotool") return result();
    if (file === "grim") return args[0] === "-h" ? result("  -T <identifier> Set the identifier") : result("\u00ff\u00d8jpeg");
    if (args[0] === "monitors") return result(JSON.stringify([MONITOR]));
    if (args[0] === "clients") return result(JSON.stringify(options.windows ?? [WINDOW]));
    return options.legacy && args[1]?.startsWith("hl.") ? result("Invalid dispatcher") : result("ok");
  });
  return { run, calls, hyprland: new Hyprland({}, run) };
}

describe("Hyprland queries", () => {
  it("reads screens in layout coordinates and physical pixels, rotated ones too", () => {
    expect(parseMonitors(JSON.stringify([MONITOR, { ...MONITOR, name: "DP-1", model: "0x152D", scale: 1, transform: 1 }, { ...MONITOR, disabled: true }]))).toMatchObject([
      { name: "eDP-1", label: "Panel", rect: { x: 1920, y: 0, width: 1280, height: 720 }, width: 1920, height: 1080 },
      { name: "DP-1", label: "DP-1", rect: { width: 1080, height: 1920 }, width: 1080, height: 1920 },
    ]);
  });

  it("skips unmapped, hidden and malformed windows", () => {
    const bad = [{ ...WINDOW, mapped: false }, { ...WINDOW, hidden: true }, { ...WINDOW, address: "0x1; rm" }, { ...WINDOW, stableId: "-o x" }, { ...WINDOW, size: [0, 0] }, null];
    expect(parseWindows(JSON.stringify([WINDOW, ...bad]))).toEqual([
      { stableId: "180000c5", address: "0x55e1", title: "Editor", appName: "code", pid: 7, rect: { x: 10, y: 20, width: 300, height: 200 } },
    ]);
  });

  it("falls back to the old dispatcher syntax once and remembers it", async () => {
    const { hyprland, calls } = fake({ legacy: true });
    await hyprland.moveCursor(5.9, -3);
    await hyprland.focus("0x55e1");
    expect(calls.map((call) => call.slice(2))).toEqual([["hl.dsp.cursor.move({ x = 5, y = -3 })"], ["movecursor", "5", "-3"], ["focuswindow", "address:0x55e1"]]);
    await expect(hyprland.focus('0x1" })')).rejects.toThrow();
  });

  it("removes a window's border in either syntax", async () => {
    const current = fake();
    await current.hyprland.removeBorder("0x55e1");
    expect(current.calls[0]!.slice(2)).toEqual(['hl.dsp.window.set_prop({ window = "address:0x55e1", prop = "border_size", value = "0" })']);
    const legacy = fake({ legacy: true });
    await legacy.hyprland.removeBorder("0x55e1");
    expect(legacy.calls[1]!.slice(2)).toEqual(["setprop", "address:0x55e1", "border_size", "0"]);
    await expect(legacy.hyprland.removeBorder('0x1" })')).rejects.toThrow();
  });

  it("places a window and rounds its corners in either syntax", async () => {
    const rect = { x: 3592, y: 976, width: 148, height: 44 };
    const current = fake();
    await current.hyprland.place("0x55e1", rect);
    await current.hyprland.setRounding("0x55e1", 22);
    expect(current.calls.map((call) => call[2])).toEqual([
      'hl.dsp.window.resize({ x = 148, y = 44, relative = false, window = "address:0x55e1" })',
      'hl.dsp.window.move({ x = 3592, y = 976, relative = false, window = "address:0x55e1" })',
      'hl.dsp.window.set_prop({ window = "address:0x55e1", prop = "rounding", value = "22" })',
    ]);
    const legacy = fake({ legacy: true });
    await legacy.hyprland.place("0x55e1", rect);
    await legacy.hyprland.setRounding("0x55e1", null);
    expect(legacy.calls.slice(1).map((call) => call.slice(2))).toEqual([
      ["resizewindowpixel", "exact 148 44,address:0x55e1"],
      ["movewindowpixel", "exact 3592 976,address:0x55e1"],
      ["setprop", "address:0x55e1", "rounding", "unset"],
    ]);
    await expect(legacy.hyprland.place('0x1" })', rect)).rejects.toThrow();
  });

  it("leaves out the space bars reserve, and opens a window at a place without focus", async () => {
    expect(parseMonitors(JSON.stringify([{ ...MONITOR, scale: 1, reserved: [0, 10, 0, 52] }]))[0]!.workArea).toEqual({ x: 1920, y: 10, width: 1920, height: 1018 });
    const { hyprland, calls } = fake();
    await hyprland.openAt("rule", "Chat (1)", { x: 12, y: 20, width: 860, height: 900 });
    expect(calls[0]).toEqual([
      "hyprctl",
      "eval",
      'hl.window_rule({ name = "rule", match = { title = "^Chat \\\\(1\\\\)$" }, float = true, pin = true, center = false, no_initial_focus = true, size = "860 900", move = "12 20" })',
    ]);
  });

  it("needs a Hyprland Wayland session", () => {
    expect(isHyprland("linux", { HYPRLAND_INSTANCE_SIGNATURE: "a", WAYLAND_DISPLAY: "wayland-1" })).toBe(true);
    expect(isHyprland("linux", { WAYLAND_DISPLAY: "wayland-1" })).toBe(false);
  });
});

describe("HyprlandCapture", () => {
  it("lists screens and windows with previews, without hidden ones", async () => {
    const { run, hyprland } = fake({ windows: [WINDOW, { ...WINDOW, stableId: "9", title: "Prompt" }] });
    const capture = new HyprlandCapture({}, hyprland, run);
    expect(await capture.probe()).toBe(true);
    const entries = await capture.list(true, (window) => window.title === "Prompt");
    expect(entries.map(({ source, target }) => [source.id, source.name, source.appName, source.thumbnail, target])).toEqual([
      ["screen:hypr:eDP-1", "Panel", null, true, { kind: "screen", rect: { x: 1920, y: 0, width: 1280, height: 720 } }],
      ["window:hypr:180000c5", "Editor", "code", true, { kind: "window", nativeId: "180000c5" }],
    ]);
  });

  it("captures only its own ids, and keeps the picture's bytes intact", async () => {
    const { run, hyprland } = fake();
    const capture = new HyprlandCapture({}, hyprland, run);
    expect([...((await capture.grab("window:hypr:180000c5")) ?? [])].slice(0, 2)).toEqual([0xff, 0xd8]);
    expect(grimTarget("screen:0:0")).toBeNull();
    expect(grimTarget("window:hypr:a b")).toBeNull();
  });
});

describe("FramePoller", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("sends only changed pictures and slows down while nothing moves", async () => {
    let picture = 1;
    const grab = vi.fn(async () => Uint8Array.of(picture));
    const onFrame = vi.fn();
    const poller = new FramePoller({ grab, onFrame, onGone: vi.fn() }, 60);
    poller.start();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(grab.mock.calls.length).toBeGreaterThan(15);
    expect(grab.mock.calls.length).toBeLessThanOrEqual(21);
    expect(onFrame).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(2_000);
    grab.mockClear();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(grab.mock.calls.length).toBeLessThanOrEqual(5);
    picture = 2;
    await vi.advanceTimersByTimeAsync(300);
    expect(onFrame).toHaveBeenCalledTimes(2);
    poller.stop();
    grab.mockClear();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(grab).not.toHaveBeenCalled();
  });

  it("reports a source that is gone, once", async () => {
    const onGone = vi.fn();
    new FramePoller({ grab: async () => null, onFrame: vi.fn(), onGone }, 30).start();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(onGone).toHaveBeenCalledOnce();
  });
});

describe("HyprlandBackend", () => {
  it("places the pointer with Hyprland before ydotool clicks", async () => {
    const { run, calls, hyprland } = fake();
    const backend = new HyprlandBackend({ env: {}, uid: 1, run, hyprland, settle: async () => undefined });
    await backend.perform([
      { op: "move", x: 40, y: 50 },
      { op: "button", button: "left", down: true, x: 40, y: 50, count: 1 },
      { op: "button", button: "left", down: false, x: 40, y: 50, count: 1 },
    ]);
    expect(calls.filter(([file]) => file !== "wtype")).toEqual([
      ["hyprctl", "dispatch", "hl.dsp.cursor.move({ x = 40, y = 50 })"],
      ["ydotool", "click", "0x40"],
      ["ydotool", "click", "0x80"],
    ]);
    expect(await backend.bounds("180000c5")).toEqual({ x: 10, y: 20, width: 300, height: 200 });
  });

  it("nudges the pointer after a lone move, so apps see it before the next click", async () => {
    const { run, calls, hyprland } = fake();
    await new HyprlandBackend({ env: {}, uid: 1, run, hyprland }).perform([{ op: "move", x: 40, y: 50 }]);
    expect(calls.filter(([file]) => file !== "wtype")).toEqual([
      ["hyprctl", "dispatch", "hl.dsp.cursor.move({ x = 40, y = 50 })"],
      ["ydotool", "mousemove", "-x", "1", "-y", "0"],
    ]);
  });

  it("types with wtype, and with ydotool only where it is missing", async () => {
    const keys = [
      { op: "key", key: "ctrl", down: true },
      { op: "key", key: "c", down: true },
      { op: "key", key: "c", down: false },
      { op: "key", key: "ctrl", down: false },
      { op: "text", text: "-k Hi" },
    ] as const;
    const { run, calls, hyprland } = fake();
    await new HyprlandBackend({ env: {}, uid: 1, run, hyprland }).perform(keys);
    expect(calls.slice(1)).toEqual([["wtype", "-M", "ctrl", "-P", "c", "-p", "c", "-m", "ctrl"], ["wtype", "-"]]);
    expect(run).toHaveBeenLastCalledWith("wtype", ["-"], expect.objectContaining({ input: "-k Hi" }));
    const bare = fake({ noWtype: true });
    await new HyprlandBackend({ env: {}, uid: 1, run: bare.run, hyprland: bare.hyprland }).perform(keys);
    expect(bare.calls.slice(1).map((call) => call.slice(0, 2))).toEqual([["ydotool", "key"], ["ydotool", "type"]]);
  });

  it("fails instead of focusing something else when the window is gone", async () => {
    const { run, hyprland } = fake({ windows: [] });
    await expect(new HyprlandBackend({ env: {}, uid: 1, run, hyprland }).activate("180000c5")).rejects.toThrow("gone");
  });
});
