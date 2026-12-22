import type { AppSettings } from "../../../shared/contracts/app";
import type { KeyBinding } from "../../../shared/keybindings";
import type { Platform } from "../../../shared/runtime";
import { SHORTCUT_ORDER, SHORTCUTS, type ShortcutId } from "./constants";
import { matchesAccelerator, parseAccelerator, type Accelerator, type KeyInput } from "./match";
import { parseWhen, type KeyContextValues } from "./when";

export type KeymapSettings = Pick<AppSettings, "keybindings" | "keyPrefix" | "keyLeader">;

export interface ResolvedBinding extends KeyBinding {
  id: ShortcutId;
  /** `keys` with `Prefix` and `Leader` replaced, one accelerator per stroke. */
  strokes: readonly string[];
  accelerators: readonly Accelerator[];
  usesPrefix: boolean;
  test(values: KeyContextValues): boolean;
}

export function defaultBindings(id: ShortcutId): KeyBinding[] {
  return SHORTCUTS[id].bindings.map(({ keys, when = "" }) => ({ keys, when }));
}

export function commandBindings(id: ShortcutId, settings: KeymapSettings): KeyBinding[] {
  return settings.keybindings[id] ?? defaultBindings(id);
}

/** The strokes of `keys`; null when they use a prefix or leader that is turned off. */
export function expandKeys(keys: string, settings: Pick<KeymapSettings, "keyPrefix" | "keyLeader">): string[] | null {
  const strokes = keys
    .split(/\s+/)
    .filter(Boolean)
    .map((stroke) => (stroke === "Prefix" ? settings.keyPrefix : stroke === "Leader" ? settings.keyLeader : stroke));
  return strokes.length > 0 && strokes.every(Boolean) ? strokes : null;
}

export function resolveBindings(settings: KeymapSettings, platform: Platform): ResolvedBinding[] {
  return SHORTCUT_ORDER.flatMap((id) =>
    commandBindings(id, settings).flatMap((binding) => {
      const strokes = expandKeys(binding.keys, settings);
      const test = parseWhen(binding.when);
      if (!strokes || !test) return [];
      const accelerators = strokes.map((stroke) => parseAccelerator(stroke, platform));
      if (accelerators.some((accelerator) => !accelerator.key)) return [];
      return [{ ...binding, id, strokes, accelerators, usesPrefix: /^Prefix(\s|$)/.test(binding.keys), test }];
    }),
  );
}

export function shortcutKeys(id: ShortcutId, settings: KeymapSettings): string {
  for (const binding of commandBindings(id, settings)) {
    const strokes = expandKeys(binding.keys, settings);
    if (strokes) return strokes.join(" ");
  }
  return "";
}

/** The bindings whose stroke at `depth` is this key. After the prefix, Ctrl may still be held: `Ctrl+N P` also takes `Ctrl+N Ctrl+P` unless that is bound itself. */
export function matchStroke(bindings: readonly ResolvedBinding[], depth: number, input: KeyInput): ResolvedBinding[] {
  const matching = (event: KeyInput) => bindings.filter((binding) => binding.accelerators[depth] && matchesAccelerator(binding.accelerators[depth], event));
  const exact = matching(input);
  if (exact.length > 0 || depth === 0 || !input.ctrlKey) return exact;
  return matching({ ...input, ctrlKey: false }).filter((binding) => binding.accelerators[depth - 1]?.ctrl);
}
