import { DESKTOP_MODIFIERS, type DesktopKey, type DesktopModifier, type DesktopPageCommand, type DesktopPublisherInfo } from "@tesseract/protocol";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  BackspaceIcon,
  KeyReturnIcon,
} from "phosphor-react-native";

import type { DesktopModifierKey, DesktopShortcut } from "../types";
import { DESKTOP_VIEW_COPY } from "./content";

type Platform = DesktopPublisherInfo["platform"];

export function modifierKeys(platform: Platform | null): DesktopModifierKey[] {
  return [
    { modifier: "ctrl", label: "Ctrl" },
    { modifier: "alt", label: platform === "darwin" ? "⌥" : "Alt" },
    { modifier: "shift", label: "Shift" },
    { modifier: "meta", label: DESKTOP_VIEW_COPY.meta[platform ?? "linux"] },
  ];
}

export const NAMED_KEYS: readonly DesktopShortcut[] = [
  { id: "escape", label: "Esc", key: "escape", modifiers: [] },
  { id: "tab", label: "Tab", key: "tab", modifiers: [] },
  { id: "left", label: "Left", key: "left", modifiers: [], icon: ArrowLeftIcon },
  { id: "up", label: "Up", key: "up", modifiers: [], icon: ArrowUpIcon },
  { id: "down", label: "Down", key: "down", modifiers: [], icon: ArrowDownIcon },
  { id: "right", label: "Right", key: "right", modifiers: [], icon: ArrowRightIcon },
  { id: "enter", label: "Enter", key: "enter", modifiers: [], icon: KeyReturnIcon },
  { id: "backspace", label: "Backspace", key: "backspace", modifiers: [], icon: BackspaceIcon },
];

/** Letters and digits for the held modifiers (the soft keyboard types plain text, so Ctrl + a letter comes from here). */
export const CHARACTER_KEYS: readonly DesktopShortcut[] = [..."abcdefghijklmnopqrstuvwxyz0123456789"].map((key) => ({
  id: key,
  label: key.toUpperCase(),
  key: key as DesktopKey,
  modifiers: [],
}));

/** Everyday combos with the computer's own command key (⌘ on macOS, Ctrl elsewhere). Ctrl+Alt+Del can't be injected. */
export function comboKeys(platform: Platform | null): DesktopShortcut[] {
  const command: DesktopModifier = platform === "darwin" ? "meta" : "ctrl";
  const { combos } = DESKTOP_VIEW_COPY;
  return [
    { id: "copy", label: combos.copy, key: "c", modifiers: [command] },
    { id: "paste", label: combos.paste, key: "v", modifiers: [command] },
    { id: "cut", label: combos.cut, key: "x", modifiers: [command] },
    { id: "undo", label: combos.undo, key: "z", modifiers: [command] },
    { id: "select-all", label: combos.selectAll, key: "a", modifiers: [command] },
    { id: "switch-app", label: combos.switchApp, key: "tab", modifiers: [platform === "darwin" ? "meta" : "alt"] },
  ];
}

/** A key press with the shortcut's own modifiers plus the sticky ones, each once, in a stable order. */
export function keyCommand(shortcut: DesktopShortcut, sticky: readonly DesktopModifier[]): DesktopPageCommand {
  const held = new Set<DesktopModifier>([...shortcut.modifiers, ...sticky]);
  return { kind: "key", key: shortcut.key, modifiers: DESKTOP_MODIFIERS.filter((modifier) => held.has(modifier)) };
}

export function toggleModifier(active: readonly DesktopModifier[], modifier: DesktopModifier): DesktopModifier[] {
  return active.includes(modifier) ? active.filter((item) => item !== modifier) : [...active, modifier];
}
