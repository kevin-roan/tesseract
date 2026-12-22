import { useMemo, useState } from "react";
import { currentPlatform } from "../../../../app/runtime";
import type { KeymapSettings, ShortcutId } from "../../../../app/shortcuts";
import { defaultBindings } from "../../../../app/shortcuts";
import type { KeyEditMode } from "../../../../components/KeyRecorder";
import { withSequenceTokens } from "../model/keys";
import { putBinding, removeBinding, resetCommand } from "../model/overrides";
import { groupRows, keybindingRows, type KeybindingRow } from "../model/rows";
import type { SettingsEdit } from "./use-settings-edits";

export type RowEditMode = KeyEditMode | "when";

export interface RowActions {
  startEdit(row: KeybindingRow, mode: RowEditMode | null): void;
  setKeys(row: KeybindingRow, keys: string): void;
  setWhen(row: KeybindingRow, when: string): void;
  remove(row: KeybindingRow): void;
  reset(row: Pick<KeybindingRow, "id">): void;
  addFor(id: ShortcutId): void;
}

export function useKeybindingRows(settings: KeymapSettings, edit: (change: SettingsEdit) => void, addFor: (id: ShortcutId) => void) {
  const platform = currentPlatform();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ key: string; mode: RowEditMode } | null>(null);
  const { keybindings, keyPrefix, keyLeader } = settings;

  const rows = useMemo(() => keybindingRows({ keybindings, keyPrefix, keyLeader }, platform), [keybindings, keyPrefix, keyLeader, platform]);
  const groups = useMemo(() => groupRows(rows, query), [rows, query]);

  const actions = useMemo<RowActions>(() => {
    const change = (next: SettingsEdit) => {
      setEditing(null);
      edit(next);
    };
    const put = (row: KeybindingRow, keys: string, when: string) =>
      change((current) => ({ keybindings: putBinding(current, row.id, row.index, { keys: withSequenceTokens(keys, when, current, platform), when }, platform) }));
    return {
      startEdit: (row, mode) => setEditing(mode && { key: row.key, mode }),
      setKeys: (row, keys) => put(row, keys, row.binding?.when ?? defaultBindings(row.id)[0]?.when ?? ""),
      setWhen: (row, when) => put(row, row.binding?.keys ?? "", when),
      remove: (row) => {
        const { index } = row;
        if (index !== null) change((current) => ({ keybindings: removeBinding(current, row.id, index, platform) }));
      },
      reset: (row) => change((current) => ({ keybindings: resetCommand(current.keybindings, row.id) })),
      addFor,
    };
  }, [addFor, edit, platform]);

  return { query, setQuery, groups, editing, actions };
}
