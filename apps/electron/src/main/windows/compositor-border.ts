import { setTimeout as sleep } from "node:timers/promises";
import type { BrowserWindow } from "electron";
import { Hyprland, isHyprland, type HyprlandWindow } from "../../core/hyprland";
import { createLogger } from "../../core/log";
import { COMPOSITOR_LOOKUP } from "./config";

const log = createLogger("compositor-border");

/** Our window in Hyprland's list, which knows only pid and title. */
export async function ownWindow(hyprland: Hyprland, window: BrowserWindow): Promise<HyprlandWindow | null> {
  const title = window.getTitle();
  return (await hyprland.windows()).find((entry) => entry.pid === process.pid && entry.title === title) ?? null;
}

async function removeBorder(hyprland: Hyprland, window: BrowserWindow): Promise<void> {
  for (let attempt = 0; attempt < COMPOSITOR_LOOKUP.attempts; attempt += 1) {
    if (window.isDestroyed() || !window.isVisible()) return;
    const match = await ownWindow(hyprland, window);
    if (match) return hyprland.removeBorder(match.address);
    await sleep(COMPOSITOR_LOOKUP.intervalMs);
  }
}

/** Hyprland frames every window; reapplied on each show because a hidden window comes back as a new one. */
export function keepBorderless(window: BrowserWindow): void {
  if (!isHyprland(process.platform, process.env)) return;
  const hyprland = new Hyprland(process.env);
  window.on("show", () => {
    removeBorder(hyprland, window).catch((error: unknown) => log.warn(`could not remove the window border: ${String(error)}`));
  });
}
