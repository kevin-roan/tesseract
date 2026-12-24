import type { AgentRun } from "@tesseract/protocol";

import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import type { TranscriptBlock } from "@/features/chat/utils/transcript";

/** A chat that goes on from messages the app cannot show; `title` is that session's, when known. */
export type FeedOrigin = { title: string | null; forked?: boolean };

export type FeedItem =
  | { kind: "origin"; key: string; origin: FeedOrigin }
  | { kind: "turn"; key: string; run: AgentRun }
  | { kind: "prompt"; key: string; run: AgentRun }
  | TranscriptBlock;

/** A chat as one flat list: where it began, earlier turns, the prompt being viewed, then Claude's replies and work. Without `run`, only the earlier turns. */
export function runFeed(
  history: readonly AgentRun[],
  run: AgentRun | null,
  transcript: readonly TranscriptBlock[],
  origin: FeedOrigin | null = null,
): FeedItem[] {
  return [
    ...(origin ? [{ kind: "origin" as const, key: "origin", origin }] : []),
    ...history.map((turn): FeedItem => ({ kind: "turn", key: `turn-${turn.id}`, run: turn })),
    ...(run ? [{ kind: "prompt" as const, key: `prompt-${run.id}`, run }, ...transcript] : []),
  ];
}

/** Every reply of the chat, by the id it is read aloud under. */
export const spokenIds = (history: readonly AgentRun[], run: AgentRun | undefined): string[] =>
  run ? [...history.map((turn) => turn.id), run.id] : [];

export const runTabs = (changes: number) =>
  [
    { value: "agent", label: CONVERSATION_COPY.chatTab },
    { value: "changes", label: CONVERSATION_COPY.changesTab, count: changes > 0 ? changes : undefined },
  ] as const;
