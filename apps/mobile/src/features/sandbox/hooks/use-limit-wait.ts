import { useCallback, useMemo } from "react";
import { limitWait, type AgentRun } from "@tesseract/protocol";

import { LIMIT_COPY } from "@/features/chat/utils/content";
import { useNow } from "@/hooks/use-now";

import { describeError } from "../utils/errors";
import { formatDuration, formatMoment } from "../utils/format";
import { useAutoResumeAgentRun } from "./use-sandbox-mutations";

/** What to say about a chat that ended on a usage limit: when it continues by itself, and the way to change that. */
export function useLimitWait(run: AgentRun | undefined, runs: readonly AgentRun[] | undefined) {
  const { mutate, isPending, error } = useAutoResumeAgentRun();
  const now = useNow(Boolean(run?.limitResetsAt));
  const runId = run?.id;
  const setEnabled = useCallback(
    (enabled: boolean) => {
      if (runId && !isPending) mutate({ runId, enabled });
    },
    [runId, isPending, mutate],
  );

  return useMemo(() => {
    const wait = run ? limitWait(run, runs ?? [], now) : null;
    if (!wait) return null;
    const failure = error ? describeError(error) : null;
    if (wait.kind === "reset") return { title: LIMIT_COPY.resetTitle, message: LIMIT_COPY.reset, actionLabel: LIMIT_COPY.resume, onAction: () => setEnabled(true), error: failure };
    const time = formatMoment(wait.at, now);
    if (wait.kind === "limited") return { title: LIMIT_COPY.title, message: LIMIT_COPY.limited(time), actionLabel: LIMIT_COPY.enable, onAction: () => setEnabled(true), error: failure };
    const left = (Date.parse(wait.at) - now) / 1000;
    const message = left > 0 ? LIMIT_COPY.waiting(time, formatDuration(left)) : LIMIT_COPY.resuming;
    return { title: LIMIT_COPY.title, message, actionLabel: LIMIT_COPY.cancel, onAction: () => setEnabled(false), error: failure };
  }, [run, runs, now, error, setEnabled]);
}
