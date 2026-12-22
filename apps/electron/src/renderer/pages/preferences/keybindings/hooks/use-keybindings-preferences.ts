import { useCallback, useMemo, useState } from "react";
import type { AppSettings } from "../../../../../shared/contracts/app";
import type { KeyBinding, KeybindingOverrides } from "../../../../../shared/keybindings";
import { DEFAULT_SETTINGS } from "../../../../../shared/defaults";
import { currentPlatform } from "../../../../app/runtime";
import type { ShortcutId } from "../../../../app/shortcuts";
import { KEYBINDINGS_LABELS as L } from "../labels";
import { putBinding } from "../model/overrides";
import { useKeybindingRows } from "./use-keybinding-rows";
import { useSettingsEdits } from "./use-settings-edits";

const KEY_DEFAULTS = {
  keybindings: DEFAULT_SETTINGS.keybindings,
  keyPrefix: DEFAULT_SETTINGS.keyPrefix,
  keyLeader: DEFAULT_SETTINGS.keyLeader,
  vimEscape: DEFAULT_SETTINGS.vimEscape,
} satisfies Partial<AppSettings>;

export type KeybindingsDialog = { kind: "add"; command: ShortcutId | null } | { kind: "json" } | { kind: "reset" };

export function useKeybindingsPreferences() {
  const { settings: loaded, edit } = useSettingsEdits(L.saveFailed);
  const settings = loaded ?? DEFAULT_SETTINGS;
  const [dialog, setDialog] = useState<KeybindingsDialog | null>(null);
  const addFor = useCallback((command: ShortcutId | null) => setDialog({ kind: "add", command }), []);
  const rows = useKeybindingRows(settings, edit, addFor);

  const commands = useMemo(
    () => ({
      set: (patch: Partial<AppSettings>) => edit(() => patch),
      add: (id: ShortcutId, binding: KeyBinding) => edit((current) => ({ keybindings: putBinding(current, id, null, binding, currentPlatform()) })),
      replace: (keybindings: KeybindingOverrides) => edit(() => ({ keybindings })),
      resetAll: () => edit(() => KEY_DEFAULTS),
      openAdd: () => addFor(null),
      openJson: () => setDialog({ kind: "json" }),
      openReset: () => setDialog({ kind: "reset" }),
      closeDialog: () => setDialog(null),
    }),
    [addFor, edit],
  );

  const changed =
    Object.keys(settings.keybindings).length > 0 ||
    settings.keyPrefix !== KEY_DEFAULTS.keyPrefix ||
    settings.keyLeader !== KEY_DEFAULTS.keyLeader ||
    settings.vimEscape !== KEY_DEFAULTS.vimEscape;

  return { loading: loaded === null, settings, dialog, changed, rows, ...commands };
}
