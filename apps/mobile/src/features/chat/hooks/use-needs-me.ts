import { useCallback, useState } from "react";
import type { AgentRun } from "@tesseract/protocol";

import { useMarkAgentRun } from "@/features/sandbox/hooks/use-sandbox-mutations";

export type MarkedRun = Pick<AgentRun, "id" | "needsMe">;

/**
 * The "needs me" mark of the chat being written to. An open chat (`run`) saves it as soon as it is toggled;
 * a chat that is not started yet takes `draft` along with its first message.
 */
export function useNeedsMe(run: MarkedRun | null) {
  const { mutate, isPending, variables, error, reset } = useMarkAgentRun();
  const [draft, setDraft] = useState(false);
  const runId = run?.id ?? null;
  const active = run ? (isPending && variables?.runId === runId ? variables.needsMe : (run.needsMe ?? false)) : draft;

  const [draftedOn, setDraftedOn] = useState(runId);
  if (draftedOn !== runId) {
    setDraftedOn(runId);
    setDraft(false);
  }
  const clearDraft = useCallback(() => setDraft(false), []);
  const toggle = useCallback(() => {
    if (runId) mutate({ runId, needsMe: !active });
    else setDraft((current) => !current);
  }, [runId, active, mutate]);

  return {
    /** Computers that cannot mark chats leave the field out of their runs. */
    available: run === null || run.needsMe !== undefined,
    active,
    saving: isPending,
    draft: run === null && draft,
    toggle,
    clearDraft,
    error,
    reset,
  };
}
