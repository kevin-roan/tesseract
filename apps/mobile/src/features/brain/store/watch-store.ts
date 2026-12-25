import { create } from "zustand";

export type WatchedSummary = { sandboxId: string; contextId: string; kind: "save" | "update" };

type WatchStore = {
  /** Summaries asked for on this device whose outcome the user has not been told yet. */
  watched: readonly WatchedSummary[];
  watch: (summary: WatchedSummary) => void;
  settle: (sandboxId: string, contextId: string) => void;
};

const isFor = (sandboxId: string, contextId: string) => (entry: WatchedSummary) => entry.sandboxId === sandboxId && entry.contextId === contextId;

export const useBrainWatchStore = create<WatchStore>()((set) => ({
  watched: [],
  watch: (summary) =>
    set(({ watched }) => {
      const matches = isFor(summary.sandboxId, summary.contextId);
      return { watched: [...watched.filter((entry) => !matches(entry)), summary] };
    }),
  settle: (sandboxId, contextId) =>
    set(({ watched }) => {
      const matches = isFor(sandboxId, contextId);
      return { watched: watched.filter((entry) => !matches(entry)) };
    }),
}));
