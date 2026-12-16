import { create } from "zustand";

import type { Tone } from "@/lib/tone";

export type ToastInput = { message: string; tone?: Tone; actionLabel?: string; onAction?: () => void };

type Toast = ToastInput & { id: number };

type ToastStore = { toast: Toast | null; show: (input: ToastInput) => void; dismiss: () => void };

export const useToastStore = create<ToastStore>()((set) => ({
  toast: null,
  show: (input) => set((state) => ({ toast: { ...input, id: (state.toast?.id ?? 0) + 1 } })),
  dismiss: () => set({ toast: null }),
}));

export const showToast = (input: ToastInput): void => useToastStore.getState().show(input);
