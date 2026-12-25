import { useCallback, useMemo } from "react";
import type { AgentRun, AgentRunFork } from "@tesseract/protocol";

import { useBrainContexts } from "@/features/brain/hooks/use-brain-queries";

import { describeError } from "../utils/errors";
import { useStartAgentRun } from "./use-sandbox-mutations";

/** Where a fork that ended before it had a session of its own has to start from again. */
function forkSource({ forkedFromRunId, forkedFromSessionId }: AgentRun): AgentRunFork | null {
  if (forkedFromRunId) return { runId: forkedFromRunId };
  return forkedFromSessionId ? { sessionId: forkedFromSessionId } : null;
}

/** Sends a failed run's prompt, attachments, brain contexts and settings again, in the same session when it has one. */
export function useRetryAgentRun(run: AgentRun | undefined, onStarted: (run: AgentRun) => void) {
  const start = useStartAgentRun();
  const { mutate } = start;
  const canRetry = run?.state === "failed";
  const carried = run?.brainContexts;
  const { data: contexts } = useBrainContexts(canRetry && Boolean(carried?.length));
  /** One deleted since would only make the computer refuse the message. */
  const brainContextIds = useMemo(
    () => (carried ?? []).map(({ id }) => id).filter((id) => !contexts || contexts.some((context) => context.id === id)),
    [carried, contexts],
  );

  const retry = useCallback(() => {
    if (!run) return;
    const fork = run.sessionId ? null : forkSource(run);
    mutate(
      {
        prompt: run.prompt,
        autoTitle: true,
        agent: run.agent,
        ...(run.providerId ? { providerId: run.providerId } : {}),
        ...(run.mode ? { mode: run.mode } : {}),
        ...(run.model ? { model: run.model } : {}),
        ...(run.effort ? { effort: run.effort } : {}),
        ...(run.projectId ? { projectId: run.projectId } : {}),
        ...(run.attachments.length > 0 ? { attachmentIds: run.attachments.map((upload) => upload.id) } : {}),
        ...(brainContextIds.length > 0 ? { brainContextIds } : {}),
        ...(run.needsMe ? { needsMe: true } : {}),
        ...(run.sessionId ? { resumeSessionId: run.sessionId } : {}),
        ...(fork ? { fork } : {}),
      },
      { onSuccess: onStarted },
    );
  }, [run, brainContextIds, mutate, onStarted]);

  return {
    canRetry,
    retry,
    retrying: start.isPending,
    error: start.error ? describeError(start.error) : null,
  };
}
