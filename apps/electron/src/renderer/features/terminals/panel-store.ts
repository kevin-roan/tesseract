import { create } from "zustand";
import { persist } from "zustand/middleware";
import { PANEL_SIZE } from "./constants";
import type { PanelPlacement, StoredGroup } from "./panel-model";

interface TerminalPanelState {
  placement: PanelPlacement;
  sizes: Record<PanelPlacement, number>;
  listHidden: boolean;
  openProjects: string[];
  groups: Record<string, StoredGroup[]>;
  setOpen(projectId: string, open: boolean): void;
  setPlacement(placement: PanelPlacement): void;
  setListHidden(hidden: boolean): void;
  setSize(placement: PanelPlacement, size: number): void;
  setGroups(projectId: string, groups: StoredGroup[]): void;
}

export const useTerminalPanelStore = create<TerminalPanelState>()(
  persist(
    (set) => ({
      placement: "bottom",
      sizes: { bottom: PANEL_SIZE.bottom.default, left: PANEL_SIZE.left.default, right: PANEL_SIZE.right.default },
      listHidden: false,
      openProjects: [],
      groups: {},
      setOpen: (projectId, open) =>
        set((state) => {
          if (state.openProjects.includes(projectId) === open) return state;
          return { openProjects: open ? [...state.openProjects, projectId] : state.openProjects.filter((id) => id !== projectId) };
        }),
      setPlacement: (placement) => set({ placement }),
      setListHidden: (listHidden) => set({ listHidden }),
      setSize: (placement, size) => set((state) => ({ sizes: { ...state.sizes, [placement]: size } })),
      setGroups: (projectId, groups) =>
        set((state) => {
          const { [projectId]: _previous, ...rest } = state.groups;
          return { groups: groups.length > 0 ? { ...rest, [projectId]: groups } : rest };
        }),
    }),
    {
      name: "tesseract.project-terminal-panel",
      partialize: ({ placement, sizes, listHidden, groups }) => ({ placement, sizes, listHidden, groups }),
    },
  ),
);
