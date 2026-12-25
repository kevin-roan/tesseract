import { BrowserWindow } from "electron";
import { createLogger } from "../../core/log";
import { eventChannel } from "../../shared/ipc";
import { ROUTE } from "../../shared/routes";
import { WINDOW_LABELS } from "../labels";
import { deliverWhenReady, trackRendererLoad } from "../services/idle";
import { sameRect } from "./capsule-placement";
import { keepBorderless } from "./compositor-border";
import { openInCompositor, placeInCompositor, windowPlacement } from "./compositor-placement";
import { PREVIEW_GAP, PREVIEW_WINDOW } from "./config";
import { baseWindowOptions, loadRoute } from "./manager";
import { previewRect } from "./preview-placement";
import type { Rect } from "./window-state";
import { applyWindowZoom, initWindowZoom } from "./zoom";

const log = createLogger("preview-window");
const COMPOSITOR_RULE = "tesseract-chat-preview";

interface Preview {
  window: BrowserWindow;
  loaded: Promise<void>;
  /** Where it was last shown. */
  rect: Rect | null;
  /** The conversation it was last asked to show. */
  runId: string | null;
  /** It holds a message that was not sent yet, which closing would lose. */
  unsent: boolean;
}

let preview: Preview | null = null;
/** Moves on every show and hide, so a slower earlier one stops. */
let revision = 0;

function createPreview(): Preview {
  const window = new BrowserWindow({
    ...baseWindowOptions("preview"),
    ...PREVIEW_WINDOW,
    title: WINDOW_LABELS.preview,
    alwaysOnTop: true,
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
  });
  initWindowZoom(window, "preview");
  return { window, loaded: loadRoute(window, ROUTE.preview()), rect: null, runId: null, unsent: false };
}

/** Resolves once the page has the conversation; never for a window closed before its page is ready. */
function showRun(window: BrowserWindow, runId: string): Promise<void> {
  const contents = window.webContents;
  return new Promise((resolve) => {
    deliverWhenReady(contents, () => {
      if (contents.isDestroyed()) return;
      contents.send(eventChannel("window", "preview"), runId);
      resolve();
    });
  });
}

/** Opens the preview in the free space next to `anchor`, or moves the open one to another conversation. */
async function showChatPreview(anchor: BrowserWindow, runId: string): Promise<void> {
  revision += 1;
  const started = revision;
  const current = () => revision === started;
  const target = (preview ??= createPreview());
  target.runId = runId;
  const { window } = target;
  try {
    const [{ bounds, area, workArea }] = await Promise.all([windowPlacement(anchor), target.loaded]);
    if (!current()) return;
    const rect = previewRect(bounds, workArea, PREVIEW_WINDOW, PREVIEW_GAP);
    if (!rect) return closeChatPreview();
    await showRun(window, runId);
    if (!current()) return;
    const visible = window.isVisible();
    if (visible && target.rect && sameRect(target.rect, rect)) return;
    if (!visible) await openInCompositor(window, COMPOSITOR_RULE, rect, area);
    if (!current()) return;
    window.setBounds(rect);
    applyWindowZoom(window);
    if (!visible) window.showInactive();
    target.rect = rect;
    await placeInCompositor(window, rect, null, current);
  } catch (error) {
    log.warn(`could not show the chat preview: ${String(error)}`);
    if (current()) closeChatPreview();
  }
}

/** Shows the conversation, or closes the preview when it is the one already there. */
export async function toggleChatPreview(anchor: BrowserWindow, runId: string): Promise<void> {
  if (preview?.runId === runId) closeChatPreview();
  else await showChatPreview(anchor, runId);
}

/** Keeps up with the page: a reply moves the conversation to a new turn. */
export function syncChatPreview(window: BrowserWindow, runId: string | null, unsent: boolean): void {
  if (preview?.window !== window) return;
  if (runId) preview.runId = runId;
  preview.unsent = unsent;
}

/** Closes the preview because the user moved on, unless that would lose a message they have not sent yet. */
export function dismissChatPreview(): void {
  if (!preview?.unsent) closeChatPreview();
}

/** Destroys the window: one kept hidden for reuse can end up on screen with no conversation, as an empty panel. */
function closeChatPreview(): void {
  revision += 1;
  const window = preview?.window;
  preview = null;
  if (window && !window.isDestroyed()) window.destroy();
}
