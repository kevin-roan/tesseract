import { create } from "zustand";
import { persist } from "zustand/middleware";
import { QUICK_RUNS } from "./constants";
import { addQuickRun } from "./quick-runs";

interface QuickRunsState {
  ids: string[];
  add(id: string): void;
  settle(id: string): void;
}

export const useQuickRunsStore = create<QuickRunsState>()(
  persist(
    (set) => ({
      ids: [],
      add: (id) => set((state) => ({ ids: addQuickRun(state.ids, id, QUICK_RUNS.limit) })),
      settle: (id) => set((state) => ({ ids: state.ids.filter((known) => known !== id) })),
    }),
    { name: QUICK_RUNS.storageKey, partialize: ({ ids }) => ({ ids }) },
  ),
);
