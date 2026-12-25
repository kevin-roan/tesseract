import type { WindowState } from "../../../shared/contracts/window";
import { DEFAULT_SETTINGS } from "../../../shared/defaults";
import { defineIpcFixtures } from "../types";
import { FIXTURE_API_URL, FIXTURE_REMOTE_SANDBOX, FIXTURE_REMOTE_URL, FIXTURE_SANDBOX, FIXTURE_SIDEBAR_WIDTH, FIXTURE_TOKEN } from "./data";

const FIXTURE_SETTINGS = { ...DEFAULT_SETTINGS, sidebarWidth: FIXTURE_SIDEBAR_WIDTH };

const windowState: WindowState = {
  maximized: false,
  fullscreen: false,
  focused: true,
  visible: true,
  collapsed: false,
  zoom: 1,
  systemDark: true,
};

export default defineIpcFixtures({
  app: {
    settings: () => FIXTURE_SETTINGS,
    updateSettings: (patch) => ({ ...FIXTURE_SETTINGS, ...patch }),
    rendererIdle: () => undefined,
    paths: () => ({
      configFile: "/home/dev/.config/tesseract-desktop/config.json",
      userData: "/home/dev/.config/Tesseract",
      logs: "/home/dev/.config/Tesseract/logs",
      stateDir: "/home/dev/.local/state/tesseract",
      cacheDir: "/home/dev/.cache/tesseract-desktop",
    }),
    cliStatus: () => ({ state: "unsupported", binaryPath: null, linkPath: null, message: null }),
  },
  window: {
    state: () => windowState,
    openDevice: () => undefined,
    openChat: () => undefined,
    openFloating: () => undefined,
    openInMain: () => undefined,
    openBrain: () => undefined,
    setFloatingCollapsed: () => undefined,
    previewChat: () => undefined,
    previewState: () => undefined,
    fitDevice: () => undefined,
    saveDeviceScreenshot: () => "/home/dev/Pictures/Tesseract.png",
  },
  tray: {
    state: () => ({ attached: false, tooltip: "Tesseract" }),
    setStatus: (label) => ({ attached: false, tooltip: `Tesseract · ${label}` }),
  },
  connection: {
    load: () => ({
      config: { apiUrl: FIXTURE_API_URL, token: FIXTURE_TOKEN, name: FIXTURE_SANDBOX, pairingUrl: null, source: "file" },
      configFile: "/home/dev/.config/tesseract-desktop/config.json",
      machines: [
        { id: FIXTURE_API_URL, apiUrl: FIXTURE_API_URL, name: FIXTURE_SANDBOX, active: true, local: true, status: "online", host: null },
        { id: FIXTURE_REMOTE_URL, apiUrl: FIXTURE_REMOTE_URL, name: FIXTURE_REMOTE_SANDBOX, active: false, local: false, status: "unknown", host: null },
      ],
    }),
  },
  metrics: {
    load: () => ({ version: 1, sandboxes: {} }),
    save: () => undefined,
  },
  syncback: {
    state: () => ({ revision: 0, busy: [] }),
    links: () => [],
  },
  updates: {
    state: () => ({ kind: "unsupported", reason: "Fixture mode" }),
  },
  speech: {
    voices: () => [
      { id: "en-us", name: "English (America)", language: "en-us" },
      { id: "en-gb", name: "English (Great Britain)", language: "en-gb" },
      { id: "de", name: "German", language: "de" },
    ],
  },
  masterHost: {
    state: () => ({ kind: "local" }),
    link: () => ({ kind: "local" }),
    unlink: () => ({ kind: "local" }),
    folder: () => null,
    setFolder: (_projectId, path) => path,
  },
});
