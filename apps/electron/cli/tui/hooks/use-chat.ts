import type { TesseractClient } from "@tesseract/client";
import {
  effectiveSelection,
  emptyQuestionDrafts,
  findProvider,
  forkSupport,
  questionAnswers,
  toggleQuestionOption,
  toggleQuestionOther,
  type AgentKind,
  type AgentRun,
  type AgentRunDetail,
  type AgentRunEvent,
  type AgentRunMode,
  type ClaudeCommand,
  type Project,
  type ProviderSettings,
  type SessionMessage,
} from "@tesseract/protocol";
import { PALETTE_COMMANDS } from "../constants";
import { TUI_LABELS } from "../labels";
import type { AutocompleteItem, ChatState, ChatTurn, CliPrefs, KeyEvent, QuestionState } from "../types";

export interface ChatOverrides {
  agent?: AgentKind;
  providerId?: string | null;
  model?: string | null;
  effort?: string | null;
  mode?: AgentRunMode;
  incognito?: boolean;
}

export interface QuestionKeyResult {
  state: QuestionState;
  submit?: string[][] | null;
  handled: boolean;
}

export interface RunStreamCallbacks {
  onEvent(ev: AgentRunEvent): void;
  onRun(run: AgentRun): void;
  onError(err: Error): void;
  onState?(open: boolean): void;
}

export function createChatState(prefs: CliPrefs, overrides?: ChatOverrides): ChatState {
  return {
    connection: null,
    projects: [],
    project: null,
    git: null,
    sessions: [],
    runs: [],
    activeRun: null,
    sessionId: null,
    sessionTitle: null,
    turns: [],
    scrollOffset: 0,
    autoScroll: true,
    showThinking: prefs.showThinking,
    showTools: prefs.showTools,
    sidebarOpen: prefs.sidebarOpen,
    providerSettings: null,
    claudeAccounts: null,
    claudeAuth: null,
    claudeLimits: null,
    claudeCommands: [],
    sttStatus: null,
    ttsStatus: null,
    brainContexts: [],
    selectedBrainIds: [],
    agent: overrides?.agent ?? "claude",
    providerId: overrides?.providerId ?? null,
    model: overrides?.model ?? null,
    effort: overrides?.effort ?? null,
    mode: overrides?.mode ?? prefs.defaultMode,
    accountId: null,
    question: null,
    fileSuggestions: [],
    loading: false,
    statusMessage: null,
    error: null,
    totalTokens: 0,
    incognito: overrides?.incognito ?? false,
    wsConnected: false,
    startedAt: null,
  };
}

export function formatIncognito(value: string, incognito: boolean): string {
  if (!incognito || !value) return value;
  if (value.includes("/")) {
    return value
      .split("/")
      .map((segment) => (segment ? TUI_LABELS.redacted : ""))
      .join("/");
  }
  return TUI_LABELS.redacted;
}

export function buildSlashSuggestions(query: string, claudeCommands: readonly ClaudeCommand[]): AutocompleteItem[] {
  const q = query.trim().toLowerCase().replace(/^\//, "");
  const items: AutocompleteItem[] = [];
  const seen = new Set<string>();

  for (const cmd of PALETTE_COMMANDS) {
    if (!cmd.slash) continue;
    const key = cmd.slash.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `cmd:${cmd.id}`,
      label: cmd.slash,
      detail: cmd.shortcut ? `${cmd.label} (${cmd.shortcut})` : cmd.label,
      insert: cmd.slash,
      kind: "slash",
    });
  }

  for (const cmd of claudeCommands) {
    const slash = cmd.name.startsWith("/") ? cmd.name : `/${cmd.name}`;
    const key = slash.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `claude:${cmd.name}`,
      label: slash,
      detail: cmd.description || cmd.source,
      insert: slash,
      kind: "slash",
    });
  }

  if (!q) return items;
  const matched = items.filter((item) => {
    const name = item.label.slice(1).toLowerCase();
    const detail = item.detail.toLowerCase();
    return name.includes(q) || detail.includes(q);
  });
  matched.sort((a, b) => {
    const aPrefix = a.label.slice(1).toLowerCase().startsWith(q) ? 0 : 1;
    const bPrefix = b.label.slice(1).toLowerCase().startsWith(q) ? 0 : 1;
    if (aPrefix !== bPrefix) return aPrefix - bPrefix;
    return a.label.localeCompare(b.label);
  });
  return matched;
}

