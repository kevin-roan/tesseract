import { useEffect, useRef, useState } from "react";

import { usePatchRows } from "@/features/diff/hooks/use-patch-rows";
import { useInterval } from "@/hooks/use-interval";

import { GIT_CHANGES_REFRESH_INTERVAL_MS } from "../utils/constants";
import { describeError } from "../utils/errors";
import { useAgentRunChanges } from "./use-sandbox-queries";

/** What this chat changed in its project since its first run, not every uncommitted file of the project. */
export function useRunChanges(runId: string, enabled: boolean, running: boolean) {
  const diff = useAgentRunChanges(runId, enabled);
  const { fileCount, rows, toggle } = usePatchRows(diff.data?.patch);
  const { refetch } = diff;
  /** Only a pull shows the spinner; the refresh while the agent works stays silent. */
  const [pulled, setPulled] = useState(false);
  useInterval(() => void refetch(), enabled && running ? GIT_CHANGES_REFRESH_INTERVAL_MS : null);

  // The agent's last edits land after the last tick, so the end of a run reads the diff once more.
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current && !running && enabled) void refetch();
    wasRunning.current = running;
  }, [running, enabled, refetch]);

  return {
    count: fileCount,
    rows,
    toggle,
    empty: Boolean(diff.data) && fileCount === 0,
    truncated: diff.data?.truncated ?? false,
    loading: diff.isLoading,
    refreshing: pulled,
    error: diff.error && !diff.data ? describeError(diff.error) : null,
    refresh: () => {
      setPulled(true);
      void refetch().finally(() => setPulled(false));
    },
  };
}
