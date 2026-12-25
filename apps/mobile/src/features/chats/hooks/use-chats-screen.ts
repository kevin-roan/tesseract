import { useCallback, useMemo } from "react";
import { router } from "expo-router";
import { isRecentChat, type ClaudeSession } from "@tesseract/protocol";

import { useNow } from "@/hooks/use-now";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useAgentRuns, useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { describeError } from "@/features/sandbox/utils/errors";

import { AGE_REFRESH_MS, CHAT_LIST_LIMIT } from "../utils/constants";
import { projectLabel, projectNames } from "../utils/sessions";
import { useChatRange } from "./use-chat-range";
import { useChatNavigation } from "./use-chat-navigation";
import { useForkOrigin } from "./use-fork-origin";
import { useSessions } from "./use-sessions";

export function useChatsScreen(projectId: string | null = null) {
  const { sandbox, hydrated } = useSandboxClient();
  const nav = useSandboxNavigation();
  const chats = useChatNavigation();
  const { range, toggleRange, sessionsFilter } = useChatRange();
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT, ...(projectId ? { projectId } : {}), ...sessionsFilter });
  const runs = useAgentRuns();
  const marked = useMemo(() => new Set((runs.data ?? []).filter((run) => run.needsMe).map((run) => run.sessionId)), [runs.data]);
  const needsMe = useCallback((session: ClaudeSession) => marked.has(session.sessionId), [marked]);
  const now = useNow(true, AGE_REFRESH_MS);
  const items = useMemo(() => {
    const history = sessions.data ?? [];
    return range === "all" ? history : history.filter((session) => session.active || needsMe(session) || isRecentChat(session.startedAt, now));
  }, [sessions.data, range, now, needsMe]);
  const projects = useProjects();
  const forkOf = useForkOrigin(sessions.data);
  const { refreshing, refresh } = useSandboxRefresh();
  const names = useMemo(() => projectNames(projects.data), [projects.data]);

  return {
    hydrated,
    paired: sandbox !== null,
    back: () => (router.canGoBack() ? router.back() : router.replace("/")),
    project: projectLabel(projectId, names),
    items,
    onlyOlder: items.length === 0 && (sessions.data?.length ?? 0) > 0,
    range,
    toggleRange,
    loading: sessions.isLoading,
    error: sessions.error ? describeError(sessions.error) : null,
    retry: () => void sessions.refetch(),
    open: chats.open,
    newChat: () => nav.newAgentRun(projectId ?? undefined),
    projectName: (id: string | null) => (projectId ? null : projectLabel(id, names)),
    forkOf,
    needsMe,
    refreshing,
    refresh,
  };
}
