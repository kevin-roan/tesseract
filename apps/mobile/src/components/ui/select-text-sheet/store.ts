import { create } from "zustand";

export type SelectTextInput = {
  text: string;
  rawText?: string;
  title?: string;
};

type SelectTextStore = {
  request: SelectTextInput | null;
  open: (input: SelectTextInput) => void;
  dismiss: () => void;
};

export const useSelectTextStore = create<SelectTextStore>()((set) => ({
  request: null,
  open: (input) => set({ request: input }),
  dismiss: () => set({ request: null }),
}));

export const openSelectText = (input: SelectTextInput): void => useSelectTextStore.getState().open(input);
