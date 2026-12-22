import { useCallback, useMemo } from "react";
import type { FontFace } from "../../../shared/fonts";
import { useRadioKeys } from "../RadioRows";

export function useFontPicker<T extends string>(fonts: readonly FontFace<T>[], value: T, onSelect: (id: T) => void, busy: boolean) {
  const ids = useMemo(() => (busy ? [] : fonts.map((font) => font.id)), [busy, fonts]);
  const select = useCallback(
    (id: T) => {
      if (id !== value && ids.includes(id)) onSelect(id);
    },
    [ids, onSelect, value],
  );
  const onArrow = useRadioKeys(ids, select);
  return { select, onArrow };
}
