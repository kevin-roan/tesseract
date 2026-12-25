import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PREVIOUS_CHATS } from "./constants";
import { addPreviousChat, type PreviousChatMap } from "./previous-chat";

interface PreviousChatsState {
  byRun: PreviousChatMap;
  link(runId: string, previousRunId: string): void;
}

export const usePreviousChats = create<PreviousChatsState>()(
  persist(
    (set) => ({
      byRun: {},
      link: (runId, previousRunId) =>
        set((state) => {
          const byRun = addPreviousChat(state.byRun, runId, previousRunId, PREVIOUS_CHATS.limit);
          return byRun === state.byRun ? state : { byRun };
        }),
    }),
    { name: PREVIOUS_CHATS.storageKey, partialize: ({ byRun }) => ({ byRun }) },
  ),
);

export function usePreviousChatsSync() {
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === PREVIOUS_CHATS.storageKey) void usePreviousChats.persist.rehydrate();
    };
    globalThis.addEventListener?.("storage", onStorage);
    return () => globalThis.removeEventListener?.("storage", onStorage);
  }, []);
}
