import { DESKTOP_KEYS, DESKTOP_VIEW_STATES } from "@tesseract/protocol";

import { DESKTOP_COPY, DESKTOP_VIEW_COPY } from "@/features/remote-desktop/utils/content";
import { CHARACTER_KEYS, NAMED_KEYS, comboKeys, keyCommand, modifierKeys, toggleModifier } from "@/features/remote-desktop/utils/keys";
import { canOpenSources, desktopNotices, desktopSubtitle, groupSources, sourceMeta } from "@/features/remote-desktop/utils/sources";
import {
  controlToggle,
  desktopBadge,
  formatDuration,
  isFinalViewState,
  networkQuality,
  nextPointerMode,
  parseDesktopState,
  statsLine,
} from "@/features/remote-desktop/utils/view";
import { desktopCommandScript, pageConnectionFor, parsePageMessage } from "@/features/sandbox/utils/web-bridge";

import { desktopStatus, pageState, publisher, source } from "./fixtures";

describe("desktop sources", () => {
  it("puts the primary screen first and sorts windows by app", () => {
    const { screens, windows } = groupSources(desktopStatus().sources);
    expect(screens.map((item) => item.name)).toEqual(["Screen 10", "Screen 2"]);
    expect(windows.map((item) => item.appName)).toEqual(["Firefox", "Zed"]);
  });

  it("describes a source by app, size and primary", () => {
    expect(sourceMeta(source({ id: "window:1:0", name: "Inbox", appName: "Firefox" }))).toBe("Firefox · 1920×1080");
    expect(sourceMeta(source({ id: "window:1:0", name: "Firefox", appName: "Firefox", width: null }))).toBe("");
    expect(sourceMeta(source({ id: "screen:1:0", primary: true }))).toBe("1920×1080 · Primary");
  });

  it("summarises the status for the tile", () => {
    expect(desktopSubtitle(undefined)).toBeUndefined();
    expect(desktopSubtitle(desktopStatus())).toBe("2 screens · 2 windows");
    expect(desktopSubtitle(desktopStatus({ sources: [source({ id: "screen:1:0" })], publisher: publisher({}, { windows: false }) }))).toBe("1 screen");
    expect(desktopSubtitle(desktopStatus({ available: false, publisher: null }))).toBe(DESKTOP_COPY.offlineTitle);
    expect(desktopSubtitle(desktopStatus({ available: false, publisher: publisher({ policy: "off" }) }))).toBe(DESKTOP_COPY.offTitle);
  });

  it("explains what blocks or limits sharing", () => {
    const ids = (status: Parameters<typeof desktopNotices>[0]) => desktopNotices(status).map((notice) => notice.id);
    expect(ids(desktopStatus())).toEqual([]);
    expect(desktopNotices(desktopStatus({ available: false, reason: "not running", publisher: null }))[0]?.message).toBe(DESKTOP_COPY.offline);
    expect(ids(desktopStatus({ available: false, publisher: publisher({ policy: "off" }) }))).toEqual(["off"]);
    const mac = desktopStatus({ publisher: publisher({ platform: "darwin" }, { capture: false, captureReason: "Allow Screen Recording" }) });
    expect(desktopNotices(mac)).toEqual([expect.objectContaining({ id: "capture", message: "Allow Screen Recording" })]);
    expect(canOpenSources(mac)).toBe(false);
    expect(ids(desktopStatus({ publisher: publisher({}, { windows: false, input: false, inputReason: "Wayland" }) }))).toEqual(["wayland", "input"]);
  });
});

