import type { BrowserWindow } from "electron";
import { zoomForWindow, zoomPatch } from "../../core/config";
import type { WindowKind } from "../../shared/runtime";
import { currentSettings, updateSettings } from "../services/settings";

const kinds = new WeakMap<BrowserWindow, WindowKind>();

export function initWindowZoom(window: BrowserWindow, kind: WindowKind): void {
  kinds.set(window, kind);
  applyWindowZoom(window);
}

/** Puts a window at the zoom saved for its kind. */
export function applyWindowZoom(window: BrowserWindow): void {
  if (window.isDestroyed()) return;
  const kind = kinds.get(window);
  if (!kind) return;
  const zoom = zoomForWindow(currentSettings(), kind);
  if (Math.abs(window.webContents.getZoomFactor() - zoom) > 1e-6) window.webContents.setZoomFactor(zoom);
}

export async function saveWindowZoom(window: BrowserWindow, zoom: number): Promise<void> {
  const kind = kinds.get(window);
  if (kind) await updateSettings(zoomPatch(currentSettings(), kind, zoom));
}
