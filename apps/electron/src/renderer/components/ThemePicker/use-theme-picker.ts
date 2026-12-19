import { useCallback, useMemo } from "react";
import type { ThemeId, ThemePalette } from "../../../shared/themes";
import { useRadioKeys } from "../RadioRows";

export function useThemePicker(themes: readonly ThemePalette[], value: ThemeId, onSelect: (id: ThemeId) => void, busy: boolean) {
  const ids = useMemo(() => (busy ? [] : themes.map((theme) => theme.id as ThemeId)), [busy, themes]);
  const select = useCallback(
    (id: ThemeId) => {
      if (id !== value && ids.includes(id)) onSelect(id);
    },
    [ids, onSelect, value],
  );
  const onArrow = useRadioKeys(ids, select);
  return { select, onArrow };
}
