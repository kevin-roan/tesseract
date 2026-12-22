import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { listStorage } from "@/features/sandbox/store/list-storage";

import { QUICK_RUNS } from "../utils/constants";
import { addQuickRun } from "../utils/quick-runs";

export type QuickRunsStore = {
  /** Runs sent from the floating chat, newest first. */
  ids: string[];
  add: (id: string) => void;
  settle: (id: string) => void;
};

export const useQuickRunsStore = create<QuickRunsStore>()(
  persist(
    (set) => ({
      ids: [],
      add: (id) => set((state) => ({ ids: addQuickRun(state.ids, id, QUICK_RUNS.limit) })),
      settle: (id) => set((state) => ({ ids: state.ids.filter((known) => known !== id) })),
    }),
    { name: QUICK_RUNS.storageKey, storage: createJSONStorage(() => listStorage), partialize: ({ ids }) => ({ ids }) },
  ),
);
