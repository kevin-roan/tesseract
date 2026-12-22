import type { KeyBinding } from "../../../../../shared/keybindings";
import type { Platform } from "../../../../../shared/runtime";
import { commandBindings, expandKeys, SHORTCUT_ORDER, type KeyContextValues, type KeymapSettings, type ShortcutId } from "../../../../app/shortcuts";
import { activeStates } from "./contexts";
import { canonicalStroke } from "./keys";

export interface Conflicts {
  /** Commands on the very same keys. */
  same: readonly ShortcutId[];
  /** Commands whose keys start with these, or the other way around. */
  overlap: readonly ShortcutId[];
}

export interface ConflictCandidate {
  id: ShortcutId;
  strokes: readonly string[];
  states: ReadonlySet<KeyContextValues>;
}

export function conflictCandidate(id: ShortcutId, binding: KeyBinding, settings: KeymapSettings, platform: Platform): ConflictCandidate | null {
  const strokes = expandKeys(binding.keys, settings);
  return strokes && { id, strokes: strokes.map((stroke) => canonicalStroke(stroke, platform)), states: activeStates(binding.when) };
}

export function conflictCandidates(settings: KeymapSettings, platform: Platform): ConflictCandidate[] {
  return SHORTCUT_ORDER.flatMap((id) => commandBindings(id, settings).flatMap((binding) => conflictCandidate(id, binding, settings, platform) ?? []));
}

export function findConflicts(candidate: ConflictCandidate | null, others: readonly ConflictCandidate[]): Conflicts {
  const same = new Set<ShortcutId>();
  const overlap = new Set<ShortcutId>();
  for (const other of candidate ? others : []) {
    if (other.id === candidate!.id) continue;
    const shared = Math.min(other.strokes.length, candidate!.strokes.length);
    if (!candidate!.strokes.slice(0, shared).every((stroke, index) => stroke === other.strokes[index])) continue;
    if (![...candidate!.states].some((state) => other.states.has(state))) continue;
    (other.strokes.length === candidate!.strokes.length ? same : overlap).add(other.id);
  }
  return { same: [...same], overlap: [...overlap].filter((id) => !same.has(id)) };
}
