import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { app, BrowserWindow, screen } from "electron";
import type { DeviceWindowKind, DeviceWindowSize } from "../../shared/device-window";
import { IpcError } from "../../shared/ipc-types";
import { ROUTE } from "../../shared/routes";
import { APP_NAME } from "../../shared/runtime";
import { IPC_LABELS, WINDOW_LABELS } from "../labels";
import { trackRendererLoad } from "../services/idle";
import { currentSettings, onSettingsChanged } from "../services/settings";
import { DEVICE_WINDOW, TRANSPARENT_BACKGROUND } from "./config";
import { fitDeviceWindow } from "./device-fit";
import { baseWindowOptions, focusWindow, getWindow, loadRoute } from "./manager";
import { initWindowZoom } from "./zoom";

const PNG_DATA_URL = "data:image/png;base64,";

const windows = new Map<DeviceWindowKind, BrowserWindow>();

let watchingIncognito = false;

/** Incognito hides every device window (a screen shows private work); turning it off brings them back. */
function hideForIncognito(on: boolean): void {
  for (const window of windows.values()) {
    if (window.isDestroyed()) continue;
    if (on) window.hide();
    else window.show();
  }
}

function watchIncognito(): void {
  if (watchingIncognito) return;
  watchingIncognito = true;
  onSettingsChanged((next, previous) => {
    if (next.incognito !== previous.incognito) hideForIncognito(next.incognito);
  });
}

export function isDeviceWindow(window: BrowserWindow | null | undefined): boolean {
  return window !== null && window !== undefined && [...windows.values()].includes(window);
}

export async function createDeviceWindow(kind: DeviceWindowKind): Promise<BrowserWindow> {
  watchIncognito();
  const existing = windows.get(kind);
  if (existing && !existing.isDestroyed()) {
    if (!currentSettings().incognito) focusWindow(existing);
    return existing;
  }
  const parent = getWindow("main");
  const window = new BrowserWindow({
    ...baseWindowOptions("device"),
    ...DEVICE_WINDOW,
    title: WINDOW_LABELS.device[kind],
    titleBarStyle: "default",
    trafficLightPosition: undefined,
    transparent: true,
    backgroundColor: TRANSPARENT_BACKGROUND,
    maximizable: false,
    fullscreenable: false,
    parent: parent?.isVisible() ? parent : undefined,
  });
  windows.set(kind, window);
  trackRendererLoad(window.webContents);
  window.on("closed", () => {
    if (windows.get(kind) === window) windows.delete(kind);
  });
  window.once("ready-to-show", () => {
    if (!currentSettings().incognito) window.show();
  });
  initWindowZoom(window, "device");
  await loadRoute(window, ROUTE.device(kind));
  return window;
}

export function fitDevice(window: BrowserWindow, size: DeviceWindowSize): void {
  if (!isDeviceWindow(window)) throw new IpcError("forbidden", IPC_LABELS.notDeviceWindow);
  if (!(size?.width > 0 && size.height > 0)) throw new IpcError("invalid_argument", IPC_LABELS.invalidDeviceSize);
  const { size: fitted, chrome } = fitDeviceWindow(size, screen.getDisplayMatching(window.getBounds()).workAreaSize);
  window.setAspectRatio(size.width / size.height, chrome);
  window.setContentSize(fitted.width, fitted.height);
}

export async function saveDeviceScreenshot(png: unknown): Promise<string> {
  if (typeof png !== "string" || !png.startsWith(PNG_DATA_URL)) throw new IpcError("invalid_argument", IPC_LABELS.invalidScreenshot);
  const directory = app.getPath("pictures");
  await mkdir(directory, { recursive: true });
  const file = join(directory, `${APP_NAME} ${new Date().toISOString().replace(/[:.]/g, "-")}.png`);
  await writeFile(file, Buffer.from(png.slice(PNG_DATA_URL.length), "base64"));
  return file;
}