describe("desktop viewer state", () => {
  it("reads the page's state and ignores other messages", () => {
    expect(parseDesktopState(pageState())).toMatchObject({ state: "streaming", sourceName: "Screen 1", stats: { fps: 30 } });
    expect(parseDesktopState(JSON.stringify({ type: "desktop-need-ticket" }))).toBeNull();
    expect(parseDesktopState("not json")).toBeNull();
    expect(parseDesktopState(JSON.stringify({ type: "desktop-state", state: "connecting" }))).toMatchObject({ input: true, stats: null });
  });

  it("labels every state", () => {
    for (const state of DESKTOP_VIEW_STATES) {
      expect(desktopBadge(parseDesktopState(pageState({ state })), "connected").label).toBeTruthy();
    }
    expect(desktopBadge(parseDesktopState(pageState({ state: "waiting" })), "connected")).toEqual({ label: "Waiting for authorization", tone: "warning" });
    expect(desktopBadge(null, "loading").tone).toBe("neutral");
    expect(DESKTOP_VIEW_STATES.filter(isFinalViewState)).toEqual(["denied", "source-gone", "ended", "error"]);
  });

  it("maps page states onto the shared connection states without a native reconnect", () => {
    expect(parsePageMessage(pageState(), "desktop")).toEqual({ page: "desktop", kind: "state", state: "streaming" });
    expect(parsePageMessage({ type: "desktop-need-ticket" }, "desktop")).toEqual({ page: "desktop", kind: "need-ticket" });
    expect(pageConnectionFor("streaming")).toBe("connected");
    expect(pageConnectionFor("waiting")).toBe("connecting");
    expect(pageConnectionFor("denied")).toBe("disconnected");
  });

  it("rates the link by frame rate and drops, only while the picture moves", () => {
    const stats = { fps: 30, kbps: 3000, rttMs: null, dropped: 0 };
    expect(networkQuality(null)).toBeNull();
    expect(networkQuality(stats)).toBe("good");
    expect(networkQuality({ ...stats, fps: 10 })).toBe("fair");
    expect(networkQuality({ ...stats, dropped: 8 })).toBe("fair");
    expect(networkQuality({ ...stats, dropped: 30 })).toBe("poor");
    expect(networkQuality({ ...stats, fps: 4 })).toBe("poor");
    expect(networkQuality({ ...stats, fps: 0, kbps: 20, dropped: 1 })).toBe("good");
  });

  it("formats stats and durations", () => {
    expect(statsLine({ fps: 29.7, kbps: 2400, rttMs: 21.4, dropped: 0 })).toBe("30 fps · 2.4 Mb/s · 21 ms");
    expect(statsLine({ fps: 5, kbps: 300, rttMs: null, dropped: 0 })).toBe("5 fps · 300 kb/s");
    expect(formatDuration(-5)).toBe("0:00");
    expect(formatDuration(65_000)).toBe("1:05");
    expect(formatDuration(3_725_000)).toBe("1:02:05");
  });

  it("offers control only while streaming with working input", () => {
    const toggle = (over: Record<string, unknown>) => controlToggle(parseDesktopState(pageState(over)));
    expect(toggle({ state: "waiting" }).canControl).toBe(false);
    expect(toggle({ input: false, inputReason: "Wayland" })).toMatchObject({ canControl: false, note: "Wayland" });
    expect(toggle({ controlPending: true })).toEqual({ value: "control", pending: true, canControl: true, note: DESKTOP_VIEW_COPY.pending });
    expect(toggle({ control: true })).toMatchObject({ value: "control", pending: false });
  });

  it("cycles pointer modes", () => {
    expect([nextPointerMode("touch"), nextPointerMode("trackpad"), nextPointerMode("scroll")]).toEqual(["trackpad", "scroll", "touch"]);
  });
});

describe("desktop keys", () => {
  it("only sends keys the protocol knows", () => {
    for (const { key } of [...NAMED_KEYS, ...CHARACTER_KEYS, ...comboKeys("darwin"), ...comboKeys("linux")]) expect(DESKTOP_KEYS).toContain(key);
  });

  it("uses the computer's own command key", () => {
    const copy = (platform: "darwin" | "win32") => comboKeys(platform).find((combo) => combo.id === "copy")!.modifiers;
    expect(copy("darwin")).toEqual(["meta"]);
    expect(copy("win32")).toEqual(["ctrl"]);
    expect(modifierKeys("darwin").at(-1)?.label).toBe("⌘");
  });

  it("merges held modifiers into the key", () => {
    const undo = comboKeys("linux").find((combo) => combo.id === "undo")!;
    expect(keyCommand(undo, ["shift", "ctrl"])).toEqual({ kind: "key", key: "z", modifiers: ["ctrl", "shift"] });
    expect(toggleModifier(toggleModifier([], "alt"), "alt")).toEqual([]);
  });

  it("calls the page's desktop bridge", () => {
    expect(desktopCommandScript({ kind: "request-control" })).toContain('t.desktop({"kind":"request-control"})');
  });
});
