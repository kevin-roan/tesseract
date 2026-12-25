import { BrainContextIdSchema } from "@tesseract/protocol";
import { app, BrowserWindow, nativeTheme } from "electron";
import { isDeviceWindowKind } from "../../shared/device-window";
import { IpcError } from "../../shared/ipc-types";
import { defineService, type HandlerContext } from "./_framework/define";
import { zoomWindow } from "../app/zoom";
import { IPC_LABELS } from "../labels";
import { createChatWindow, isRunId } from "../windows/chat-window";
import { dismissChatPreview, syncChatPreview } from "../windows/preview-window";
import { openFloatingWindow, previewFromFloating, setFloatingCollapsed } from "../windows/floating-window";
import { createDeviceWindow, fitDevice, saveDeviceScreenshot } from "../windows/device-window";
import { dispatchCommand } from "../services/commands";
import { createMainWindow, createOnboardingWindow, focusWindow, getWindow } from "../windows/manager";
import { emitWindowState, windowState } from "../windows/state";

function windowOf(context: HandlerContext): BrowserWindow {
  if (!context.window) throw new IpcError("unavailable", "The sender has no window");
  return context.window;
}

const WATCHED_EVENTS = ["maximize", "unmaximize", "enter-full-screen", "leave-full-screen", "focus", "blur", "show", "hide"] as const;

export default defineService(
  "window",
  {
    state: (context) => windowState(windowOf(context)),
    minimize: (context) => windowOf(context).minimize(),
    toggleMaximize: (context) => {
      const window = windowOf(context);
      if (window.isMaximized()) window.unmaximize();
      else window.maximize();
      return windowState(window);
    },
    close: (context) => windowOf(context).close(),
    setFullscreen: (context, on) => {
      const window = windowOf(context);
      window.setFullScreen(on);
      return windowState(window);
    },
    zoom: (context, direction) => zoomWindow(windowOf(context), direction),
    openOnboarding: async (_context, step) => {
      await createOnboardingWindow(step);
    },
    openDevice: async (_context, kind) => {
      if (!isDeviceWindowKind(kind)) throw new IpcError("invalid_argument", IPC_LABELS.invalidDeviceKind);
      await createDeviceWindow(kind);
    },
    openChat: async (_context, runId) => {
      if (!isRunId(runId)) throw new IpcError("invalid_argument", IPC_LABELS.invalidRunId);
      await createChatWindow(runId);
    },
    openFloating: async (_context, runId) => {
      if (runId !== undefined && !isRunId(runId)) throw new IpcError("invalid_argument", IPC_LABELS.invalidRunId);
      await openFloatingWindow(runId);
    },
    setFloatingCollapsed: (context, collapsed) => setFloatingCollapsed(windowOf(context), collapsed === true),
    previewChat: async (context, runId) => {
      if (runId !== null && !isRunId(runId)) throw new IpcError("invalid_argument", IPC_LABELS.invalidRunId);
      await previewFromFloating(windowOf(context), runId);
    },
    previewState: (context, runId, unsent) => {
      if (runId !== null && !isRunId(runId)) throw new IpcError("invalid_argument", IPC_LABELS.invalidRunId);
      syncChatPreview(windowOf(context), runId, unsent === true);
    },
    openInMain: async (_context, runId) => {
      if (!isRunId(runId)) throw new IpcError("invalid_argument", IPC_LABELS.invalidRunId);
      dismissChatPreview();
      await dispatchCommand({ type: "navigate", page: "agents", params: { runId } });
    },
    openBrain: async (_context, contextId) => {
      if (contextId !== undefined && !BrainContextIdSchema.safeParse(contextId).success) throw new IpcError("invalid_argument", IPC_LABELS.invalidBrainContextId);
      dismissChatPreview();
      await dispatchCommand({ type: "navigate", page: "brain", params: contextId ? { contextId } : {} });
    },
    fitDevice: (context, size) => fitDevice(windowOf(context), size),
    saveDeviceScreenshot: (_context, png) => saveDeviceScreenshot(png),
    setAccelGuard: (context, active) => {
      windowOf(context).webContents.setIgnoreMenuShortcuts(active === true);
    },
    openMain: async (context) => {
      focusWindow(await createMainWindow());
      if (context.window && context.window === getWindow("onboarding")) context.window.close();
    },
  },
  {
    start: () => {
      const attach = (_event: unknown, window: BrowserWindow) => {
        for (const name of WATCHED_EVENTS) window.on(name as "focus", () => emitWindowState(window));
      };
      app.on("browser-window-created", attach);
      const onTheme = () => {
        for (const window of BrowserWindow.getAllWindows()) emitWindowState(window);
      };
      nativeTheme.on("updated", onTheme);
      return () => {
        app.off("browser-window-created", attach);
        nativeTheme.off("updated", onTheme);
      };
    },
  },
);
