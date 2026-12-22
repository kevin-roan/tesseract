import type { MenuItemConstructorOptions } from "electron";
import type { AppCommand } from "../../shared/contracts/app";
import type { Platform } from "../../shared/runtime";
import { TRAY_ICON } from "../constants";
import { TRAY_LABELS } from "../labels";

export interface TrayActions {
  open(): void;
  hide(): void;
  command(command: AppCommand): void;
  floatingChat(): void;
  restartController(): void;
  stopController(): void;
  stopSandboxes(): void;
  installUpdate(): void;
  stopSharing(): void;
  quit(): void;
}

export interface TrayMenuOptions {
  updateReady: string | null;
  /** Someone is viewing this computer's screen. */
  sharing?: boolean;
}

export function trayMenuTemplate(actions: TrayActions, options: TrayMenuOptions): MenuItemConstructorOptions[] {
  const update: MenuItemConstructorOptions[] = options.updateReady
    ? [{ label: TRAY_LABELS.restartToUpdate(options.updateReady), click: () => actions.installUpdate() }]
    : [];
  const sharing: MenuItemConstructorOptions[] = options.sharing
    ? [{ label: TRAY_LABELS.stopSharing, click: () => actions.stopSharing() }, { type: "separator" }]
    : [];
  return [
    ...sharing,
    { label: TRAY_LABELS.open, click: () => actions.open() },
    { label: TRAY_LABELS.hide, click: () => actions.hide() },
    { label: TRAY_LABELS.refresh, click: () => actions.command({ type: "refresh" }) },
    { label: TRAY_LABELS.pair, click: () => actions.command({ type: "pair" }) },
    { label: TRAY_LABELS.pairHost, click: () => actions.command({ type: "pair-host" }) },
    { label: TRAY_LABELS.preferences, click: () => actions.command({ type: "preferences" }) },
    { type: "separator" },
    { label: TRAY_LABELS.quickChat, click: () => actions.floatingChat() },
    { type: "separator" },
    { label: TRAY_LABELS.restartController, click: () => actions.restartController() },
    { label: TRAY_LABELS.stopController, click: () => actions.stopController() },
    { label: TRAY_LABELS.stopSandboxes, click: () => actions.stopSandboxes() },
    { type: "separator" },
    ...update,
    { label: TRAY_LABELS.quit, click: () => actions.quit() },
  ];
}

export interface TrayIconChoice {
  segments: readonly string[];
  size: number;
  template: boolean;
}

export function trayIconChoices(target: Platform): TrayIconChoice[] {
  const size = TRAY_ICON.size[target];
  const fallback = { segments: TRAY_ICON.default, size, template: false };
  return target === "darwin" ? [{ segments: TRAY_ICON.macTemplate, size, template: true }, fallback] : [fallback];
}

export function togglesOnClick(target: Platform): boolean {
  return target !== "darwin";
}
