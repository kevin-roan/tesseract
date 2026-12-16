import { useMemo } from "react";
import type { ClaudeSession } from "@tesseract/protocol";
import { useInboxCounts, useIsOnline } from "../../app/connection";
import { useApiQuery } from "../../app/data";
import { AGENTS_QUERY_KEYS, DETAILS_INTERVAL_MS, SESSIONS_LIMIT } from "../../features/agents/constants";
import { useWorkspaceProjects, useWorkspaceRuns } from "../../features/projects/hooks/use-workspace";
import { nowSeconds } from "../../features/agents/format";
import { SHELL_LABELS } from "../labels";
import { agentsBadge, sidebarProjectItems, sidebarProjectsState } from "../sidebar-model";

const NO_SESSIONS: ClaudeSession[] = [];

export function useSidebarProjects() {
  const online = useIsOnline();
  const { projects } = useWorkspaceProjects();
  const runs = useWorkspaceRuns();
  const inbox = useInboxCounts();
  /** Same query as the Agents page: Claude Code chats tell which projects are in use. */
  const sessions = useApiQuery(AGENTS_QUERY_KEYS.sessions, (client, signal) => client.sessions({ limit: SESSIONS_LIMIT }, { signal }), {
    refetchInterval: DETAILS_INTERVAL_MS,
  }).data ?? NO_SESSIONS;
  const items = useMemo(
    () => sidebarProjectItems(projects ?? [], runs, nowSeconds(), SHELL_LABELS.noProject, sessions),
    [projects, runs, sessions],
  );
  return {
    online,
    items,
    projects: projects ?? [],
    state: sidebarProjectsState(online, projects, items.length),
    agentsCount: agentsBadge(runs, inbox.attentionCount),
  };
}
