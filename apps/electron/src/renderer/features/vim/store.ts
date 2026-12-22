import { create } from "zustand";
import type { VimMode } from "./types";

interface VimStatus {
  field: Element | null;
  mode: VimMode;
  pending: string;
}

/** The focused Vim field, for mode badges. */
export const useVimStore = create<VimStatus>(() => ({ field: null, mode: "insert", pending: "" }));

export function publishVimStatus(status: VimStatus): void {
  const current = useVimStore.getState();
  if (current.field !== status.field || current.mode !== status.mode || current.pending !== status.pending) useVimStore.setState(status);
}

export function clearVimStatus(field: Element): void {
  if (useVimStore.getState().field === field) useVimStore.setState({ field: null, mode: "insert", pending: "" });
}
