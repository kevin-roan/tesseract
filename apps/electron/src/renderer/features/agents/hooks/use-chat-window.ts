import { useCallback } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { runtime } from "../../../app/runtime";
import { useSettings } from "../../../app/settings";
import { showToast } from "../../../components/Toast";
import { ipc } from "../../../lib/ipc";
import { formatLabel, NEW_LABELS, NEW_WINDOW_LABELS } from "../labels";
import { useRefreshDetails } from "./use-agent-details";
import { useRunsCache } from "./use-runs-cache";
import { startRunBody, type StartRunInput } from "./use-start-run";

/** Moves a chat to its own window. */
export function useOpenChatWindow() {
  return useCallback(async (runId: string): Promise<void> => {
    if (runtime.windowKind === "chat") return;
    try {
      await ipc.window.openChat(runId);
    } catch (error) {
      showToast(NEW_WINDOW_LABELS.openFailed(describeError(error)), { tone: "danger" });
    }
  }, []);
}

/** `/new <prompt>`: starts a chat without leaving this one and opens it in its own window. */
export function useStartInChatWindow() {
  const client = useApiClient();
  const cache = useRunsCache();
  const refreshDetails = useRefreshDetails();
  const { claudeChatTitles } = useSettings();

  return useCallback(
    async (input: StartRunInput): Promise<boolean> => {
      if (!client) return false;
      let runId: string;
      try {
        const run = await client.startAgentRun(startRunBody({ autoTitle: claudeChatTitles, ...input }));
        cache.upsert(run);
        refreshDetails();
        runId = run.id;
      } catch (error) {
        showToast(formatLabel(NEW_LABELS.failed, { error: describeError(error) }), { tone: "danger" });
        return false;
      }
      try {
        await ipc.window.openChat(runId);
        showToast(NEW_WINDOW_LABELS.opened);
      } catch (error) {
        showToast(NEW_WINDOW_LABELS.openFailed(describeError(error)), { tone: "danger" });
      }
      return true;
    },
    [client, cache, refreshDetails, claudeChatTitles],
  );
}
