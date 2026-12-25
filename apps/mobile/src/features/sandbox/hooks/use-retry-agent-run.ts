import { useCallback, useEffect, useMemo, useRef } from "react";
import { isApiError } from "@tesseract/client";
import type { AgentRun, StartAgentRun } from "@tesseract/protocol";

import { useBrainContexts } from "@/features/brain/hooks/use-brain-queries";
import { HANDOFF_COPY } from "@/features/chat/utils/content";

import { describeError } from "../utils/errors";
import { useSandboxMutation, useStartAgentRun } from "./use-sandbox-mutations";
import { useAgentRuns } from "./use-sandbox-queries";

type ChatSource = Pick<StartAgentRun, "resumeSessionId" | "fork" | "handoff" | "providerId">;

/** `run` copied the chat of `source`: with another provider only as text, which is a handoff. */
function copyOf(run: AgentRun, source: AgentRun): ChatSource {
  const providerId = run.providerId ?? run.agent;
  const from = { runId: source.id };
  return (source.providerId ?? source.agent) === providerId ? { fork: from } : { handoff: from, providerId };
}

/** Sends a failed run's prompt, attachments, brain contexts and settings again, in the same session when it has one. */
export function useRetryAgentRun(run: AgentRun | undefined, onStarted: (run: AgentRun) => void) {
  const start = useStartAgentRun();
  const lookup = useSandboxMutation(
    (client, id: string) => client.getAgentRun(id),
    () => undefined,
  );
  const { data: runs } = useAgentRuns();
  /** Held from the tap until the screen shows another run, so a tap in between starts nothing. */
  const inFlight = useRef(false);
  const runId = run?.id;
  useEffect(() => {
    inFlight.current = false;
  }, [runId]);
  const { mutate, reset: resetStart } = start;
  const { mutate: findRun, reset: resetLookup } = lookup;
  const canRetry = run?.state === "failed";
  const carried = run?.brainContexts;
  const { data: contexts } = useBrainContexts(canRetry && Boolean(carried?.length));
  /** One deleted since would only make the computer refuse the message. */
  const brainContextIds = useMemo(
    () => (carried ?? []).map(({ id }) => id).filter((id) => !contexts || contexts.some((context) => context.id === id)),
    [carried, contexts],
  );

  const retry = useCallback(() => {
    if (!run || inFlight.current) return;
    inFlight.current = true;
    const release = () => {
      inFlight.current = false;
    };
    const send = (source: ChatSource) =>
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
          ...source,
        },
        { onSuccess: onStarted, onError: release },
      );

    resetLookup();
    resetStart();
    const { sessionId, forkedFromRunId, forkedFromSessionId } = run;
    if (sessionId) return send({ resumeSessionId: sessionId });
    if (!forkedFromRunId) return send(forkedFromSessionId ? { fork: { sessionId: forkedFromSessionId } } : {});
    const listed = runs?.find(({ id }) => id === forkedFromRunId);
    if (listed) return send(copyOf(run, listed));
    findRun(forkedFromRunId, { onSuccess: (source) => send(copyOf(run, source)), onError: release });
  }, [run, runs, brainContextIds, mutate, resetStart, findRun, resetLookup, onStarted]);

  const lookupError = lookup.error && isApiError(lookup.error, "not_found") ? HANDOFF_COPY.sourceGone : lookup.error && describeError(lookup.error);
  return {
    canRetry,
    retry,
    retrying: lookup.isPending || start.isPending,
    error: lookupError ?? (start.error ? describeError(start.error) : null),
  };
}
