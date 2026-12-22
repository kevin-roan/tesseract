import type { Platform } from "../../shared/runtime";
import { isHyprland } from "../hyprland";
import { HyprlandBackend } from "./hyprland";
import { MacBackend } from "./macos";
import type { InputBackend } from "./types";
import { WaylandBackend } from "./wayland";
import { WindowsBackend } from "./windows";
import { X11Backend } from "./x11";

export * from "./coords";
export * from "./injector";
export * from "./types";
export { INPUT_LABELS } from "./labels";

export interface InputBackendDeps {
  platform: Platform;
  displayServer: "x11" | "wayland" | null;
  env: NodeJS.ProcessEnv;
  uid: number;
  /** macOS Accessibility. */
  trusted(): boolean;
}

export function createInputBackend(deps: InputBackendDeps): InputBackend {
  if (deps.platform === "darwin") return new MacBackend(deps);
  if (deps.platform === "win32") return new WindowsBackend(deps);
  if (deps.displayServer === "wayland" && isHyprland("linux", deps.env)) return new HyprlandBackend(deps);
  return deps.displayServer === "wayland" ? new WaylandBackend(deps) : new X11Backend(deps);
}
