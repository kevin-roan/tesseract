import { setTimeout as sleep } from "node:timers/promises";
import { screen, type BrowserWindow } from "electron";
import { Hyprland, isHyprland } from "../../core/hyprland";
import { contains, sameRect } from "./capsule-placement";
import { ownWindow } from "./compositor-border";
import { COMPOSITOR_LOOKUP } from "./config";
import type { Rect } from "./window-state";

export interface Placement {
  bounds: Rect;
  area: Rect;
  /** `area` without bars and docks. */
  workArea: Rect;
}

function compositor(): Hyprland | null {
  return isHyprland(process.platform, process.env) ? new Hyprland(process.env) : null;
}

async function hyprlandPlacement(hyprland: Hyprland, window: BrowserWindow): Promise<Placement | null> {
  const own = await ownWindow(hyprland, window);
  if (!own) return null;
  const { rect } = own;
  const monitors = await hyprland.monitors();
  const monitor = monitors.find((entry) => contains(entry.rect, rect.x + rect.width / 2, rect.y + rect.height / 2)) ?? monitors.find((entry) => entry.focused);
  return monitor ? { bounds: rect, area: monitor.rect, workArea: monitor.workArea } : null;
}

/** Where the window is. Wayland does not tell clients, so Hyprland is asked directly. */
export async function windowPlacement(window: BrowserWindow): Promise<Placement> {
  const hyprland = compositor();
  const placed = hyprland ? await hyprlandPlacement(hyprland, window).catch(() => null) : null;
  if (placed) return placed;
  const bounds = window.getBounds();
  const { workArea } = screen.getDisplayMatching(bounds);
  return { bounds, area: workArea, workArea };
}

/** Prepares Hyprland to open a hidden window at `rect` instead of tiling it; other systems follow the window's own bounds. */
export async function openInCompositor(window: BrowserWindow, name: string, rect: Rect, area: Rect): Promise<void> {
  await compositor()?.openAt(name, window.getTitle(), { ...rect, x: rect.x - area.x, y: rect.y - area.y });
}

/**
 * Hyprland keeps its own size for a floating window and limits it to the last size range the window committed, so this
 * repeats until the new range has arrived. `rounding` null goes back to the user's own setting.
 */
export async function placeInCompositor(window: BrowserWindow, rect: Rect, rounding: number | null, current: () => boolean): Promise<void> {
  const hyprland = compositor();
  if (!hyprland) return;
  let rounded = false;
  for (let attempt = 0; attempt < COMPOSITOR_LOOKUP.attempts; attempt += 1) {
    if (window.isDestroyed() || !current()) return;
    const own = await ownWindow(hyprland, window);
    if (!current()) return;
    if (own) {
      if (!rounded) await hyprland.setRounding(own.address, rounding);
      rounded = true;
      if (sameRect(own.rect, rect)) return;
      await hyprland.place(own.address, rect);
    }
    await sleep(COMPOSITOR_LOOKUP.intervalMs);
  }
}
