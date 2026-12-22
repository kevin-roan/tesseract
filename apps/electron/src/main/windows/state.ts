import { nativeTheme, type BrowserWindow } from "electron";
import type { WindowState } from "../../shared/contracts/window";
import { eventChannel } from "../../shared/ipc";
import { isCollapsed } from "./floating-capsule";

export function windowState(window: BrowserWindow): WindowState {
  return {
    maximized: window.isMaximized(),
    fullscreen: window.isFullScreen(),
    focused: window.isFocused(),
    visible: window.isVisible(),
    collapsed: isCollapsed(window),
    zoom: window.webContents.getZoomFactor(),
    systemDark: nativeTheme.shouldUseDarkColors,
  };
}

export function emitWindowState(window: BrowserWindow): void {
  if (!window.isDestroyed()) window.webContents.send(eventChannel("window", "state"), windowState(window));
}
