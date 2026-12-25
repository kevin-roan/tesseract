import { useCallback, useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { isFinalAgentRunState, nextTurn, type AgentRun, type AgentRunBrainContext } from "@tesseract/protocol";

import { ArrowsClockwiseIcon, GitDiffIcon, StopIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { brainChatOf, type BrainChat } from "@/features/brain/utils/contexts";
import { useChatHandoff } from "@/features/chat/hooks/use-chat-handoff";
import { useChatComposer, type ComposerFork } from "@/features/chat/hooks/use-chat-composer";
import { combineQueued, useQueuedMessages, useQueueStore, type QueuedMessage } from "@/features/chat/store/queue-store";
import type { DraftAttachment } from "@/features/attachments/types";
import { earlierTurns, externalOrigin, lastText, latestTurnOf, ownTurns } from "@/features/chat/utils/messages";
import { CONVERSATION_COPY, FORK_COPY, QUESTION_COPY } from "@/features/chat/utils/content";
import { useSessions } from "@/features/chats/hooks/use-sessions";
import { forkOriginLookup } from "@/features/chats/utils/forks";
import { CHAT_LIST_LIMIT } from "@/features/chats/utils/constants";
import { sessionTitle } from "@/features/chats/utils/sessions";
import { mergeDraftText } from "@/features/island/utils/shared";
import { useOwnsQueue } from "@/features/floating-chat/hooks/use-floating-host";
import { continuedModel, modelLabel, toTranscript } from "@/features/chat/utils/transcript";
import { useStopSpeechOnLeave } from "@/features/speech/hooks/use-stop-speech-on-leave";
import { confirm } from "@/lib/confirm";

import { describeError } from "../utils/errors";
import { elapsedSeconds, formatDuration, formatUsageBreakdown, formatUsageTokens } from "../utils/format";
import { agentRunTone, stateLabel } from "../utils/states";
import { useAgentRunStream } from "./use-agent-run-stream";
import { useProjectLabel } from "./use-project-names";
import { useRetryAgentRun } from "./use-retry-agent-run";
import { useCancelAgentRun } from "./use-sandbox-mutations";
import { DIFF_COPY } from "@/features/diff/utils/content";
import { useAgentShells } from "./use-agent-shells";
import { useRunChanges } from "./use-run-changes";
import { useAgentRuns, useSandboxStatus } from "./use-sandbox-queries";
import { useSandboxScopeId } from "./sandbox-scope";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import { spokenIds, type FeedOrigin } from "../utils/run-feed";
import { useSyncMenu } from "./use-sync-menu";
import { useRunFork } from "./use-run-fork";
import { useRunQuestion } from "./use-run-question";
import { useRunTools } from "./use-run-tools";

/** One line under a finished run, e.g. "Succeeded in 2s · 142k tokens · 2 in · 22 out". */
export function runBrief(run: AgentRun): string {
  const seconds = elapsedSeconds(run.startedAt, run.endedAt);
  const outcome = seconds === null ? stateLabel(run.state) : `${stateLabel(run.state)} in ${formatDuration(seconds)}`;
  return [outcome, formatUsageTokens(run.usage), formatUsageBreakdown(run.usage)].filter(Boolean).join(" · ");
}

export type AgentRunScreenState = ReturnType<typeof useAgentRunScreen>;
export type AgentRunTab = "agent" | "changes";

/**
 * Shows another run of the same chat in this screen. `setParams` on a dynamic route can push a duplicate
 * history entry (back then lands on the same chat), so the current entry is replaced instead.
 */
const showRunInPlace = (id: string, on?: string) =>
  router.replace({ pathname: "/sandbox/agent/[id]", params: on ? { id, on } : { id } });

/**
 * One chat in one screen: a follow-up (or a newer turn found later) swaps the run this screen follows via
 * `onSwitch`, and earlier turns stay above it in the feed, instead of opening a screen per message.
 */
export function useAgentRunScreen(runId: string, switchRun?: (id: string) => void) {
  const nav = useSandboxNavigation();
  const scopeId = useSandboxScopeId();
  const onSwitch = useCallback(
    (id: string) => (switchRun ? switchRun(id) : showRunInPlace(id, scopeId ?? undefined)),
    [switchRun, scopeId],
  );
  const stream = useAgentRunStream(runId);
  const cancelRun = useCancelAgentRun();
  const run = stream.run;
  const question = useRunQuestion(run);
  const projectName = useProjectLabel();
  const running = run ? !isFinalAgentRunState(run.state) : false;
  const { mutate } = cancelRun;
  const { reconnect } = stream;
  const runtime = useSandboxStatus().data?.runtime;
  const projectId = run?.projectId ?? null;
  const sync = useSyncMenu(runtime === "sandbox" ? projectId : null, running);
  const changes = useRunChanges(runId, projectId !== null, running);
  const shells = useAgentShells(runId, running);
  const [tab, setTab] = useState<AgentRunTab>("agent");
  /** `/clear`: the run stays in the history; the screen shows it empty and the next message starts a fresh session. */
  const [clearedRunId, setClearedRunId] = useState<string | null>(null);
  const cleared = clearedRunId === runId;
  const runs = useAgentRuns();
  /** Earlier messages of the same chat, so the run reads as the whole conversation rather than its last turn. */
  const history = useMemo(() => (run ? earlierTurns(runs.data, run) : []), [runs.data, run]);
  const fork = useRunFork(run, history, runs.data);
  const { source: forkSource, newestId: newestForkId, start: startFork, cancel: cancelFork } = fork;
  const forkNewest = useCallback(() => {
    if (!newestForkId) return;
    setClearedRunId(null);
    setTab("agent");
    startFork(newestForkId);
  }, [newestForkId, startFork]);
  const composerFork = useMemo<ComposerFork | null>(
    () => (forkSource?.sessionId ? { from: { runId: forkSource.id }, sessionId: forkSource.sessionId } : null),
    [forkSource],
  );
  const syncAction = sync.action;
  const onStarted = useCallback(
    (next: AgentRun) => {
      cancelFork();
      onSwitch(next.id);
    },
    [cancelFork, onSwitch],
  );
  const queued = useQueuedMessages(runId);
  const enqueue = useQueueStore((store) => store.enqueue);
  const removeQueued = useQueueStore((store) => store.remove);
  const takeQueued = useQueueStore((store) => store.take);
  const shiftQueued = useQueueStore((store) => store.shift);
  const moveQueued = useQueueStore((store) => store.move);
  const queue = useCallback(
    (prompt: string, attachmentIds: string[], attachments: DraftAttachment[], brainContexts: AgentRunBrainContext[]) =>
      enqueue(runId, { prompt, attachmentIds, attachments, brainContexts }),
    [enqueue, runId],
  );
  const onClear = useCallback(() => {
    cancelFork();
    setClearedRunId(runId);
  }, [cancelFork, runId]);
  const chatModel = useMemo(() => (run ? continuedModel(run, stream.events) : null), [run, stream.events]);
  /** The turn the next message goes on from. */
  const base = forkSource ?? run;
  const { turns: forkTurns } = fork;
  /** A fork has the contexts of the turns it goes on from, but is no chat yet that could be saved. */
  const brainChat = useMemo<BrainChat | null>(() => {
    if (!run || cleared) return null;
    const chat = brainChatOf(forkTurns ?? [...history, run]);
    return chat && forkTurns ? { ...chat, source: null } : chat;
  }, [run, cleared, forkTurns, history]);
  const composer = useChatComposer({
    defaultProjectId: base?.projectId ?? null,
    resumeSessionId: cleared ? null : (run?.sessionId ?? null),
    fork: composerFork,
    resumeAccountId: base?.claudeAccountId ?? null,
    defaultMode: base?.mode ?? null,
    defaultAgent: base?.agent ?? null,
    defaultProviderId: base?.providerId ?? null,
    defaultModel: base === run ? chatModel : (base?.model ?? null),
    defaultEffort: base?.effort ?? null,
    fixedAgent: Boolean(run) && !cleared,
    brainChat,
    chatRun: cleared || forkSource ? null : (run ?? null),
    locked: !forkSource && (running || (!run?.sessionId && !cleared)),
    onQueue: running && !forkSource ? queue : undefined,
    onStarted,
    onClear,
  });
  const handoff = useChatHandoff({ run, enabled: !cleared && !forkSource, composer, onStarted });
  const { open: openHandoff } = handoff;
  const startHandoff = useCallback(() => {
    setTab("agent");
    openHandoff();
  }, [openHandoff]);
  const tools = useRunTools({
    projectId,
    sessionId: run?.sessionId ?? null,
    running,
    onFork: newestForkId && !forkSource ? forkNewest : undefined,
    onHandoff: handoff.available ? startHandoff : undefined,
  });
  const speechIds = useMemo(() => (cleared ? [] : spokenIds(history, run)), [cleared, history, run]);
  useStopSpeechOnLeave(speechIds, Boolean((run && runs.data) || stream.loadError || runs.error));
  /** A chat first begun outside the app (terminal, desktop), or forked from one not listed, says so: its earlier messages are not runs here. */
  const firstTurn = history[0] ?? run;
  const originSessionId = useMemo(() => (firstTurn ? externalOrigin(runs.data, firstTurn) : null), [runs.data, firstTurn]);
  const forkedOrigin = Boolean(firstTurn?.forkedFromSessionId);
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT });
  const forkedFrom = useMemo(
    () => (run ? forkOriginLookup(sessions.data, [...(runs.data ?? []), run])({ agentRunId: run.id, sessionId: run.sessionId }) : null),
    [sessions.data, runs.data, run],
  );
  const origin = useMemo<FeedOrigin | null>(() => {
    if (!originSessionId) return null;
    const session = sessions.data?.find((entry) => entry.sessionId === originSessionId);
    return { title: session?.title ? sessionTitle(session) : null, ...(forkedOrigin ? { forked: true } : {}) };
  }, [originSessionId, forkedOrigin, sessions.data]);
  const latestId = useMemo(() => (run ? latestTurnOf(runs.data, run).id : null), [runs.data, run]);
  useEffect(() => {
    if (!forkSource && latestId && latestId !== runId) onSwitch(latestId);
  }, [forkSource, latestId, runId, onSwitch]);

  /**
   * Once the run ends, the oldest queued message goes out as the next turn and the rest wait on that turn,
   * so each is its own message. A stopped run hands everything back as a draft. They wait while a fork is drafted,
   * which the composer would otherwise send them to.
   */
  const { sendQueued, setText } = composer;
  const { restore: restoreContexts } = composer.brain;
  const finalState = run && !running ? run.state : null;
  const sessionId = run?.sessionId ?? null;
  const ownsQueue = useOwnsQueue(runId);
  const limited = Boolean(run?.limitResetsAt);
  const goesOn = Boolean(run?.autoResumeAt) || (run !== undefined && limited && nextTurn(run, runs.data ?? []) !== null);
  /** Messages queued on a turn that hit a usage limit go out after the turn that continues it. */
  useEffect(() => {
    if (!ownsQueue) return;
    for (const turn of ownTurns(history, run)) if (turn.limitResetsAt) moveQueued(turn.id, runId);
  }, [ownsQueue, history, run, runId, moveQueued]);
  useEffect(() => {
    if (!finalState || !ownsQueue || forkSource || (limited && goesOn)) return;
    const restore = (messages: readonly QueuedMessage[]) => {
      if (messages.length === 0) return;
      const { prompt, brainContexts } = combineQueued(messages);
      setText((current) => mergeDraftText(current, prompt));
      if (brainContexts.length > 0) restoreContexts(brainContexts);
    };
    if (finalState === "cancelled" || !sessionId || limited) {
      restore(takeQueued(runId));
      return;
    }
    const next = shiftQueued(runId);
    if (!next) return;
    sendQueued(next.prompt, next.attachmentIds, next.brainContexts?.map(({ id }) => id))
      .then((started) => {
        if (started) moveQueued(runId, started.id);
        else restore([next, ...takeQueued(runId)]);
      })
      .catch(() => restore([next, ...takeQueued(runId)]));
  }, [finalState, ownsQueue, forkSource, limited, goesOn, sessionId, runId, takeQueued, shiftQueued, moveQueued, sendQueued, setText, restoreContexts]);
  const retryRun = useRetryAgentRun(run, onStarted);
  const transcript = useMemo(
    () => (run ? toTranscript(stream.events, { startedAt: run.startedAt, endedAt: run.endedAt, running, shells: shells.runningCount }) : []),
    [stream.events, run, running, shells.runningCount],
  );
  const model = useMemo(() => modelLabel(stream.events), [stream.events]);
  const replyText = useMemo(() => lastText(stream.events)?.trim() ?? null, [stream.events]);
  /** The result usually is Claude's last reply, already in the list; only show it when it adds something. */
  const result = stream.eventsLoaded && run?.result && run.result.trim() !== replyText ? run.result : null;

  const cancel = useCallback(async () => {
    const confirmed = await confirm({
      title: "Stop the run?",
      message: "The run is cancelled. Work already written to the project stays.",
      confirmLabel: "Stop run",
      cancelLabel: "Keep running",
      destructive: true,
    });
    if (confirmed) mutate(runId);
  }, [mutate, runId]);

  const headerActions = useMemo<HeaderAction[]>(() => {
    const primary: HeaderAction = running
      ? { id: "cancel", icon: StopIcon, label: CONVERSATION_COPY.stop, onPress: () => void cancel(), disabled: cancelRun.isPending }
      : { id: "reconnect", icon: ArrowsClockwiseIcon, label: CONVERSATION_COPY.reload, onPress: reconnect };
    const diff: HeaderAction[] = run?.projectId ? [{ id: "diff", icon: GitDiffIcon, label: DIFF_COPY.button, onPress: () => nav.diff(run.projectId!) }] : [];
    if (!syncAction) return [primary, ...diff, tools.action];
    const { id, icon, label, onPress, disabled } = syncAction;
    const pending = "active" in syncAction ? Boolean(syncAction.active) : "tone" in syncAction && syncAction.tone === "info";
    return [primary, ...diff, tools.action, { id, icon, label, onPress, disabled, active: pending }];
  }, [running, cancel, cancelRun.isPending, reconnect, syncAction, run?.projectId, nav, tools.action]);

  return {
    nav,
    run,
    runs: runs.data,
    title: projectName(run?.projectId ?? null) ?? "Agent run",
    events: stream.events,
    transcript,
    model,
    tab: run?.projectId ? tab : "agent",
    setTab,
    changes,
    running,
    shells,
    cancel: running ? () => void cancel() : undefined,
    question,
    badge: forkSource
      ? { label: FORK_COPY.draft, tone: "neutral" as const }
      : question
      ? { label: QUESTION_COPY.waiting, tone: "warning" as const }
      : run
        ? { label: stateLabel(run.state), tone: agentRunTone(run.state) }
        : undefined,
    /** The chat the open one was forked from; the badge says so while a fork is drafted. */
    forkedFrom: forkSource || cleared ? null : forkedFrom,
    result,
    brief: run && !running ? runBrief(run) : null,
    reply: run && !running ? run.result?.trim() || replyText : null,
    cleared,
    fork,
    handoff,
    canContinue: Boolean(run && !running && run.sessionId),
    /** Shown while Claude works too, so the next message can be drafted; sending waits for the run to end. */
    showComposer: Boolean(run && (running || run.sessionId || cleared)),
    composer,
    queued: { messages: queued, onRemove: (id: string) => removeQueued(runId, id) },
    history,
    origin,
    headerActions,
    isLoading: stream.isLoading,
    loadError: stream.loadError ? describeError(stream.loadError) : null,
    cancelError: cancelRun.error ? describeError(cancelRun.error) : null,
    toolsMenu: tools.menu,
    syncMenu: sync.menu,
    syncNotice: sync.notice,
    dismissSyncNotice: sync.dismiss,
    retry: reconnect,
    canRetryRun: retryRun.canRetry,
    retryRun: retryRun.retry,
    retryingRun: retryRun.retrying,
    retryRunError: retryRun.error,
  };
}
