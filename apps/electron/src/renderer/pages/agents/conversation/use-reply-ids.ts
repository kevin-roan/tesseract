import type { AgentRun, SessionMessage } from "@tesseract/protocol";
import { useMemo } from "react";
import { replyIds } from "../timeline/run-info";

/** Keeps the same array until the shown turns change, although `run` is replaced on every update. */
export function useReplyIds(run: AgentRun | null, runs: readonly AgentRun[] | undefined): readonly string[] {
  const key = replyIds(run, runs).join("\n");
  return useMemo(() => (key ? key.split("\n") : []), [key]);
}

const NO_MESSAGES: readonly SessionMessage[] = [];

/** `runIds` plus the replies of the part of the chat that happened outside Tesseract. */
export function useSpokenIds(runIds: readonly string[], messages: readonly SessionMessage[] = NO_MESSAGES): readonly string[] {
  return useMemo(() => [...runIds, ...messages.filter(({ role, text }) => role !== "user" && text).map(({ id }) => id)], [runIds, messages]);
}
