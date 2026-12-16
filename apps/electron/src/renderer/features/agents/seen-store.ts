import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SEEN_RUNS } from "./constants";
import { addSeen, type SeenRuns } from "./seen-runs";

interface SeenRunsState extends SeenRuns {
  start(): void;
  markSeen(ids: readonly string[]): void;
}

export const useSeenRuns = create<SeenRunsState>()(
  persist(
    (set) => ({
      since: 0,
      ids: [],
      start: () => set((state) => (state.since ? state : { since: Date.now() })),
      markSeen: (seen) =>
        set((state) => {
          const ids = seen.reduce((next, id) => addSeen(next, id, SEEN_RUNS.limit), state.ids);
          return ids === state.ids ? state : { ids };
        }),
    }),
    { name: SEEN_RUNS.storageKey, partialize: ({ since, ids }) => ({ since, ids }) },
  ),
);

/** Starts tracking on first use and keeps other windows (chat windows) in step. */
export function useSeenRunsSync() {
  useEffect(() => {
    useSeenRuns.getState().start();
    const onStorage = (event: StorageEvent) => {
      if (event.key === SEEN_RUNS.storageKey) void useSeenRuns.persist.rehydrate();
    };
    globalThis.addEventListener?.("storage", onStorage);
    return () => globalThis.removeEventListener?.("storage", onStorage);
  }, []);
}

export function useMarkSeen(ids: readonly string[], active: boolean) {
  const key = ids.join(",");
  useEffect(() => {
    if (active && key) useSeenRuns.getState().markSeen(key.split(","));
  }, [key, active]);
}
