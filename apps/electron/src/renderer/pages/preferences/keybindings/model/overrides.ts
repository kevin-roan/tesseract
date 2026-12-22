import type { KeyBinding, KeybindingOverrides } from "../../../../../shared/keybindings";
import type { Platform } from "../../../../../shared/runtime";
import { commandBindings, defaultBindings, type KeymapSettings, type ShortcutId } from "../../../../app/shortcuts";
import { canonicalKeys } from "./keys";

const signature = ({ keys, when }: KeyBinding, platform: Platform) => `${canonicalKeys(keys, platform)}|${when.replace(/\s+/g, "")}`;

function unique(bindings: readonly KeyBinding[], platform: Platform): KeyBinding[] {
  const seen = new Set<string>();
  return bindings.filter((binding) => {
    const key = signature(binding, platform);
    return seen.has(key) ? false : seen.add(key);
  });
}

export function isDefault(id: ShortcutId, bindings: readonly KeyBinding[], platform: Platform): boolean {
  const signatures = (list: readonly KeyBinding[]) => list.map((binding) => signature(binding, platform)).sort().join("\n");
  return signatures(bindings) === signatures(defaultBindings(id));
}

/** Replaces the bindings of a command, dropping the entry when they are its defaults. */
export function withBindings(overrides: KeybindingOverrides, id: ShortcutId, bindings: readonly KeyBinding[], platform: Platform): KeybindingOverrides {
  const { [id]: _previous, ...rest } = overrides;
  const next = unique(bindings, platform);
  return isDefault(id, next, platform) ? rest : { ...rest, [id]: next };
}

export function putBinding(settings: KeymapSettings, id: ShortcutId, index: number | null, binding: KeyBinding, platform: Platform): KeybindingOverrides {
  const bindings = commandBindings(id, settings);
  const next = index === null || index >= bindings.length ? [...bindings, binding] : bindings.with(index, binding);
  return withBindings(settings.keybindings, id, next, platform);
}

export function removeBinding(settings: KeymapSettings, id: ShortcutId, index: number, platform: Platform): KeybindingOverrides {
  return withBindings(settings.keybindings, id, commandBindings(id, settings).toSpliced(index, 1), platform);
}

export function resetCommand(overrides: KeybindingOverrides, id: ShortcutId): KeybindingOverrides {
  const { [id]: _previous, ...rest } = overrides;
  return rest;
}
