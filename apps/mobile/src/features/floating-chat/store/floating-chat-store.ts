import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { listStorage } from "@/features/sandbox/store/list-storage";
import type { IslandAttach } from "@/modules/tesseract-island";

type ShowOptions = { runId?: string | null; attach?: IslandAttach | null };

export type FloatingChatStore = {
  open: boolean;
  /** Opened and not closed since launch: a minimized window stays mounted, so drafts and queued replies survive. */
  mounted: boolean;
  /** Chat shown in the window; `null` shows the composer and the cards. */
  runId: string | null;
  /** Picker or recorder the composer opens once, then clears with `takeAttach`. */
  attach: IslandAttach | null;
  /** Keeps the Dynamic Island up with nothing running, from the first minimize until the chat is closed. */
  pinned: boolean;
  /** Mounted floating windows outside the app (Android). */
  windows: number;
  show: (options?: ShowOptions) => void;
  select: (runId: string | null) => void;
  minimize: () => void;
  close: () => void;
  toggle: () => void;
  takeAttach: () => IslandAttach | null;
  /** Called while a window outside the app is mounted; returns its unmount. */
  enterWindow: () => () => void;
  reset: () => void;
};

const closed = { open: false, mounted: false, runId: null, attach: null, pinned: false };

export const useFloatingChatStore = create<FloatingChatStore>()(
  persist(
    (set, get) => ({
      ...closed,
      windows: 0,
      show: ({ runId, attach = null } = {}) => set((state) => ({ open: true, mounted: true, runId: runId === undefined ? state.runId : runId, attach })),
      select: (runId) => set({ runId }),
      minimize: () => set({ open: false, pinned: true }),
      close: () => set(closed),
      toggle: () => (get().open ? get().minimize() : get().show()),
      takeAttach: () => {
        const { attach } = get();
        if (attach) set({ attach: null });
        return attach;
      },
      enterWindow: () => {
        set((state) => ({ windows: state.windows + 1 }));
        return () => set((state) => ({ windows: Math.max(0, state.windows - 1) }));
      },
      reset: () => set({ ...closed, windows: 0 }),
    }),
    {
      /** iOS relaunches the app in the background to handle an island button; the island must survive that. */
      name: "tesseract.floating-chat",
      storage: createJSONStorage(() => listStorage),
      partialize: ({ pinned }) => ({ pinned }),
    },
  ),
);

/** A floating composer is on screen and takes what the island hands over, before any screen's composer. */
export const selectTakesDrafts = ({ open, windows }: FloatingChatStore): boolean => open || windows > 0;

export const selectFollows =
  (runId: string) =>
  (state: FloatingChatStore): boolean =>
    state.runId === runId && (state.mounted || state.windows > 0);
