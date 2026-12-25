import type { AgentRun, AgentRunMode, StartAgentRun } from "@tesseract/protocol";
import { useCallback, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useSettings } from "../../../app/settings";
import { showToast } from "../../../components/Toast";
import { formatLabel, NEW_LABELS } from "../labels";
import type { StartChoice } from "../providers";
import { useAgentsUi } from "../store";
import { useRefreshDetails } from "./use-agent-details";
import { useRunsCache } from "./use-runs-cache";

let starting = false;

export function isStartingRun(): boolean {
  return starting;
}

export interface StartRunInput extends StartChoice {
  prompt: string;
  projectId?: string | null;
  attachmentIds?: readonly string[];
  brainContextIds?: readonly string[];
  resumeSessionId?: string | null;
  needsMe?: boolean;
  mode?: AgentRunMode;
  autoTitle?: boolean;
}

export interface StartRunOptions {
  /** Off: the run starts in the background, and the draft clears but keeps its project, provider, model and effort. */
  open?: boolean;
}

export function startRunBody({ prompt, projectId, attachmentIds, brainContextIds, resumeSessionId, needsMe, agent, providerId, model, effort, mode, autoTitle }: StartRunInput): StartAgentRun {
  return {
    prompt,
    ...(agent ? { agent } : {}),
    ...(providerId ? { providerId } : {}),
    ...(projectId ? { projectId } : {}),
    ...(attachmentIds && attachmentIds.length ? { attachmentIds: [...attachmentIds] } : {}),
    ...(brainContextIds?.length ? { brainContextIds: [...brainContextIds] } : {}),
    ...(resumeSessionId ? { resumeSessionId } : {}),
    ...(needsMe ? { needsMe } : {}),
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
    ...(mode ? { mode } : {}),
    ...(autoTitle ? { autoTitle } : {}),
  };
}

export function useStartRun() {
  const client = useApiClient();
  const cache = useRunsCache();
  const refreshDetails = useRefreshDetails();
  const { claudeChatTitles } = useSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = useCallback(
    async (input: StartRunInput, { open = true }: StartRunOptions = {}): Promise<AgentRun | null> => {
      if (starting || !client) return null;
      starting = true;
      setBusy(true);
      setError(null);
      try {
        const run = await client.startAgentRun(startRunBody({ autoTitle: claudeChatTitles, ...input }));
        cache.upsert(run);
        const ui = useAgentsUi.getState();
        if (!open) {
          ui.openNew({ prompt: "", brainContexts: [], needsMe: false });
        } else {
          if (!input.resumeSessionId) ui.resetDraft();
          ui.selectStarted(run.id);
        }
        refreshDetails();
        return run;
      } catch (failure) {
        const message = formatLabel(NEW_LABELS.failed, { error: describeError(failure) });
        setError(message);
        showToast(message);
        return null;
      } finally {
        starting = false;
        setBusy(false);
      }
    },
    [client, cache, refreshDetails, claudeChatTitles],
  );

  return { start, busy, error, ready: client !== null, clearError: useCallback(() => setError(null), []) };
}
