import { AgentRunIdSchema } from "@tesseract/protocol";
import { BrowserWindow } from "electron";
import { ROUTE } from "../../shared/routes";
import { WINDOW_LABELS } from "../labels";
import { trackRendererLoad } from "../services/idle";
import { currentSettings } from "../services/settings";
import { CHAT_WINDOW, CHAT_WINDOW_OFFSET } from "./config";
import { baseWindowOptions, focusWindow, getWindow, loadRoute } from "./manager";

const windows = new Map<string, BrowserWindow>();

export function isRunId(value: unknown): value is string {
  return AgentRunIdSchema.safeParse(value).success;
}

function cascadeFrom(anchor: BrowserWindow | null): { x?: number; y?: number } {
  if (!anchor || !anchor.isVisible()) return {};
  const bounds = anchor.getBounds();
  return { x: bounds.x + CHAT_WINDOW_OFFSET * (windows.size + 1), y: bounds.y + CHAT_WINDOW_OFFSET * (windows.size + 1) };
}

export async function createChatWindow(runId: string): Promise<BrowserWindow> {
  const existing = windows.get(runId);
  if (existing && !existing.isDestroyed()) {
    focusWindow(existing);
    return existing;
  }
  const window = new BrowserWindow({
    ...baseWindowOptions("chat"),
    ...CHAT_WINDOW,
    ...cascadeFrom(getWindow("main")),
    title: WINDOW_LABELS.chat,
  });
  windows.set(runId, window);
  trackRendererLoad(window.webContents);
  window.on("closed", () => {
    if (windows.get(runId) === window) windows.delete(runId);
  });
  window.webContents.setZoomFactor(currentSettings().zoom);
  window.once("ready-to-show", () => window.show());
  await loadRoute(window, ROUTE.chat(runId));
  return window;
}
