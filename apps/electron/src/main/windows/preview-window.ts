import { BrowserWindow } from "electron";
import { createLogger } from "../../core/log";
import { eventChannel } from "../../shared/ipc";
import { IpcError } from "../../shared/ipc-types";
import { ROUTE } from "../../shared/routes";
import { IPC_LABELS, WINDOW_LABELS } from "../labels";
import { deliverWhenReady, trackRendererLoad } from "../services/idle";
import { currentSettings } from "../services/settings";
import { sameRect } from "./capsule-placement";
import { keepBorderless } from "./compositor-border";
import { openInCompositor, placeInCompositor, windowPlacement } from "./compositor-placement";
import { PREVIEW_GAP, PREVIEW_HIDE_DELAY_MS, PREVIEW_WINDOW } from "./config";
import { baseWindowOptions, loadRoute } from "./manager";
import { previewRect } from "./preview-placement";
import type { Rect } from "./window-state";

const log = createLogger("preview-window");
const COMPOSITOR_RULE = "tesseract-chat-preview";

interface Preview {
  window: BrowserWindow;
  loaded: Promise<void>;
  /** Where it was last shown. */
  rect: Rect | null;
}

let preview: Preview | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
/** Moves on every show and hide, so a slower earlier one stops. */
let revision = 0;

function cancelHide(): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
}

function createPreview(): Preview {
  const window = new BrowserWindow({
    ...baseWindowOptions("preview"),
    ...PREVIEW_WINDOW,
    title: WINDOW_LABELS.preview,
    alwaysOnTop: true,
    focusable: false,
    skipTaskbar: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
  });
  window.on("page-title-updated", (event) => event.preventDefault());
  window.setAlwaysOnTop(true, "floating");
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  if (process.platform === "darwin") window.setWindowButtonVisibility(false);
  keepBorderless(window);
  trackRendererLoad(window.webContents);
  window.on("closed", () => {
    if (preview?.window !== window) return;
    preview = null;
    revision += 1;
    cancelHide();
  });
  window.webContents.setZoomFactor(currentSettings().zoom);
  return { window, loaded: loadRoute(window, ROUTE.preview()), rect: null };
}

function showRun(window: BrowserWindow, runId: string | null): void {
  const contents = window.webContents;
  deliverWhenReady(contents, () => {
    if (!contents.isDestroyed()) contents.send(eventChannel("window", "preview"), runId);
  });
}

/** Opens the preview in the free space next to `anchor`, or moves the open one to another conversation. */
export async function showChatPreview(anchor: BrowserWindow, runId: string): Promise<void> {
  cancelHide();
  revision += 1;
  const started = revision;
  const current = () => revision === started;
  const target = (preview ??= createPreview());
  const { window } = target;
  try {
    const [{ bounds, area, workArea }] = await Promise.all([windowPlacement(anchor), target.loaded]);
    if (!current()) return;
    const rect = previewRect(bounds, workArea, PREVIEW_WINDOW, PREVIEW_GAP);
    if (!rect) return hideChatPreview();
    showRun(window, runId);
    const visible = window.isVisible();
    if (visible && target.rect && sameRect(target.rect, rect)) return;
    if (!visible) await openInCompositor(window, COMPOSITOR_RULE, rect, area);
    if (!current()) return;
    window.setBounds(rect);
    window.webContents.setZoomFactor(currentSettings().zoom);
    if (!visible) window.showInactive();
    target.rect = rect;
    await placeInCompositor(window, rect, null, current);
  } catch (error) {
    log.warn(`could not show the chat preview: ${String(error)}`);
    if (current()) closeChatPreview();
  }
}

/** Closes the preview soon, leaving time to move the pointer into it or to another card. */
export function releaseChatPreview(): void {
  cancelHide();
  hideTimer = setTimeout(hideChatPreview, PREVIEW_HIDE_DELAY_MS);
}

export function holdChatPreview(window: BrowserWindow, held: boolean): void {
  if (window !== preview?.window) throw new IpcError("forbidden", IPC_LABELS.notPreviewWindow);
  if (!held) releaseChatPreview();
  else if (window.isVisible()) cancelHide();
}

/** The page stays loaded so the next preview opens at once, but without a conversation, which would count as read. */
export function hideChatPreview(): void {
  cancelHide();
  revision += 1;
  if (!preview || preview.window.isDestroyed()) return;
  preview.window.hide();
  showRun(preview.window, null);
}

export function closeChatPreview(): void {
  cancelHide();
  revision += 1;
  const window = preview?.window;
  preview = null;
  if (window && !window.isDestroyed()) window.destroy();
}
