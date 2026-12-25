import { useCallback, useMemo, useState } from "react";
import { router } from "expo-router";
import { forkSupport, type AgentRun } from "@tesseract/protocol";

import type { BrainChat } from "@/features/brain/utils/contexts";
import { useChatComposer, type ComposerFork } from "@/features/chat/hooks/use-chat-composer";
import { useRunTools } from "@/features/sandbox/hooks/use-run-tools";
import { useAgentRuns, useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { describeError } from "@/features/sandbox/utils/errors";

import { CHAT_LIST_LIMIT, SESSION_AGENT } from "../utils/constants";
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
  const [forking, setForking] = useState(false);
  const onClear = useCallback(() => {
    setForking(false);
    setCleared(true);
  }, []);
  const startFork = useCallback(() => {
    setCleared(false);
    setForking(true);
  }, []);
  const cancelFork = useCallback(() => setForking(false), []);
  const runs = useAgentRuns();
  /** Computers that cannot fork leave the field out of their runs. */
  const canFork = Boolean(sessionId && forkSupport(SESSION_AGENT) && runs.data?.some((run) => run.forkedFromSessionId !== undefined));
  const fork = useMemo<ComposerFork | null>(() => (forking ? { from: { sessionId }, sessionId } : null), [forking, sessionId]);
  const brainChat = useMemo<BrainChat | null>(
    () => (sessionId && !cleared && !forking ? { source: { sessionId }, runIds: [], sessionIds: [sessionId], used: [] } : null),
    [sessionId, cleared, forking],
  );
  const composer = useChatComposer({
    defaultProjectId: session?.projectId ?? null,
    resumeSessionId: cleared ? null : sessionId || null,
    fork,
    defaultAgent: SESSION_AGENT,
    resumeAccountId: session?.claudeAccountId ?? null,
    brainChat,
    onStarted,
    onClear,
  });
  const tools = useRunTools({ projectId: session?.projectId ?? null, sessionId: sessionId || null, running: session?.active ?? false, onFork: canFork && !forking ? startFork : undefined });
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
    forking,
    cancelFork,
    runId,
    showRun: setRunId,
  };
}
