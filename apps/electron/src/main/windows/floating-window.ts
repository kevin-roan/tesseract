import { BrowserWindow } from "electron";
import { ROUTE } from "../../shared/routes";
import { IpcError } from "../../shared/ipc-types";
import { IPC_LABELS, WINDOW_LABELS } from "../labels";
import { trackRendererLoad } from "../services/idle";
import { currentSettings } from "../services/settings";
import { keepBorderless } from "./compositor-border";
import { FLOAT_WINDOW, TRANSPARENT_BACKGROUND } from "./config";
import { applyCapsule, isCollapsed, markCollapsed } from "./floating-capsule";
import { closeChatPreview, hideChatPreview, releaseChatPreview, showChatPreview } from "./preview-window";
import { baseWindowOptions, focusWindow, loadRoute } from "./manager";
import { emitWindowState } from "./state";

let floating: BrowserWindow | null = null;

/** Minimizes the floating chat to a capsule, or opens it back up. The page stays loaded, so drafts survive. */
export async function setFloatingCollapsed(window: BrowserWindow, collapsed: boolean): Promise<void> {
  if (window !== floating) throw new IpcError("forbidden", IPC_LABELS.notFloatingWindow);
  if (isCollapsed(window) === collapsed) return;
  if (collapsed) hideChatPreview();
  const state = markCollapsed(window, collapsed);
  emitWindowState(window);
  await applyCapsule(window, state);
}

/** Previews a conversation next to the floating chat while the pointer is on its card. */
export async function previewFromFloating(window: BrowserWindow, runId: string | null): Promise<void> {
  if (window !== floating) throw new IpcError("forbidden", IPC_LABELS.notFloatingWindow);
  if (runId === null) releaseChatPreview();
  else if (!isCollapsed(window)) await showChatPreview(window, runId);
}

/** One always-on-top chat window that follows you across workspaces, so you can keep coding next to it. */
export async function openFloatingWindow(runId?: string): Promise<BrowserWindow> {
  if (floating && !floating.isDestroyed()) {
    const existing = floating;
    if (runId) await loadRoute(existing, ROUTE.float(runId));
    await setFloatingCollapsed(existing, false);
    focusWindow(existing);
    return existing;
  }
  const window = new BrowserWindow({
    ...baseWindowOptions("float"),
    ...FLOAT_WINDOW,
    title: WINDOW_LABELS.float,
    // Lets the capsule's round corners show. Other platforms round the window themselves and may not resize a transparent one.
    ...(process.platform === "linux" ? { transparent: true, backgroundColor: TRANSPARENT_BACKGROUND } : {}),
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
  keepBorderless(window);
  trackRendererLoad(window.webContents);
  window.on("closed", () => {
    if (floating !== window) return;
    floating = null;
    closeChatPreview();
  });
  window.on("hide", hideChatPreview);
  window.webContents.setZoomFactor(currentSettings().zoom);
  window.once("ready-to-show", () => window.show());
  await loadRoute(window, ROUTE.float(runId));
  return window;
}
