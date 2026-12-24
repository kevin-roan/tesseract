import { useQueryClient } from "@tanstack/react-query";
import { recentChatRuns, type AgentRun, type ChatRange } from "@tesseract/protocol";
import { useCallback, useMemo } from "react";
import { DATA_KEYS, useApiClient } from "../../../app/data";
import { PROJECTS_QUERY_KEYS } from "../../projects/query-keys";
import { useChatRange } from "../chat-range";
import { AGENTS_QUERY_KEYS } from "../constants";

/** Changes the range and reloads the runs, which hold more history when everything is asked for. */
export function useSetChatRange(): (range: ChatRange) => void {
  const queryClient = useQueryClient();
  const baseUrl = useApiClient()?.baseUrl ?? "none";
  return useCallback(
    (range) => {
      useChatRange.setState({ range });
      for (const key of [AGENTS_QUERY_KEYS.runs, PROJECTS_QUERY_KEYS.agentRuns]) {
        void queryClient.invalidateQueries({ queryKey: DATA_KEYS.api(baseUrl, ...key) });
      }
    },
    [queryClient, baseUrl],
  );
}

/** The runs a short chat list shows; older chats stay while they run. */
export function useRangedRuns(runs: AgentRun[]): AgentRun[] {
  const range = useChatRange((state) => state.range);
  return useMemo(
    () => (range === "all" ? runs : recentChatRuns(runs, Date.now())),
    [range, runs],
  );
}
