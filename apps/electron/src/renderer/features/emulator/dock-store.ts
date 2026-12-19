import { create } from "zustand";
import type { DeviceKindId } from "./types";

interface DeviceDockStore {
  /** The device shown in the right side panel, or null when the panel is closed. */
  kind: DeviceKindId | null;
  dock(kind: DeviceKindId): void;
  undock(): void;
  toggle(kind: DeviceKindId): void;
}

export const useDeviceDock = create<DeviceDockStore>((set) => ({
  kind: null,
  dock: (kind) => set({ kind }),
  undock: () => set({ kind: null }),
  toggle: (kind) => set((current) => ({ kind: current.kind === kind ? null : kind })),
}));
