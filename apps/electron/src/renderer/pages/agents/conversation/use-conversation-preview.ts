import { useMemo } from "react";
import { useSettings } from "../../../app/settings";
import { useAgentProjects, useAgentRuns } from "../../../features/agents/hooks/use-agent-runs";
import { useNow } from "../../../features/agents/hooks/use-now";
import { useMarkSeen } from "../../../features/agents/seen-store";
import { chatTitle, earlierRuns, forkLookup, isRunning, projectName } from "../timeline/run-info";
import { HEADER_TICK_MS, IDLE_TICK_MS } from "./constants";
import { useMissingHistory } from "./use-missing-history";
import { useRunFeed } from "./use-run-feed";

/** Only reads: `useConversation` also sends queued replies, which must happen in one window. */
export function useConversationPreview(runId: string) {
  const { runs } = useAgentRuns();
  const { names } = useAgentProjects();
  const { claudeChatTitles } = useSettings();
  const known = useMemo(() => runs ?? [], [runs]);
  const feed = useRunFeed(runId, known.find((candidate) => candidate.id === runId) ?? null, true);
  const { run } = feed;
  const merged = useMissingHistory(run, known);
  const running = isRunning(run);
  const seen = useMemo(() => (run ? [...earlierRuns(run, merged).map((turn) => turn.id), ...(running ? [] : [run.id])] : []), [run, merged, running]);
  useMarkSeen(seen, true);
  const fork = useMemo(() => (run ? forkLookup([...merged, run], claudeChatTitles)(run) : null), [run, merged, claudeChatTitles]);
  return {
    run,
    fork,
    runs: merged,
    events: feed.events,
    error: feed.error,
    reload: feed.reload,
    now: useNow(running ? HEADER_TICK_MS : IDLE_TICK_MS),
    title: run ? chatTitle(run, claudeChatTitles) : "",
    project: run ? projectName(run.projectId, names) : "",
  };
}
