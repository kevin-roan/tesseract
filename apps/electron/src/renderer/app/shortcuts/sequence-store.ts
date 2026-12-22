import { create } from "zustand";
import type { ResolvedBinding } from "./bindings";

interface SequenceState {
  /** The strokes typed so far of an unfinished sequence. */
  strokes: readonly string[];
  candidates: readonly ResolvedBinding[];
  advance(stroke: string, candidates: readonly ResolvedBinding[]): void;
  reset(): void;
}

const IDLE = { strokes: [], candidates: [] };

export const useKeySequence = create<SequenceState>((set) => ({
  ...IDLE,
  advance: (stroke, candidates) => set((state) => ({ strokes: [...state.strokes, stroke], candidates })),
  reset: () => set((state) => (state.strokes.length > 0 ? IDLE : state)),
}));
