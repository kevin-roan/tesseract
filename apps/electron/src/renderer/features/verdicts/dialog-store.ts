import { create } from "zustand";

export type VerdictDialogTarget = { mode: "create"; runIds: readonly string[] } | { mode: "edit"; verdictId: string };

export interface VerdictDialogStore {
  target: VerdictDialogTarget | null;
  /** Bumped on every open so the form resets even when reopened with the same target. */
  token: number;
  openCreate(runIds: readonly string[]): void;
  openEdit(verdictId: string): void;
  close(): void;
}

export const useVerdictDialog = create<VerdictDialogStore>((set) => ({
  target: null,
  token: 0,
  openCreate: (runIds) => set((state) => ({ target: { mode: "create", runIds: [...runIds] }, token: state.token + 1 })),
  openEdit: (verdictId) => set((state) => ({ target: { mode: "edit", verdictId }, token: state.token + 1 })),
  close: () => set({ target: null }),
}));
