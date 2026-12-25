import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { HostDeviceKind } from "@/features/host-shell/types";
import type { OrbDock } from "@/features/island/types";
import { isOrbDock } from "@/features/island/utils/placement";
import { listStorage } from "@/features/sandbox/store/list-storage";

import type { FloatingScreenFrame, FloatingScreenTarget } from "../types";
import { DEFAULT_BUBBLE_DOCK } from "../utils/constants";
import { isScreenFrame } from "../utils/frame";

type FloatingScreenPrefs = {
  /** `null` until the window is moved or resized. */
  frame: FloatingScreenFrame | null;
  dock: OrbDock;
};

export type FloatingScreenStore = FloatingScreenPrefs & {
  /** The floating picture; `null` when nothing floats. */
  target: FloatingScreenTarget | null;
  /** False while minimized to the bubble; the session stays connected. */
  open: boolean;
  float: (target: FloatingScreenTarget) => void;
  minimize: () => void;
  restore: () => void;
  close: () => void;
  setFrame: (frame: FloatingScreenFrame) => void;
  setDock: (dock: OrbDock) => void;
};

export const useFloatingScreenStore = create<FloatingScreenStore>()(
  persist(
    (set) => ({
      target: null,
      open: false,
      frame: null,
      dock: DEFAULT_BUBBLE_DOCK,
      float: (target) => set({ target, open: true }),
      minimize: () => set({ open: false }),
      restore: () => set(({ target }) => ({ open: target !== null })),
      close: () => set({ target: null, open: false }),
      setFrame: (frame) => set({ frame }),
      setDock: (dock) => set({ dock }),
    }),
    {
      name: "tesseract.floating-screen",
      storage: createJSONStorage(() => listStorage),
      partialize: ({ frame, dock }): FloatingScreenPrefs => ({ frame, dock }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<FloatingScreenPrefs>;
        return {
          ...current,
          ...(isScreenFrame(saved.frame) ? { frame: saved.frame } : {}),
          ...(isOrbDock(saved.dock) ? { dock: saved.dock } : {}),
        };
      },
    },
  ),
);

export const selectFloats =
  (sandboxId: string | null, source: string, device?: HostDeviceKind) =>
  ({ target }: FloatingScreenStore): boolean =>
    target !== null && target.sandboxId === sandboxId && target.source === source && target.device === device;
