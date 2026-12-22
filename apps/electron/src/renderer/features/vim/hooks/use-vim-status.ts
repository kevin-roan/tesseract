import type { RefObject } from "react";
import { VIM_MODE_LABELS } from "../labels";
import { useVimStore } from "../store";

/** Mode and pending keys of the field while it has focus in Vim mode, or null. */
export function useVimStatus(fieldRef: RefObject<Element | null>): string | null {
  return useVimStore(({ field, mode, pending }) => (field !== null && field === fieldRef.current ? [VIM_MODE_LABELS[mode], pending].filter(Boolean).join(" ") : null));
}
