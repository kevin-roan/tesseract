import type { BrainContext } from "@tesseract/protocol";
import { create } from "zustand";
import type { BrainWork } from "./types";

interface Heard {
  count: number;
  context: BrainContext;
}

interface BrainActivityStore {
  /** Summaries this window asked for and has not heard the end of. */
  awaited: Readonly<Record<string, BrainWork>>;
  /** The newest event per context, to tell whether a response is already out of date. */
  heard: Readonly<Record<string, Heard>>;
  hear(context: BrainContext): void;
  await(id: string, work: BrainWork): void;
  settle(id: string): void;
  forget(id: string): void;
  reset(): void;
}

const without = <T>(record: Readonly<Record<string, T>>, id: string): Record<string, T> => {
  const { [id]: _dropped, ...rest } = record;
  return rest;
};

export const useBrainActivity = create<BrainActivityStore>((set) => ({
  awaited: {},
  heard: {},
  hear: (context) => set((state) => ({ heard: { ...state.heard, [context.id]: { count: (state.heard[context.id]?.count ?? 0) + 1, context } } })),
  await: (id, work) => set((state) => ({ awaited: { ...state.awaited, [id]: work } })),
  settle: (id) => set((state) => ({ awaited: without(state.awaited, id) })),
  forget: (id) => set((state) => ({ awaited: without(state.awaited, id), heard: without(state.heard, id) })),
  reset: () => set({ awaited: {}, heard: {} }),
}));

export const heardCount = (id: string): number => useBrainActivity.getState().heard[id]?.count ?? 0;

/** The context as the events told it when they spoke after `count`, else the response. */
export function newestOf(response: BrainContext, count: number): BrainContext {
  const heard = useBrainActivity.getState().heard[response.id];
  return heard && heard.count > count ? heard.context : response;
}
