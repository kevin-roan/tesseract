import { DEFAULT_AGENT_KIND, nextTurn, type AgentRun, type AgentRunMode, type InboxItem, type Provider } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient, useApiQuery } from "../../../app/data";
import { useNavigateTo } from "../../../app/navigation";
import { useSettings } from "../../../app/settings";
import { copyText } from "../../../components/CopyButton";
import { showToast } from "../../../components/Toast";
import { AGENTS_QUERY_KEYS, DEFAULT_EFFORT_KEY } from "../../../features/agents/constants";
import { useAgentAttachments } from "../../../features/agents/hooks/use-attachments";
import { isClearCommand, newWindowPrompt } from "../../../features/agents/slash-commands";
import { useStartInChatWindow } from "../../../features/agents/hooks/use-chat-window";
import { useAgentProviders } from "../../../features/agents/hooks/use-agent-providers";
import { useNeedsMe } from "../../../features/agents/hooks/use-needs-me";
import { useNow } from "../../../features/agents/hooks/use-now";
import { useRetryRun } from "../../../features/agents/hooks/use-retry-run";
import { agentModelKey, DEFAULT_MODE, previousRun } from "../../../features/agents/model";
import { usePreviousChats } from "../../../features/agents/previous-chat-store";
import { followUpBlock, keptEffort, runProvider, startChoice } from "../../../features/agents/providers";
import { combineQueued, mergeDraft, queuedAttachments, useQueuedMessages, useQueueStore, type QueuedMessage } from "../../../features/agents/queue-store";
import { ATTENTION_LABELS, CONVERSATION_LABELS, formatLabel, HANDOFF_LABELS, MANAGE_LABELS, NEW_LABELS } from "../../../features/agents/labels";
import { useMarkSeen } from "../../../features/agents/seen-store";
import { useBrainDraft } from "../../../features/brain/hooks/use-brain-draft";
import { brainChatOf, toPick } from "../../../features/brain/model";
import { useTerminalsCache } from "../../../features/terminals/hooks/use-terminals-list";
import { estimateGrid } from "../../../features/terminals/model";
import { chatTitle, copySource, earlierRuns, forkableTurn, forkLookup, forkOrigin, runTitle, isRunning, projectName, type NameLookup } from "../timeline/run-info";
import { HEADER_TICK_MS, IDLE_TICK_MS } from "./constants";
import {
  buildNotices,
  canManage,
  followUpState,
  headerActions,
  isFileItem,
  lockedReason,
  menuSections,
  noticeItemsForRun,
  type ManageAction,
  type SyncReport,
} from "./model";
import type { ConversationViewProps } from "./types";
import { useAccountCarry } from "./use-account-carry";
import { useHandoff } from "./use-handoff";
import { useAttentionToasts } from "./use-attention-toasts";
import { useLimitWait } from "./use-limit-wait";
import { useMissingHistory } from "./use-missing-history";
import { useRunFeed } from "./use-run-feed";
import { useRunQuestion } from "./use-run-question";

const NO_ITEMS: readonly never[] = [];

export type ConversationBodyState = "loading" | "error" | "timeline";

