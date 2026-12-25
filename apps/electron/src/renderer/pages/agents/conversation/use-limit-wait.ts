import { limitWait, type AgentRun } from "@tesseract/protocol";
import { useCallback, useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { showToast } from "../../../components/Toast";
import { formatDuration, formatMoment, parseIso } from "../../../features/agents/format";
import { useRunsCache } from "../../../features/agents/hooks/use-runs-cache";
import { formatLabel, LIMIT_LABELS } from "../../../features/agents/labels";
import type { ConversationNotice } from "./model";

/** The notice of a chat that ended on a usage limit: when it continues by itself, and the way to change that. `now` is in seconds. */
export function useLimitWait(run: AgentRun | null, runs: readonly AgentRun[], now: number, onChanged: (run: AgentRun) => void): ConversationNotice | null {
  const client = useApiClient();
  const cache = useRunsCache();
  const [saving, setSaving] = useState(false);
  const runId = run?.id ?? null;

  const setEnabled = useCallback(
    (enabled: boolean) => {
      if (!client || !runId || saving) return;
      setSaving(true);
      client
        .autoResumeAgentRun(runId, { enabled })
        .then(
          (updated) => {
            cache.upsert(updated);
            onChanged(updated);
          },
          (error: unknown) => showToast(formatLabel(LIMIT_LABELS.failed, { error: describeError(error) }), { tone: "danger" }),
        )
        .finally(() => setSaving(false));
    },
    [client, cache, runId, saving, onChanged],
  );

  const connected = client !== null;
  return useMemo(() => {
    const wait = run ? limitWait(run, runs, now * 1000) : null;
    if (!wait) return null;
    const base = { key: "limit", tone: "warning" as const };
    const action = (actionLabel: string, enabled: boolean) => (connected ? { actionLabel, onAction: () => setEnabled(enabled) } : {});
    if (wait.kind === "reset") return { ...base, message: LIMIT_LABELS.reset, ...action(LIMIT_LABELS.resume, true) };
    const time = formatMoment(wait.at, now);
    if (wait.kind === "limited") return { ...base, message: formatLabel(LIMIT_LABELS.limited, { time }), ...action(LIMIT_LABELS.enable, true) };
    const left = (parseIso(wait.at) ?? now) - now;
    const message = left > 0 ? formatLabel(LIMIT_LABELS.waiting, { time, left: formatDuration(left) }) : LIMIT_LABELS.resuming;
    return { ...base, message, ...action(LIMIT_LABELS.cancel, false) };
  }, [run, runs, now, connected, setEnabled]);
}
