import { create } from "zustand";

/** `commands`: the command menu (Ctrl+K); `conversations`: the floating conversation search. */
export type PaletteMode = "commands" | "conversations";

interface PaletteState {
  open: boolean;
  mode: PaletteMode;
  query: string;
  recent: string[];
  openPalette(query?: string, mode?: PaletteMode): void;
  close(): void;
  toggle(): void;
  setQuery(query: string): void;
  remember(id: string, limit: number): void;
}

export const usePaletteStore = create<PaletteState>((set) => ({
  open: false,
  mode: "commands",
  query: "",
  recent: [],
  openPalette: (query = "", mode = "commands") => set({ open: true, query, mode }),
  close: () => set({ open: false }),
  toggle: () => set((state) => (state.open ? { open: false } : { open: true, query: "", mode: "commands" })),
  setQuery: (query) => set({ query }),
  remember: (id, limit) => set((state) => ({ recent: [id, ...state.recent.filter((item) => item !== id)].slice(0, limit) })),
}));

export const openCommandPalette = (query?: string) => usePaletteStore.getState().openPalette(query);
export const openConversationSearch = (query?: string) => usePaletteStore.getState().openPalette(query, "conversations");
export const closeCommandPalette = () => usePaletteStore.getState().close();
export const toggleCommandPalette = () => usePaletteStore.getState().toggle();
