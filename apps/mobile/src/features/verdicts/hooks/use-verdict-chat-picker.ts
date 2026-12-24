import { useCallback, useMemo, useState } from "react";
import { LIMITS } from "@tesseract/protocol";

import type { useConversations } from "@/features/chats/hooks/use-conversations";
import { conversationAge, conversationDetail } from "@/features/chats/utils/describe";

import { VERDICT_PICKER_COPY } from "../utils/content";
import { canSelect } from "../utils/selection";

export type PickableChat = { runId: string; title: string; place: string; age: string; selected: boolean; disabled: boolean };

type ChatPickerOptions = {
  conversations: ReturnType<typeof useConversations>;
  runIds: readonly string[];
  onToggle: (runId: string) => void;
};

/** Picks the chats a new verdict watches, without going through the chat list. */
export function useVerdictChatPicker({ conversations, runIds, onToggle }: ChatPickerOptions) {
  const [visible, setVisible] = useState(false);
  const { visible: matches, range, toggleRange, projectName, now, query, setQuery, loading, error, refetch } = conversations;

  const chats = useMemo<PickableChat[]>(() => {
    const full = runIds.length >= LIMITS.maxVerdictChats;
    return matches.filter(canSelect).map((item) => {
      const selected = runIds.includes(item.runId);
      return {
        runId: item.runId,
        title: item.title,
        place: conversationDetail(item, projectName),
        age: conversationAge(item, now),
        selected,
        disabled: full && !selected,
      };
    });
  }, [matches, projectName, now, runIds]);

  const open = useCallback(() => {
    setQuery("");
    setVisible(true);
  }, [setQuery]);
  const close = useCallback(() => setVisible(false), []);

  return {
    visible,
    open,
    close,
    chats,
    count: runIds.length,
    range,
    toggleRange,
    toggle: onToggle,
    query,
    setQuery,
    loading,
    failed: Boolean(error),
    retry: refetch,
    emptyTitle: query.trim() ? VERDICT_PICKER_COPY.noMatch : VERDICT_PICKER_COPY.empty,
  };
}

export type VerdictChatPickerState = ReturnType<typeof useVerdictChatPicker>;
