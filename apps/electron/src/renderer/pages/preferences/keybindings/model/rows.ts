import type { KeyBinding } from "../../../../../shared/keybindings";
import type { Platform } from "../../../../../shared/runtime";
import { commandBindings, expandKeys, SHORTCUT_GROUP_LABELS, SHORTCUT_GROUPS, SHORTCUT_ORDER, SHORTCUTS, type KeymapSettings, type ShortcutGroup, type ShortcutId } from "../../../../app/shortcuts";
import { formatAccelerator } from "../../../../components/Kbd";
import { KEYBINDINGS_LABELS as L } from "../labels";
import { conflictCandidate, conflictCandidates, findConflicts, type Conflicts } from "./conflicts";
import { splitStrokes } from "./keys";
import { isDefault } from "./overrides";

export interface KeybindingRow {
  key: string;
  id: ShortcutId;
  /** The position in the bindings of the command; null when it is unassigned. */
  index: number | null;
  title: string;
  group: ShortcutGroup;
  binding: KeyBinding | null;
  /** The keys to press, with `Prefix` and `Leader` replaced. */
  shown: string;
  inactive: boolean;
  changed: boolean;
  conflicts: Conflicts;
  search: { text: string; keys: readonly (readonly string[])[] };
}

export interface KeybindingRowGroup {
  id: ShortcutGroup;
  title: string;
  rows: readonly KeybindingRow[];
}

const NO_CONFLICTS: Conflicts = { same: [], overlap: [] };
const keyWords = (keys: string) => keys.toLowerCase().split(/[\s+]+/).filter(Boolean);

function searchKeys(raw: string, shown: string, platform: Platform): string[][] {
  const labels = splitStrokes(shown).flatMap((stroke) => formatAccelerator(stroke, platform).map((label) => label.toLowerCase()));
  return [keyWords(raw), keyWords(shown), labels];
}

export function keybindingRows(settings: KeymapSettings, platform: Platform): KeybindingRow[] {
  const candidates = conflictCandidates(settings, platform);
  return SHORTCUT_ORDER.flatMap((id): KeybindingRow[] => {
    const { title, group } = SHORTCUTS[id];
    const bindings = commandBindings(id, settings);
    const command = { id, title, group, changed: id in settings.keybindings && !isDefault(id, bindings, platform) };
    const text = `${title} ${id}`;
    if (bindings.length === 0) {
      return [{ ...command, key: `${id}:0`, index: null, binding: null, shown: "", inactive: false, conflicts: NO_CONFLICTS, search: { text: `${text} ${L.unassigned}`.toLowerCase(), keys: [] } }];
    }
    return bindings.map((binding, index) => {
      const strokes = expandKeys(binding.keys, settings);
      const shown = strokes?.join(" ") ?? binding.keys;
      return {
        ...command,
        key: `${id}:${index}`,
        index,
        binding,
        shown,
        inactive: strokes === null,
        conflicts: findConflicts(conflictCandidate(id, binding, settings, platform), candidates),
        search: { text: `${text} ${binding.when || L.always}`.toLowerCase(), keys: searchKeys(binding.keys, shown, platform) },
      };
    });
  });
}

function containsKeys(keys: readonly string[], words: readonly string[]): boolean {
  const matches = (key: string | undefined, word: string, last: boolean) => key === word || (last && word.length > 1 && key?.startsWith(word) === true);
  return keys.some((_, start) => words.every((word, offset) => matches(keys[start + offset], word, offset === words.length - 1)));
}

/** Matches words of the title, command id or context, or consecutive keys such as `ctrl k`. */
export function matchesQuery(row: Pick<KeybindingRow, "search">, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.every((word) => row.search.text.includes(word))) return true;
  const keys = keyWords(query);
  return keys.length > 0 && row.search.keys.some((sequence) => containsKeys(sequence, keys));
}

export function groupRows(rows: readonly KeybindingRow[], query: string): KeybindingRowGroup[] {
  const found = rows.filter((row) => matchesQuery(row, query));
  return SHORTCUT_GROUPS.map((id) => ({ id, title: SHORTCUT_GROUP_LABELS[id], rows: found.filter((row) => row.group === id) })).filter((group) => group.rows.length > 0);
}
