import type { BrowserWindow } from "electron";
import { stepZoom } from "../../core/config";
import type { ZoomDirection } from "../../shared/contracts/window";
import { refitCapsule } from "../windows/floating-capsule";
import { emitWindowState } from "../windows/state";
import { saveWindowZoom } from "../windows/zoom";

export async function zoomWindow(window: BrowserWindow, direction: ZoomDirection): Promise<number> {
  const zoom = stepZoom(window.webContents.getZoomFactor(), direction);
  window.webContents.setZoomFactor(zoom);
  await saveWindowZoom(window, zoom);
  emitWindowState(window);
  await refitCapsule(window);
  return zoom;
}
