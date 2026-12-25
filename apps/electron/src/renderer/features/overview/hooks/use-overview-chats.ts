import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useNavigateTo } from "../../../app/navigation";
import { useSettings } from "../../../app/settings";
import { showToast } from "../../../components/Toast";
import { ALL_PROJECTS_KEY, NO_PROJECT_KEY } from "../../agents/constants";
import { useChatRange } from "../../agents/chat-range";
import { useAgentDetails } from "../../agents/hooks/use-agent-details";
import { useAgentRuns, useArchivedRuns } from "../../agents/hooks/use-agent-runs";
import { useSetChatRange } from "../../agents/hooks/use-chat-range";
import { useNow } from "../../agents/hooks/use-now";
import { useRetryRun } from "../../agents/hooks/use-retry-run";
import { useRunActions } from "../../agents/hooks/use-run-actions";
import { useSeenRuns, useSeenRunsSync } from "../../agents/seen-store";
import { useWorkspaceProjects } from "../../projects/hooks/use-workspace";
import { overviewChats } from "../chats-model";
import { useChatFilters } from "../chats-store";
import type { ChatFilters, OverviewChatsModel } from "../chats-types";
import { CHATS_LABELS } from "../labels";

export function useOverviewChats(): OverviewChatsModel {
  const setters = useChatFilters(
    useShallow(({ setView, setStatus, setProject, setGrouping, setQuery, clearFilters, showProjectChats }) => ({
      setView,
      setStatus,
      setProject,
      setGrouping,
      setQuery,
      clearFilters,
      showProjectChats,
    })),
  );
  const filters: ChatFilters = useChatFilters(
    useShallow(({ view, status, project, grouping, query }) => ({ view, status, project, grouping, query })),
  );
  const { runs } = useAgentRuns();
  const range = useChatRange((state) => state.range);
  const setRange = useSetChatRange();
  const archived = useArchivedRuns(filters.status === "archived", true).runs;
  const { projects } = useWorkspaceProjects();
  const { attention, sessions } = useAgentDetails();
  const { claudeChatTitles } = useSettings();
  useSeenRunsSync();
  const since = useSeenRuns((state) => state.since);
  const seenIds = useSeenRuns((state) => state.ids);
  const now = useNow();
  const navigate = useNavigateTo();
  const { setArchived } = useRunActions();
  const { retry: retryRun } = useRetryRun(runs);

  const data = useMemo(
    () =>
      overviewChats({
        filters,
        runs,
        archived,
        projects,
        attention,
        sessions,
        seen: { since, ids: seenIds },
        claudeTitles: claudeChatTitles,
        now,
        range,
      }),
    [filters, runs, archived, projects, attention, sessions, since, seenIds, claudeChatTitles, now, range],
  );

  const actions = useMemo(
    () => ({
      ...setters,
      openChat: (runId: string) => navigate("agents", { runId }),
      openProject: (id: string | null) => (id ? navigate("projects", { projectId: id }, id) : navigate("agents")),
      newChat: () => {
        const { project } = useChatFilters.getState();
        navigate("agents", project === ALL_PROJECTS_KEY || project === NO_PROJECT_KEY ? { new: true } : { new: true, projectId: project });
      },
      retry: (id: string) => {
        const run = runs?.find((item) => item.id === id);
        if (!run) return;
        void retryRun(run, (started) =>
          showToast(CHATS_LABELS.retrying, { action: { label: CHATS_LABELS.open, run: () => navigate("agents", { runId: started.id }) } }),
        );
      },
      archive: (id: string) => void setArchived([id], true),
      unarchive: (id: string) => void setArchived([id], false),
    }),
    [setters, navigate, setArchived, runs, retryRun],
  );

  return { ...data, ...actions, range, setRange };
}
