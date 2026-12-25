import type { AgentRun } from "@tesseract/protocol";
import { useMemo } from "react";
import { useSessionMessages } from "../../../features/agents/hooks/use-session-messages";
import { outsideSession } from "../timeline/run-info";

/** The messages a chat had before its first run here; null when it began in Tesseract. */
export function useOutsideHistory(run: AgentRun | null, runs: readonly AgentRun[] | undefined) {
  const origin = useMemo(() => (run && runs ? outsideSession(run, runs) : null), [run, runs]);
  const { messages, truncated } = useSessionMessages(origin?.sessionId ?? null);
  const until = origin ? Date.parse(origin.until) : null;
  const sessionId = origin?.sessionId ?? null;
  return useMemo(() => {
    if (until === null || sessionId === null) return null;
    const earlier = messages.filter(({ at }) => Date.parse(at) < until);
    return earlier.length > 0 ? { sessionId, messages: earlier, truncated } : null;
  }, [sessionId, messages, truncated, until]);
}
