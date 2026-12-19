import { BrowserWindow } from "electron";
import { ROUTE } from "../../shared/routes";
import { WINDOW_LABELS } from "../labels";
import { trackRendererLoad } from "../services/idle";
import { currentSettings, onSettingsChanged } from "../services/settings";
import { FLOAT_WINDOW, FLOAT_WINDOW_COLLAPSED_HEIGHT } from "./config";
import { baseWindowOptions, focusWindow, loadRoute } from "./manager";

let floating: BrowserWindow | null = null;
let watchingIncognito = false;

/** Incognito hides the quick chat like the other satellite windows; turning it off brings it back. */
function watchIncognito(): void {
  if (watchingIncognito) return;
  watchingIncognito = true;
  onSettingsChanged((next, previous) => {
    if (next.incognito === previous.incognito || !floating || floating.isDestroyed()) return;
    if (next.incognito) floating.hide();
    else floating.show();
  });
}

/** One always-on-top chat window that follows you across workspaces, so you can keep coding next to it. */
export async function openFloatingWindow(runId?: string): Promise<BrowserWindow> {
  watchIncognito();
  if (floating && !floating.isDestroyed()) {
    if (runId) await loadRoute(floating, ROUTE.float(runId));
    if (!currentSettings().incognito) focusWindow(floating);
    return floating;
  }
  const window = new BrowserWindow({
    ...baseWindowOptions("float"),
    ...FLOAT_WINDOW,
    title: WINDOW_LABELS.float,
    alwaysOnTop: true,
    maximizable: false,
    fullscreenable: false,
  });
  floating = window;
  // Keep the window title stable so compositor rules (Hyprland/Sway) can match "Quick chat".
  window.on("page-title-updated", (event) => event.preventDefault());
  window.setAlwaysOnTop(true, "floating");
  // macOS: follow every Space, including full-screen apps, without hiding the Dock icon.
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  trackRendererLoad(window.webContents);
  window.on("closed", () => {
    if (floating === window) floating = null;
  });
  window.webContents.setZoomFactor(currentSettings().zoom);
  window.once("ready-to-show", () => {
    if (!currentSettings().incognito) window.show();
  });
  await loadRoute(window, ROUTE.float(runId));
  return window;
}

const expandedHeights = new WeakMap<BrowserWindow, number>();

/** Collapse to just the titlebar (remembering the height), or grow back to the remembered height. */
export function collapseFloating(window: BrowserWindow, on: boolean): void {
  const { width, height } = window.getBounds();
  if (on) {
    if (expandedHeights.has(window)) return;
    expandedHeights.set(window, height);
    window.setMinimumSize(FLOAT_WINDOW.minWidth, FLOAT_WINDOW_COLLAPSED_HEIGHT);
    window.setSize(width, FLOAT_WINDOW_COLLAPSED_HEIGHT);
    return;
  }
  const restored = expandedHeights.get(window);
  if (restored === undefined) return;
  expandedHeights.delete(window);
  window.setMinimumSize(FLOAT_WINDOW.minWidth, FLOAT_WINDOW.minHeight);
  window.setSize(width, restored);
}
