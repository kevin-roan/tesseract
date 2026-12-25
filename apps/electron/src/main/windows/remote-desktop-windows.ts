import { BrowserWindow, screen, type WebContents } from "electron";
import { zoomForWindow } from "../../core/config";
import { eventChannel } from "../../shared/ipc";
import type { CaptureCommand } from "../../shared/contracts/remoteDesktop";
import { ROUTE } from "../../shared/routes";
import { WINDOW_LABELS } from "../labels";
import { currentSettings } from "../services/settings";
import { APPROVAL_WINDOW, CAPTURE_WINDOW } from "./config";
import { baseWindowOptions, loadRoute } from "./manager";
import { initWindowZoom } from "./zoom";

let approval: BrowserWindow | null = null;

function live(window: BrowserWindow | null): BrowserWindow | null {
  return window && !window.isDestroyed() ? window : null;
}

/**
 * The prompt for a phone's request: small, on top of everything, on every workspace. It does not take the focus, so
 * a key press meant for another app cannot answer it, and screen captures leave it out where the platform can.
 */
export async function openApprovalWindow(onClosed: () => void): Promise<void> {
  if (live(approval)) return;
  const window = new BrowserWindow({
    ...baseWindowOptions("approval"),
    ...APPROVAL_WINDOW,
    title: WINDOW_LABELS.approval,
    titleBarStyle: "hidden",
    trafficLightPosition: undefined,
    center: true,
    alwaysOnTop: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
  });
  approval = window;
  window.on("page-title-updated", (event) => event.preventDefault());
  window.setAlwaysOnTop(true, "screen-saver");
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  window.setContentProtection(true);
  if (process.platform === "darwin") window.setWindowButtonVisibility(false);
  window.on("closed", () => {
    if (approval !== window) return;
    approval = null;
    onClosed();
  });
  initWindowZoom(window, "approval");
  await loadRoute(window, ROUTE.desktopApproval());
}

export function ownsApproval(sender: WebContents): boolean {
  return live(approval)?.webContents === sender;
}

/** Sizes the prompt to its content (`height` in CSS pixels). The first call also shows it, so it never appears empty. */
export function fitApprovalWindow(height: number): void {
  const window = live(approval);
  if (!window) return;
  const zoom = zoomForWindow(currentSettings(), "approval");
  const { workArea } = screen.getDisplayMatching(window.getBounds());
  window.setContentSize(Math.round(APPROVAL_WINDOW.width * zoom), Math.min(Math.ceil(height * zoom), workArea.height));
  if (window.isVisible()) return;
  window.center();
  window.showInactive();
}

export function closeApprovalWindow(): void {
  const window = live(approval);
  approval = null;
  window?.destroy();
}

/** desktopCapturer ids of our own prompt, which is never offered for viewing. */
export function privateSourceIds(): Set<string> {
  const window = live(approval);
  return new Set(window ? [window.getMediaSourceId()] : []);
}

/** The same prompt in Hyprland's window list, which knows only pid and title. */
export function isPrivateWindow(window: { pid: number; title: string }): boolean {
  return window.pid === process.pid && window.title === WINDOW_LABELS.approval;
}

/** The hidden window that captures and encodes; it exists only while something needs it. */
export function createCaptureWindow(): BrowserWindow {
  const options = baseWindowOptions("capture");
  return new BrowserWindow({
    ...options,
    ...CAPTURE_WINDOW,
    title: WINDOW_LABELS.capture,
    skipTaskbar: true,
    focusable: false,
    webPreferences: { ...options.webPreferences, backgroundThrottling: false },
  });
}

export async function loadCaptureWindow(window: BrowserWindow): Promise<void> {
  await loadRoute(window, ROUTE.desktopCapture());
}

export function sendCaptureCommand(window: BrowserWindow, command: CaptureCommand): void {
  if (!window.isDestroyed()) window.webContents.send(eventChannel("remoteDesktop", "capture"), command);
}