function durationBetween(startIso: string, endIso: string | null): number | null {
  if (!endIso) return null;
  const diff = Date.parse(endIso) - Date.parse(startIso);
  return Number.isFinite(diff) && diff >= 0 ? diff : null;
}

function textFromEvents(events: readonly AgentRunEvent[]): string {
  return events
    .filter((ev): ev is Extract<AgentRunEvent, { kind: "text" }> => ev.kind === "text")
    .map((ev) => ev.text)
    .join("");
}

export function buildSessionTurnsFromMessages(sessionId: string, messages: readonly SessionMessage[]): ChatTurn[] {
  return messages.map((msg, idx) => {
    const events: AgentRunEvent[] = msg.tools.map((entry, seq) => {
      const sep = entry.indexOf(": ");
      const tool = sep === -1 ? entry : entry.slice(0, sep);
      const summary = sep === -1 ? "" : entry.slice(sep + 2);
      return { kind: "tool_use", seq, ts: msg.at, tool, summary };
    });
    return {
      id: msg.id || `${sessionId}:${idx}`,
      role: msg.role,
      ts: msg.at,
      text: msg.text,
      events,
    };
  });
}

function attachmentNames(run: AgentRun): Pick<ChatTurn, "attachments"> {
  return run.attachments.length > 0 ? { attachments: run.attachments.map((upload) => upload.name) } : {};
}

