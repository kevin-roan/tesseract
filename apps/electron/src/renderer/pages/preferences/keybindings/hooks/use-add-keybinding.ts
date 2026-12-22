import { useMemo, useState } from "react";
import type { KeyBinding } from "../../../../../shared/keybindings";
import { currentPlatform } from "../../../../app/runtime";
import { defaultBindings, expandKeys, SHORTCUT_ORDER, SHORTCUTS, type KeymapSettings, type ShortcutId } from "../../../../app/shortcuts";
import type { KeyEditMode } from "../../../../components/KeyRecorder";
import { CUSTOM_WHEN, WHEN_PRESETS } from "../constants";
import { conflictText } from "../model/conflict-text";
import { conflictCandidate, conflictCandidates, findConflicts } from "../model/conflicts";
import { commandKeysError, withSequenceTokens } from "../model/keys";
import { whenError } from "../model/when";

export const COMMAND_OPTIONS = SHORTCUT_ORDER.map((id) => ({ id, label: SHORTCUTS[id].title }));

const suggestedWhen = (id: ShortcutId | null) => (id && defaultBindings(id)[0]?.when) ?? "";

export function useAddKeybinding(settings: KeymapSettings, initial: ShortcutId | null, onAdd: (id: ShortcutId, binding: KeyBinding) => void, onClose: () => void) {
  const platform = currentPlatform();
  const [command, setCommand] = useState(initial);
  const [recorded, setKeys] = useState("");
  const [editing, setEditing] = useState<KeyEditMode | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [custom, setCustom] = useState("");

  const preset = choice ?? suggestedWhen(command);
  const isCustom = preset === CUSTOM_WHEN;
  const when = (isCustom ? custom : preset).trim();
  const keys = withSequenceTokens(recorded, when, settings, platform);
  const error = isCustom ? whenError(when) : null;
  const ready = command !== null && commandKeysError(command, keys) === null && error === null && editing === null;

  const others = useMemo(() => conflictCandidates(settings, platform), [settings, platform]);
  const warning = ready ? conflictText(findConflicts(conflictCandidate(command, { keys, when }, settings, platform), others)) : null;

  const submit = () => {
    if (!ready) return;
    onClose();
    onAdd(command, { keys, when });
  };

  return {
    command,
    setCommand,
    keys,
    shown: expandKeys(keys, settings)?.join(" ") ?? keys,
    setKeys,
    editing,
    setEditing,
    whenChoice: preset,
    presets: preset === CUSTOM_WHEN || WHEN_PRESETS.includes(preset) ? WHEN_PRESETS : [preset, ...WHEN_PRESETS],
    setWhenChoice: setChoice,
    isCustom,
    custom,
    setCustom,
    error,
    warning,
    ready,
    submit,
  };
}
