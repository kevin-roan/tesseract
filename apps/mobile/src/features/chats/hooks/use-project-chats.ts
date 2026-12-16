import { useMemo } from "react";
import { router } from "expo-router";

import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { useProjectFrameworks } from "@/features/sandbox/hooks/use-project-frameworks";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useAgentRuns } from "@/features/sandbox/hooks/use-sandbox-queries";
import { describeError } from "@/features/sandbox/utils/errors";
import { useNow } from "@/hooks/use-now";

import { AGE_REFRESH_MS, CHAT_LIST_LIMIT } from "../utils/constants";
import { buildConversations, type Conversation } from "../utils/conversations";
import { useChatNavigation } from "./use-chat-navigation";
import { useSessions } from "./use-sessions";

/**
 * A project's chats: its Claude sessions merged with its agent runs, so a run that has not reported a
 * session yet (a chat that just started) shows up too, and a forked session is shown once.
 */
export function useProjectChats(projectId: string) {
  const nav = useSandboxNavigation();
  const { openTarget } = useChatNavigation();
  const filter = useMemo(() => ({ projectId }), [projectId]);
  const sessions = useSessions({ projectId, limit: CHAT_LIST_LIMIT });
  const runs = useAgentRuns(filter);
  const inbox = useInbox();
  const frameworks = useProjectFrameworks();
  const now = useNow(true, AGE_REFRESH_MS);

  const items = useMemo(
    () =>
      buildConversations({ sessions: sessions.data, runs: runs.data, inbox: inbox.data?.items }).filter(
        (item) => item.projectId === null || item.projectId === projectId,
      ),
    [sessions.data, runs.data, inbox.data, projectId],
  );
  const running = useMemo(() => items.filter((item) => item.state === "running"), [items]);
  const recent = useMemo(() => items.filter((item) => item.state !== "running"), [items]);
  const error = sessions.error ?? runs.error;

  return {
    running,
    recent,
    now,
    framework: frameworks.get(projectId),
    loading: sessions.isLoading || runs.isLoading,
    error: error ? describeError(error) : null,
    retry: () => {
      void sessions.refetch();
      void runs.refetch();
    },
    open: (item: Conversation) => openTarget(item.target),
    newChat: () => nav.newAgentRun(projectId),
    viewAll: () => router.push({ pathname: "/chats", params: { projectId } }),
  };
}
