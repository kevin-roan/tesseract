import { create } from "zustand";
import { EMPTY_SELECTION, selectOnly, selectRange, toggleSelected } from "./model";
import type { ChatSelection } from "./types";

export interface ChatSelectionStore {
  selection: ChatSelection;
  toggle(id: string): void;
  range(id: string, ordered: readonly string[]): void;
  set(ids: readonly string[]): void;
  clear(): void;
}

/** Chats picked in the sidebar (Ctrl/Cmd-click, Shift-click) to start a verdict from. */
export const useChatSelection = create<ChatSelectionStore>((set) => ({
  selection: EMPTY_SELECTION,
  toggle: (id) => set((state) => ({ selection: toggleSelected(state.selection, id) })),
  range: (id, ordered) => set((state) => ({ selection: selectRange(state.selection, id, ordered) })),
  set: (ids) => set({ selection: selectOnly(ids) }),
  clear: () => set({ selection: EMPTY_SELECTION }),
}));
