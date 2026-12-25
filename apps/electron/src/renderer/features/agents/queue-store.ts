import type { UploadKind } from "@tesseract/protocol";
import { create } from "zustand";
import { mergePicks } from "../brain/model";
import type { BrainPick } from "../brain/types";
import type { DraftAttachment } from "./attachments";

/** What a queued reply shows of each file it carries. */
export interface QueuedAttachment {
  key: string;
  name: string;
  kind: UploadKind;
  size: number;
  previewUrl: string | null;
}

/** A follow-up written while Claude was still working, held until the run ends. */
export interface QueuedMessage {
  id: string;
  prompt: string;
  attachmentIds: string[];
  attachments: QueuedAttachment[];
  brainContexts: readonly BrainPick[];
}

interface QueueState {
  /** Queued messages per run they wait on, oldest first. */
  queues: Record<string, QueuedMessage[]>;
  enqueue(runId: string, message: Omit<QueuedMessage, "id">): void;
  remove(runId: string, id: string): void;
  /** Empties a run's queue and hands back what was in it. */
  take(runId: string): QueuedMessage[];
  /** Removes and returns a run's oldest queued message. */
  shift(runId: string): QueuedMessage | null;
  /** Hands what still waits on one run to the run that follows it. */
  move(fromRunId: string, toRunId: string): void;
}

let nextId = 0;

export const useQueueStore = create<QueueState>()((set, get) => ({
  queues: {},
  enqueue: (runId, message) =>
    set((state) => ({ queues: { ...state.queues, [runId]: [...(state.queues[runId] ?? []), { ...message, id: `queued-${++nextId}` }] } })),
  remove: (runId, id) =>
    set((state) => ({ queues: { ...state.queues, [runId]: (state.queues[runId] ?? []).filter((message) => message.id !== id) } })),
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

export function queuedAttachments(drafts: readonly DraftAttachment[]): QueuedAttachment[] {
  return drafts.map(({ key, name, kind, size, previewUrl }) => ({ key, name, kind, size, previewUrl }));
}

const EMPTY: readonly QueuedMessage[] = [];

export function useQueuedMessages(runId: string | null): readonly QueuedMessage[] {
  return useQueueStore((state) => (runId ? (state.queues[runId] ?? EMPTY) : EMPTY));
}

/** Queued messages handed back to the composer at once, in the order they were written. */
export function combineQueued(messages: readonly QueuedMessage[]): Pick<QueuedMessage, "prompt" | "attachmentIds" | "brainContexts"> {
  return {
    prompt: messages.map((message) => message.prompt).join("\n\n"),
    attachmentIds: messages.flatMap((message) => message.attachmentIds),
    brainContexts: mergePicks(...messages.map((message) => message.brainContexts)),
  };
}

/** Puts queued text back into the composer without losing what the user is typing now. */
export function mergeDraft(current: string, restored: string): string {
  const now = current.trim();
  return now === "" ? restored : `${restored}\n\n${now}`;
}
