import {
  AGENT_RUN_MODES,
  enabledProviders,
  findProvider,
  pickableModels,
  providerEfforts,
  type AgentRun,
  type AgentRunMode,
  type Project,
  type ServerEvent,
} from "@tesseract/protocol";
import { ATTACHMENT_LABELS } from "../../src/core/attachments";
import type { TesseractClient } from "@tesseract/client";
import type { CliRuntime } from "../runtime";
import { detectColorDepth, enterAltScreen, leaveAltScreen, paintDiff } from "./ansi";
import {
  AGENT_MODE_CYCLE,
  ANSI,
  CLI_PREF_KEYS,
  LAYOUT,
  EMPTY_TERMINAL_COLORS,
  NVIM_THEME_ID,
  SETTING_SECTIONS,
  TERMINAL_THEME_ID,
} from "./constants";
import { readClipboard } from "./clipboard";
import { linkHostFolder, pairFromConnection, switchToMachine } from "./connection";
import { attachClipboardImage, pasteText, uploadAttachments } from "./hooks/use-attachments";
import {
  appendEventToTurns,
  buildSlashSuggestions,
  canForkActiveChat,
  createChatState,
  createQuestionState,
  handleQuestionKey,
  loadInitialData,
  loadProjectContext,
  loadSessionHistory,
  openRunStream,
  resolveDefaultSelection,
  sendChatPrompt,
  upsertRunIntoTurns,
} from "./hooks/use-chat";
import {
  applyAutocomplete,
  composerAttachments,
  createComposerState,
  detectTrigger,
  handleComposerKey,
  resetComposerText,
  setComposerVimMode,
} from "./hooks/use-composer";
import {
  createDiffState,
  effectiveDiffLayout,
  handleDiffKey,
  loadDiff,
  runDiffGitAction,
} from "./hooks/use-diff";
import { createKeyDecoder, isKey, isPrintable } from "./keys";
import { TUI_LABELS } from "./labels";
import {
  applyRemoteSetting,
  buildSettingItems,
  isRemoteSettingKey,
  loadTuiConfig,
  saveConfigKey,
  settingItemsForSection,
} from "./settings";
import { probeTerminalColors } from "./terminal";
import {
  buildTuiTheme,
  listThemeChoices,
  resolveActiveTheme,
  resolvePaletteFilePath,
  watchPaletteFile,
} from "./theme";
import type {
  AutocompleteItem,
  ChatState,
  CliLaunchOptions,
  ComposerState,
  DiffState,
  KeyEvent,
  OverlayState,
  RenderContext,
  SettingItem,
  SettingSection,
  Toast,
  TuiConfigSnapshot,
  TuiConnection,
  TuiTheme,
  TuiThemeId,
} from "./types";
import { buildChatLines, renderChatView } from "./views/chat-view";
import { renderDiffView } from "./views/diff-view";
import { filterPaletteCommands, renderActiveOverlay } from "./views/overlays";

export interface RunTuiParams {
  client: TesseractClient;
  connection: TuiConnection;
  config: TuiConfigSnapshot;
  runtime: CliRuntime;
  env: NodeJS.ProcessEnv;
  cwd: string;
  projects: Project[];
  initialProject: Project | null;
  options: CliLaunchOptions;
  signal: AbortSignal;
}

const STREAM_CLOSE_GRACE_STATES = new Set(["succeeded", "failed", "cancelled"]);
const DOUBLE_CTRL_C_MS = 1800;

function isAgentRunMode(value: string): value is AgentRunMode {
  return (AGENT_RUN_MODES as readonly string[]).includes(value);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function currentThemeId(config: TuiConfigSnapshot, override?: string): TuiThemeId {
  if (override) return override as TuiThemeId;
  if (config.prefs.nvimTheme || config.prefs.followNvimPalette) return NVIM_THEME_ID;
  if (config.prefs.terminalTheme) return TERMINAL_THEME_ID;
  return config.settings.appearance === "light" ? config.settings.lightTheme : config.settings.darkTheme;
}

function isPlainKey(ev: KeyEvent, name: string): boolean {
  return !ev.ctrl && !ev.alt && !ev.meta && !ev.shift && ev.name === name;
}

function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.max(0, Math.min(length - 1, index));
}

