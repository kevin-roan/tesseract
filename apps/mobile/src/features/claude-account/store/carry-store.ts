import { create } from "zustand";

type CarryStore = {
  /** The account each chat's copy question was last answered for, by session id. */
  answered: Record<string, string>;
  answer: (sessionId: string, accountId: string) => void;
  forget: (sessionId: string) => void;
};

export const useCarryStore = create<CarryStore>()((set) => ({
  answered: {},
  answer: (sessionId, accountId) => set((state) => ({ answered: { ...state.answered, [sessionId]: accountId } })),
  forget: (sessionId) =>
    set((state) => {
      if (!(sessionId in state.answered)) return state;
      const { [sessionId]: _dropped, ...answered } = state.answered;
      return { answered };
    }),
}));
