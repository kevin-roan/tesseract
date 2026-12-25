import type { BrowserWindow } from "electron";
import { createLogger } from "../../core/log";
import { resizeFromCorner, type Size } from "./capsule-placement";
import { placeInCompositor, windowPlacement } from "./compositor-placement";
import { CAPSULE_WINDOW, FLOAT_WINDOW } from "./config";

const log = createLogger("floating-capsule");

interface CapsuleState {
  collapsed: boolean;
  /** The chat's size before it was minimized. */
  size: Size;
  revision: number;
}

const states = new WeakMap<BrowserWindow, CapsuleState>();

export function isCollapsed(window: BrowserWindow): boolean {
  return states.get(window)?.collapsed ?? false;
}

export function markCollapsed(window: BrowserWindow, collapsed: boolean): CapsuleState {
  const state = states.get(window) ?? { collapsed, size: FLOAT_WINDOW, revision: 0 };
  state.collapsed = collapsed;
  state.revision += 1;
  states.set(window, state);
  return state;
}

function capsuleSize(window: BrowserWindow): Size {
  const zoom = window.webContents.getZoomFactor();
  return { width: Math.round(CAPSULE_WINDOW.width * zoom), height: Math.round(CAPSULE_WINDOW.height * zoom) };
}

/** Resizes the window to match its state from `markCollapsed`; a newer change takes over from a running one. */
export async function applyCapsule(window: BrowserWindow, state: CapsuleState): Promise<void> {
  const { collapsed, revision } = state;
  const current = () => !window.isDestroyed() && state.revision === revision;
  const { bounds, area } = await windowPlacement(window);
  if (!current()) return;
  const capsule = capsuleSize(window);
  // Minimized again before it had grown back: the size on screen is not one the user chose.
  if (collapsed && bounds.width >= FLOAT_WINDOW.minWidth && bounds.height >= FLOAT_WINDOW.minHeight) {
    state.size = { width: bounds.width, height: bounds.height };
  }
  const target = resizeFromCorner(bounds, collapsed ? capsule : state.size, area);
  if (process.platform === "darwin") window.setWindowButtonVisibility(!collapsed);
  if (collapsed) {
    window.setMaximumSize(0, 0);
    window.setMinimumSize(target.width, target.height);
    window.setBounds(target);
    window.setMaximumSize(target.width, target.height);
  } else {
    window.setMaximumSize(0, 0);
    window.setBounds(target);
    window.setMinimumSize(FLOAT_WINDOW.minWidth, FLOAT_WINDOW.minHeight);
  }
  await placeInCompositor(window, target, collapsed ? Math.round(target.height / 2) : null, current).catch((error: unknown) =>
    log.warn(`could not place the floating chat: ${String(error)}`),
  );
}

/** Fits the capsule to a new zoom; an open window keeps its size. */
export async function refitCapsule(window: BrowserWindow): Promise<void> {
  if (isCollapsed(window)) await applyCapsule(window, markCollapsed(window, true));
}
