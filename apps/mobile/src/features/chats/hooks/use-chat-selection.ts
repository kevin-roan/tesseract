import { useCallback, useEffect, useMemo, useState } from "react";

import { useVerdictNavigation } from "@/features/verdicts/hooks/use-verdict-navigation";
import {
  EMPTY_SELECTION,
  canSelect,
  isSelected,
  pruneSelection,
  startSelection,
  toggleSelection,
} from "@/features/verdicts/utils/selection";

import type { Conversation } from "../utils/conversations";

/** Select mode of the chat list: pick chats to watch with a verdict. */
export function useChatSelection(items: readonly Conversation[]) {
  const nav = useVerdictNavigation();
  const [selection, setSelection] = useState(EMPTY_SELECTION);
  const available = useMemo(() => items.map((item) => item.runId), [items]);

  useEffect(() => {
    setSelection((current) => pruneSelection(current, available));
  }, [available]);

  const start = useCallback((item?: Conversation) => setSelection((current) => startSelection(current, item?.runId)), []);
  const clear = useCallback(() => setSelection(EMPTY_SELECTION), []);
  const toggle = useCallback((item: Conversation) => {
    if (canSelect(item)) setSelection((current) => toggleSelection(current, item.runId));
  }, []);
  const selected = useCallback((item: Conversation) => isSelected(selection, item.runId), [selection]);

  const verdict = useCallback(() => {
    if (selection.runIds.length === 0) return;
    nav.create(selection.runIds);
    setSelection(EMPTY_SELECTION);
  }, [nav, selection.runIds]);

  const watch = useCallback((item: Conversation) => {
    if (canSelect(item)) nav.create([item.runId]);
  }, [nav]);

  return {
    active: selection.active,
    count: selection.runIds.length,
    start,
    clear,
    toggle,
    selected,
    verdict,
    watch,
  };
}

export type ChatSelectionState = ReturnType<typeof useChatSelection>;
