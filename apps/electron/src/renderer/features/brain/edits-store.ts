import { create } from "zustand";
import type { BrainEdit, BrainForm } from "./types";

interface BrainEditsStore {
  /** Unsaved changes by `editKey`; they outlive the page, so leaving it loses nothing. */
  edits: Readonly<Record<string, BrainEdit>>;
  begin(key: string, base: BrainForm, changes?: Partial<BrainForm>): void;
  change(key: string, changes: Partial<BrainForm>): void;
  drop(key: string): void;
}

export const editKey = (baseUrl: string, id: string): string => `${baseUrl}|${id}`;

export const useBrainEdits = create<BrainEditsStore>((set) => ({
  edits: {},
  begin: (key, base, changes = {}) => set((state) => ({ edits: { ...state.edits, [key]: { base, changes } } })),
  change: (key, changes) =>
    set((state) => {
      const edit = state.edits[key];
      return edit ? { edits: { ...state.edits, [key]: { ...edit, changes: { ...edit.changes, ...changes } } } } : state;
    }),
  drop: (key) =>
    set((state) => {
      const { [key]: _dropped, ...edits } = state.edits;
      return { edits };
    }),
}));
