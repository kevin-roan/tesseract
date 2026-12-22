import type { DesktopPublisherInfo, DesktopSource, DesktopStatus } from "@tesseract/protocol";

export const source = (over: Partial<DesktopSource> & Pick<DesktopSource, "id">): DesktopSource => ({
  kind: over.id.startsWith("screen") ? "screen" : "window",
  name: over.id,
  appName: null,
  width: 1920,
  height: 1080,
  primary: false,
  thumbnail: true,
  ...over,
});

export const publisher = (over: Partial<DesktopPublisherInfo> = {}, capabilities: Partial<DesktopPublisherInfo["capabilities"]> = {}): DesktopPublisherInfo => ({
  deviceName: "workstation",
  platform: "linux",
  displayServer: "x11",
  appVersion: "0.1.8",
  policy: "ask",
  ...over,
  capabilities: { windows: true, input: true, inputReason: null, capture: true, captureReason: null, codecs: ["h264"], ...capabilities },
});

export const desktopStatus = (over: Partial<DesktopStatus> = {}): DesktopStatus => ({
  available: true,
  reason: null,
  publisher: publisher(),
  sources: [
    source({ id: "window:2:0", name: "notes.md", appName: "Zed" }),
    source({ id: "screen:2:0", name: "Screen 2" }),
    source({ id: "window:1:0", name: "Inbox", appName: "Firefox", width: null }),
    source({ id: "screen:10:0", name: "Screen 10", primary: true }),
  ],
  activeViewers: 0,
  ...over,
});

export const pageState = (over: Record<string, unknown> = {}): string =>
  JSON.stringify({
    type: "desktop-state",
    state: "streaming",
    control: false,
    controlPending: false,
    input: true,
    inputReason: null,
    message: null,
    sourceName: "Screen 1",
    deviceName: "workstation",
    width: 1600,
    height: 900,
    stats: { fps: 30, kbps: 2400, rttMs: null, dropped: 0 },
    ...over,
  });
