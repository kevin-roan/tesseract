import { useMemo, useState } from "react";
import type { KeybindingOverrides } from "../../../../../shared/keybindings";
import { currentPlatform } from "../../../../app/runtime";
import { formatOverridesJson, parseOverridesJson } from "../model/json";

export function useJsonEditor(overrides: KeybindingOverrides, onSave: (overrides: KeybindingOverrides) => void, onClose: () => void) {
  const [text, setText] = useState(() => formatOverridesJson(overrides));
  const parsed = useMemo(() => parseOverridesJson(text, currentPlatform()), [text]);
  const save = () => {
    if (!parsed.overrides) return;
    onClose();
    onSave(parsed.overrides);
  };
  return { text, setText, errors: parsed.errors, valid: parsed.overrides !== null, save };
}
