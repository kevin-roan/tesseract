import { useCallback, useMemo, useState } from "react";
import { router } from "expo-router";
import type { AgentRun } from "@tesseract/protocol";

import { useChatComposer } from "@/features/chat/hooks/use-chat-composer";
import { useRunTools } from "@/features/sandbox/hooks/use-run-tools";
import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { describeError } from "@/features/sandbox/utils/errors";

import { CHAT_LIST_LIMIT } from "../utils/constants";
import { projectLabel, projectNames, sessionTitle } from "../utils/sessions";
import { useSessions } from "./use-sessions";

/** How often the chat list is re-read so the working indicator follows the computer. */
const LIVE_POLL_MS = 3000;

export function useResumeChat(sessionId: string) {
  /** The run the chat continued in; the screen then shows it in place rather than opening another screen. */
  const [runId, setRunId] = useState<string | null>(null);
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT }, { refetchInterval: LIVE_POLL_MS });
  const projects = useProjects();
  const session = useMemo(
    () => sessions.data?.find((entry) => entry.sessionId === sessionId) ?? null,
    [sessions.data, sessionId],
  );
  const onStarted = useCallback((run: AgentRun) => setRunId(run.id), []);
  /** `/clear`: the chat stays in the history; the screen empties and the next message starts a fresh session. */
  const [cleared, setCleared] = useState(false);
  const onClear = useCallback(() => setCleared(true), []);
  const composer = useChatComposer({
    defaultProjectId: session?.projectId ?? null,
    resumeSessionId: cleared ? null : sessionId || null,
    resumeAccountId: session?.claudeAccountId ?? null,
    onStarted,
    onClear,
  });
  const tools = useRunTools({ projectId: session?.projectId ?? null, sessionId: sessionId || null, running: session?.active ?? false });
  const headerActions = useMemo(() => [tools.action], [tools.action]);
  const names = useMemo(() => projectNames(projects.data), [projects.data]);

  return {
    back: () => (router.canGoBack() ? router.back() : router.replace("/chats")),
    session,
    active: session?.active ?? false,
    title: session ? sessionTitle(session) : "Continue chat",
    project: session ? projectLabel(session.projectId, names) : null,
    loading: sessions.isLoading,
    error: sessions.error ? describeError(sessions.error) : null,
    composer,
    headerActions,
    toolsMenu: tools.menu,
    cleared,
    runId,
    showRun: setRunId,
  };
}