export async function runTui(params: RunTuiParams): Promise<number> {
  const stdin = process.stdin;
  const stdout = process.stdout;
  if (!stdin.isTTY || !stdout.isTTY) {
    throw new Error("tesseract --cli requires an interactive terminal (TTY).");
  }

  let client = params.client;
  let connection = params.connection;
  let config = params.config;
  const depth = detectColorDepth(params.env, true);
  const paletteFile = resolvePaletteFilePath(params.env);
  const themeChoices = listThemeChoices();

  let terminalColors = EMPTY_TERMINAL_COLORS;
  let activeThemeId: TuiThemeId = currentThemeId(config, params.options.theme);
  let theme: TuiTheme = resolveActiveTheme({
    appearance: config.settings.appearance,
    darkTheme: config.settings.darkTheme,
    lightTheme: config.settings.lightTheme,
    nvimTheme: config.prefs.nvimTheme,
    followNvimPalette: config.prefs.followNvimPalette,
    terminalTheme: config.prefs.terminalTheme,
    override: params.options.theme,
    env: params.env,
    depth,
  });

  let chat: ChatState = {
    ...createChatState(config.prefs, {
      providerId: params.options.provider ?? null,
      model: params.options.model ?? null,
      effort: params.options.effort ?? null,
      mode: params.options.mode ?? config.prefs.defaultMode,
      incognito: config.settings.incognito,
    }),
    connection,
    projects: params.projects,
    project: params.initialProject,
    loading: true,
  };
  let diff: DiffState = createDiffState(config.prefs.diffLayout);
  let composer: ComposerState = createComposerState(config.settings.vimMode);
  let mode: "chat" | "diff" = params.options.openDiff ? "diff" : "chat";
  let overlay: OverlayState = params.options.pick || !params.initialProject
    ? {
        kind: "projects",
        tab: "projects",
        query: "",
        index: 0,
        folders: null,
        loadingFolders: false,
        folderError: null,
      }
    : { kind: "none" };

  let autocompleteIndex = 0;
  let accountPurpose: "switch" | "copy" = "switch";
  let leaderSubkey = "";
  let toasts: Toast[] = [];
  let nextToastId = 1;
  let tick = 0;
  let leaderPending = false;
  let leaderTimer: ReturnType<typeof setTimeout> | null = null;
  let lastCtrlCAt = 0;
  let prevFrame: string[] = [];
  let renderScheduled = false;
  let closed = false;
  let exitCode = 0;
  let runStream: { close(): void } | null = null;
  let eventsStream: { close(): void } | null = null;
  let fileSearchTimer: ReturnType<typeof setTimeout> | null = null;
  let sessionSearchTimer: ReturnType<typeof setTimeout> | null = null;
  let paletteUnwatch: (() => void) | null = null;
  let escapeFlushTimer: ReturnType<typeof setTimeout> | null = null;
  let resolveDone: (code: number) => void = () => {};
  const done = new Promise<number>((resolve) => {
    resolveDone = resolve;
  });

  const decoder = createKeyDecoder();

  const height = () => Math.max(LAYOUT.minHeight, stdout.rows || 24);

  const pushToast = (kind: Toast["kind"], text: string) => {
    const now = Date.now();
    toasts = [
      ...toasts.filter((entry) => entry.expiresAt > now).slice(-2),
      { id: nextToastId++, kind, text, expiresAt: now + LAYOUT.toastDurationMs },
    ];
    scheduleRender();
  };

  const clearLeader = () => {
    leaderPending = false;
    leaderSubkey = "";
    if (leaderTimer) {
      clearTimeout(leaderTimer);
      leaderTimer = null;
    }
  };

  const armLeader = () => {
    clearLeader();
    leaderPending = true;
    leaderTimer = setTimeout(() => {
      leaderPending = false;
      leaderTimer = null;
      scheduleRender();
    }, LAYOUT.leaderTimeoutMs);
  };

  const refreshSettingsItems = (): SettingItem[] =>
    buildSettingItems(config, {
      providerSettings: chat.providerSettings,
      claudeAccounts: chat.claudeAccounts,
      claudeAuth: chat.claudeAuth,
      sttStatus: chat.sttStatus,
      ttsStatus: chat.ttsStatus,
    });

  const syncTheme = (overrideId?: TuiThemeId) => {
    if (overrideId) {
      activeThemeId = overrideId;
      theme = buildTuiTheme(overrideId, depth, {
        paletteFile,
        terminal: {
          darkTheme: config.settings.darkTheme,
          lightTheme: config.settings.lightTheme,
          colors: terminalColors,
          env: params.env,
        },
      });
    } else {
      activeThemeId = currentThemeId(config, params.options.theme);
      theme = resolveActiveTheme({
        appearance: config.settings.appearance,
        darkTheme: config.settings.darkTheme,
        lightTheme: config.settings.lightTheme,
        nvimTheme: config.prefs.nvimTheme,
        followNvimPalette: config.prefs.followNvimPalette,
        terminalTheme: config.prefs.terminalTheme,
        terminalColors,
        override: params.options.theme,
        env: params.env,
        depth,
      });
    }
    paletteUnwatch?.();
    paletteUnwatch = null;
    if (activeThemeId === NVIM_THEME_ID) {
      paletteUnwatch = watchPaletteFile(paletteFile, () => {
        if (closed) return;
        theme = buildTuiTheme(NVIM_THEME_ID, depth, { paletteFile });
        prevFrame = [];
        scheduleRender();
      });
    }
  };

  const currentAutocomplete = (): AutocompleteItem[] => {
    if (overlay.kind !== "none" || mode !== "chat" || chat.question) return [];
    const trigger = detectTrigger(composer);
    if (!trigger) return [];
    if (trigger.kind === "slash") return buildSlashSuggestions(trigger.query, chat.claudeCommands);
    return chat.fileSuggestions;
  };

  const paint = () => {
    renderScheduled = false;
    if (closed) return;
    const cols = stdout.columns || 80;
    const rows = stdout.rows || 24;
    if (cols < LAYOUT.minWidth || rows < LAYOUT.minHeight) {
      const msg = [TUI_LABELS.status.narrow(cols, rows)];
      stdout.write(paintDiff(prevFrame, msg, cols, rows));
      prevFrame = msg;
      return;
    }
    const now = Date.now();
    if (toasts.some((entry) => entry.expiresAt <= now)) {
      toasts = toasts.filter((entry) => entry.expiresAt > now);
    }
    const ctx: RenderContext = { width: cols, height: rows, theme, tick, incognito: chat.incognito };
    const ac = currentAutocomplete();
    autocompleteIndex = clampIndex(autocompleteIndex, ac.length);

    let frame = mode === "diff"
      ? renderDiffView(diff, chat.project?.name ?? TUI_LABELS.noProject, ctx)
      : renderChatView(chat, composer, ac, autocompleteIndex, ctx, toasts);

    if (overlay.kind !== "none") {
      frame = renderActiveOverlay(frame, overlay, chat, themeChoices, activeThemeId, ctx);
    }

    stdout.write(paintDiff(prevFrame, frame, cols, rows));
    prevFrame = frame;
  };

  const scheduleRender = () => {
    if (renderScheduled || closed) return;
    renderScheduled = true;
    queueMicrotask(paint);
  };

  const stopRunStream = () => {
    runStream?.close();
    runStream = null;
  };

  const stopEventsStream = () => {
    eventsStream?.close();
    eventsStream = null;
  };

  const attachRunStream = (run: AgentRun) => {
    stopRunStream();
    if (STREAM_CLOSE_GRACE_STATES.has(run.state)) return;
    runStream = openRunStream(client, run.id, {
      onEvent: (event) => {
        if (closed) return;
        chat = {
          ...chat,
          turns: appendEventToTurns(chat.turns, run.id, event),
        };
        if (chat.autoScroll) chat = { ...chat, scrollOffset: Number.MAX_SAFE_INTEGER };
        scheduleRender();
      },
      onRun: (updated) => {
        if (closed) return;
        handleRunUpdate(updated);
      },
      onError: (err) => {
        if (closed) return;
        pushToast("warn", errorText(err));
      },
    });
  };

  const chatMaxScroll = (): number => {
    const cols = stdout.columns || 80;
    const rows = stdout.rows || 24;
    const showSidebar = chat.sidebarOpen && cols >= LAYOUT.sidebarBreakpoint;
    const bodyWidth = showSidebar ? Math.max(20, cols - LAYOUT.sidebarWidth - 1) : cols;
    const total = buildChatLines(chat, Math.max(10, bodyWidth - 1), theme, tick).length;
    const viewport = Math.max(1, rows - 5);
    return Math.max(0, total - viewport);
  };

  const scrollChatBy = (delta: number) => {
    const max = chatMaxScroll();
    const current = chat.autoScroll ? max : Math.max(0, Math.min(max, chat.scrollOffset));
    const next = Math.max(0, Math.min(max, current + delta));
    chat = { ...chat, scrollOffset: next, autoScroll: next >= max };
  };

  const handleRunUpdate = (updated: AgentRun) => {
    const wasActive = chat.activeRun?.id === updated.id;
    const isFinal = STREAM_CLOSE_GRACE_STATES.has(updated.state);
    const question = updated.pendingQuestion
      ? chat.question && chat.question.runId === updated.id && chat.question.question.id === updated.pendingQuestion.id
        ? chat.question
        : createQuestionState(updated)
      : chat.question?.runId === updated.id
        ? null
        : chat.question;

    const runs = chat.runs.some((entry) => entry.id === updated.id)
      ? chat.runs.map((entry) => (entry.id === updated.id ? updated : entry))
      : [updated, ...chat.runs];

    const startedAt = !isFinal
      ? chat.activeRun?.id === updated.id && chat.startedAt
        ? chat.startedAt
        : Date.parse(updated.startedAt) || Date.now()
      : wasActive
        ? null
        : chat.startedAt;

    const nextTokens = updated.usage
      ? (updated.usage.inputTokens ?? 0) +
        (updated.usage.outputTokens ?? 0) +
        (updated.usage.cacheReadTokens ?? 0) +
        (updated.usage.cacheWriteTokens ?? 0)
      : chat.totalTokens;

    chat = {
      ...chat,
      runs,
      turns: upsertRunIntoTurns(chat.turns, updated),
      sessionId: updated.sessionId ?? chat.sessionId,
      sessionTitle: updated.title ?? chat.sessionTitle,
      activeRun: !isFinal ? updated : wasActive ? null : chat.activeRun,
      startedAt,
      question,
      totalTokens: nextTokens,
      scrollOffset: chat.autoScroll ? Number.MAX_SAFE_INTEGER : chat.scrollOffset,
    };

    if (isFinal && wasActive) {
      stopRunStream();
      if (updated.state === "failed" && updated.error) pushToast("error", updated.error);
      if (chat.project) void refreshDiffSilent();
      if (chat.project) void client.getProjectGit(chat.project.id).then((git) => {
        if (!closed && chat.project) {
          chat = { ...chat, git };
          scheduleRender();
        }
      }).catch(() => {});
    }
    scheduleRender();
  };

  const startEvents = () => {
    stopEventsStream();
    eventsStream = client.openEvents({
      onStateChange: (state) => {
        if (closed) return;
        chat = { ...chat, wsConnected: state === "open" };
        scheduleRender();
      },
      onEvent: (event: ServerEvent) => {
        if (closed) return;
        switch (event.type) {
          case "agent.updated":
            if (!chat.project || event.run.projectId === chat.project.id) {
              if (event.run.sessionId === chat.sessionId || chat.activeRun?.id === event.run.id) {
                handleRunUpdate(event.run);
              } else {
                const runs = chat.runs.some((entry) => entry.id === event.run.id)
                  ? chat.runs.map((entry) => (entry.id === event.run.id ? event.run : entry))
                  : [event.run, ...chat.runs];
                chat = { ...chat, runs };
                scheduleRender();
              }
            }
            break;
          case "project.updated":
            chat = {
              ...chat,
              projects: chat.projects.some((p) => p.id === event.project.id)
                ? chat.projects.map((p) => (p.id === event.project.id ? event.project : p))
                : [...chat.projects, event.project],
              project: chat.project?.id === event.project.id ? event.project : chat.project,
            };
            scheduleRender();
            break;
          case "project.deleted": {
            const deletedActive = chat.project?.id === event.id;
            if (deletedActive) stopRunStream();
            chat = {
              ...chat,
              projects: chat.projects.filter((p) => p.id !== event.id),
              ...(deletedActive
                ? { project: null, git: null, sessionId: null, sessionTitle: null, turns: [], activeRun: null, startedAt: null, question: null, totalTokens: 0 }
                : {}),
            };
            scheduleRender();
            break;
          }
          case "providers.updated":
            chat = { ...chat, providerSettings: event.settings };
            if (overlay.kind === "settings") overlay = { ...overlay, items: refreshSettingsItems() };
            scheduleRender();
            break;
          case "stt.updated":
            chat = { ...chat, sttStatus: event.stt };
            if (overlay.kind === "settings") overlay = { ...overlay, items: refreshSettingsItems() };
            scheduleRender();
            break;
          case "brain.updated":
            chat = {
              ...chat,
              brainContexts: chat.brainContexts.some((b) => b.id === event.context.id)
                ? chat.brainContexts.map((b) => (b.id === event.context.id ? event.context : b))
                : [event.context, ...chat.brainContexts],
            };
            scheduleRender();
            break;
          case "brain.deleted":
            chat = {
              ...chat,
              brainContexts: chat.brainContexts.filter((b) => b.id !== event.id),
              selectedBrainIds: chat.selectedBrainIds.filter((id) => id !== event.id),
            };
            scheduleRender();
            break;
          default:
            break;
        }
      },
    });
  };

  const refreshDiffSilent = async () => {
    if (!chat.project) return;
    const runId = diff.source === "run" ? (chat.activeRun?.id ?? chat.turns.findLast((t) => t.runId)?.runId ?? null) : null;
    if (diff.source === "run" && !runId) return;
    diff = await loadDiff(client, chat.project.id, diff.source, runId, diff, params.signal);
    scheduleRender();
  };

  const openDiffView = async (source = diff.source) => {
    if (!chat.project) {
      pushToast("warn", TUI_LABELS.noProject);
      return;
    }
    mode = "diff";
    const runId = source === "run" ? (chat.activeRun?.id ?? chat.turns.findLast((t) => t.runId)?.runId ?? null) : null;
    if (source === "run" && !runId) {
      pushToast("warn", TUI_LABELS.status.noRunChanges);
      diff = { ...diff, source: "working", loading: true };
    } else {
      diff = { ...diff, source, loading: true, error: null };
    }
    scheduleRender();
    diff = await loadDiff(client, chat.project.id, diff.source, runId, diff, params.signal);
    scheduleRender();
  };

  const refreshAll = async () => {
    try {
      chat = { ...chat, loading: true };
      scheduleRender();
      const [projects, loaded] = await Promise.all([
        client.listProjects(),
        loadInitialData(client, chat, params.signal),
      ]);
      const selection = resolveDefaultSelection(loaded.providerSettings);
      const chosenProviderId = params.options.provider ?? loaded.providerId ?? selection.providerId;
      const chosenProvider = loaded.providerSettings ? findProvider(loaded.providerSettings, chosenProviderId) : undefined;
      chat = {
        ...loaded,
        projects,
        project: loaded.project ? projects.find((p) => p.id === loaded.project?.id) ?? loaded.project : null,
        providerId: chosenProviderId,
        agent: chosenProvider?.agent ?? selection.agent,
        model: params.options.model ?? loaded.model ?? selection.model,
        effort: params.options.effort ?? loaded.effort ?? selection.effort,
        loading: false,
      };
      if (chat.project) {
        chat = await loadProjectContext(client, chat.project, chat, params.signal);
        chat = { ...chat, loading: false };
      }
      if (overlay.kind === "settings") {
        overlay = { ...overlay, items: refreshSettingsItems() };
      }
      if (mode === "diff" && chat.project) {
        await refreshDiffSilent();
      }
    } catch (error) {
      chat = { ...chat, loading: false, error: errorText(error) };
      pushToast("error", errorText(error));
    }
    scheduleRender();
  };

  const selectProject = async (project: Project) => {
    stopRunStream();
    overlay = { kind: "none" };
    mode = "chat";
    chat = {
      ...chat,
      project,
      sessionId: null,
      sessionTitle: null,
      turns: [],
      activeRun: null,
      question: null,
      totalTokens: 0,
      autoScroll: true,
      scrollOffset: 0,
      loading: true,
      accountId: project.claudeAccountId ?? chat.accountId,
    };
    scheduleRender();
    chat = await loadProjectContext(client, project, chat, params.signal);
    chat = { ...chat, loading: false };
    pushToast("success", project.name);
    scheduleRender();
  };

  const openFoldersTab = async (folderPath?: string) => {
    if (connection.runtime !== "host") {
      overlay = {
        kind: "projects",
        tab: "folders",
        query: "",
        index: 0,
        folders: null,
        loadingFolders: false,
        folderError: "Folder browsing is available on host direct access only.",
      };
      scheduleRender();
      return;
    }
    overlay = {
      kind: "projects",
      tab: "folders",
      query: "",
      index: 0,
      folders: overlay.kind === "projects" ? overlay.folders : null,
      loadingFolders: true,
      folderError: null,
    };
    scheduleRender();
    try {
      const folders = await client.hostFolders(folderPath ?? params.cwd);
      if (overlay.kind === "projects" && overlay.tab === "folders") {
        overlay = { ...overlay, folders, loadingFolders: false, index: 0, query: "" };
      }
    } catch (error) {
      if (overlay.kind === "projects" && overlay.tab === "folders") {
        overlay = { ...overlay, loadingFolders: false, folderError: errorText(error) };
      }
    }
    scheduleRender();
  };

  const openSession = async (sessionId: string | null, runId: string | null) => {
    stopRunStream();
    overlay = { kind: "none" };
    mode = "chat";
    chat = { ...chat, loading: true, question: null, autoScroll: true };
    scheduleRender();
    try {
      chat = await loadSessionHistory(client, { sessionId, runId }, chat, params.signal);
      chat = { ...chat, loading: false, scrollOffset: Number.MAX_SAFE_INTEGER };
      if (chat.activeRun) attachRunStream(chat.activeRun);
    } catch (error) {
      chat = { ...chat, loading: false };
      pushToast("error", errorText(error));
    }
    scheduleRender();
  };

  const newChat = () => {
    stopRunStream();
    overlay = { kind: "none" };
    mode = "chat";
    chat = {
      ...chat,
      sessionId: null,
      sessionTitle: null,
      turns: [],
      activeRun: null,
      question: null,
      totalTokens: 0,
      scrollOffset: 0,
      autoScroll: true,
    };
    composer = resetComposerText(composer, false);
    scheduleRender();
  };

  const submitPrompt = async (rawText: string, fork?: { runId: string } | { sessionId: string }) => {
    const prompt = rawText.trim();
    if (!prompt) return;
    if (!chat.project) {
      pushToast("warn", TUI_LABELS.noProject);
      overlay = { kind: "projects", tab: "projects", query: "", index: 0, folders: null, loadingFolders: false, folderError: null };
      scheduleRender();
      return;
    }
    if (!fork && prompt.startsWith("/") && !prompt.includes("\n")) {
      const handled = await runSlashCommand(prompt);
      if (handled) {
        composer = resetComposerText(composer, true);
        scheduleRender();
        return;
      }
    }
    const attachments = composerAttachments(prompt, composer.attachments);
    const optimisticTurn = {
      id: `local-${Date.now()}`,
      role: "user" as const,
      ts: new Date().toISOString(),
      text: prompt,
      ...(attachments.length > 0 ? { attachments: attachments.map(({ file }) => file.name) } : {}),
      events: [],
    };
    chat = {
      ...chat,
      turns: [...chat.turns, optimisticTurn],
      autoScroll: true,
      scrollOffset: Number.MAX_SAFE_INTEGER,
      error: null,
    };
    composer = resetComposerText(composer, true);
    scheduleRender();
    try {
      const attachmentIds = await uploadAttachments(client, attachments, params.signal);
      const run = await sendChatPrompt(client, chat, prompt, { ...(fork ? { fork } : {}), attachmentIds });
      chat = {
        ...chat,
        turns: chat.turns.filter((turn) => turn.id !== optimisticTurn.id),
      };
      handleRunUpdate(run);
      attachRunStream(run);
    } catch (error) {
      const msg = errorText(error);
      chat = {
        ...chat,
        turns: [...chat.turns, { id: `err-${Date.now()}`, role: "system", ts: new Date().toISOString(), text: msg, events: [] }],
        error: msg,
      };
      pushToast("error", msg);
      scheduleRender();
    }
  };

  const pasteFromClipboard = async () => {
    const content = await readClipboard({ env: params.env });
    if (!content) {
      pushToast("info", ATTACHMENT_LABELS.emptyClipboard);
      return;
    }
    composer = content.kind === "image" ? attachClipboardImage(composer, content) : await pasteText(composer, content.text);
    scheduleFileSearch();
    scheduleRender();
  };

  const cancelActiveRun = async () => {
    if (!chat.activeRun) return;
    try {
      await client.cancelAgentRun(chat.activeRun.id);
      pushToast("info", TUI_LABELS.status.cancelled);
    } catch (error) {
      pushToast("error", errorText(error));
    }
  };

  const executeCommand = async (id: string): Promise<void> => {
    switch (id) {
      case "new-chat":
        newChat();
        return;
      case "sessions":
        overlay = { kind: "sessions", query: "", index: 0, scope: chat.project ? "project" : "all", searchResults: null, searching: false };
        scheduleRender();
        return;
      case "projects":
        overlay = { kind: "projects", tab: "projects", query: "", index: 0, folders: null, loadingFolders: false, folderError: null };
        scheduleRender();
        return;
      case "diff":
        overlay = { kind: "none" };
        await openDiffView("working");
        return;
      case "git-commit":
        overlay = { kind: "commit", message: "", cursor: 0 };
        scheduleRender();
        return;
      case "git-pull":
      case "git-push":
        if (!chat.project) return pushToast("warn", TUI_LABELS.noProject);
        try {
          const action = id === "git-pull" ? "pull" : "push";
          const res = await runDiffGitAction(client, chat.project.id, action, undefined, params.signal);
          pushToast("success", res.summary);
          await refreshDiffSilent();
        } catch (error) {
          pushToast("error", errorText(error));
        }
        return;
      case "model":
        overlay = { kind: "model", query: "", index: 0 };
        scheduleRender();
        return;
      case "provider":
        overlay = { kind: "provider", index: 0 };
        scheduleRender();
        return;
      case "mode":
        overlay = { kind: "mode", index: Math.max(0, AGENT_MODE_CYCLE.indexOf(chat.mode)) };
        scheduleRender();
        return;
      case "effort":
        overlay = { kind: "effort", index: 0 };
        scheduleRender();
        return;
      case "account":
        accountPurpose = "switch";
        overlay = { kind: "account", index: 0 };
        scheduleRender();
        return;
      case "fork": {
        const info = canForkActiveChat(chat);
        if (!info.allowed) {
          pushToast("warn", TUI_LABELS.status.nothingToFork);
          return;
        }
        overlay = { kind: "fork", index: 0 };
        scheduleRender();
        return;
      }
      case "brain":
        overlay = { kind: "brain", index: 0, creating: false, title: "", projectOnly: Boolean(chat.project) };
        scheduleRender();
        return;
      case "copy-session":
        if (!chat.sessionId) {
          pushToast("warn", "No active Claude session to copy.");
          return;
        }
        accountPurpose = "copy";
        overlay = { kind: "account", index: 0 };
        scheduleRender();
        return;
      case "paste-image":
        mode = "chat";
        await pasteFromClipboard();
        return;
      case "theme": {
        const idx = Math.max(0, themeChoices.findIndex((entry) => entry.id === activeThemeId));
        overlay = { kind: "theme", index: idx, previousTheme: activeThemeId };
        scheduleRender();
        return;
      }
      case "settings":
        overlay = {
          kind: "settings",
          section: "appearance",
          index: 0,
          editingKey: null,
          editValue: "",
          editCursor: 0,
          items: refreshSettingsItems(),
        };
        scheduleRender();
        return;
      case "sidebar":
        chat = { ...chat, sidebarOpen: !chat.sidebarOpen };
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.sidebarOpen, String(chat.sidebarOpen));
        scheduleRender();
        return;
      case "thinking":
        chat = { ...chat, showThinking: !chat.showThinking };
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.showThinking, String(chat.showThinking));
        scheduleRender();
        return;
      case "tools":
        chat = { ...chat, showTools: !chat.showTools };
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.showTools, String(chat.showTools));
        scheduleRender();
        return;
      case "vim": {
        const nextVim = !composer.vimMode;
        composer = setComposerVimMode(composer, nextVim);
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, "vimMode", String(nextVim));
        pushToast("info", `Vim mode ${nextVim ? "on" : "off"}`);
        scheduleRender();
        return;
      }
      case "clear":
        prevFrame = [];
        stdout.write("\x1b[2J\x1b[H");
        scheduleRender();
        return;
      case "status":
        pushToast("info", `${connection.name} (${connection.runtime}) · ${connection.baseUrl} · ${chat.wsConnected ? "ws ok" : "ws down"}`);
        return;
      case "pair":
        overlay = { kind: "pair", link: null, error: null };
        scheduleRender();
        try {
          const info = await pairFromConnection(connection, params.runtime, params.env, params.cwd);
          if (overlay.kind === "pair") overlay = { kind: "pair", link: info.link, error: null };
        } catch (error) {
          if (overlay.kind === "pair") overlay = { kind: "pair", link: null, error: errorText(error) };
        }
        scheduleRender();
        return;
      case "refresh":
        await refreshAll();
        pushToast("success", "Refreshed");
        return;
      case "help":
        overlay = { kind: "help" };
        scheduleRender();
        return;
      case "quit":
        shutdown(0);
        return;
    }
  };

  const runSlashCommand = async (raw: string): Promise<boolean> => {
    const [head = ""] = raw.trim().split(/\s+/);
    const match = buildSlashSuggestions(head, chat.claudeCommands).find((item) => item.id === head || item.insert.trim() === head);
    if (match) {
      const palette = filterPaletteCommands("").find((cmd) => cmd.slash === head);
      if (palette) {
        await executeCommand(palette.id);
        return true;
      }
    }
    if (head === "/help") {
      await executeCommand("help");
      return true;
    }
    if (head === "/q" || head === "/exit" || head === "/quit") {
      shutdown(0);
      return true;
    }
    if (head === "/commit") {
      await executeCommand("git-commit");
      return true;
    }
    if (head === "/pull") {
      await executeCommand("git-pull");
      return true;
    }
    if (head === "/push") {
      await executeCommand("git-push");
      return true;
    }
    return false;
  };

  const scheduleFileSearch = () => {
    if (fileSearchTimer) clearTimeout(fileSearchTimer);
    const trigger = detectTrigger(composer);
    if (!trigger || trigger.kind !== "file" || !chat.project) {
      if (chat.fileSuggestions.length > 0) {
        chat = { ...chat, fileSuggestions: [] };
        scheduleRender();
      }
      return;
    }
    const projectId = chat.project.id;
    const query = trigger.query;
    fileSearchTimer = setTimeout(() => {
      void client.searchProjectFiles(projectId, { q: query, limit: 12 }).then((res) => {
        if (closed) return;
        const latest = detectTrigger(composer);
        if (!latest || latest.kind !== "file" || latest.query !== query) return;
        chat = {
          ...chat,
          fileSuggestions: res.paths.map((filePath) => ({
            id: filePath,
            label: filePath,
            detail: "",
            insert: `@${filePath} `,
            kind: "file" as const,
          })),
        };
        autocompleteIndex = 0;
        scheduleRender();
      }).catch(() => {});
    }, LAYOUT.searchDebounceMs);
  };

  const scheduleSessionSearch = (query: string) => {
    if (sessionSearchTimer) clearTimeout(sessionSearchTimer);
    const trimmed = query.trim();
    if (!trimmed) {
      if (overlay.kind === "sessions") {
        overlay = { ...overlay, searchResults: null, searching: false };
        scheduleRender();
      }
      return;
    }
    sessionSearchTimer = setTimeout(() => {
      if (overlay.kind !== "sessions") return;
      overlay = { ...overlay, searching: true };
      scheduleRender();
      void client.searchAgentRuns({ q: trimmed, limit: 25 }).then((res) => {
        if (closed || overlay.kind !== "sessions" || overlay.query.trim() !== trimmed) return;
        const scoped = overlay.scope === "project" && chat.project
          ? res.matches.filter((hit) => hit.run.projectId === chat.project?.id)
          : res.matches;
        overlay = {
          ...overlay,
          searching: false,
          index: 0,
          searchResults: scoped.map((hit) => ({
            id: hit.run.id,
            title: hit.run.title ?? hit.run.prompt.slice(0, 60),
            subtitle: hit.excerpt || hit.run.projectId || "",
            sessionId: hit.run.sessionId,
            runId: hit.run.id,
            projectId: hit.run.projectId,
          })),
        };
        scheduleRender();
      }).catch(() => {
        if (overlay.kind === "sessions") {
          overlay = { ...overlay, searching: false };
          scheduleRender();
        }
      });
    }, LAYOUT.searchDebounceMs);
  };

  const applySettingEdit = async (item: SettingItem, nextValue: string) => {
    try {
      if (item.section === "machines" && item.key.startsWith("machine:")) {
        const machineUrl = item.key.slice("machine:".length);
        const machine = config.machines.find((entry) => entry.url === machineUrl);
        if (!machine) return;
        stopRunStream();
        const switched = await switchToMachine(params.runtime.configFile, machine);
        client = switched.client;
        connection = switched.connection;
        chat = { ...chat, connection, projects: [], project: null, git: null, turns: [], sessionId: null, sessionTitle: null, activeRun: null, startedAt: null, question: null, totalTokens: 0 };
        config = await loadTuiConfig(params.runtime.configFile);
        startEvents();
        await refreshAll();
        pushToast("success", `Switched to ${connection.name}`);
        return;
      }
      if (isRemoteSettingKey(item.key)) {
        await applyRemoteSetting(client, item.key, nextValue);
        await refreshAll();
      } else {
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, item.key, nextValue);
        chat = {
          ...chat,
          incognito: config.settings.incognito,
          sidebarOpen: config.prefs.sidebarOpen,
          showThinking: config.prefs.showThinking,
          showTools: config.prefs.showTools,
        };
        diff = { ...diff, layout: config.prefs.diffLayout };
        composer = setComposerVimMode(composer, config.settings.vimMode);
        syncTheme();
      }
      if (overlay.kind === "settings") {
        overlay = { ...overlay, editingKey: null, editValue: "", editCursor: 0, items: refreshSettingsItems() };
      }
      pushToast("success", TUI_LABELS.status.saved(item.label));
      scheduleRender();
    } catch (error) {
      pushToast("error", errorText(error));
    }
  };

  const handleOverlayKey = async (ev: KeyEvent): Promise<void> => {
    if (overlay.kind === "none") return;

    if (overlay.kind === "help" || overlay.kind === "pair") {
      if (isKey(ev, { name: "escape" }) || isPlainKey(ev, "q") || isKey(ev, { name: "enter" })) {
        overlay = { kind: "none" };
        scheduleRender();
      }
      return;
    }

    if (overlay.kind === "confirm") {
      if (isKey(ev, { name: "escape" }) || isPlainKey(ev, "n")) {
        overlay = { kind: "none" };
        scheduleRender();
        return;
      }
      if (isPlainKey(ev, "y") || isKey(ev, { name: "enter" })) {
        const { action, payload } = overlay;
        overlay = { kind: "none" };
        if (action === "quit") {
          shutdown(0);
          return;
        }
        if (action === "clear-chat") {
          newChat();
          return;
        }
        if (action === "delete-session" && payload) {
          try {
            await client.deleteSessions({ sessionIds: [payload], runIds: [] });
            chat = {
              ...chat,
              sessions: chat.sessions.filter((s) => s.sessionId !== payload),
            };
            if (chat.sessionId === payload) newChat();
            pushToast("success", TUI_LABELS.status.deleted);
          } catch (error) {
            pushToast("error", errorText(error));
          }
        }
        scheduleRender();
      }
      return;
    }

    if (overlay.kind === "commit") {
      if (isKey(ev, { name: "escape" })) {
        overlay = { kind: "none" };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "enter" })) {
        const msg = overlay.message.trim();
        if (!msg) return pushToast("warn", TUI_LABELS.status.gitEmptyMessage);
        if (!chat.project) return pushToast("warn", TUI_LABELS.noProject);
        overlay = { kind: "none" };
        scheduleRender();
        try {
          const res = await runDiffGitAction(client, chat.project.id, "commit", msg, params.signal);
          pushToast("success", res.summary);
          await refreshDiffSilent();
        } catch (error) {
          pushToast("error", errorText(error));
        }
        return;
      }
      if (isKey(ev, { name: "backspace" }) && overlay.cursor > 0) {
        const message = overlay.message.slice(0, overlay.cursor - 1) + overlay.message.slice(overlay.cursor);
        overlay = { ...overlay, message, cursor: overlay.cursor - 1 };
      } else if (isKey(ev, { name: "left" })) {
        overlay = { ...overlay, cursor: Math.max(0, overlay.cursor - 1) };
      } else if (isKey(ev, { name: "right" })) {
        overlay = { ...overlay, cursor: Math.min(overlay.message.length, overlay.cursor + 1) };
      } else if (ev.paste || isPrintable(ev)) {
        const insert = ev.paste ?? ev.raw;
        const message = overlay.message.slice(0, overlay.cursor) + insert + overlay.message.slice(overlay.cursor);
        overlay = { ...overlay, message, cursor: overlay.cursor + insert.length };
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "theme") {
      if (isKey(ev, { name: "escape" })) {
        syncTheme(overlay.previousTheme);
        overlay = { kind: "none" };
        prevFrame = [];
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) {
        const index = clampIndex(overlay.index - 1, themeChoices.length);
        overlay = { ...overlay, index };
        const choice = themeChoices[index];
        if (choice) syncTheme(choice.id);
        prevFrame = [];
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) {
        const index = clampIndex(overlay.index + 1, themeChoices.length);
        overlay = { ...overlay, index };
        const choice = themeChoices[index];
        if (choice) syncTheme(choice.id);
        prevFrame = [];
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "enter" })) {
        const choice = themeChoices[overlay.index];
        overlay = { kind: "none" };
        if (choice) {
          if (choice.id === NVIM_THEME_ID) {
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.nvimTheme, "true");
          } else if (choice.id === TERMINAL_THEME_ID) {
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.nvimTheme, "false");
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.followNvimPalette, "false");
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.terminalTheme, "true");
          } else {
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.terminalTheme, "false");
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.nvimTheme, "false");
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.followNvimPalette, "false");
            const field = choice.mode === "light" ? "lightTheme" : "darkTheme";
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, field, choice.id);
            config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, "appearance", choice.mode);
          }
          syncTheme(choice.id);
          pushToast("success", TUI_LABELS.status.saved(choice.name));
        }
        prevFrame = [];
        scheduleRender();
      }
      return;
    }

    if (overlay.kind === "settings") {
      if (overlay.editingKey) {
        if (isKey(ev, { name: "escape" })) {
          overlay = { ...overlay, editingKey: null, editValue: "", editCursor: 0 };
          scheduleRender();
          return;
        }
        if (isKey(ev, { name: "enter" })) {
          const settingsOverlay = overlay;
          const item = settingsOverlay.items.find((entry) => entry.key === settingsOverlay.editingKey);
          const value = settingsOverlay.editValue;
          if (item) await applySettingEdit(item, value);
          return;
        }
        if (isKey(ev, { name: "backspace" }) && overlay.editCursor > 0) {
          const editValue = overlay.editValue.slice(0, overlay.editCursor - 1) + overlay.editValue.slice(overlay.editCursor);
          overlay = { ...overlay, editValue, editCursor: overlay.editCursor - 1 };
        } else if (isKey(ev, { name: "left" })) {
          overlay = { ...overlay, editCursor: Math.max(0, overlay.editCursor - 1) };
        } else if (isKey(ev, { name: "right" })) {
          overlay = { ...overlay, editCursor: Math.min(overlay.editValue.length, overlay.editCursor + 1) };
        } else if (ev.paste || isPrintable(ev)) {
          const insert = ev.paste ?? ev.raw;
          const editValue = overlay.editValue.slice(0, overlay.editCursor) + insert + overlay.editValue.slice(overlay.editCursor);
          overlay = { ...overlay, editValue, editCursor: overlay.editCursor + insert.length };
        }
        scheduleRender();
        return;
      }

      if (isKey(ev, { name: "escape" }) || isPlainKey(ev, "q")) {
        overlay = { kind: "none" };
        scheduleRender();
        return;
      }
      const secItems = settingItemsForSection(overlay.items, overlay.section);
      if (isKey(ev, { name: "left" }) || isPlainKey(ev, "h") || isKey(ev, { name: "tab", shift: true })) {
        const idx = (SETTING_SECTIONS.indexOf(overlay.section) - 1 + SETTING_SECTIONS.length) % SETTING_SECTIONS.length;
        const section: SettingSection = SETTING_SECTIONS[idx] ?? "appearance";
        overlay = { ...overlay, section, index: 0 };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "right" }) || isPlainKey(ev, "l") || isKey(ev, { name: "tab" })) {
        const idx = (SETTING_SECTIONS.indexOf(overlay.section) + 1) % SETTING_SECTIONS.length;
        const section: SettingSection = SETTING_SECTIONS[idx] ?? "appearance";
        overlay = { ...overlay, section, index: 0 };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) {
        overlay = { ...overlay, index: clampIndex(overlay.index - 1, secItems.length) };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) {
        overlay = { ...overlay, index: clampIndex(overlay.index + 1, secItems.length) };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "enter" }) || isKey(ev, { name: "space" })) {
        const item = secItems[overlay.index];
        if (!item || item.readOnly) return;
        if (item.kind === "boolean") {
          await applySettingEdit(item, item.value === "true" ? "false" : "true");
        } else if (item.kind === "enum" && item.options && item.options.length > 0) {
          const curIdx = item.options.findIndex((opt) => opt.value === item.value);
          const next = item.options[(curIdx + 1) % item.options.length];
          if (next) await applySettingEdit(item, next.value);
        } else if (item.kind === "action") {
          await applySettingEdit(item, "");
        } else {
          const initial = item.kind === "secret" ? "" : item.value;
          overlay = { ...overlay, editingKey: item.key, editValue: initial, editCursor: initial.length };
          scheduleRender();
        }
      }
      return;
    }

    if (overlay.kind === "palette") {
      const matches = filterPaletteCommands(overlay.query);
      if (isKey(ev, { name: "escape" })) {
        overlay = { kind: "none" };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "up" })) {
        overlay = { ...overlay, index: clampIndex(overlay.index - 1, matches.length) };
      } else if (isKey(ev, { name: "down" })) {
        overlay = { ...overlay, index: clampIndex(overlay.index + 1, matches.length) };
      } else if (isKey(ev, { name: "enter" })) {
        const cmd = matches[overlay.index];
        overlay = { kind: "none" };
        if (cmd) await executeCommand(cmd.id);
        return;
      } else if (isKey(ev, { name: "backspace" })) {
        overlay = { ...overlay, query: overlay.query.slice(0, -1), index: 0 };
      } else if (isPrintable(ev)) {
        overlay = { ...overlay, query: overlay.query + ev.raw, index: 0 };
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "projects") {
      if (isKey(ev, { name: "escape" })) {
        overlay = { kind: "none" };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "tab" })) {
        if (overlay.tab === "projects") await openFoldersTab(chat.project?.path ?? params.cwd);
        else {
          overlay = { ...overlay, tab: "projects", query: "", index: 0 };
          scheduleRender();
        }
        return;
      }
      if (overlay.tab === "projects") {
        const q = overlay.query.trim().toLowerCase();
        const filtered = chat.projects.filter(
          (p) => !q || p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q),
        );
        if (isKey(ev, { name: "up" })) overlay = { ...overlay, index: clampIndex(overlay.index - 1, filtered.length) };
        else if (isKey(ev, { name: "down" })) overlay = { ...overlay, index: clampIndex(overlay.index + 1, filtered.length) };
        else if (isKey(ev, { name: "enter" })) {
          const picked = filtered[overlay.index];
          if (picked) await selectProject(picked);
          return;
        } else if (isKey(ev, { name: "backspace" })) {
          overlay = { ...overlay, query: overlay.query.slice(0, -1), index: 0 };
        } else if (isPrintable(ev)) {
          overlay = { ...overlay, query: overlay.query + ev.raw, index: 0 };
        }
      } else {
        const folders = overlay.folders;
        const q = overlay.query.trim().toLowerCase();
        const entries: Array<{ path: string; isParent: boolean; git: boolean; projectId: string | null }> = [];
        if (folders?.parent) entries.push({ path: folders.parent, isParent: true, git: false, projectId: null });
        for (const entry of folders?.entries ?? []) {
          if (q && !entry.name.toLowerCase().includes(q)) continue;
          entries.push({ path: entry.path, isParent: false, git: entry.git, projectId: entry.projectId });
        }
        if (isKey(ev, { name: "up" })) overlay = { ...overlay, index: clampIndex(overlay.index - 1, entries.length) };
        else if (isKey(ev, { name: "down" })) overlay = { ...overlay, index: clampIndex(overlay.index + 1, entries.length) };
        else if (isKey(ev, { name: "right" }) || (isKey(ev, { name: "enter" }) && entries[overlay.index]?.isParent)) {
          const target = entries[overlay.index];
          if (target) await openFoldersTab(target.path);
          return;
        } else if (isKey(ev, { name: "enter" })) {
          const target = entries[overlay.index];
          if (!target) return;
          try {
            const linked = await linkHostFolder(client, target.path);
            chat = {
              ...chat,
              projects: chat.projects.some((p) => p.id === linked.id) ? chat.projects : [...chat.projects, linked],
            };
            await selectProject(linked);
          } catch (error) {
            pushToast("error", errorText(error));
          }
          return;
        } else if (isKey(ev, { name: "backspace" })) {
          overlay = { ...overlay, query: overlay.query.slice(0, -1), index: 0 };
        } else if (isPrintable(ev)) {
          overlay = { ...overlay, query: overlay.query + ev.raw, index: 0 };
        }
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "sessions") {
      if (isKey(ev, { name: "escape" })) {
        overlay = { kind: "none" };
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "tab" })) {
        overlay = { ...overlay, scope: overlay.scope === "project" ? "all" : "project", index: 0, searchResults: null };
        scheduleRender();
        return;
      }
      const q = overlay.query.trim().toLowerCase();
      const filtered = overlay.searchResults
        ? overlay.searchResults
        : chat.sessions
            .filter((s) => {
              if (overlay.kind !== "sessions") return false;
              if (overlay.scope === "project" && chat.project && s.projectId !== chat.project.id) return false;
              if (!q) return true;
              return (s.title ?? "").toLowerCase().includes(q) || (s.preview ?? "").toLowerCase().includes(q);
            })
            .map((s) => ({ id: s.sessionId, title: s.title ?? "", subtitle: s.preview ?? "", sessionId: s.sessionId, runId: s.agentRunId, projectId: s.projectId }));
      if (isKey(ev, { name: "up" })) overlay = { ...overlay, index: clampIndex(overlay.index - 1, filtered.length) };
      else if (isKey(ev, { name: "down" })) overlay = { ...overlay, index: clampIndex(overlay.index + 1, filtered.length) };
      else if (isKey(ev, { name: "d", ctrl: true })) {
        const hit = filtered[overlay.index];
        if (hit?.sessionId) {
          overlay = {
            kind: "confirm",
            title: "Delete session?",
            detail: hit.title || hit.sessionId,
            action: "delete-session",
            payload: hit.sessionId,
          };
        }
      } else if (isKey(ev, { name: "enter" })) {
        const hit = filtered[overlay.index];
        if (hit) {
          if (hit.projectId && hit.projectId !== chat.project?.id) {
            const targetProject = chat.projects.find((p) => p.id === hit.projectId);
            if (targetProject) {
              chat = { ...chat, project: targetProject };
              chat = await loadProjectContext(client, targetProject, chat, params.signal);
            }
          }
          await openSession(hit.sessionId, hit.runId);
          return;
        }
      } else if (isKey(ev, { name: "backspace" })) {
        const query = overlay.query.slice(0, -1);
        overlay = { ...overlay, query, index: 0, searchResults: null };
        scheduleSessionSearch(query);
      } else if (isPrintable(ev)) {
        const query = overlay.query + ev.raw;
        overlay = { ...overlay, query, index: 0, searchResults: null };
        scheduleSessionSearch(query);
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "model") {
      const provider = chat.providerSettings?.providers.find((entry) => entry.id === chat.providerId);
      const models = provider ? pickableModels(provider, chat.model) : [];
      const q = overlay.query.trim().toLowerCase();
      const ids: Array<string | null> = [
        null,
        ...models.filter((m) => !q || m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)).map((m) => m.id),
      ];
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" })) overlay = { ...overlay, index: clampIndex(overlay.index - 1, ids.length) };
      else if (isKey(ev, { name: "down" })) overlay = { ...overlay, index: clampIndex(overlay.index + 1, ids.length) };
      else if (isKey(ev, { name: "enter" })) {
        chat = { ...chat, model: ids[overlay.index] ?? null };
        pushToast("success", `Model: ${chat.model ?? "default"}`);
        overlay = { kind: "none" };
      } else if (isKey(ev, { name: "backspace" })) {
        overlay = { ...overlay, query: overlay.query.slice(0, -1), index: 0 };
      } else if (isPrintable(ev)) {
        overlay = { ...overlay, query: overlay.query + ev.raw, index: 0 };
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "provider") {
      const enabled = enabledProviders(chat.providerSettings ?? undefined);
      const list = enabled.length > 0 ? enabled : chat.providerSettings?.providers ?? [];
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) overlay = { ...overlay, index: clampIndex(overlay.index - 1, list.length) };
      else if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) overlay = { ...overlay, index: clampIndex(overlay.index + 1, list.length) };
      else if (isKey(ev, { name: "enter" })) {
        const picked = list[overlay.index];
        if (picked) {
          chat = { ...chat, providerId: picked.id, agent: picked.agent, model: null, effort: null };
          pushToast("success", `Provider: ${picked.name}`);
        }
        overlay = { kind: "none" };
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "mode") {
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) overlay = { ...overlay, index: clampIndex(overlay.index - 1, AGENT_MODE_CYCLE.length) };
      else if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) overlay = { ...overlay, index: clampIndex(overlay.index + 1, AGENT_MODE_CYCLE.length) };
      else if (isKey(ev, { name: "enter" })) {
        const picked = AGENT_MODE_CYCLE[overlay.index];
        if (picked) {
          chat = { ...chat, mode: picked };
          config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.defaultMode, picked);
          pushToast("success", `Mode: ${picked}`);
        }
        overlay = { kind: "none" };
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "effort") {
      const provider = chat.providerSettings?.providers.find((entry) => entry.id === chat.providerId);
      const list: Array<string | null> = [null, ...providerEfforts(provider, chat.model)];
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) overlay = { ...overlay, index: clampIndex(overlay.index - 1, list.length) };
      else if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) overlay = { ...overlay, index: clampIndex(overlay.index + 1, list.length) };
      else if (isKey(ev, { name: "enter" })) {
        chat = { ...chat, effort: list[overlay.index] ?? null };
        pushToast("success", `Effort: ${chat.effort ?? "default"}`);
        overlay = { kind: "none" };
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "account") {
      const accounts = chat.claudeAccounts?.accounts ?? [];
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) overlay = { ...overlay, index: clampIndex(overlay.index - 1, accounts.length) };
      else if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) overlay = { ...overlay, index: clampIndex(overlay.index + 1, accounts.length) };
      else if (isKey(ev, { name: "enter" })) {
        const acct = accounts[overlay.index];
        const purpose = accountPurpose;
        accountPurpose = "switch";
        overlay = { kind: "none" };
        if (acct) {
          if (purpose === "copy" && chat.sessionId) {
            try {
              const copied = await client.copyClaudeSession(chat.sessionId, { accountId: acct.id });
              chat = { ...chat, accountId: acct.id };
              await openSession(copied.sessionId, null);
              pushToast("success", TUI_LABELS.status.copied(acct.id));
              return;
            } catch (error) {
              pushToast("error", errorText(error));
            }
          } else {
            chat = { ...chat, accountId: acct.id };
            if (chat.project) {
              try {
                await client.setProjectClaudeAccount(chat.project.id, { accountId: acct.id });
                pushToast("success", `Account: ${acct.id}`);
              } catch (error) {
                pushToast("error", errorText(error));
              }
            }
          }
        }
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "brain") {
      if (overlay.creating) {
        if (isKey(ev, { name: "escape" })) {
          overlay = { ...overlay, creating: false, title: "" };
        } else if (isKey(ev, { name: "enter" })) {
          const title = overlay.title.trim();
          const lastRunId = chat.turns.findLast((t) => t.runId)?.runId;
          overlay = { ...overlay, creating: false, title: "" };
          if (title && (lastRunId || chat.sessionId)) {
            try {
              const created = await client.createBrainContext(
                lastRunId ? { from: { runId: lastRunId }, title } : { from: { sessionId: chat.sessionId! }, title },
              );
              chat = { ...chat, brainContexts: [created, ...chat.brainContexts] };
              pushToast("success", `Saved Brain: ${created.title}`);
            } catch (error) {
              pushToast("error", errorText(error));
            }
          }
        } else if (isKey(ev, { name: "backspace" })) {
          overlay = { ...overlay, title: overlay.title.slice(0, -1) };
        } else if (isPrintable(ev)) {
          overlay = { ...overlay, title: overlay.title + ev.raw };
        }
        scheduleRender();
        return;
      }
      const brainOverlay = overlay;
      const list = chat.brainContexts.filter((ctx) => !brainOverlay.projectOnly || ctx.projectId === chat.project?.id);
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) overlay = { ...overlay, index: clampIndex(overlay.index - 1, list.length) };
      else if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) overlay = { ...overlay, index: clampIndex(overlay.index + 1, list.length) };
      else if (isKey(ev, { name: "space" }) || isKey(ev, { name: "enter" })) {
        const entry = list[overlay.index];
        if (entry) {
          const selected = chat.selectedBrainIds.includes(entry.id)
            ? chat.selectedBrainIds.filter((id) => id !== entry.id)
            : [...chat.selectedBrainIds, entry.id];
          chat = { ...chat, selectedBrainIds: selected };
        }
      } else if (isPlainKey(ev, "c")) {
        overlay = { ...overlay, creating: true, title: chat.sessionTitle ?? "" };
      } else if (isPlainKey(ev, "d")) {
        const entry = list[overlay.index];
        if (entry) {
          try {
            await client.deleteBrainContext(entry.id);
            chat = {
              ...chat,
              brainContexts: chat.brainContexts.filter((b) => b.id !== entry.id),
              selectedBrainIds: chat.selectedBrainIds.filter((id) => id !== entry.id),
            };
          } catch (error) {
            pushToast("error", errorText(error));
          }
        }
      }
      scheduleRender();
      return;
    }

    if (overlay.kind === "fork") {
      const info = canForkActiveChat(chat);
      const forkOptions: Array<{ runId: string } | { sessionId: string }> = [];
      if (info.lastRunId) forkOptions.push({ runId: info.lastRunId });
      if (chat.sessionId) forkOptions.push({ sessionId: chat.sessionId });
      if (isKey(ev, { name: "escape" })) overlay = { kind: "none" };
      else if (isKey(ev, { name: "up" }) || isPlainKey(ev, "k")) overlay = { ...overlay, index: clampIndex(overlay.index - 1, forkOptions.length) };
      else if (isKey(ev, { name: "down" }) || isPlainKey(ev, "j")) overlay = { ...overlay, index: clampIndex(overlay.index + 1, forkOptions.length) };
      else if (isKey(ev, { name: "enter" })) {
        const target = forkOptions[overlay.index];
        overlay = { kind: "none" };
        if (target) {
          await submitPrompt("Continue from this forked point.", target);
        }
        return;
      }
      scheduleRender();
    }
  };

  const handleLeaderAction = async (ev: KeyEvent): Promise<boolean> => {
    if (isKey(ev, { name: "escape" })) {
      clearLeader();
      return true;
    }
    const key = ev.name.toLowerCase();
    if (leaderSubkey === "g") {
      clearLeader();
      if (key === "d") await executeCommand("diff");
      scheduleRender();
      return true;
    }
    if (key === "g") {
      leaderSubkey = "g";
      return true;
    }
    clearLeader();
    if (key === "d") await executeCommand("diff");
    else if (key === "f") await executeCommand("fork");
    else if (key === "m") await executeCommand("model");
    else if (key === "t") await executeCommand("theme");
    else if (key === "s") await executeCommand("settings");
    else if (key === "b") await executeCommand("sidebar");
    else if (key === "q") shutdown(0);
    else if (ev.name === "?") await executeCommand("help");
    else if (key === "o") await executeCommand("projects");
    else if (key === "p") overlay = { kind: "palette", query: "", index: 0 };
    else if (isKey(ev, { name: "enter" })) await submitPrompt(composer.text);
    scheduleRender();
    return true;
  };

  const handleKey = async (ev: KeyEvent): Promise<void> => {
    if (closed) return;

    if (leaderPending) {
      await handleLeaderAction(ev);
      return;
    }

    if (overlay.kind !== "none") {
      await handleOverlayKey(ev);
      return;
    }

    if (isKey(ev, { name: "c", ctrl: true })) {
      if (chat.activeRun) {
        await cancelActiveRun();
        return;
      }
      const now = Date.now();
      if (now - lastCtrlCAt < DOUBLE_CTRL_C_MS) {
        shutdown(0);
        return;
      }
      lastCtrlCAt = now;
      pushToast("info", "Press Ctrl+C again to quit.");
      return;
    }

    if (isKey(ev, { name: "p", ctrl: true })) {
      overlay = { kind: "palette", query: "", index: 0 };
      scheduleRender();
      return;
    }
    if (isKey(ev, { name: "o", ctrl: true })) {
      await executeCommand("projects");
      return;
    }
    if (isKey(ev, { name: "s", ctrl: true })) {
      await executeCommand("sessions");
      return;
    }
    if (isKey(ev, { name: "n", ctrl: true })) {
      newChat();
      return;
    }
    if (isKey(ev, { name: "b", ctrl: true })) {
      await executeCommand("sidebar");
      return;
    }
    if (isKey(ev, { name: "l", ctrl: true })) {
      await executeCommand("clear");
      return;
    }
    if (isKey(ev, { name: "x", ctrl: true })) {
      armLeader();
      return;
    }

    if (mode === "diff") {
      const cols = stdout.columns || 80;
      const rows = stdout.rows || 24;
      const sidebarWidth = diff.showFiles && cols >= LAYOUT.diffSidebarBreakpoint ? LAYOUT.diffSidebarWidth : 0;
      const patchWidth = Math.max(10, cols - sidebarWidth - (sidebarWidth > 0 ? 1 : 0) - 1);
      const layout = effectiveDiffLayout(diff.layout, patchWidth);
      const result = handleDiffKey(diff, ev, Math.max(4, rows - 4), { sidebarWidth, effectiveLayout: layout });
      diff = result.state;
      if (result.action === "close") {
        mode = "chat";
      } else if (result.action === "refresh") {
        await openDiffView(diff.source);
        return;
      } else if (result.action === "toggle-source") {
        await openDiffView(diff.source === "working" ? "run" : "working");
        return;
      } else if (result.action === "layout-changed") {
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.diffLayout, diff.layout);
      } else if (result.action === "commit") {
        overlay = { kind: "commit", message: "", cursor: 0 };
      } else if (result.action === "push" && chat.project) {
        try {
          const res = await runDiffGitAction(client, chat.project.id, "push", undefined, params.signal);
          pushToast("success", res.summary);
          await refreshDiffSilent();
        } catch (error) {
          pushToast("error", errorText(error));
        }
      } else if (result.action === "pull" && chat.project) {
        try {
          const res = await runDiffGitAction(client, chat.project.id, "pull", undefined, params.signal);
          pushToast("success", res.summary);
          await refreshDiffSilent();
        } catch (error) {
          pushToast("error", errorText(error));
        }
      }
      scheduleRender();
      return;
    }

    if (ev.mouse) {
      if (ev.mouse.kind === "wheel_up") {
        scrollChatBy(-3);
        scheduleRender();
      } else if (ev.mouse.kind === "wheel_down") {
        scrollChatBy(3);
        scheduleRender();
      }
      return;
    }

    if (chat.question) {
      const activeQuestion = chat.question;
      const qRes = handleQuestionKey(activeQuestion, ev);
      chat = { ...chat, question: qRes.state };
      if (qRes.submit !== undefined) {
        chat = { ...chat, question: null };
        try {
          await client.answerAgentQuestion(activeQuestion.runId, { questionId: activeQuestion.question.id, answers: qRes.submit });
        } catch (error) {
          pushToast("error", errorText(error));
        }
      }
      scheduleRender();
      return;
    }

    const ac = currentAutocomplete();
    if (ac.length > 0) {
      if (isKey(ev, { name: "up" })) {
        autocompleteIndex = clampIndex(autocompleteIndex - 1, ac.length);
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "down" })) {
        autocompleteIndex = clampIndex(autocompleteIndex + 1, ac.length);
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "tab" }) || (isKey(ev, { name: "enter" }) && ac[autocompleteIndex]?.kind === "file")) {
        const picked = ac[autocompleteIndex];
        if (picked) {
          composer = applyAutocomplete(composer, picked);
          chat = { ...chat, fileSuggestions: [] };
          autocompleteIndex = 0;
          scheduleRender();
          return;
        }
      }
      if (isKey(ev, { name: "enter" }) && ac[autocompleteIndex]?.kind === "slash" && composer.text.trim().startsWith("/")) {
        const picked = ac[autocompleteIndex];
        if (picked && composer.text.trim() !== picked.insert.trim()) {
          composer = applyAutocomplete(composer, picked);
          autocompleteIndex = 0;
          await submitPrompt(composer.text);
          return;
        }
      }
    }

    if (isKey(ev, { name: "tab" }) && ac.length === 0) {
      const idx = (AGENT_MODE_CYCLE.indexOf(chat.mode) + 1) % AGENT_MODE_CYCLE.length;
      const nextMode = AGENT_MODE_CYCLE[idx] ?? "bypassPermissions";
      if (isAgentRunMode(nextMode)) {
        chat = { ...chat, mode: nextMode };
        config = await saveConfigKey(params.runtime.configFile, params.runtime.paths, CLI_PREF_KEYS.defaultMode, nextMode);
        pushToast("info", `Mode: ${nextMode}`);
        scheduleRender();
      }
      return;
    }

    if (isKey(ev, { name: "pageup" }) || (isKey(ev, { name: "u", ctrl: true }) && (!composer.text || (composer.vimMode && composer.mode === "normal")))) {
      scrollChatBy(-Math.max(4, Math.floor(height() / 2)));
      scheduleRender();
      return;
    }
    if (isKey(ev, { name: "pagedown" })) {
      scrollChatBy(Math.max(4, Math.floor(height() / 2)));
      scheduleRender();
      return;
    }

    if (composer.vimMode && composer.mode === "normal" && !composer.text) {
      if (isPlainKey(ev, "j")) {
        scrollChatBy(1);
        scheduleRender();
        return;
      }
      if (isPlainKey(ev, "k")) {
        scrollChatBy(-1);
        scheduleRender();
        return;
      }
      if (isKey(ev, { name: "g", shift: true })) {
        chat = { ...chat, autoScroll: true, scrollOffset: Number.MAX_SAFE_INTEGER };
        scheduleRender();
        return;
      }
    }

    if (isKey(ev, { name: "v", ctrl: true }) || ev.paste === "") {
      await pasteFromClipboard();
      return;
    }
    if (ev.paste !== undefined) {
      composer = await pasteText(composer, ev.paste);
      scheduleFileSearch();
      scheduleRender();
      return;
    }

    const res = handleComposerKey(composer, ev, {
      vimEscape: config.settings.vimEscape,
      keyLeader: config.settings.keyLeader,
    });
    composer = res.state;
    if (res.action === "submit") {
      await submitPrompt(composer.text);
      return;
    }
    if (res.action === "leader") {
      armLeader();
      scheduleRender();
      return;
    }
    if (res.action === "escape") {
      if (chat.activeRun) {
        await cancelActiveRun();
        return;
      }
    }
    if (res.action === "diff") {
      await executeCommand("diff");
      return;
    }
    if (res.action === "projects") {
      await executeCommand("projects");
      return;
    }
    if (res.action === "sessions") {
      await executeCommand("sessions");
      return;
    }
    if (res.action === "quit") {
      shutdown(0);
      return;
    }
    scheduleFileSearch();
    scheduleRender();
  };

  let chain = Promise.resolve();
  const enqueueKeys = (events: KeyEvent[]) => {
    for (const ev of events) {
      chain = chain.then(() => handleKey(ev)).catch((error) => {
        pushToast("error", errorText(error));
      });
    }
  };

  const onData = (chunk: Buffer) => {
    if (escapeFlushTimer) {
      clearTimeout(escapeFlushTimer);
      escapeFlushTimer = null;
    }
    enqueueKeys(decoder.push(chunk));
    if (!decoder.isPasting()) {
      escapeFlushTimer = setTimeout(() => {
        escapeFlushTimer = null;
        if (decoder.isPasting()) return;
        const flushed = decoder.flush();
        if (flushed.length > 0) enqueueKeys(flushed);
      }, 50);
    }
  };

  const onResize = () => {
    prevFrame = [];
    stdout.write(ANSI.clearScreen);
    scheduleRender();
  };

  const onAbort = () => shutdown(0);

  const tickTimer = setInterval(() => {
    if (closed) return;
    const hasRunning = Boolean(chat.activeRun || chat.loading);
    const hasExpiringToast = toasts.length > 0 && toasts.some((entry) => entry.expiresAt <= Date.now());
    if (hasRunning || hasExpiringToast) {
      tick += 1;
      scheduleRender();
    }
  }, LAYOUT.tickIntervalMs);

  const shutdown = (code: number) => {
    if (closed) return;
    closed = true;
    exitCode = code;
    clearLeader();
    clearInterval(tickTimer);
    if (escapeFlushTimer) clearTimeout(escapeFlushTimer);
    if (fileSearchTimer) clearTimeout(fileSearchTimer);
    if (sessionSearchTimer) clearTimeout(sessionSearchTimer);
    paletteUnwatch?.();
    stopRunStream();
    stopEventsStream();
    params.signal.removeEventListener("abort", onAbort);
    stdin.removeListener("data", onData);
    stdout.removeListener("resize", onResize);
    if (stdin.isTTY) stdin.setRawMode(false);
    stdin.pause();
    if (params.options.altScreen) stdout.write(leaveAltScreen());
    else stdout.write(`${ANSI.pasteOff}${ANSI.cursorShow}\n`);
    resolveDone(exitCode);
  };

  if (params.options.altScreen) stdout.write(enterAltScreen());
  else stdout.write(`${ANSI.pasteOn}${ANSI.cursorHide}`);
  try {
    stdin.setRawMode(true);
  } catch (error) {
    if (params.options.altScreen) stdout.write(leaveAltScreen());
    else stdout.write(`${ANSI.pasteOff}${ANSI.cursorShow}\n`);
    throw error;
  }
  stdin.resume();
  if (depth !== "none") {
    const probe = await probeTerminalColors(stdin, stdout);
    terminalColors = probe.colors;
    if (probe.rest.length > 0) onData(probe.rest);
  }
  stdin.on("data", onData);
  stdout.on("resize", onResize);
  params.signal.addEventListener("abort", onAbort, { once: true });
  if (params.signal.aborted) {
    shutdown(0);
    return done;
  }

  syncTheme();
  startEvents();
  scheduleRender();

  void refreshAll().then(async () => {
    if (closed) return;
    if (params.options.session) {
      await openSession(params.options.session, null);
    } else if (mode === "diff" && chat.project) {
      await openDiffView("working");
    }
    if (!chat.project && overlay.kind === "none") {
      overlay = { kind: "projects", tab: "projects", query: "", index: 0, folders: null, loadingFolders: false, folderError: null };
      scheduleRender();
    }
  });

  return done;
}
