import { useCallback, useEffect, useMemo, useState } from "react";
import { isFinalAgentRunState, type AgentRun } from "@tesseract/protocol";

import { ArrowsClockwiseIcon, StopIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { useChatComposer } from "@/features/chat/hooks/use-chat-composer";
import { combineQueued, useQueuedMessages, useQueueStore } from "@/features/chat/store/queue-store";
import { earlierTurns, externalOrigin, lastText, latestTurnOf } from "@/features/chat/utils/messages";
import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import { useSessions } from "@/features/chats/hooks/use-sessions";
import { CHAT_LIST_LIMIT } from "@/features/chats/utils/constants";
import { sessionTitle } from "@/features/chats/utils/sessions";
import { mergeDraftText } from "@/features/island/utils/shared";
import { modelLabel, toTranscript } from "@/features/chat/utils/transcript";
import { confirm } from "@/lib/confirm";

import { describeError } from "../utils/errors";
import { elapsedSeconds, formatDuration, formatUsageBreakdown, formatUsageTokens } from "../utils/format";
import { agentRunTone, stateLabel } from "../utils/states";
import { useAgentRunStream } from "./use-agent-run-stream";
import { useProjectLabel } from "./use-project-names";
import { useRetryAgentRun } from "./use-retry-agent-run";
import { useCancelAgentRun } from "./use-sandbox-mutations";
import { useRunChanges } from "./use-run-changes";
import { useAgentRuns, useSandboxStatus } from "./use-sandbox-queries";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import type { FeedOrigin } from "../utils/run-feed";
import { useSyncMenu } from "./use-sync-menu";

/** One line under a finished run, e.g. "Succeeded in 2s · 142k tokens · 2 in · 22 out". */
export function runBrief(run: AgentRun): string {
  const seconds = elapsedSeconds(run.startedAt, run.endedAt);
  const outcome = seconds === null ? stateLabel(run.state) : `${stateLabel(run.state)} in ${formatDuration(seconds)}`;
  return [outcome, formatUsageTokens(run.usage), formatUsageBreakdown(run.usage)].filter(Boolean).join(" · ");
}

export type AgentRunTab = "agent" | "changes";

export function useAgentRunScreen(runId: string) {
  const nav = useSandboxNavigation();
  const stream = useAgentRunStream(runId);
  const cancelRun = useCancelAgentRun();
  const run = stream.run;
  const projectName = useProjectLabel();
  const running = run ? !isFinalAgentRunState(run.state) : false;
  const { mutate } = cancelRun;
  const { reconnect } = stream;
  const runtime = useSandboxStatus().data?.runtime;
  const projectId = run?.projectId ?? null;
  const sync = useSyncMenu(runtime === "sandbox" ? projectId : null, running);
  const git = useRunChanges(projectId, runtime === "host", running);
  const syncAction = sync.action;
  const onStarted = useCallback((next: AgentRun) => nav.replaceWithAgentRun(next.id), [nav]);
  const queued = useQueuedMessages(runId);
  const enqueue = useQueueStore((store) => store.enqueue);
  const removeQueued = useQueueStore((store) => store.remove);
  const takeQueued = useQueueStore((store) => store.take);
  const queue = useCallback(
    (prompt: string, attachmentIds: string[]) => enqueue(runId, { prompt, attachmentIds }),
    [enqueue, runId],
  );
  const composer = useChatComposer({
    defaultProjectId: run?.projectId ?? null,
    resumeSessionId: run?.sessionId ?? null,
    defaultMode: run?.mode ?? null,
    defaultModel: run?.model ?? null,
    locked: running || !run?.sessionId,
    onQueue: running ? queue : undefined,
    onStarted,
  });
  const runs = useAgentRuns();
  /** Earlier messages of the same chat, so the run reads as the whole conversation rather than its last turn. */
  const history = useMemo(() => (run ? earlierTurns(runs.data, run) : []), [runs.data, run]);
  /** A chat first begun outside the app (terminal, desktop) says so, as its earlier messages are not runs. */
  const originSessionId = useMemo(() => (run ? externalOrigin(runs.data, history[0] ?? run) : null), [runs.data, history, run]);
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT });
  const origin = useMemo<FeedOrigin | null>(() => {
    if (!originSessionId) return null;
    const session = sessions.data?.find((entry) => entry.sessionId === originSessionId);
    return { title: session?.title ? sessionTitle(session) : null };
  }, [originSessionId, sessions.data]);
  const latestId = useMemo(() => (run ? latestTurnOf(runs.data, run).id : null), [runs.data, run]);
  const { replaceWithAgentRun } = nav;
  useEffect(() => {
    if (latestId && latestId !== runId) replaceWithAgentRun(latestId);
  }, [latestId, runId, replaceWithAgentRun]);

  /** Once the run ends, whatever was queued goes out as the next message; a stopped run hands it back as a draft. */
  const { sendQueued, setText } = composer;
  const finalState = run && !running ? run.state : null;
  const sessionId = run?.sessionId ?? null;
  useEffect(() => {
    if (!finalState) return;
    const taken = takeQueued(runId);
    if (taken.length === 0) return;
    const { prompt, attachmentIds } = combineQueued(taken);
    const restore = () => setText((current) => mergeDraftText(current, prompt));
    if (finalState === "cancelled" || !sessionId) restore();
    else sendQueued(prompt, attachmentIds).catch(restore);
  }, [finalState, sessionId, runId, takeQueued, sendQueued, setText]);
  const retryRun = useRetryAgentRun(run, onStarted);
  const [tab, setTab] = useState<AgentRunTab>("agent");
  const transcript = useMemo(
    () => (run ? toTranscript(stream.events, { startedAt: run.startedAt, endedAt: run.endedAt, running }) : []),
    [stream.events, run, running],
  );
  const model = useMemo(() => modelLabel(stream.events), [stream.events]);
  const replyText = useMemo(() => lastText(stream.events)?.trim() ?? null, [stream.events]);
  /** The result usually is Claude's last reply, already in the list; only show it when it adds something. */
  const result = run?.result && run.result.trim() !== replyText ? run.result : null;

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
    if (!syncAction) return [primary];
    const { id, icon, label, onPress, disabled } = syncAction;
    const pending = "active" in syncAction ? Boolean(syncAction.active) : "tone" in syncAction && syncAction.tone === "info";
    return [primary, { id, icon, label, onPress, disabled, active: pending }];
  }, [running, cancel, cancelRun.isPending, reconnect, syncAction]);

  return {
    nav,
    run,
    title: projectName(run?.projectId ?? null) ?? "Agent run",
    events: stream.events,
    transcript,
    model,
    tab: run?.projectId ? tab : "agent",
    setTab,
    changes: runtime === "host" ? git.changes : sync.changes,
    changesError: runtime === "host" ? git.error : null,
    retryChanges: () => void git.refetch(),
    running,
    cancel: running ? () => void cancel() : undefined,
    badge: run ? { label: stateLabel(run.state), tone: agentRunTone(run.state) } : undefined,
    result,
    brief: run && !running ? runBrief(run) : null,
    canContinue: Boolean(run && !running && run.sessionId),
    /** Shown while Claude works too, so the next message can be drafted; sending waits for the run to end. */
    showComposer: Boolean(run && (running || run.sessionId)),
    composer,
    queued: { messages: queued, onRemove: (id: string) => removeQueued(runId, id) },
    history,
    origin,
    headerActions,
    isLoading: stream.isLoading,
    loadError: stream.loadError ? describeError(stream.loadError) : null,
    streamError: stream.error,
    cancelError: cancelRun.error ? describeError(cancelRun.error) : null,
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
