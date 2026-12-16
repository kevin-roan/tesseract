import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { listStorage } from "@/features/sandbox/store/list-storage";

import type { RuntimeMode } from "../utils/runtime-mode";

const PROJECT_MODES_STORE = "tesseract.project-modes";

type ProjectModesStore = {
  /** `modes[<sandbox entry id>:<project id>]`: where the project last ran on that computer. */
  modes: Record<string, RuntimeMode>;
  setMode: (key: string, mode: RuntimeMode) => void;
};

export const projectModeKey = (sandboxId: string, projectId: string): string => `${sandboxId}:${projectId}`;

export const useProjectModesStore = create<ProjectModesStore>()(
  persist(
    (set) => ({
      modes: {},
      setMode: (key, mode) => set((state) => (state.modes[key] === mode ? state : { modes: { ...state.modes, [key]: mode } })),
    }),
    { name: PROJECT_MODES_STORE, storage: createJSONStorage(() => listStorage), partialize: ({ modes }) => ({ modes }) },
  ),
);
