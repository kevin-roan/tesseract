import type { BrowserWindow } from "electron";
import { stepZoom } from "../../core/config";
import type { ZoomDirection } from "../../shared/contracts/window";
import { updateSettings } from "../services/settings";
import { emitWindowState } from "../windows/state";

export async function zoomWindow(window: BrowserWindow, direction: ZoomDirection): Promise<number> {
  const zoom = stepZoom(window.webContents.getZoomFactor(), direction);
  window.webContents.setZoomFactor(zoom);
  await updateSettings({ zoom });
  emitWindowState(window);
  return zoom;
}