export function buildSessionTurnsFromRuns(runs: readonly AgentRunDetail[]): ChatTurn[] {
  const ordered = [...runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const turns: ChatTurn[] = [];
  for (const run of ordered) {
    const events = [...run.events].sort((a, b) => a.seq - b.seq);
    turns.push({
      id: `${run.id}:user`,
      role: "user",
      runId: run.id,
      ts: run.startedAt,
      text: run.prompt,
      ...attachmentNames(run),
      events: [],
    });
    turns.push({
      id: `${run.id}:assistant`,
      role: "assistant",
      runId: run.id,
      ts: run.endedAt ?? run.startedAt,
      text: run.result ?? textFromEvents(events),
      agent: run.agent,
      model: run.model,
      providerId: run.providerId,
      events,
      state: run.state,
      error: run.error,
      durationMs: durationBetween(run.startedAt, run.endedAt),
      tokens: run.usage?.totalTokens ?? null,
      forkTurnId: run.id,
    });
  }
  return turns;
}

export function upsertRunIntoTurns(turns: readonly ChatTurn[], run: AgentRun): ChatTurn[] {
  const assistantId = `${run.id}:assistant`;
  const idx = turns.findIndex((turn) => turn.role === "assistant" && (turn.runId === run.id || turn.id === assistantId));
  const durationMs = durationBetween(run.startedAt, run.endedAt);
  const tokens = run.usage?.totalTokens ?? null;

  if (idx === -1) {
    return [
      ...turns,
      {
        id: `${run.id}:user`,
        role: "user",
        runId: run.id,
        ts: run.startedAt,
        text: run.prompt,
        ...attachmentNames(run),
        events: [],
      },
      {
        id: assistantId,
        role: "assistant",
        runId: run.id,
        ts: run.endedAt ?? run.startedAt,
        text: run.result ?? "",
        agent: run.agent,
        model: run.model,
        providerId: run.providerId,
        events: [],
        state: run.state,
        error: run.error,
        durationMs,
        tokens,
        forkTurnId: run.id,
      },
    ];
  }

  const next = [...turns];
  const current = next[idx];
  if (!current) return next;
  next[idx] = {
    ...current,
    ts: run.endedAt ?? current.ts,
    text: run.result ?? (current.text || textFromEvents(current.events)),
    agent: run.agent,
    model: run.model,
    providerId: run.providerId,
    state: run.state,
    error: run.error,
    durationMs: durationMs ?? current.durationMs ?? null,
    tokens: tokens ?? current.tokens ?? null,
    forkTurnId: run.id,
  };
  return next;
}

export function appendEventToTurns(turns: readonly ChatTurn[], runId: string, event: AgentRunEvent): ChatTurn[] {
  const idx = turns.findIndex((turn) => turn.role === "assistant" && turn.runId === runId);
  if (idx === -1) {
    return [
      ...turns,
      {
        id: `${runId}:assistant`,
        role: "assistant",
        runId,
        ts: event.ts,
        text: event.kind === "text" ? event.text : "",
        events: [event],
        state: "running",
        forkTurnId: runId,
      },
    ];
  }

  const current = turns[idx];
  if (!current) return [...turns];
  if (current.events.some((existing) => existing.seq === event.seq)) return [...turns];
  const events = [...current.events, event].sort((a, b) => a.seq - b.seq);
  const text = event.kind === "text" ? textFromEvents(events) : current.text;
  const next = [...turns];
  next[idx] = {
    ...current,
    events,
    text,
    ts: event.ts,
  };
  return next;
}

export function resolveDefaultSelection(settings: ProviderSettings | null): {
  providerId: string | null;
  agent: AgentKind;
  model: string | null;
  effort: string | null;
} {
  if (!settings) return { providerId: null, agent: "claude", model: null, effort: null };
  const selected = effectiveSelection(settings);
  if (!selected) return { providerId: null, agent: "claude", model: null, effort: null };
  const provider = findProvider(settings, selected.providerId);
  return {
    providerId: selected.providerId,
    agent: provider?.agent ?? "claude",
    model: selected.model,
    effort: selected.effort,
  };
}

export function createQuestionState(run: AgentRun): QuestionState | null {
  const question = run.pendingQuestion;
  if (!question || question.questions.length === 0) return null;
  return {
    runId: run.id,
    question,
    drafts: emptyQuestionDrafts(question),
    tabIndex: 0,
    optionIndex: 0,
    typingOther: false,
  };
}

function advanceTab(state: QuestionState, delta: 1 | -1): QuestionState {
  const total = state.question.questions.length;
  const nextTab = (state.tabIndex + delta + total) % total;
  return { ...state, tabIndex: nextTab, optionIndex: 0, typingOther: false };
}

export function handleQuestionKey(state: QuestionState, ev: KeyEvent): QuestionKeyResult {
  const item = state.question.questions[state.tabIndex];
  const draft = state.drafts[state.tabIndex];
  if (!item || !draft) return { state, handled: false };
  const totalRows = item.options.length + 1;

  if (ev.name === "escape") {
    return { state, submit: null, handled: true };
  }
  if (ev.name === "tab") {
    return { state: advanceTab(state, ev.shift ? -1 : 1), handled: true };
  }

  if (state.typingOther) {
    if (ev.name === "return" || ev.name === "enter") {
      const answers = questionAnswers(state.drafts);
      if (answers && state.tabIndex === state.question.questions.length - 1) {
        return { state: { ...state, typingOther: false }, submit: answers, handled: true };
      }
      if (state.tabIndex < state.question.questions.length - 1) {
        return { state: advanceTab(state, 1), handled: true };
      }
      return { state: { ...state, typingOther: false }, handled: true };
    }
    if (ev.name === "backspace") {
      const nextDrafts = [...state.drafts];
      nextDrafts[state.tabIndex] = { ...draft, other: draft.other.slice(0, -1) };
      return { state: { ...state, drafts: nextDrafts }, handled: true };
    }
    const ch = ev.name === "space" ? " " : !ev.ctrl && !ev.alt && !ev.meta && ev.raw.length === 1 && ev.raw.charCodeAt(0) >= 32 ? ev.raw : null;
    if (ch !== null) {
      const nextDrafts = [...state.drafts];
      nextDrafts[state.tabIndex] = { ...draft, otherOpen: true, other: `${draft.other}${ch}` };
      return { state: { ...state, drafts: nextDrafts }, handled: true };
    }
    return { state, handled: true };
  }

  if (ev.name === "left") {
    return { state: advanceTab(state, -1), handled: true };
  }
  if (ev.name === "right") {
    return { state: advanceTab(state, 1), handled: true };
  }
  if (ev.name === "up" || ev.raw === "k") {
    return { state: { ...state, optionIndex: (state.optionIndex - 1 + totalRows) % totalRows }, handled: true };
  }
  if (ev.name === "down" || ev.raw === "j") {
    return { state: { ...state, optionIndex: (state.optionIndex + 1) % totalRows }, handled: true };
  }
  if (ev.raw === "o") {
    const updated = toggleQuestionOther(item, draft);
    const nextDrafts = [...state.drafts];
    nextDrafts[state.tabIndex] = updated;
    return { state: { ...state, drafts: nextDrafts, optionIndex: item.options.length, typingOther: updated.otherOpen }, handled: true };
  }
  if (ev.name === "space" || ev.raw === " ") {
    const nextDrafts = [...state.drafts];
    if (state.optionIndex === item.options.length) {
      const updated = toggleQuestionOther(item, draft);
      nextDrafts[state.tabIndex] = updated;
      return { state: { ...state, drafts: nextDrafts, typingOther: updated.otherOpen }, handled: true };
    }
    const option = item.options[state.optionIndex];
    if (!option) return { state, handled: true };
    nextDrafts[state.tabIndex] = toggleQuestionOption(item, draft, option.label);
    return { state: { ...state, drafts: nextDrafts }, handled: true };
  }
  if (ev.name === "return" || ev.name === "enter") {
    if (state.optionIndex === item.options.length) {
      const updated = toggleQuestionOther(item, draft);
      const nextDrafts = [...state.drafts];
      nextDrafts[state.tabIndex] = updated;
      return { state: { ...state, drafts: nextDrafts, typingOther: updated.otherOpen }, handled: true };
    }
    const nextDrafts = [...state.drafts];
    const option = item.options[state.optionIndex];
    if (option && !item.multiSelect) {
      nextDrafts[state.tabIndex] = toggleQuestionOption(item, draft, option.label);
    } else if (option && item.multiSelect && draft.selected.length === 0 && !(draft.otherOpen && draft.other.trim())) {
      nextDrafts[state.tabIndex] = toggleQuestionOption(item, draft, option.label);
    }
    const nextState: QuestionState = { ...state, drafts: nextDrafts };
    const answers = questionAnswers(nextDrafts);
    if (answers && state.tabIndex === state.question.questions.length - 1) {
      return { state: nextState, submit: answers, handled: true };
    }
    if (state.tabIndex < state.question.questions.length - 1) {
      return { state: advanceTab(nextState, 1), handled: true };
    }
    if (answers) return { state: nextState, submit: answers, handled: true };
    return { state: nextState, handled: true };
  }
  return { state, handled: false };
}

export function extractFileRefs(prompt: string): string[] {
  const refs: string[] = [];
  const seen = new Set<string>();
  const regex = /(?:^|\s)@([A-Za-z0-9._/@:-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(prompt)) !== null) {
    const cleaned = (match[1] ?? "").replace(/[.:]+$/, "");
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    refs.push(cleaned);
  }
  return refs;
}

export function canForkActiveChat(state: ChatState): {
  allowed: boolean;
  mode: "turn" | "chat" | null;
  lastRunId: string | null;
} {
  const mode = forkSupport(state.agent);
  if (!mode) return { allowed: false, mode: null, lastRunId: null };

  const sessionRuns = state.sessionId
    ? state.runs.filter((run) => run.sessionId === state.sessionId && run.state !== "running")
    : [];
  const sortedRuns = [...sessionRuns].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  let lastRunId = sortedRuns[0]?.id ?? null;

  if (!lastRunId) {
    for (let i = state.turns.length - 1; i >= 0; i -= 1) {
      const turn = state.turns[i];
      if (turn && turn.role === "assistant" && turn.runId && turn.state !== "running") {
        lastRunId = turn.runId;
        break;
      }
    }
  }

  const allowed = Boolean(lastRunId || (state.sessionId && state.activeRun?.state !== "running"));
  return { allowed, mode: allowed ? mode : null, lastRunId };
}

function sumTokens(turns: readonly ChatTurn[]): number {
  return turns.reduce((total, turn) => total + (turn.tokens ?? 0), 0);
}

export async function loadInitialData(client: TesseractClient, state: ChatState, signal?: AbortSignal): Promise<ChatState> {
  const opts = signal ? { signal } : undefined;
  const [providersRes, accountsRes, authRes, limitsRes, sttRes, ttsRes, brainRes] = await Promise.allSettled([
    client.providers(opts),
    client.claudeAccounts(opts),
    client.claudeAuth(opts),
    client.claudeLimits(opts),
    client.stt(opts),
    client.tts(opts),
    client.listBrainContexts(undefined, opts),
  ]);

  const providerSettings = providersRes.status === "fulfilled" ? providersRes.value : state.providerSettings;
  const claudeAccounts = accountsRes.status === "fulfilled" ? accountsRes.value : state.claudeAccounts;
  const claudeAuth = authRes.status === "fulfilled" ? authRes.value : state.claudeAuth;
  const claudeLimits = limitsRes.status === "fulfilled" ? limitsRes.value : state.claudeLimits;
  const sttStatus = sttRes.status === "fulfilled" ? sttRes.value : state.sttStatus;
  const ttsStatus = ttsRes.status === "fulfilled" ? ttsRes.value : state.ttsStatus;
  const brainContexts = brainRes.status === "fulfilled" ? brainRes.value : state.brainContexts;

  const hasExplicitSelection = Boolean(state.providerId || state.model || state.effort);
  const resolved = !hasExplicitSelection && providerSettings ? resolveDefaultSelection(providerSettings) : null;

  return {
    ...state,
    providerSettings,
    claudeAccounts,
    claudeAuth,
    claudeLimits,
    sttStatus,
    ttsStatus,
    brainContexts,
    accountId: state.accountId ?? claudeAccounts?.defaultAccountId ?? null,
    providerId: resolved ? resolved.providerId : state.providerId,
    agent: resolved ? resolved.agent : state.agent,
    model: resolved ? resolved.model : state.model,
    effort: resolved ? resolved.effort : state.effort,
  };
}

export async function loadProjectContext(
  client: TesseractClient,
  project: Project,
  state: ChatState,
  signal?: AbortSignal,
): Promise<ChatState> {
  const opts = signal ? { signal } : undefined;
  const [gitRes, sessionsRes, runsRes, cmdsRes, brainRes] = await Promise.allSettled([
    client.getProjectGit(project.id, opts),
    client.sessions({ projectId: project.id }, opts),
    client.listAgentRuns({ projectId: project.id }, opts),
    client.claudeCommands({ projectId: project.id }, opts),
    client.listBrainContexts({ projectId: project.id }, opts),
  ]);

  return {
    ...state,
    project,
    git: gitRes.status === "fulfilled" ? gitRes.value : null,
    sessions: sessionsRes.status === "fulfilled" ? sessionsRes.value : state.sessions,
    runs: runsRes.status === "fulfilled" ? runsRes.value : state.runs,
    claudeCommands: cmdsRes.status === "fulfilled" ? cmdsRes.value : state.claudeCommands,
    brainContexts: brainRes.status === "fulfilled" ? brainRes.value : state.brainContexts,
    accountId: project.claudeAccountId ?? state.accountId,
  };
}

export async function loadSessionHistory(
  client: TesseractClient,
  params: { sessionId?: string | null; runId?: string | null },
  state: ChatState,
  signal?: AbortSignal,
): Promise<ChatState> {
  const opts = signal ? { signal } : undefined;
  if (params.sessionId) {
    const matchingRuns = state.runs.filter(
      (run) => run.sessionId === params.sessionId || run.resumedSessionId === params.sessionId,
    );
    const [detailResults, messagesResult] = await Promise.allSettled([
      Promise.allSettled(matchingRuns.map((run) => client.getAgentRun(run.id, opts))),
      client.sessionMessages(params.sessionId, opts),
    ]);
    const runDetails =
      detailResults.status === "fulfilled"
        ? detailResults.value.flatMap((res) => (res.status === "fulfilled" ? [res.value] : []))
        : [];
    let turns: ChatTurn[] = [];
    if (runDetails.length > 0) {
      turns = buildSessionTurnsFromRuns(runDetails);
    } else if (messagesResult.status === "fulfilled") {
      turns = buildSessionTurnsFromMessages(params.sessionId, messagesResult.value.messages);
    }
    const session = state.sessions.find((entry) => entry.sessionId === params.sessionId);
    const latestRun = runDetails.length > 0 ? [...runDetails].sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0] : null;
    const isActive = latestRun !== null && latestRun !== undefined && latestRun.state === "running";
    const activeRun = isActive ? latestRun : null;
    return {
      ...state,
      sessionId: params.sessionId,
      sessionTitle: session?.title ?? latestRun?.title ?? state.sessionTitle,
      turns,
      activeRun,
      question: activeRun ? createQuestionState(activeRun) : null,
      totalTokens: session?.usage.totalTokens ?? sumTokens(turns),
      scrollOffset: 0,
      autoScroll: true,
    };
  }

  if (params.runId) {
    const detail = await client.getAgentRun(params.runId, opts);
    const turns = buildSessionTurnsFromRuns([detail]);
    const activeRun = detail.state === "running" ? detail : null;
    return {
      ...state,
      sessionId: detail.sessionId ?? state.sessionId,
      sessionTitle: detail.title ?? detail.prompt.slice(0, 60),
      turns,
      activeRun,
      question: activeRun ? createQuestionState(activeRun) : null,
      totalTokens: sumTokens(turns),
      scrollOffset: 0,
      autoScroll: true,
    };
  }

  return state;
}

