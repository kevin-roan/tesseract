import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { listStorage } from "@/features/sandbox/store/list-storage";

import { DISMISSED_PROBLEMS_STORE_NAME, DISMISSED_PROBLEMS_STORE_VERSION } from "../utils/constants";

/** The dismissed message per computer and provider, so a different problem shows again. */
type DismissedProblems = { dismissed: Record<string, string> };

export type DismissedProblemsStore = DismissedProblems & {
  dismiss: (key: string, message: string) => void;
  restore: (key: string) => void;
};

const isDismissed = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && Object.values(value).every((message) => typeof message === "string");

export const useDismissedProblemsStore = create<DismissedProblemsStore>()(
  persist(
    (set) => ({
      dismissed: {},
      dismiss: (key, message) => set(({ dismissed }) => ({ dismissed: { ...dismissed, [key]: message } })),
      restore: (key) =>
        set((state) => {
          if (!(key in state.dismissed)) return state;
          const { [key]: _restored, ...dismissed } = state.dismissed;
          return { dismissed };
        }),
    }),
    {
      name: DISMISSED_PROBLEMS_STORE_NAME,
      version: DISMISSED_PROBLEMS_STORE_VERSION,
      storage: createJSONStorage(() => listStorage),
      partialize: ({ dismissed }): DismissedProblems => ({ dismissed }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<DismissedProblems> | undefined)?.dismissed;
        return isDismissed(saved) ? { ...current, dismissed: { ...saved, ...current.dismissed } } : current;
      },
    },
  ),
);
