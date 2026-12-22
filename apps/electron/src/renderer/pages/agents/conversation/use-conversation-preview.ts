import { useMemo } from "react";
import { useSettings } from "../../../app/settings";
import { useAgentProjects, useAgentRuns } from "../../../features/agents/hooks/use-agent-runs";
import { useNow } from "../../../features/agents/hooks/use-now";
import { useMarkSeen } from "../../../features/agents/seen-store";
import { chatTitle, earlierRuns, isRunning, projectName } from "../timeline/run-info";
import { HEADER_TICK_MS, IDLE_TICK_MS } from "./constants";
import { useRunFeed } from "./use-run-feed";

/** Only reads: `useConversation` also sends queued replies, which must happen in one window. */
export function useConversationPreview(runId: string) {
  const { runs } = useAgentRuns();
  const { names } = useAgentProjects();
  const { claudeChatTitles } = useSettings();
  const known = useMemo(() => runs ?? [], [runs]);
  const feed = useRunFeed(runId, known.find((candidate) => candidate.id === runId) ?? null, true);
  const { run } = feed;
  const running = isRunning(run);
  const seen = useMemo(() => (run ? [...earlierRuns(run, known).map((turn) => turn.id), ...(running ? [] : [run.id])] : []), [run, known, running]);
  useMarkSeen(seen, true);
  return {
    run,
    runs: known,
    events: feed.events,
    error: feed.error,
    reload: feed.reload,
    now: useNow(running ? HEADER_TICK_MS : IDLE_TICK_MS),
    title: run ? chatTitle(run, claudeChatTitles) : "",
    project: run ? projectName(run.projectId, names) : "",
  };
}