export async function sendChatPrompt(
  client: TesseractClient,
  state: ChatState,
  prompt: string,
  options?: { fork?: { runId: string } | { sessionId: string }; attachmentIds?: string[] },
): Promise<AgentRun> {
  return client.startAgentRun({
    ...(state.project ? { projectId: state.project.id } : {}),
    prompt,
    ...(state.providerId ? { providerId: state.providerId } : {}),
    agent: state.agent,
    ...(state.model ? { model: state.model } : {}),
    ...(state.effort ? { effort: state.effort } : {}),
    mode: state.mode,
    ...(!options?.fork && state.sessionId ? { resumeSessionId: state.sessionId } : {}),
    ...(options?.fork ? { fork: options.fork } : {}),
    ...(state.selectedBrainIds.length > 0 ? { brainContextIds: state.selectedBrainIds } : {}),
    ...(options?.attachmentIds?.length ? { attachmentIds: options.attachmentIds } : {}),
    autoTitle: !state.sessionTitle,
  });
}

export function openRunStream(
  client: TesseractClient,
  runId: string,
  callbacks: RunStreamCallbacks,
): { close(): void } {
  const conn = client.openAgentRun(runId, {
    onEvent: (event) => callbacks.onEvent(event),
    onRun: (run) => callbacks.onRun(run),
    onError: (err) => callbacks.onError(err),
    onStateChange: (connState) => callbacks.onState?.(connState === "open"),
  });
  return { close: () => conn.close() };
}
