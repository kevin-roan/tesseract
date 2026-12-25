import { isApiError } from "@tesseract/client";
import type { AgentRun, StartAgentRun } from "@tesseract/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useSettings } from "../../../app/settings";
import { showToast } from "../../../components/Toast";
import { CONVERSATION_LABELS, formatLabel } from "../labels";
import { useRunsCache } from "./use-runs-cache";

type RetrySource = Pick<StartAgentRun, "resumeSessionId" | "fork" | "handoff" | "providerId">;

/** What a retry copies again: the same session when it has one, otherwise the chat it was copied from. */
export function retryRunSource(run: AgentRun, source: AgentRun | null): RetrySource {
  if (run.sessionId) return { resumeSessionId: run.sessionId };
  if (run.forkedFromRunId && source) {
    const from = { runId: source.id };
    return (source.providerId ?? source.agent) === (run.providerId ?? run.agent)
      ? { fork: from }
      : { handoff: from, providerId: run.providerId ?? run.agent };
  }
  return run.forkedFromSessionId ? { fork: { sessionId: run.forkedFromSessionId } } : {};
}

export interface UseRetryRunResult {
  /** True when a controller client is available. */
  connected: boolean;
  /** Sends a failed run's prompt, attachments, brain contexts and settings again. */
  retry(run: AgentRun, onStarted?: (started: AgentRun) => void): Promise<AgentRun | null>;
  /** True while the given run is currently being retried. */
  isRetrying(id: string): boolean;
}

/** Retries a failed agent run, matching the mobile app's retry semantics. */
export function useRetryRun(runs: readonly AgentRun[] | null = null): UseRetryRunResult {
  const client = useApiClient();
  const cache = useRunsCache();
  const { claudeChatTitles } = useSettings();
  const inFlight = useRef(new Set<string>());
  const [retryingIds, setRetryingIds] = useState<ReadonlySet<string>>(() => new Set());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const setPending = useCallback((id: string, pending: boolean) => {
    if (pending) inFlight.current.add(id);
    else inFlight.current.delete(id);
    if (!mounted.current) return;
    setRetryingIds((current) => {
      if (current.has(id) === pending) return current;
      const next = new Set(current);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const retry = useCallback(
    async (run: AgentRun, onStarted?: (started: AgentRun) => void): Promise<AgentRun | null> => {
      if (!client || run.state !== "failed" || inFlight.current.has(run.id)) return null;
      setPending(run.id, true);
      try {
        let source: AgentRun | null = null;
        if (!run.sessionId && run.forkedFromRunId) {
          source = runs?.find(({ id }) => id === run.forkedFromRunId) ?? cache.find(run.forkedFromRunId);
          if (!source) {
            try {
              source = await client.getAgentRun(run.forkedFromRunId);
            } catch (error) {
              const message = isApiError(error, "not_found")
                ? CONVERSATION_LABELS.retrySourceGone
                : formatLabel(CONVERSATION_LABELS.retryFailed, { error: describeError(error) });
              showToast(message, { tone: "danger" });
              return null;
            }
          }
        }

        let brainContextIds = (run.brainContexts ?? []).map(({ id }) => id);
        if (brainContextIds.length > 0) {
          try {
            const contexts = await client.listBrainContexts();
            const existing = new Set(contexts.map(({ id }) => id));
            brainContextIds = brainContextIds.filter((id) => existing.has(id));
          } catch {
            // Keep the saved ids if the controller cannot list brain contexts.
          }
        }

        const body: StartAgentRun = {
          prompt: run.prompt,
          agent: run.agent,
          ...(run.providerId ? { providerId: run.providerId } : {}),
          ...(run.mode ? { mode: run.mode } : {}),
          ...(run.model ? { model: run.model } : {}),
          ...(run.effort ? { effort: run.effort } : {}),
          ...(run.projectId ? { projectId: run.projectId } : {}),
          ...(run.attachments.length > 0 ? { attachmentIds: run.attachments.map((upload) => upload.id) } : {}),
          ...(brainContextIds.length > 0 ? { brainContextIds } : {}),
          ...(run.needsMe ? { needsMe: true } : {}),
          ...(claudeChatTitles ? { autoTitle: true } : {}),
          ...retryRunSource(run, source),
        };

        const started = await client.startAgentRun(body);
        cache.upsert(started);
        setPending(run.id, false);
        onStarted?.(started);
        return started;
      } catch (error) {
        showToast(formatLabel(CONVERSATION_LABELS.retryFailed, { error: describeError(error) }), { tone: "danger" });
        return null;
      } finally {
        setPending(run.id, false);
      }
    },
    [client, runs, cache, claudeChatTitles, setPending],
  );

  const isRetrying = useCallback((id: string) => retryingIds.has(id), [retryingIds]);

  return { connected: client !== null, retry, isRetrying };
}
