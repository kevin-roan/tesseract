import { useMemo } from "react";
import type { ClaudeSession } from "@tesseract/protocol";
import { useInboxCounts, useIsOnline } from "../../app/connection";
import { useApiQuery } from "../../app/data";
import { useSettings } from "../../app/settings";
import { AGENTS_QUERY_KEYS, DETAILS_INTERVAL_MS, SESSIONS_LIMIT } from "../../features/agents/constants";
import { useWorkspaceProjects, useWorkspaceRuns } from "../../features/projects/hooks/use-workspace";
import { useRangedRuns } from "../../features/agents/hooks/use-chat-range";
import { useForkLookup } from "../../features/agents/hooks/use-fork-lookup";
import { useSeenRuns, useSeenRunsSync } from "../../features/agents/seen-store";
import { nowSeconds } from "../../features/agents/format";
import { SHELL_LABELS } from "../labels";
import { agentsBadge, sidebarProjectItems, sidebarProjectsState, sidebarRecentChats } from "../sidebar-model";

const NO_SESSIONS: ClaudeSession[] = [];

export function useSidebarProjects() {
  const online = useIsOnline();
  const { projects } = useWorkspaceProjects();
  const runs = useWorkspaceRuns();
  const listed = useRangedRuns(runs);
  const inbox = useInboxCounts();
  const { claudeChatTitles } = useSettings();
  /** Same query as the Agents page: Claude Code chats tell which projects are in use. */
  const sessions = useApiQuery(AGENTS_QUERY_KEYS.sessions, (client, signal) => client.sessions({ limit: SESSIONS_LIMIT }, { signal }), {
    refetchInterval: DETAILS_INTERVAL_MS,
  }).data ?? NO_SESSIONS;
  useSeenRunsSync();
  const since = useSeenRuns((state) => state.since);
  const seenIds = useSeenRuns((state) => state.ids);
  const forkOf = useForkLookup();
  const items = useMemo(
    () => sidebarProjectItems(projects ?? [], listed, nowSeconds(), SHELL_LABELS.noProject, sessions, claudeChatTitles, { since, ids: seenIds }, forkOf),
    [projects, listed, sessions, claudeChatTitles, since, seenIds, forkOf],
  );
  const recent = useMemo(
    () => sidebarRecentChats(listed, nowSeconds(), claudeChatTitles, { since, ids: seenIds }, undefined, forkOf, projects ?? []),
    [listed, claudeChatTitles, since, seenIds, forkOf, projects],
  );
  return {
    online,
    items,
    recent,
    projects: projects ?? [],
    state: sidebarProjectsState(online, projects, items.length),
    agentsCount: agentsBadge(runs, inbox.attentionCount),
  };
}
