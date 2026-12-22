import { useMemo } from "react";
import { useSettings } from "../settings";
import { currentPlatform } from "../runtime";
import { resolveBindings, shortcutKeys, type KeymapSettings } from "./bindings";
import type { ShortcutId } from "./constants";

export function useKeymapSettings(): KeymapSettings {
  const { keybindings, keyPrefix, keyLeader } = useSettings();
  return useMemo(() => ({ keybindings, keyPrefix, keyLeader }), [keybindings, keyPrefix, keyLeader]);
}

export function useResolvedBindings() {
  const settings = useKeymapSettings();
  return useMemo(() => resolveBindings(settings, currentPlatform()), [settings]);
}

/** The keys shown next to a command, or an empty string when it is unassigned. */
export function useShortcutKeys(): (id: ShortcutId) => string {
  const settings = useKeymapSettings();
  return useMemo(() => (id) => shortcutKeys(id, settings), [settings]);
}
