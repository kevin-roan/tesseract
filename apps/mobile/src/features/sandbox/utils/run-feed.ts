import type { AgentRun } from "@tesseract/protocol";

import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import type { TranscriptBlock } from "@/features/chat/utils/transcript";

/** A chat continued from a session the app did not start; `title` is that session's, when known. */
export type FeedOrigin = { title: string | null };

export type FeedItem =
  | { kind: "origin"; key: string; origin: FeedOrigin }
  | { kind: "turn"; key: string; run: AgentRun }
  | { kind: "prompt"; key: string; run: AgentRun }
  | TranscriptBlock;

/** A chat as one flat list: where it began, earlier turns, the prompt being viewed, then Claude's replies and work. */
export function runFeed(
  history: readonly AgentRun[],
  run: AgentRun,
  transcript: readonly TranscriptBlock[],
  origin: FeedOrigin | null = null,
): FeedItem[] {
  return [
    ...(origin ? [{ kind: "origin" as const, key: "origin", origin }] : []),
    ...history.map((turn): FeedItem => ({ kind: "turn", key: `turn-${turn.id}`, run: turn })),
    { kind: "prompt", key: `prompt-${run.id}`, run },
    ...transcript,
  ];
}

export const runTabs = (changes: number) =>
  [
    { value: "agent", label: CONVERSATION_COPY.chatTab },
    { value: "changes", label: CONVERSATION_COPY.changesTab, count: changes > 0 ? changes : undefined },
  ] as const;