export function useConversation(props: ConversationViewProps) {
  const {
    runId,
    run: knownRun = null,
    runs: allRuns = NO_ITEMS,
    names: givenNames,
    sessions = NO_ITEMS,
    inboxItems = NO_ITEMS,
    active = true,
    onSelectRun,
    onRunChanged,
    onFollowUpStarted,
    onManage,
    onMarkRead,
    onOpenItem,
    onOpenTerminal,
    discard = null,
    syncReport: controlledReport,
    onSyncReport,
  } = props;
  const client = useApiClient();
  const { claudeChatTitles } = useSettings();
  const startInWindow = useStartInChatWindow();
  const navigate = useNavigateTo();
  /** The turn a new chat is about to be forked from: it is shown instead of `runId` until the first message or a cancel. */
  const [forkDraft, setForkDraft] = useState<{ viewId: string; run: AgentRun } | null>(null);
  const forkRun = forkDraft?.viewId === runId ? forkDraft.run : null;
  const feed = useRunFeed(forkRun?.id ?? runId, forkRun ?? knownRun, active, onRunChanged);
  const run = feed.run;
  const mergedRuns = useMissingHistory(run, allRuns);
  const previousChatId = usePreviousChats((state) => (run ? (state.byRun[run.id] ?? null) : null));
  const linkPreviousChat = usePreviousChats((state) => state.link);
  const running = isRunning(run);
  const question = useRunQuestion(run, feed.updateRun);
  const seenIds = useMemo(
    () => (run ? [...earlierRuns(run, mergedRuns).map((turn) => turn.id), ...(running ? [] : [run.id])] : NO_ITEMS),
    [run, mergedRuns, running],
  );
  useMarkSeen(seenIds, active);
  const now = useNow(running || run?.autoResumeAt ? HEADER_TICK_MS : IDLE_TICK_MS, active);

  const projects = useApiQuery(AGENTS_QUERY_KEYS.projects, (api, signal) => api.listProjects({ signal }), {
    enabled: givenNames === undefined,
  });
  const names = useMemo<NameLookup>(
    () => givenNames ?? Object.fromEntries((projects.data ?? []).map((project) => [project.id, project.name])),
    [givenNames, projects.data],
  );

  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [localReport, setLocalReport] = useState<SyncReport | null>(null);
  const syncReport = controlledReport !== undefined ? controlledReport : localReport;
  const setSyncReport = useMemo(() => onSyncReport ?? setLocalReport, [onSyncReport]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [openingCli, setOpeningCli] = useState(false);
  /** `/clear`: the run stays in the history and the next message starts a fresh session. A turn cleared while it works stays on screen. */
  const [clearedChat, setClearedChat] = useState<{ runId: string; keepsTurn: boolean } | null>(null);
  const cleared = run !== null && clearedChat?.runId === run.id;
  const forking = forkRun !== null && !cleared;
  const blank = cleared && !clearedChat.keepsTurn;
  const { updateRun } = feed;
  const onMarked = useCallback(
    (marked: AgentRun) => {
      if (marked.id === run?.id) updateRun(marked);
      onRunChanged?.(marked);
    },
    [run?.id, updateRun, onRunChanged],
  );
  const limitNotice = useLimitWait(cleared || forking ? null : run, mergedRuns, now, onMarked);
  const { toggle: needsMe, draft: startsMarked } = useNeedsMe(run, cleared || forking, onMarked);
  const { connected: retryConnected, retry: retryAgentRun, isRetrying } = useRetryRun(mergedRuns);
  const agent = run?.agent ?? DEFAULT_AGENT_KIND;
  const { settings: providerSettings, known: providersKnown, manage: manageProviders } = useAgentProviders();
  const provider = useMemo(() => runProvider(providerSettings, { agent, providerId: run?.providerId ?? null }), [providerSettings, agent, run?.providerId]);
  const blocked = useMemo(() => (run && providersKnown ? followUpBlock(providerSettings, run) : null), [run, providersKnown, providerSettings]);
  const [chosenModel, setChosenModel] = useState<string | null>(null);
  const model = chosenModel ?? agentModelKey(agent, run?.model);
  const [chosenEffort, setChosenEffort] = useState<string | null>(null);
  const effort = chosenEffort ?? run?.effort ?? DEFAULT_EFFORT_KEY;
  const changeModel = useCallback(
    (_provider: Provider, next: string) => {
      setChosenModel(next);
      setChosenEffort(keptEffort(provider, next, effort));
    },
    [provider, effort],
  );
  const choice = useMemo(() => startChoice({ providerId: provider.id, agent, model, effort }), [provider.id, agent, model, effort]);
  const [chosenMode, setChosenMode] = useState<AgentRunMode | null>(null);
  const mode = chosenMode ?? run?.mode ?? DEFAULT_MODE;
  const terminals = useTerminalsCache();
  const followUp = followUpState(run);
  const carry = useAccountCarry(run, running);
  const { guard: guardAccount, holding: carryHolding } = carry;
  /** While the agent works, replies are queued instead of blocked; they go out once the run ends. */
  const queueing = run !== null && running;
  const attachments = useAgentAttachments(followUp === "ready" || queueing);
  const queued = useQueuedMessages(run?.id ?? null);
  const enqueue = useQueueStore((state) => state.enqueue);
  const removeQueued = useQueueStore((state) => state.remove);
  const takeQueued = useQueueStore((state) => state.take);
  const shiftQueued = useQueueStore((state) => state.shift);
  const moveQueued = useQueueStore((state) => state.move);
  const { clear: clearAttachments } = attachments;
  const brain = useBrainDraft(run?.projectId ?? null);
  const { add: addBrain, clear: clearBrain } = brain;

  /** The run a queued reply just started: moving to it keeps what the user is typing. */
  const continuedRunId = useRef<string | null>(null);
  useEffect(() => {
    setErrorNotice(null);
    setSending(false);
    setConfirmStop(false);
    setForkDraft(null);
    if (continuedRunId.current === runId) {
      continuedRunId.current = null;
      return;
    }
    continuedRunId.current = null;
    setDraft("");
    setChosenModel(null);
    setChosenEffort(null);
    setChosenMode(null);
    clearAttachments();
    clearBrain();
  }, [runId, clearAttachments, clearBrain]);

  const projectId = run?.projectId ?? null;
  useEffect(() => {
    setLocalReport(null);
  }, [projectId]);

  const markRead = useCallback(
    (item: InboxItem) => {
      if (onMarkRead) {
        onMarkRead(item);
        return;
      }
      client?.markInboxRead({ ids: [item.id] }).then(
        () => showToast(ATTENTION_LABELS.marked),
        (error: unknown) => showToast(formatLabel(ATTENTION_LABELS.failed, { error: describeError(error) }), { tone: "danger" }),
      );
    },
    [client, onMarkRead],
  );

  const openItem = useCallback(
    (item: InboxItem) => {
      if (onOpenItem) {
        onOpenItem(item);
        return;
      }
      if (isFileItem(item)) {
        void client?.markInboxRead({ ids: [item.id] }).catch(() => undefined);
        navigate("files", { artifactId: item.artifactId, projectId: item.projectId });
      }
    },
    [client, navigate, onOpenItem],
  );

  const openTerminal = useCallback(
    (terminalId: string) => (onOpenTerminal ? onOpenTerminal(terminalId) : navigate("terminals", { terminalId })),
    [navigate, onOpenTerminal],
  );

  const switchToCli = useCallback(() => {
    if (!client || !run?.sessionId) return;
    setOpeningCli(true);
    client
      .createTerminal({
        kind: "claude",
        ...estimateGrid(0, 0),
        projectId: run.projectId ?? undefined,
        resumeSessionId: run.sessionId,
        forkSession: run.state === "running" || undefined,
      })
      .then(
        (terminal) => {
          setErrorNotice(null);
          terminals.upsertTerminal(terminal);
          openTerminal(terminal.id);
        },
        (error: unknown) => setErrorNotice(formatLabel(CONVERSATION_LABELS.switchToCliFailed, { error: describeError(error) })),
      )
      .finally(() => setOpeningCli(false));
  }, [client, openTerminal, run?.projectId, run?.sessionId, run?.state, terminals]);

  const manage = useCallback(
    (action: ManageAction) => {
      if (run && canManage(run)) onManage?.(action, run);
    },
    [onManage, run],
  );

  const copySession = useCallback(() => {
    if (!run?.sessionId) return;
    void copyText(run.sessionId).then(() => showToast(CONVERSATION_LABELS.copied));
  }, [run?.sessionId]);

  const items = useMemo(() => noticeItemsForRun(run, inboxItems), [run, inboxItems]);
  useAttentionToasts(items, active, { openItem, markRead });
  /** The stopped run whose prompt is being edited: sending starts it again as a fresh run. */
  const [rerunOfId, setRerunOfId] = useState<string | null>(null);
  const rerunning = run !== null && rerunOfId === run.id;
  const openFork = useCallback(
    (turn: AgentRun) => {
      setClearedChat(null);
      setRerunOfId(null);
      setConfirmStop(false);
      setErrorNotice(null);
      setForkDraft({ viewId: runId, run: turn });
    },
    [runId],
  );
  const forkable = useMemo(() => (run && !forking && !cleared ? forkableTurn(run, mergedRuns) : null), [run, mergedRuns, forking, cleared]);
  const fork = useMemo(() => (forkable ? () => openFork(forkable) : null), [forkable, openFork]);
  const origin = useMemo(() => {
    const from = run && !forking && !cleared ? forkLookup([...mergedRuns, run], claudeChatTitles)(run) : null;
    if (!run || !from) return null;
    const source = forkOrigin(run, mergedRuns);
    return { fork: from, open: source ? () => onSelectRun(source.id) : null };
  }, [run, mergedRuns, forking, cleared, claudeChatTitles, onSelectRun]);
  const retryable = run !== null && !forking && (run.state === "cancelled" || run.state === "failed");
  const startRerun = useCallback(() => {
    if (!run) return;
    setRerunOfId(run.id);
    setDraft(run.prompt);
    addBrain(run.brainContexts ?? []);
  }, [run, addBrain]);
  const openStarted = useCallback(
    (started: AgentRun) => {
      if (onFollowUpStarted) onFollowUpStarted(started);
      else {
        onRunChanged?.(started);
        onSelectRun(started.id);
      }
    },
    [onFollowUpStarted, onRunChanged, onSelectRun],
  );
  const canRetryRun = retryConnected && run !== null && !forking && !cleared && !rerunning && run.state === "failed" && !run.archivedAt && !blocked;
  const retrying = run !== null && isRetrying(run.id);
  const retryRun = useCallback(() => {
    if (run && canRetryRun) void retryAgentRun(run, openStarted);
  }, [run, canRetryRun, retryAgentRun, openStarted]);
  const handoff = useHandoff({
    run: forking || cleared ? null : run,
    settings: providerSettings,
    mode,
    autoTitle: claudeChatTitles,
    draft: { text: draft, prompt: attachments.prompt, attachmentIds: attachments.uploadIds, brainContextIds: brain.ids, blocked: attachments.blocked || brain.blocked },
    onStarted: (started) => {
      setDraft("");
      clearAttachments();
      clearBrain();
      openStarted(started);
    },
  });
  const handoffRef = useRef(handoff.open);
  handoffRef.current = handoff.open;
  const canHandoff = handoff.open !== null;
  const openHandoff = useMemo(() => (canHandoff ? () => handoffRef.current?.() : null), [canHandoff]);
  const offersHandoff = canHandoff && !rerunning && (run?.state === "failed" || blocked !== null);
  const notices = useMemo(() => {
    const base = buildNotices(
      { link: feed.link, error: errorNotice, syncReport, cleared, forking, blocked: blocked?.message },
      { dismissError: () => setErrorNotice(null), dismissSync: () => setSyncReport(null), restoreChat: () => setClearedChat(null), cancelFork: () => setForkDraft(null), ...(manageProviders ? { manageProviders } : {}) },
    );
    if (limitNotice) base.push(limitNotice);
    if (offersHandoff && openHandoff) base.push({ key: "handoff", message: HANDOFF_LABELS.notice, tone: "info", actionLabel: HANDOFF_LABELS.action, onAction: openHandoff });
    if (!retryable) return base;
    const message = rerunning
      ? CONVERSATION_LABELS.rerunning
      : run?.state === "failed"
        ? CONVERSATION_LABELS.failedNotice
        : CONVERSATION_LABELS.stoppedNotice;
    return [
      ...base,
      {
        key: "rerun",
        message,
        tone: "info" as const,
        ...(rerunning ? {} : { actionLabel: CONVERSATION_LABELS.editRerun, onAction: startRerun }),
      },
    ];
  }, [feed.link, errorNotice, syncReport, cleared, forking, retryable, rerunning, run?.state, startRerun, blocked, manageProviders, limitNotice, offersHandoff, openHandoff]);

  const sections = useMemo(
    () => (forking ? [] : menuSections(run, { copySession, fork, handoff: openHandoff, reload: feed.reload, discard, remove: () => manage("delete") })),
    [run, forking, fork, openHandoff, copySession, feed.reload, discard, manage],
  );

  const stop = useCallback(() => {
    if (!run || !client) return;
    const id = run.id;
    setStopping(true);
    client.cancelAgentRun(id).then(
      (updated: AgentRun) => {
        setStopping(false);
        feed.updateRun(updated);
        onRunChanged?.(updated);
      },
      (error: unknown) => {
        setStopping(false);
        setErrorNotice(formatLabel(CONVERSATION_LABELS.cancelFailed, { error: describeError(error) }));
      },
    );
  }, [client, feed, onRunChanged, run]);

  /** The rerun takes the place of the stopped run, which moves to the archive. */
  const archiveReplaced = useCallback(
    (replaced: AgentRun) => {
      client?.archiveAgentRuns({ ids: [replaced.id], archived: true }).then(
        () => onRunChanged?.({ ...replaced, archivedAt: new Date().toISOString() }),
        (error: unknown) => showToast(formatLabel(MANAGE_LABELS.failed, { error: describeError(error) }), { tone: "danger" }),
      );
    },
    [client, onRunChanged],
  );

  const startFollowUp = useCallback(
    (prompt: string, attachmentIds: string[], brainContextIds: string[], fromQueue: boolean) => {
      const replaces = rerunOfId !== null && rerunOfId === run?.id;
      const fresh = cleared || replaces || forking;
      if (!run || !client || (!fresh && !run.sessionId)) return Promise.reject(new Error("No session to continue"));
      const findCopied = async () => {
        if (cleared) return {};
        if (forking) return { fork: { runId: run.id } };
        if (!replaces) return {};
        const sourceId = run.forkedFromRunId;
        return copySource(run, sourceId ? (mergedRuns.find(({ id }) => id === sourceId) ?? (await client.getAgentRun(sourceId))) : null);
      };
      setSending(true);
      return findCopied()
        .then((copied) =>
          client.startAgentRun({
            prompt,
            projectId: run.projectId ?? undefined,
            ...(fresh || !run.sessionId ? {} : { resumeSessionId: run.sessionId }),
            ...copied,
            ...choice,
            ...(claudeChatTitles ? { autoTitle: true } : {}),
            mode,
            ...(startsMarked || (replaces && run.needsMe) ? { needsMe: true } : {}),
            attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
            brainContextIds: brainContextIds.length > 0 ? brainContextIds : undefined,
          }),
        )
        .then(
          (started) => {
            setSending(false);
            if (cleared) linkPreviousChat(started.id, run.id);
            else if (replaces) {
              const parent = previousRun(run, mergedRuns);
              if (parent) linkPreviousChat(started.id, parent.id);
            }
            if (fromQueue) {
              continuedRunId.current = started.id;
              moveQueued(run.id, started.id);
            } else {
              setDraft("");
              attachments.clear();
              clearBrain();
            }
            setErrorNotice(null);
            setForkDraft(null);
            openStarted(started);
            if (replaces) {
              setRerunOfId(null);
              archiveReplaced(run);
            }
          },
          (error: unknown) => {
            setSending(false);
            throw error;
          },
        );
    },
    [archiveReplaced, attachments, clearBrain, choice, claudeChatTitles, client, cleared, forking, linkPreviousChat, mergedRuns, rerunOfId, mode, moveQueued, onFollowUpStarted, onRunChanged, onSelectRun, run, startsMarked],
  );

  const clearScreen = useCallback(() => {
    if (run) setClearedChat({ runId: run.id, keepsTurn: running });
  }, [run, running]);

  const submit = useCallback(
    (text: string) => {
      if (!run || blocked) return;
      if (isClearCommand(text) && !attachments.hasItems) {
        setDraft("");
        clearScreen();
        return;
      }
      const windowPrompt = newWindowPrompt(text);
      if (windowPrompt !== null) {
        const input = { prompt: attachments.prompt(windowPrompt), projectId: run.projectId, attachmentIds: attachments.uploadIds, brainContextIds: brain.ids, ...choice };
        void startInWindow(input).then((started) => {
          if (!started) return;
          setDraft("");
          attachments.clear();
          clearBrain();
        });
        return;
      }
      if (sending) return;
      if (queueing) {
        enqueue(run.id, { prompt: attachments.prompt(text), attachmentIds: attachments.uploadIds, attachments: queuedAttachments(attachments.drafts), brainContexts: brain.picks.map(toPick) });
        setDraft("");
        attachments.clear();
        clearBrain();
        return;
      }
      if (followUpState(run) !== "ready" && !cleared && !rerunning) return;
      const prompt = attachments.prompt(text);
      const uploadIds = attachments.uploadIds;
      const contextIds = brain.ids;
      const send = () =>
        startFollowUp(prompt, uploadIds, contextIds, false).catch((error: unknown) => {
          const message = formatLabel(NEW_LABELS.failed, { error: describeError(error) });
          setErrorNotice(message);
          showToast(message, { tone: "danger" });
        });
      // A fresh session (after /clear or edit and rerun) starts on the selected account: nothing to carry over.
      if (cleared || rerunning) void send();
      else guardAccount(() => void send());
    },
    [attachments, brain, clearBrain, blocked, choice, clearScreen, cleared, rerunning, enqueue, guardAccount, queueing, run, sending, startFollowUp, startInWindow],
  );

  /**
   * Once the run ends, the oldest queued reply goes out as the next turn and the rest wait on that turn,
   * so each is its own message. A stopped run hands everything back as a draft.
   */
  const finalState = run && !running ? run.state : null;
  const queuedRunId = run?.id ?? null;
  const resumable = Boolean(run?.sessionId);
  const limited = Boolean(run?.limitResetsAt);
  const waiting = Boolean(run?.autoResumeAt);
  const continuation = useMemo(() => (run?.limitResetsAt ? nextTurn(run, mergedRuns) : null), [run, mergedRuns]);
  useEffect(() => {
    if (!finalState || !queuedRunId) return;
    const restore = (messages: readonly QueuedMessage[]) => {
      if (messages.length === 0) return;
      const { prompt, brainContexts } = combineQueued(messages);
      setDraft((current) => mergeDraft(current, prompt));
      addBrain(brainContexts);
    };
    if (limited && (waiting || continuation)) return;
    if (finalState === "cancelled" || !resumable || blocked || limited) {
      restore(takeQueued(queuedRunId));
      return;
    }
    // An account switch made while Claude worked is asked about first; the queue goes out after the answer.
    if (carryHolding) return;
    const next = shiftQueued(queuedRunId);
    if (!next) return;
    startFollowUp(next.prompt, next.attachmentIds, next.brainContexts.map(({ id }) => id), true).catch((error: unknown) => {
      restore([next, ...takeQueued(queuedRunId)]);
      const message = formatLabel(CONVERSATION_LABELS.queuedFailed, { error: describeError(error) });
      setErrorNotice(message);
      showToast(message, { tone: "danger" });
    });
    // startFollowUp changes with every run update; only the run ending (or the account question being answered) should send the queue.
  }, [finalState, queuedRunId, resumable, shiftQueued, takeQueued, carryHolding, limited, waiting]);

  /** The turn that went on by itself after a usage limit takes over the screen, unless the chat had moved on before it was opened. */
  const waitedRunId = useRef<string | null>(null);
  useEffect(() => {
    if (!run) return;
    if (!continuation) {
      waitedRunId.current = run.autoResumeAt ? run.id : waitedRunId.current;
      return;
    }
    if (waitedRunId.current !== run.id || sending || cleared || forking || rerunning) return;
    waitedRunId.current = null;
    continuedRunId.current = continuation.id;
    onSelectRun(continuation.id);
  }, [run, continuation, sending, cleared, forking, rerunning, onSelectRun]);
  /** Replies queued on a turn that hit a limit go out after the turn that continues it. */
  useEffect(() => {
    if (!run) return;
    for (const turn of earlierRuns(run, mergedRuns)) if (turn.limitResetsAt) moveQueued(turn.id, run.id);
  }, [run, mergedRuns, moveQueued]);

  /** Closing the account question without an answer hands queued replies back as a draft. */
  const dismissCarry = useCallback(() => {
    if (carry.busy) return;
    const messages = queuedRunId && !running ? takeQueued(queuedRunId) : [];
    if (messages.length > 0) {
      const { prompt, brainContexts } = combineQueued(messages);
      setDraft((current) => mergeDraft(current, prompt));
      addBrain(brainContexts);
    }
    carry.dismiss();
  }, [carry, queuedRunId, running, takeQueued, addBrain]);

  const brainChat = useMemo(() => (run && !cleared ? brainChatOf(run, earlierRuns(run, mergedRuns), !forking) : null), [run, mergedRuns, cleared, forking]);

  const body: ConversationBodyState = run ? "timeline" : feed.error ? "error" : "loading";

  return {
    run,
    runs: mergedRuns,
    previousChatId: forking || cleared ? null : previousChatId,
    claudeChatTitles,
    events: feed.events,
    error: feed.error,
    reload: feed.reload,
    body,
    now,
    names,
    running,
    question,
    header: {
      title: run ? (blank ? runTitle("") : chatTitle(run, claudeChatTitles)) : "",
      project: run ? projectName(run.projectId, names) : "",
      actions: forking
        ? { ...headerActions(run, sessions), retry: false, terminalId: null, archive: false, unarchive: false }
        : { ...headerActions(run, sessions), retry: canRetryRun },
      fork,
      handoff: openHandoff,
      origin,
      sections,
      stopping,
      retrying,
      onRetry: canRetryRun ? retryRun : undefined,
      openTerminal,
      cli: run?.sessionId && !forking && agent === "claude"
        ? { tooltip: running ? CONVERSATION_LABELS.switchToCliFork : CONVERSATION_LABELS.switchToCliResume, busy: openingCli, open: switchToCli }
        : null,
      manage,
      requestStop: () => setConfirmStop(true),
    },
    stopDialog: { open: confirmStop, close: () => setConfirmStop(false), confirm: stop },
    carry: { ...carry, dismiss: dismissCarry },
    handoff: handoff.dialog,
    cleared,
    blank,
    openFork,
    notices,
    syncReport: setSyncReport,
    composer: {
      value: draft,
      focusKey: forkRun?.id ?? null,
      onChange: setDraft,
      onSubmit: submit,
      busy: sending,
      locked: blocked?.short ?? (queueing || cleared || rerunning ? null : lockedReason(followUp, provider.name)),
      queueing,
      queued,
      onRemoveQueued: (id: string) => {
        if (run) removeQueued(run.id, id);
      },
      attachments,
      brain,
      needsMe,
      brainChat,
      provider,
      manageProviders,
      model,
      onModelChange: changeModel,
      effort,
      onEffortChange: setChosenEffort,
      mode,
      onModeChange: setChosenMode,
      onClear: clearScreen,
      canClear: run !== null && !blank && !(cleared && running) && !sending,
      onStop: running ? () => setConfirmStop(true) : undefined,
    },
  };
}

export type ConversationModel = ReturnType<typeof useConversation>;
