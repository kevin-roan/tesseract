import { create } from "zustand";

import type { AgentRunBrainContext } from "@tesseract/protocol";

import type { DraftAttachment } from "@/features/attachments/types";

/** A message sent while Claude was still working, held until the run ends; `attachments` are what it shows of its files. */
export type QueuedMessage = {
  id: string;
  prompt: string;
  attachmentIds: string[];
  attachments: DraftAttachment[];
  brainContexts?: AgentRunBrainContext[];
};

type QueueStore = {
  /** Queued messages per run they wait on, oldest first. */
  queues: Record<string, QueuedMessage[]>;
  enqueue: (runId: string, message: Omit<QueuedMessage, "id">) => void;
  remove: (runId: string, id: string) => void;
  /** Empties a run's queue and hands back what was in it. */
  take: (runId: string) => QueuedMessage[];
  /** Removes and returns a run's oldest queued message. */
  shift: (runId: string) => QueuedMessage | null;
  /** Hands what still waits on one run to the run that follows it. */
  move: (fromRunId: string, toRunId: string) => void;
};

let nextId = 0;

export const useQueueStore = create<QueueStore>()((set, get) => ({
  queues: {},
  enqueue: (runId, message) =>
    set((state) => ({
      queues: { ...state.queues, [runId]: [...(state.queues[runId] ?? []), { ...message, id: `queued-${++nextId}` }] },
    })),
  remove: (runId, id) =>
    set((state) => ({
      queues: { ...state.queues, [runId]: (state.queues[runId] ?? []).filter((message) => message.id !== id) },
    })),
  take: (runId) => {
    const taken = get().queues[runId] ?? [];
    if (taken.length === 0) return taken;
    set((state) => {
      const { [runId]: _taken, ...rest } = state.queues;
      return { queues: rest };
    });
    return taken;
  },
  shift: (runId) => {
    const [first, ...rest] = get().queues[runId] ?? [];
    if (!first) return null;
    set((state) => ({ queues: { ...state.queues, [runId]: rest } }));
    return first;
  },
  move: (fromRunId, toRunId) =>
    set((state) => {
      const { [fromRunId]: moving = [], ...rest } = state.queues;
      if (moving.length === 0) return state;
      return { queues: { ...rest, [toRunId]: [...(rest[toRunId] ?? []), ...moving] } };
    }),
}));

const EMPTY: QueuedMessage[] = [];

export const useQueuedMessages = (runId: string) => useQueueStore((state) => state.queues[runId] ?? EMPTY);

/** Queued messages handed back to the composer at once, in the order they were written. */
export function combineQueued(messages: readonly QueuedMessage[]): { prompt: string; attachmentIds: string[]; brainContexts: AgentRunBrainContext[] } {
  return {
    prompt: messages.map((message) => message.prompt).join("\n\n"),
    attachmentIds: messages.flatMap((message) => message.attachmentIds),
    brainContexts: messages.flatMap((message) => message.brainContexts ?? []),
  };
}
