import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { CubeIcon, PlusIcon } from "phosphor-react-native";
import {
  sampleClaudeSession,
  sampleAgentRun,
  sampleAgentRunEvents,
  sampleArtifact,
  sampleBuild,
  sampleClaudeAccountList,
  sampleGitDetails,
  sampleProcess,
  sampleProject,
  sampleSyncChanges,
  sampleSyncRequest,
} from "@tesseract/protocol/fixtures";

import PairScreen from "@/app/pair";
import AgentRunScreen from "@/app/sandbox/agent/[id]";
import BuildScreen from "@/app/sandbox/builds/[id]";
import DisplayScreen from "@/app/sandbox/display";
import ProjectScreen from "@/app/sandbox/projects/[id]";
import NewProjectScreen from "@/app/sandbox/projects/new";
import TerminalScreen from "@/app/sandbox/terminal/[id]";
import { DEFAULT_ACCOUNT_CHOICE, projectAccountOptions } from "@/features/claude-account/utils/accounts";
import { RUN_CHOICE_SHEET } from "@/features/chat/utils/agents";
import type { ChatHandoffState } from "@/features/chat/hooks/use-chat-handoff";
import { diffRows, parsePatch } from "@/features/diff/utils/parse-patch";
import { toTranscript } from "@/features/chat/utils/transcript";
import { buildConversations, type Conversation } from "@/features/chats/utils/conversations";
import { EMPTY_PAIRING_DRAFT } from "@/features/sandbox/utils/pairing";
import { buildTargetOptions } from "@/features/sandbox/utils/labels";
import { SYNC_ACTIONS } from "@/features/sandbox/utils/actions";
import { projectTabs } from "@/features/sandbox/utils/project-tabs";
import { describeSyncRequest, describeSyncSheet, SYNC_COPY, type SyncSheetMode } from "@/features/sandbox/utils/sync";
import { useSettingsStore } from "@/features/settings/store/settings-store";
import { useDisplayStore } from "@/features/sandbox/store/display-store";
import { storageRows } from "@/features/storage/utils/content";
import { injectJavaScript } from "../../mocks/react-native-webview";
import { TEST_SITE } from "../sandbox/helpers";
import { chatComposerState } from "../chat/fixtures";

const chatHandoffState = (): ChatHandoffState => {
  const { agent, model } = chatComposerState();
  return {
    available: false,
    visible: false,
    open: jest.fn(),
    close: jest.fn(),
    options: [],
    target: null,
    choice: {
      agent: { ...agent, sheet: RUN_CHOICE_SHEET },
      model,
      effort: null,
      request: { agent: "claude" },
      chosen: null,
      problem: null,
      waiting: false,
      manage: null,
      sheet: null,
      openSheet: jest.fn(),
      closeSheet: jest.fn(),
    },
    message: "",
    setMessage: jest.fn(),
    tooLong: false,
    blocked: null,
    attached: 0,
    stopsAutoResume: false,
    canStart: false,
    submit: jest.fn(),
    starting: false,
    error: null,
  };
};

const mockNav = {
  back: jest.fn(),
  hub: jest.fn(),
  build: jest.fn(),
  replaceWithTerminal: jest.fn(),
};
let mockParams: Record<string, string | string[] | undefined> = {};
const mockHooks: Record<string, jest.Mock> = {
  pair: jest.fn(),
  agentRun: jest.fn(),
  newAgentRun: jest.fn(),
  build: jest.fn(),
  display: jest.fn(),
  project: jest.fn(),
  newProject: jest.fn(),
  launcher: jest.fn(),
  terminal: jest.fn(),
  browser: jest.fn(),
  windows: jest.fn(),
  hostProject: jest.fn(),
};

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ setOptions: jest.fn() }),
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-screen-orientation", () => ({
  lockAsync: jest.fn(async () => undefined),
  OrientationLock: { PORTRAIT_UP: 3, LANDSCAPE: 5 },
}));
jest.mock("@/features/sandbox/hooks/use-browser-sheet", () => ({
  useBrowserSheet: (visible: boolean) => mockHooks.browser(visible),
}));
jest.mock("@/features/sandbox/hooks/use-windows-sheet", () => ({
  useWindowsSheet: (visible: boolean, onClose: () => void) => mockHooks.windows(visible, onClose),
}));
jest.mock("@/features/sandbox/hooks/use-sandbox-navigation", () => ({ useSandboxNavigation: () => mockNav }));
jest.mock("@/features/account-devices/hooks/use-your-computers", () => ({ useYourComputers: () => ({ signedIn: false }) }));
jest.mock("@/features/sandbox/hooks/use-pair-screen", () => ({ usePairScreen: () => mockHooks.pair() }));
jest.mock("@/features/attachments/hooks/use-upload-source", () => ({
  useUploadSource: () => ({ uri: "http://127.0.0.1:7700/v1/uploads/upl/content", headers: { Authorization: "Bearer t" } }),
}));
jest.mock("@/features/sandbox/hooks/use-agent-run-screen", () => ({
  useAgentRunScreen: (id: string) => mockHooks.agentRun(id),
}));
jest.mock("@/features/sandbox/hooks/use-new-agent-run", () => ({
  useNewAgentRun: (projectId: string | null) => mockHooks.newAgentRun(projectId),
}));
jest.mock("@/features/sandbox/hooks/use-build-detail", () => ({ useBuildDetail: (id: string) => mockHooks.build(id) }));
jest.mock("@/features/sandbox/hooks/use-display-session", () => ({ useDisplaySession: () => mockHooks.display() }));
jest.mock("@/features/sandbox/hooks/use-project-detail", () => ({
  useProjectDetail: (id: string, processId: string | null) => mockHooks.project(id, processId),
}));
jest.mock("@/features/host-shell/components/host-project-account", () => ({
  __esModule: true,
  default: ({ workspaceId, projectId }: { workspaceId: string; projectId: string }) => {
    const { Text } = require("react-native");
    return <Text>{`account ${workspaceId} ${projectId}`}</Text>;
  },
}));
const mockIssuesEntry = { openCount: 3, open: jest.fn() };
jest.mock("@/features/machines/hooks/use-project-runtime", () => ({ useProjectRuntime: () => null }));
jest.mock("@/features/sandbox/hooks/use-sandbox-runtime", () => ({ useSandboxRuntime: () => ({ onHost: false, badge: undefined, sandbox: true }) }));
jest.mock("@/features/issues/hooks/use-issues-entry", () => ({ useIssuesEntry: () => mockIssuesEntry }));
jest.mock("@/features/host-shell/hooks/use-host-project", () => ({
  useHostProject: (id: string, enabled: boolean) => mockHooks.hostProject(id, enabled),
}));
jest.mock("@/features/sandbox/hooks/use-new-project", () => ({ useNewProject: () => mockHooks.newProject() }));
jest.mock("@/features/sandbox/hooks/use-terminal-launcher", () => ({
  useTerminalLauncher: (launch: unknown, onCreated: unknown) => mockHooks.launcher(launch, onCreated),
}));
jest.mock("@/features/sandbox/hooks/use-terminal-session", () => ({
  useTerminalSession: (id: string) => mockHooks.terminal(id),
}));

const headerAction = (label: string, onPress = jest.fn()) => ({ id: label, icon: PlusIcon, label, onPress });

function session(overrides: object = {}) {
  return {
    url: "http://127.0.0.1:7700/ui/page#ticket=t",
    origin: "http://127.0.0.1:7700",
    error: null,
    isLoading: false,
    connection: "connected",
    surfaceRef: createRef(),
    handleMessage: jest.fn(),
    handleLoad: jest.fn(),
    handleError: jest.fn(),
    reconnect: jest.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mockParams = {};
  Object.values(mockNav).forEach((fn) => fn.mockClear());
  Object.values(mockHooks).forEach((fn) => fn.mockReset());
  mockHooks.hostProject.mockReturnValue({ kind: "hidden" });
  useSettingsStore.setState({ terminalView: "system" });
});

describe("PairScreen", () => {
  const scanner = { permission: "prompt", requestPermission: jest.fn(async () => undefined), onBarcodeScanned: jest.fn(), rescan: jest.fn() };
  const form = (overrides: object = {}) => ({
    draft: EMPTY_PAIRING_DRAFT,
    errors: {},
    message: null,
    status: "idle",
    setField: jest.fn(),
    applyLink: jest.fn(),
    submit: jest.fn(),
    ...overrides,
  });

  it("offers the scanner and the manual form", async () => {
    const pair = jest.fn();
    mockHooks.pair.mockReturnValue({ nav: mockNav, form: form(), scanner, pair, fromLink: false, canRescan: false });
    await render(<PairScreen />);

    expect(screen.getByText("Scan the pairing code")).toBeOnTheScreen();
    expect(screen.getByText("Or enter it by hand")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Allow camera"));
    expect(scanner.requestPermission).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Add computer"));
    expect(pair).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Back"));
    expect(mockNav.back).toHaveBeenCalled();
  });

  it("warns about links and offers a rescan after an error", async () => {
    mockHooks.pair.mockReturnValue({ nav: mockNav, form: form(), scanner, pair: jest.fn(), fromLink: true, canRescan: false });
    await render(<PairScreen />);
    expect(screen.getByText("Opened from a pairing link")).toBeOnTheScreen();
    expect(screen.getByText("Check the details")).toBeOnTheScreen();
    expect(screen.queryByText("Scan the pairing code")).toBeNull();

    mockHooks.pair.mockReturnValue({
      nav: mockNav,
      form: form({ message: "Not a pairing link", status: "error" }),
      scanner: { ...scanner, permission: "granted" },
      pair: jest.fn(),
      fromLink: false,
      canRescan: true,
    });
    await render(<PairScreen />);
    await fireEvent.press(screen.getByLabelText("Scan again"));
    expect(scanner.rescan).toHaveBeenCalled();
    expect(screen.getByText("Not a pairing link")).toBeOnTheScreen();
  });
});

describe("AgentRunScreen", () => {
  const runChanges = (patch = "") => {
    const files = parsePatch(patch);
    return {
      count: files.length,
      rows: diffRows(files, new Set()),
      empty: files.length === 0,
      truncated: false,
      loading: false,
      refreshing: false,
      error: null,
      refresh: jest.fn(),
      toggle: jest.fn(),
    };
  };
  const runScreen = (overrides: object = {}) => ({
    nav: mockNav,
    run: sampleAgentRun,
    events: sampleAgentRunEvents,
    transcript: toTranscript(sampleAgentRunEvents, { startedAt: sampleAgentRun.startedAt, endedAt: null, running: true }),
    model: "Opus 5.5",
    tab: "agent",
    setTab: jest.fn(),
    changes: runChanges(),
    running: true,
    shells: { shells: [], runningCount: 0, openId: null, logText: "", logLoading: false, toggle: jest.fn() },
    badge: { label: "Running", tone: "info" },
    result: null,
    brief: null,
    canContinue: false,
    composer: chatComposerState(),
    queued: { messages: [], onRemove: jest.fn() },
    history: [],
    fork: { source: null, turns: null, canFork: () => false, newestId: null, start: jest.fn(), cancel: jest.fn() },
    handoff: chatHandoffState(),
    headerActions: [headerAction("Stop run")],
    isLoading: false,
    loadError: null,
    streamError: null,
    cancelError: null,
    syncMenu: { visible: false, options: [], onSelect: jest.fn(), onClose: jest.fn(), onDismissed: jest.fn() },
    toolsMenu: { visible: false, items: [], title: "Open", onClose: jest.fn() },
    syncNotice: null,
    dismissSyncNotice: jest.fn(),
    retry: jest.fn(),
    runs: [],
    canRetryRun: false,
    retryRun: jest.fn(),
    retryingRun: false,
    retryRunError: null,
    ...overrides,
  });

  it("starts a new run for the new route with a normalised project", async () => {
    mockParams = { id: "new", projectId: "Electron-Hello" };
    const selectProject = jest.fn();
    const state = chatComposerState({
      projectId: "electron-hello",
      project: {
        id: "electron-hello",
        label: "electron-hello",
        options: [{ id: "electron-hello", label: "electron-hello" }],
        select: selectProject,
      },
      text: "build it",
      primary: "send",
      canSend: true,
    });
    const selectSuggestion = jest.fn();
    mockHooks.newAgentRun.mockReturnValue({
      nav: mockNav,
      composer: state,
      projectOptions: [{ id: "electron-hello", label: "electron-hello" }],
      greeting: "Hello, Ada\nHow can I help you?",
      suggestions: { visible: true, items: [{ id: "api", label: "Build a REST API" }], select: selectSuggestion },
    });
    await render(<AgentRunScreen />);

    expect(mockHooks.newAgentRun).toHaveBeenCalledWith("electron-hello");
    expect(screen.getByText(/Hello, Ada/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Build a REST API"));
    expect(selectSuggestion).toHaveBeenCalledWith({ id: "api", label: "Build a REST API" });
    await fireEvent.press(screen.getByLabelText("Send"));
    expect(state.send).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("electron-hello"));
    expect(state.openSheet).toHaveBeenCalledWith("project");
    await fireEvent.press(screen.getByLabelText("Auto"));
    expect(state.openSheet).toHaveBeenCalledWith("mode");
    await fireEvent.press(screen.getByLabelText("Attach"));
    expect(state.openSheet).toHaveBeenCalledWith("attach");
  });

  it("streams a running run's events", async () => {
    mockParams = { id: sampleAgentRun.id };
    mockHooks.agentRun.mockReturnValue(runScreen());
    await render(<AgentRunScreen />);

    expect(mockHooks.agentRun).toHaveBeenCalledWith(sampleAgentRun.id);
    expect(screen.getByText(sampleAgentRun.prompt)).toBeOnTheScreen();
    expect(screen.getByText("Starting the build.")).toBeOnTheScreen();
    expect(screen.getByText("Running · Opus 5.5")).toBeOnTheScreen();
    expect(screen.getByText("Working")).toBeOnTheScreen();
    expect(screen.getByTestId("activity-line")).toHaveTextContent("Bash · Build succeeded");
    expect(screen.queryByTestId("run-composer")).toBeNull();
    expect(screen.getByText("You")).toBeOnTheScreen();
  });

  it("says a background shell keeps the run alive and opens its output", async () => {
    const toggle = jest.fn();
    const shell = { id: "b1", command: "bun run dev", running: true };
    mockParams = { id: sampleAgentRun.id };
    mockHooks.agentRun.mockReturnValue(
      runScreen({
        transcript: toTranscript([], { startedAt: sampleAgentRun.startedAt, endedAt: null, running: true, shells: 1 }),
        shells: { shells: [shell], runningCount: 1, openId: "b1", logText: "ready on :3000", logLoading: false, toggle },
      }),
    );
    await render(<AgentRunScreen />);

    expect(screen.getByText("Shell running")).toBeOnTheScreen();
    expect(screen.getByTestId("activity-line")).toHaveTextContent("A background shell is still running.");
    expect(screen.getByText("1 shell running")).toBeOnTheScreen();
    expect(screen.getByText("ready on :3000")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("run-shell-b1"));
    expect(toggle).toHaveBeenCalledWith("b1");
  });

  it("unfolds Claude's steps and switches to the chat's diffs", async () => {
    const setTab = jest.fn();
    mockParams = { id: sampleAgentRun.id };
    mockHooks.agentRun.mockReturnValue(runScreen({ setTab }));
    await render(<AgentRunScreen />);

    expect(screen.queryByText("npx electron-builder --win nsis --x64")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Working/ }));
    expect(screen.getByText("npx electron-builder --win nsis --x64")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "Changes" }));
    expect(setTab).toHaveBeenCalledWith("changes");

    const changes = runChanges("diff --git a/src/main.ts b/src/main.ts\n@@ -1 +1 @@\n-before\n+after\n");
    mockHooks.agentRun.mockReturnValue(runScreen({ tab: "changes", changes }));
    await render(<AgentRunScreen />);
    expect(screen.getByText("src/main.ts")).toBeOnTheScreen();
    expect(screen.getByText("after")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "src/main.ts" }));
    expect(changes.toggle).toHaveBeenCalledWith("src/main.ts");
  });

  it("shows the outcome, a one-line brief, stream problems, a retry and a continue box for a finished run", async () => {
    const retry = jest.fn();
    const retryRun = jest.fn();
    mockParams = { id: sampleAgentRun.id };
    mockHooks.agentRun.mockReturnValue(
      runScreen({
        run: { ...sampleAgentRun, state: "failed", result: "Partial installer", error: "wine crashed" },
        running: false,
        result: "Partial installer",
        brief: "Failed in 5m · 12.3k tokens · 8k in · 4.3k out",
        canContinue: true,
        cancelError: "Cancel failed",
        retry,
        canRetryRun: true,
        showComposer: true,
        retryRun,
        retryRunError: "Couldn't start it again",
      }),
    );
    await render(<AgentRunScreen />);

    await fireEvent.press(screen.getByLabelText("Retry"));
    expect(retryRun).toHaveBeenCalled();
    expect(screen.getByText("Couldn't start it again")).toBeOnTheScreen();

    expect(screen.getByText("Partial installer")).toBeOnTheScreen();
    expect(screen.getByText("wine crashed")).toBeOnTheScreen();
    expect(screen.getByTestId("run-brief")).toHaveTextContent("Failed in 5m · 12.3k tokens · 8k in · 4.3k out");
    expect(screen.getByText("Cancel failed")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Reconnect")).toBeNull();
    expect(screen.getByTestId("run-composer")).toBeOnTheScreen();
    expect(screen.getByLabelText("Record voice message")).toBeOnTheScreen();
  });

  it("offers a Sync menu next to Reload and shows its progress", async () => {
    const sync = jest.fn();
    const onSelect = jest.fn();
    const dismissSyncNotice = jest.fn();
    mockParams = { id: sampleAgentRun.id };
    mockHooks.agentRun.mockReturnValue(
      runScreen({
        running: false,
        headerActions: [headerAction("Reload"), headerAction("Sync", sync)],
        syncMenu: {
          visible: true,
          options: [
            { id: "pull", label: "Sync to host" },
            { id: "discard", label: "Discard changes", description: "No sandbox changes to discard", disabled: true },
          ],
          onSelect,
          onClose: jest.fn(),
          onDismissed: jest.fn(),
        },
        syncNotice: { tone: "success", title: "Synced to host", message: "1 added · 1 modified · 1 deleted" },
        dismissSyncNotice,
      }),
    );
    await render(<AgentRunScreen />);

    expect(screen.getByLabelText("Reload")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Sync"));
    expect(sync).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Sync to host" }));
    expect(onSelect).toHaveBeenCalledWith("pull");
    await fireEvent.press(screen.getByRole("button", { name: /^Discard changes/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Synced to host")).toBeOnTheScreen();
    expect(screen.getByText("1 added · 1 modified · 1 deleted")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(dismissSyncNotice).toHaveBeenCalled();
  });

  it("shows loading and load errors before the run arrives", async () => {
    mockParams = { id: [sampleAgentRun.id, "ignored"] };
    mockHooks.agentRun.mockReturnValue(runScreen({ run: undefined, badge: undefined, events: [] }));
    await render(<AgentRunScreen />);
    expect(screen.getByText("Loading chat…")).toBeOnTheScreen();
    expect(mockHooks.agentRun).toHaveBeenCalledWith(sampleAgentRun.id);

    const retry = jest.fn();
    mockHooks.agentRun.mockReturnValue(runScreen({ run: undefined, badge: undefined, loadError: "Not found", retry }));
    await render(<AgentRunScreen />);
    await fireEvent.press(screen.getByLabelText("Try again"));
    expect(retry).toHaveBeenCalled();
  });
});

describe("BuildScreen", () => {
  const detail = (overrides: object = {}) => ({
    nav: mockNav,
    build: sampleBuild,
    title: "Windows installer",
    subtitle: "electron-hello · Release",
    meta: "5m · 10m ago",
    badge: { label: "Succeeded", tone: "success" },
    active: false,
    isLoading: false,
    error: null,
    retry: jest.fn(),
    logs: { lines: [], state: "closed", exitCode: 0, error: null, reconnect: jest.fn() },
    headerActions: [],
    cancelError: null,
    downloads: { download: jest.fn(), pendingId: null, error: null },
    ...overrides,
  });

  it("lists artifacts of a finished build and downloads them", async () => {
    mockParams = { id: sampleBuild.id };
    const state = detail();
    mockHooks.build.mockReturnValue(state);
    await render(<BuildScreen />);

    expect(mockHooks.build).toHaveBeenCalledWith(sampleBuild.id);
    expect(screen.getByText("5m · 10m ago")).toBeOnTheScreen();
    expect(screen.getByText("No log output.")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Build progress")).toBeNull();
    await fireEvent.press(screen.getByLabelText(`Download ${sampleArtifact.fileName}`));
    expect(state.downloads.download).toHaveBeenCalledWith(sampleArtifact.id);
  });

  it("shows progress and every error while active", async () => {
    mockParams = { id: sampleBuild.id };
    mockHooks.build.mockReturnValue(
      detail({
        build: { ...sampleBuild, state: "running", error: "exit 2", artifacts: [] },
        active: true,
        meta: undefined,
        cancelError: "Cancel refused",
        downloads: { download: jest.fn(), pendingId: null, error: "Download refused" },
      }),
    );
    await render(<BuildScreen />);
    expect(screen.getByLabelText("Build progress")).toBeOnTheScreen();
    expect(screen.getByText("exit 2")).toBeOnTheScreen();
    expect(screen.getByText("Cancel refused")).toBeOnTheScreen();
    expect(screen.getByText("Download refused")).toBeOnTheScreen();
    expect(screen.getByText("Waiting for output…")).toBeOnTheScreen();
  });

  it("shows loading and load errors", async () => {
    mockHooks.build.mockReturnValue(detail({ build: undefined, badge: undefined }));
    await render(<BuildScreen />);
    expect(mockHooks.build).toHaveBeenCalledWith("");
    expect(screen.getByText("Loading build…")).toBeOnTheScreen();

    const retry = jest.fn();
    mockHooks.build.mockReturnValue(detail({ build: undefined, badge: undefined, error: "Gone", retry }));
    await render(<BuildScreen />);
    await fireEvent.press(screen.getByLabelText("Try again"));
    expect(retry).toHaveBeenCalled();
  });
});

describe("DisplayScreen", () => {
  const display = (overrides: object = {}) => ({
    session: session(),
    headerActions: [],
    subtitle: ":1 · 1600×900",
    badge: { label: "Connected", tone: "success" },
    outage: null,
    statusError: null,
    statusLoading: false,
    rechecking: false,
    recheck: jest.fn(),
    ...overrides,
  });
  const CURRENT_TAB = { id: "t1", title: "Vite App", url: "http://localhost:5173/", phoneUrl: "http://100.64.0.1:5173/" };
  const OTHER_TAB = { id: "t2", title: "Docs", url: "https://docs.expo.dev/", phoneUrl: "https://docs.expo.dev/" };
  const browser = (overrides: object = {}) => ({
    summary: { kind: "tabs", current: CURRENT_TAB, others: [OTHER_TAB] },
    loading: false,
    refreshing: false,
    error: null,
    openError: null,
    refresh: jest.fn(),
    open: jest.fn(),
    share: jest.fn(),
    ...overrides,
  });

  const EDITOR = { id: "0x1", title: "Retail App", app: "electron", pid: 42, active: true, minimized: false };
  const TERM = { id: "0x2", title: "", app: "XTerm", pid: 43, active: false, minimized: true };
  const windows = (overrides: object = {}) => ({
    windows: [EDITOR, TERM],
    loading: false,
    refreshing: false,
    error: null,
    actionError: null,
    busyId: null,
    refresh: jest.fn(),
    activate: jest.fn(),
    close: jest.fn(),
    forceQuit: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    injectJavaScript.mockClear();
    useDisplayStore.setState({ inputMode: "trackpad" });
    mockHooks.browser.mockReturnValue(browser());
    mockHooks.windows.mockReturnValue(windows());
  });

  it("hosts the VNC page under a floating bar", async () => {
    mockHooks.display.mockReturnValue(display());
    await render(<DisplayScreen />);
    expect(screen.getByTestId("webview")).toBeOnTheScreen();
    expect(screen.getByText("Connected · :1 · 1600×900")).toBeOnTheScreen();
    for (const label of ["Go back", "Trackpad mode. Switch to touch mode", "Show open windows", "Show the browser's page", "Rotate screen", "Full screen"]) {
      expect(screen.getByLabelText(label)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByLabelText("Go back"));
    expect(mockNav.back).toHaveBeenCalled();
  });

  it("pushes the insets and the input mode into the connected page", async () => {
    mockHooks.display.mockReturnValue(display());
    await render(<DisplayScreen />);
    const scripts = injectJavaScript.mock.calls.map(([script]) => String(script));
    expect(scripts.some((script) => script.includes('t.setInputMode("trackpad")'))).toBe(true);
    expect(scripts.some((script) => script.includes("t.setInsets({"))).toBe(true);
  });

  it("switches and remembers the input mode", async () => {
    mockHooks.display.mockReturnValue(display());
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Trackpad mode. Switch to touch mode"));
    expect(useDisplayStore.getState().inputMode).toBe("touch");
    expect(screen.getByLabelText("Touch mode. Switch to trackpad mode")).toBeOnTheScreen();
    expect(injectJavaScript).toHaveBeenLastCalledWith(expect.stringContaining('t.setInputMode("touch")'));
  });

  it("goes full screen behind a single exit button", async () => {
    mockHooks.display.mockReturnValue(display());
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Full screen"));
    expect(screen.queryByLabelText("Go back")).toBeNull();
    expect(injectJavaScript).toHaveBeenCalledWith(expect.stringContaining('"top":0'));

    await fireEvent.press(screen.getByLabelText("Exit full screen"));
    expect(screen.getByLabelText("Go back")).toBeOnTheScreen();
  });

  it("shows the browser's current page and opens or shares its phone URL", async () => {
    const sheet = browser();
    mockHooks.browser.mockReturnValue(sheet);
    mockHooks.display.mockReturnValue(display());
    await render(<DisplayScreen />);
    expect(mockHooks.browser).toHaveBeenLastCalledWith(false);

    await fireEvent.press(screen.getByLabelText("Show the browser's page"));
    expect(mockHooks.browser).toHaveBeenLastCalledWith(true);
    expect(screen.getByText("Vite App")).toBeOnTheScreen();
    expect(screen.getByText("http://localhost:5173/")).toBeOnTheScreen();
    expect(screen.getByText("http://100.64.0.1:5173/")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Open"));
    expect(sheet.open).toHaveBeenCalledWith(CURRENT_TAB);
    await fireEvent.press(screen.getByLabelText("Share"));
    expect(sheet.share).toHaveBeenCalledWith(CURRENT_TAB);
    await fireEvent.press(screen.getByLabelText("Share Docs"));
    expect(sheet.share).toHaveBeenCalledWith(OTHER_TAB);
  });

  it("lists the sandbox's windows and brings one forward, closes or force quits it", async () => {
    const sheet = windows();
    mockHooks.windows.mockReturnValue(sheet);
    mockHooks.display.mockReturnValue(display());
    await render(<DisplayScreen />);
    expect(mockHooks.windows).toHaveBeenLastCalledWith(false, expect.any(Function));

    await fireEvent.press(screen.getByLabelText("Show open windows"));
    expect(mockHooks.windows).toHaveBeenLastCalledWith(true, expect.any(Function));
    expect(screen.getByText("Retail App")).toBeOnTheScreen();
    expect(screen.getByText("electron · Active")).toBeOnTheScreen();
    expect(screen.getByText("XTerm")).toBeOnTheScreen();
    expect(screen.getByText("XTerm · Minimized")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Bring XTerm to the front"));
    expect(sheet.activate).toHaveBeenCalledWith(TERM);
    await fireEvent.press(screen.getByLabelText("Close Retail App"));
    expect(sheet.close).toHaveBeenCalledWith(EDITOR);
    await fireEvent.press(screen.getByLabelText("Force quit Retail App"));
    expect(sheet.forceQuit).toHaveBeenCalledWith(EDITOR);
  });

  it("shows the windows sheet's empty and error states", async () => {
    mockHooks.display.mockReturnValue(display());
    mockHooks.windows.mockReturnValue(windows({ windows: [] }));
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Show open windows"));
    expect(screen.getByText("No windows open")).toBeOnTheScreen();

    const refresh = jest.fn();
    mockHooks.windows.mockReturnValue(windows({ windows: null, error: "Display :1 is not available", refresh }));
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Show open windows"));
    expect(screen.getByText("Couldn't list the windows")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Try again"));
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a localhost page without a Tailscale address and a browser without debugging", async () => {
    mockHooks.display.mockReturnValue(display());
    mockHooks.browser.mockReturnValue(browser({ summary: { kind: "tabs", current: { ...CURRENT_TAB, phoneUrl: null }, others: [] } }));
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Show the browser's page"));
    expect(screen.getByText(/no Tailscale address/)).toBeOnTheScreen();

    mockHooks.browser.mockReturnValue(browser({ summary: { kind: "unavailable" } }));
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Show the browser's page"));
    expect(screen.getByText("Can't read Chromium's tabs")).toBeOnTheScreen();
  });

  it("explains an outage and rechecks", async () => {
    const recheck = jest.fn();
    mockHooks.display.mockReturnValue(display({ outage: { reason: "vnc", title: "VNC is down", message: "Restart it" }, recheck }));
    await render(<DisplayScreen />);
    await fireEvent.press(screen.getByLabelText("Check again"));
    expect(recheck).toHaveBeenCalled();
    expect(screen.queryByTestId("webview")).toBeNull();
  });

  it("reports an unreachable display only when no page is open", async () => {
    mockHooks.display.mockReturnValue(display({ statusError: "Can't reach", session: session({ url: null }) }));
    await render(<DisplayScreen />);
    expect(screen.getByText("Couldn't reach the display")).toBeOnTheScreen();

    mockHooks.display.mockReturnValue(display({ statusError: "Can't reach" }));
    await render(<DisplayScreen />);
    expect(screen.getByTestId("webview")).toBeOnTheScreen();
  });
});

describe("ProjectScreen", () => {
  const syncAction = (id: "get" | "revert" | "discard", detail: string, disabled = false) => ({
    ...SYNC_ACTIONS[id],
    detail,
    disabled,
    onPress: jest.fn(),
  });
  const sheetView = (mode: SyncSheetMode, showForce = false) => ({
    ...describeSyncSheet(mode, { changes: discardableChanges, selected: 2, showForce }),
    icon: SYNC_ACTIONS[mode].icon,
  });
  const discardableChanges = sampleSyncChanges.changes.map((change) => ({ ...change, discardable: change.kind !== "deleted" }));
  const syncState = (overrides: object = {}) => ({
    loading: false,
    loadError: null,
    actionError: null,
    notice: null,
    dismissNotice: jest.fn(),
    host: "Tesseract on workstation · online",
    empty: null,
    changes: sampleSyncChanges.changes,
    summary: "3 files · 1 added · 1 modified · 1 deleted",
    files: sampleSyncChanges.changes,
    fileToggleLabel: null,
    toggleExpanded: jest.fn(),
    canSync: true,
    syncing: false,
    actions: [
      syncAction("get", "Copy what changed on your computer into the sandbox"),
      syncAction("revert", "Restore the host files from the snapshot taken before the last sync"),
      syncAction("discard", SYNC_COPY.notDiscardable, true),
    ],
    sheetOpen: false,
    sheet: sheetView("pull"),
    openSheet: jest.fn(),
    closeSheet: jest.fn(),
    selected: new Set<string>(),
    toggleFile: jest.fn(),
    force: false,
    setForce: jest.fn(),
    submitting: false,
    canSubmit: true,
    submit: jest.fn(),
    requests: [{ id: sampleSyncRequest.id, view: describeSyncRequest(sampleSyncRequest) }],
    cancel: jest.fn(),
    cancellingId: null,
    ...overrides,
  });
  const detail = (overrides: object = {}) => ({
    nav: mockNav,
    project: sampleProject,
    isLoading: false,
    error: null,
    retry: jest.fn(),
    headerActions: [headerAction("Ask AI"), headerAction("Shell")],
    git: sampleGitDetails,
    scripts: [{ script: "start", command: "npm run start", bookmarked: false }],
    toggleBookmark: jest.fn(),
    preferDisplay: true,
    runScript: jest.fn(),
    runningScript: null,
    targets: buildTargetOptions(["electron-windows"]),
    build: jest.fn(),
    buildingTarget: null,
    sites: [],
    siteFor: jest.fn(() => undefined),
    openSite: jest.fn(),
    siteError: null,
    processes: [sampleProcess],
    stopProcess: jest.fn(),
    stoppingId: null,
    logsOpen: jest.fn(() => false),
    toggleLogs: jest.fn(),
    logs: { lines: [], state: "idle", exitCode: undefined, error: null, reconnect: jest.fn() },
    builds: [sampleBuild],
    artifacts: [sampleArtifact],
    downloads: { download: jest.fn(), pendingId: null, error: null },
    sync: syncState(),
    claudeAccount: claudeAccountState(),
    properties: [
      { id: "stack", label: "Stack", icon: CubeIcon, value: "Electron · npm" },
      { id: "storage", label: "Storage", icon: CubeIcon, value: "1.5 MB", onPress: jest.fn() },
      { id: "files", label: "Files", icon: CubeIcon, value: "Browse", onPress: jest.fn() },
    ],
    storage: storageState(),
    renameSheet: { visible: false, name: "", setName: jest.fn(), hint: "", error: null, saving: false, save: jest.fn(), close: jest.fn() },
    appRuns: appRunsState(),
    onHost: false,
    hostNotice: null,
    runtimeBadge: undefined,
    gitActions: {
      openMenu: jest.fn(),
      error: null,
      sheets: {
        menuVisible: false,
        options: [],
        closeMenu: jest.fn(),
        select: jest.fn(),
        commitVisible: false,
        closeCommit: jest.fn(),
        message: "",
        setMessage: jest.fn(),
        commit: jest.fn(),
        pending: null,
      },
    },
    chats: chatsState(),
    actionError: null,
    ...overrides,
  });
  const STORAGE = {
    projectId: sampleProject.id,
    totalBytes: 1_572_864,
    sourceBytes: 524_288,
    entries: [
      { category: "dependencies" as const, sizeBytes: 1_048_576, paths: ["node_modules"] },
      { category: "builds" as const, sizeBytes: 0, paths: [] },
      { category: "caches" as const, sizeBytes: 0, paths: [] },
    ],
    measuredAt: "2026-10-09T10:00:00.000Z",
  };
  const storageState = (overrides: object = {}) => ({
    chipLabel: "1.5 MB",
    open: false,
    show: jest.fn(),
    close: jest.fn(),
    subtitle: "1.5 MB",
    rows: storageRows(STORAGE),
    loading: false,
    error: null,
    retry: jest.fn(),
    canClearAll: true,
    clear: jest.fn(),
    clearAll: jest.fn(),
    clearingCategory: null,
    clearError: null,
    clearedMessage: null,
    ...overrides,
  });
  const chatsState = (overrides: object = {}) => ({
    running: [] as Conversation[],
    recent: [] as Conversation[],
    now: Date.parse(sampleClaudeSession.lastActiveAt),
    framework: undefined,
    loading: false,
    error: null,
    retry: jest.fn(),
    open: jest.fn(),
    newChat: jest.fn(),
    viewAll: jest.fn(),
    ...overrides,
  });
  const appRunsState = () => ({
    entries: [],
    loading: false,
    error: null,
    start: jest.fn(),
    startingTarget: null,
    stop: jest.fn(),
    stoppingId: null,
    runAction: jest.fn(),
    pendingAction: null,
    open: jest.fn(),
    deeplinkFailureFor: () => null,
    copyManifest: { copied: false, copy: jest.fn(), canCopy: true },
    emulator: null,
    setupEmulator: jest.fn(),
  });
  const claudeAccountState = (overrides: object = {}) => ({
    visible: true,
    summary: "Default (claude) · dev@example.com · Example · Max",
    canChoose: true,
    saving: false,
    error: null,
    sheetOpen: false,
    open: jest.fn(),
    close: jest.fn(),
    options: projectAccountOptions(sampleClaudeAccountList),
    selectedId: DEFAULT_ACCOUNT_CHOICE,
    select: jest.fn(),
    ...overrides,
  });

  it("wires scripts, builds, processes, recent builds and artifacts", async () => {
    mockParams = { id: sampleProject.id, process: sampleProcess.id };
    const state = detail();
    mockHooks.project.mockReturnValue(state);
    await render(<ProjectScreen />);

    expect(mockHooks.project).toHaveBeenCalledWith(sampleProject.id, sampleProcess.id);
    await fireEvent.press(screen.getByLabelText("Run start"));
    expect(state.runScript).toHaveBeenCalledWith("start", true);
    await fireEvent.press(screen.getByLabelText(`Stop ${sampleProcess.name}`));
    expect(state.stopProcess).toHaveBeenCalledWith(sampleProcess.id);
    await fireEvent.press(screen.getByLabelText("Logs"));
    expect(state.toggleLogs).toHaveBeenCalledWith(sampleProcess.id, "process");
    await fireEvent.press(screen.getByTestId("project-tabs-builds"));
    await fireEvent.press(screen.getByLabelText("Build Windows installer"));
    expect(state.build).toHaveBeenCalledWith("electron-windows", "debug");
    await fireEvent.press(screen.getByLabelText(/^Windows installer, electron-hello/));
    expect(mockNav.build).toHaveBeenCalledWith(sampleBuild.id);
    await fireEvent.press(screen.getByLabelText(`Download ${sampleArtifact.fileName}`));
    expect(state.downloads.download).toHaveBeenCalledWith(sampleArtifact.id);
  });

  it("shows project properties, header actions and the storage sheet", async () => {
    mockParams = { id: sampleProject.id };
    const state = detail({ storage: storageState({ open: true, clearError: "Stop process dev in project electron-hello first" }) });
    mockHooks.project.mockReturnValue(state);
    await render(<ProjectScreen />);
    expect(screen.getByText("Electron · npm")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("1.5 MB"));
    expect(state.properties[1]!.onPress).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Browse"));
    expect(state.properties[2]!.onPress).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Ask AI"));
    expect(state.headerActions[0]!.onPress).toHaveBeenCalled();
    expect(screen.getByText("Stop process dev in project electron-hello first")).toBeOnTheScreen();
    expect(screen.getByText("node_modules")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Clear Dependencies"));
    expect(state.storage.clear).toHaveBeenCalledWith("dependencies");
    expect(screen.queryByLabelText("Clear Builds")).toBeNull();
    await fireEvent.press(screen.getByText("Clear all"));
    expect(state.storage.clearAll).toHaveBeenCalled();
  });

  it("opens the project's issues with the open count", async () => {
    mockParams = { id: sampleProject.id };
    mockHooks.project.mockReturnValue(detail());
    await render(<ProjectScreen />);

    expect(screen.getByTestId("project-issues")).toHaveTextContent(/Issues.*3/);
    await fireEvent.press(screen.getByTestId("project-issues"));
    expect(mockIssuesEntry.open).toHaveBeenCalled();
  });

  it("lists the project's chats and starts a new one", async () => {
    mockParams = { id: sampleProject.id };
    const sessions = Array.from({ length: 6 }, (_, index) => ({
      ...sampleClaudeSession,
      sessionId: `session-${index}`,
      title: `Chat ${index}`,
      agentRunId: null,
    }));
    const live = { ...sampleAgentRun, id: "run_live", sessionId: null, state: "running" as const, prompt: "Fix the dots", endedAt: null };
    const items = buildConversations({ sessions, runs: [live] });
    const chats = chatsState({ running: items.filter((item) => item.state === "running"), recent: items.filter((item) => item.state !== "running") });
    mockHooks.project.mockReturnValue(detail({ chats }));
    await render(<ProjectScreen />);

    expect(screen.getByText("Running now  1")).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Fix the dots, Running/)).toBeOnTheScreen();
    expect(screen.queryByText("Chat 5")).toBeNull();
    await fireEvent.press(screen.getByLabelText(/^Chat 0/));
    expect(chats.open).toHaveBeenCalledWith(expect.objectContaining({ id: "session-0" }));
    await fireEvent.press(screen.getByLabelText("View all"));
    expect(chats.viewAll).toHaveBeenCalled();

    const empty = chatsState();
    mockHooks.project.mockReturnValue(detail({ chats: empty }));
    await render(<ProjectScreen />);
    expect(screen.getByText("No chats about this project yet.")).toBeOnTheScreen();
    expect(screen.queryByLabelText("View all")).toBeNull();
    await fireEvent.press(screen.getByLabelText("New chat"));
    expect(empty.newChat).toHaveBeenCalled();
  });

  it("offers Claude chat, a shell and git on the project's copy on this computer", async () => {
    mockParams = { id: sampleProject.id };
    mockHooks.project.mockReturnValue(detail());
    const git = {
      menuVisible: false,
      options: [],
      openMenu: jest.fn(),
      closeMenu: jest.fn(),
      select: jest.fn(),
      commitVisible: false,
      closeCommit: jest.fn(),
      message: "",
      setMessage: jest.fn(),
      commit: jest.fn(),
      pending: null,
    };
    const ready = { kind: "ready", workspaceId: "sbx_ws", folder: "app", path: "/home/me/app", claude: jest.fn(), shell: jest.fn(), git, notice: null, dismissNotice: jest.fn() };
    mockHooks.hostProject.mockReturnValue(ready);
    await render(<ProjectScreen />);
    expect(mockHooks.hostProject).toHaveBeenCalledWith(sampleProject.id, true);
    expect(screen.getByText("This computer")).toBeOnTheScreen();
    expect(screen.getByText("/home/me/app")).toBeOnTheScreen();
    expect(screen.getByText(`account sbx_ws ${sampleProject.id}`)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Agent"));
    expect(ready.claude).toHaveBeenCalled();
    await fireEvent.press(screen.getAllByLabelText("Shell").at(-1)!);
    expect(ready.shell).toHaveBeenCalled();
    await fireEvent.press(screen.getAllByLabelText("Git").at(-1)!);
    expect(git.openMenu).toHaveBeenCalled();

    const connect = jest.fn();
    mockHooks.hostProject.mockReturnValue({ kind: "connect", connect });
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByLabelText("Open"));
    expect(connect).toHaveBeenCalled();
  });

  it("shows the project's Claude account and opens the picker", async () => {
    mockParams = { id: sampleProject.id };
    const account = claudeAccountState();
    mockHooks.project.mockReturnValue(detail({ claudeAccount: account }));
    await render(<ProjectScreen />);

    expect(screen.getByText("Default (claude) · dev@example.com · Example · Max")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("project-claude-account-row"));
    expect(account.open).toHaveBeenCalled();

    mockHooks.project.mockReturnValue(detail({ claudeAccount: claudeAccountState({ visible: false }) }));
    await render(<ProjectScreen />);
    expect(screen.queryByTestId("project-claude-account")).toBeNull();
  });

  it("shows empty sections, inline logs and errors", async () => {
    mockParams = { id: sampleProject.id };
    mockHooks.project.mockReturnValue(
      detail({
        project: { ...sampleProject, git: null },
        scripts: [],
        targets: [],
        processes: [sampleProcess],
        logsOpen: jest.fn((id: string | undefined, host: string) => id === sampleProcess.id && host === "process"),
        logs: { lines: [], state: "open", exitCode: undefined, error: "Log stream closed", reconnect: jest.fn() },
        builds: [],
        artifacts: [],
        actionError: "Build refused",
      }),
    );
    await render(<ProjectScreen />);

    expect(mockHooks.project).toHaveBeenCalledWith(sampleProject.id, null);
    expect(screen.getByText("Build refused")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("project-tabs-git"));
    expect(screen.getByText("This folder is not a git repository.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("project-tabs-run"));
    expect(screen.getByText("No package scripts found.")).toBeOnTheScreen();
    expect(screen.getByText("Log stream closed")).toBeOnTheScreen();
    expect(screen.getByLabelText("Hide logs")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("project-tabs-builds"));
    expect(screen.getByText("No build targets detected.")).toBeOnTheScreen();
    expect(screen.getByText("No artifacts yet.")).toBeOnTheScreen();
    expect(screen.queryByText("Recent builds")).toBeNull();
  });

  it("lists the project's websites and opens them in the browser", async () => {
    mockParams = { id: sampleProject.id };
    const state = detail({ sites: [TEST_SITE], siteFor: jest.fn(() => TEST_SITE), siteError: "Can't open that link" });
    mockHooks.project.mockReturnValue(state);
    await render(<ProjectScreen />);

    expect(screen.getByTestId("project-sites")).toBeOnTheScreen();
    expect(screen.getByText(TEST_SITE.url!)).toBeOnTheScreen();
    expect(screen.getByText("Can't open that link")).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByLabelText("Open :5173 in browser")[0]);
    expect(state.openSite).toHaveBeenCalledWith(TEST_SITE.url);
    await fireEvent.press(screen.getByTestId("project-tabs-run"));
    expect(screen.getByLabelText("Open :5173 in browser")).toBeOnTheScreen();
    expect(state.siteFor).toHaveBeenCalledWith(sampleProcess.id);
  });

  it("hides the websites section when nothing listens", async () => {
    mockParams = { id: sampleProject.id };
    mockHooks.project.mockReturnValue(detail());
    await render(<ProjectScreen />);
    expect(screen.queryByTestId("project-sites")).toBeNull();
  });

  it("shows a download error above the artifacts", async () => {
    mockParams = { id: sampleProject.id };
    mockHooks.project.mockReturnValue(detail({ downloads: { download: jest.fn(), pendingId: sampleArtifact.id, error: "Download refused" } }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByTestId("project-tabs-builds"));
    expect(screen.getByText("Download refused")).toBeOnTheScreen();
    expect(screen.getByLabelText(`Download ${sampleArtifact.fileName}`).props.accessibilityState.busy).toBe(true);
  });

  it("lists sync-back changes and opens the confirm sheet", async () => {
    mockParams = { id: sampleProject.id };
    const sync = syncState({ fileToggleLabel: "Show all 12 files" });
    mockHooks.project.mockReturnValue(detail({ sync }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByTestId("project-tabs-sync"));

    expect(screen.getByTestId("project-sync")).toBeOnTheScreen();
    expect(screen.getByText("Tesseract on workstation · online")).toBeOnTheScreen();
    expect(screen.getByText(sync.summary)).toBeOnTheScreen();
    expect(screen.getByLabelText("added src/new-file.ts")).toBeOnTheScreen();
    expect(screen.getByText(/^Synced 3 files/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Show all 12 files"));
    expect(sync.toggleExpanded).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Sync to host"));
    expect(sync.openSheet).toHaveBeenCalledWith("pull");
    await fireEvent.press(screen.getByLabelText(/^Sync from host, Copy what changed/));
    expect(sync.actions[0].onPress).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText(/^Revert last sync, /));
    expect(sync.actions[1].onPress).toHaveBeenCalled();
    expect(screen.getByLabelText(`Discard changes, ${SYNC_COPY.notDiscardable}`)).toBeDisabled();
  });

  it("selects files to discard and shows the discard result", async () => {
    mockParams = { id: sampleProject.id };
    const sync = syncState({
      sheetOpen: true,
      sheet: sheetView("discard"),
      selected: new Set(["src/main.ts"]),
      notice: { tone: "success", title: "Discarded sandbox changes", message: "1 file back to the last synced version" },
    });
    mockHooks.project.mockReturnValue(detail({ sync }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByTestId("project-tabs-sync"));

    expect(screen.getByText("Discarded sandbox changes")).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "modified src/main.ts" })).toBeChecked();
    await fireEvent.press(screen.getByRole("checkbox", { name: "added src/new-file.ts" }));
    expect(sync.toggleFile).toHaveBeenCalledWith("src/new-file.ts");
    expect(screen.queryByRole("checkbox", { name: "deleted README.old.md" })).toBeNull();
    await fireEvent.press(screen.getByLabelText("Discard 2 files"));
    expect(sync.submit).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Dismiss"));
    expect(sync.dismissNotice).toHaveBeenCalled();
  });

  it("confirms a sync with the force toggle after conflicts", async () => {
    mockParams = { id: sampleProject.id };
    const sync = syncState({ sheetOpen: true, sheet: sheetView("pull", true) });
    mockHooks.project.mockReturnValue(detail({ sync }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByTestId("project-tabs-sync"));

    expect(screen.getByTestId("sync-confirm-sheet")).toBeOnTheScreen();
    await fireEvent(screen.getByLabelText("Overwrite host edits"), "valueChange", true);
    expect(sync.setForce).toHaveBeenCalledWith(true);
    await fireEvent.press(screen.getByLabelText("Sync 3 files"));
    expect(sync.submit).toHaveBeenCalled();
  });

  it("shows pending requests with cancel, conflicts and empty states", async () => {
    mockParams = { id: sampleProject.id };
    const pending = { ...sampleSyncRequest, id: "sync_pending", status: "pending" as const, result: null };
    const failed = {
      ...sampleSyncRequest,
      id: "sync_failed",
      status: "failed" as const,
      error: "1 file changed on the host",
      result: { added: 0, modified: 0, deleted: 0, conflicts: ["src/main.ts"], snapshotId: null, hostPath: null },
    };
    const sync = syncState({
      empty: "up-to-date",
      changes: [],
      files: [],
      canSync: false,
      actions: [
        syncAction("get", SYNC_COPY.inProgress, true),
        syncAction("revert", SYNC_COPY.inProgress, true),
        syncAction("discard", SYNC_COPY.nothingToDiscard, true),
      ],
      requests: [pending, failed].map((request) => ({ id: request.id, view: describeSyncRequest(request) })),
    });
    mockHooks.project.mockReturnValue(detail({ sync }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByTestId("project-tabs-sync"));

    expect(screen.getByText(SYNC_COPY.upToDate)).toBeOnTheScreen();
    expect(screen.queryByLabelText("Sync to host")).toBeNull();
    expect(screen.getByLabelText(`Revert last sync, ${SYNC_COPY.inProgress}`)).toBeDisabled();
    expect(screen.getByText(SYNC_COPY.pending)).toBeOnTheScreen();
    expect(screen.getByText("1 file changed on the host")).toBeOnTheScreen();
    expect(screen.getByText("src/main.ts")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Cancel Sync all changes"));
    expect(sync.cancel).toHaveBeenCalledWith("sync_pending");

    mockHooks.project.mockReturnValue(detail({ sync: syncState({ empty: "never-pushed", changes: [], files: [], requests: [] }) }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByTestId("project-tabs-sync"));
    expect(screen.getByText(SYNC_COPY.neverPushed)).toBeOnTheScreen();
  });

  it("shows loading and load errors", async () => {
    mockHooks.project.mockReturnValue(detail({ project: undefined }));
    await render(<ProjectScreen />);
    expect(screen.getByText("Loading project…")).toBeOnTheScreen();

    const retry = jest.fn();
    mockHooks.project.mockReturnValue(detail({ project: undefined, error: "No such project", retry }));
    await render(<ProjectScreen />);
    await fireEvent.press(screen.getByLabelText("Try again"));
    expect(retry).toHaveBeenCalled();
    await fireEvent.press(screen.getAllByLabelText("Back").at(-1)!);
    expect(mockNav.back).toHaveBeenCalled();
  });
});

describe("ProjectScreen on direct access", () => {
  it("offers no sync tab", () => {
    expect(projectTabs(true).map(({ value }) => value)).not.toContain("sync");
    expect(projectTabs(false).map(({ value }) => value)).toContain("sync");
  });
});

describe("NewProjectScreen", () => {
  it("renders the new project form", async () => {
    mockHooks.newProject.mockReturnValue({
      nav: mockNav,
      onHost: false,
      mode: "create",
      modes: [],
      selectMode: jest.fn(),
      form: {
        draft: { name: "", gitUrl: "", branch: "" },
        errors: {},
        setField: jest.fn(),
        submit: jest.fn(),
        submitting: false,
        submitLabel: "Create project",
        locationHint: "hint",
        error: null,
      },
      clone: null,
    });
    await render(<NewProjectScreen />);
    expect(screen.getByText("New project")).toBeOnTheScreen();
  });
});

describe("TerminalScreen", () => {
  it("launches a new session of the requested kind and replaces the route when created", async () => {
    mockParams = { id: "new", kind: "claude", projectId: "electron-hello" };
    mockHooks.launcher.mockReturnValue({ error: null, isCreating: true, retry: jest.fn() });
    await render(<TerminalScreen />);

    const [launch, onCreated] = mockHooks.launcher.mock.calls[0] as [unknown, (terminal: { id: string }) => void];
    expect(launch).toEqual({ kind: "claude", projectId: "electron-hello" });
    expect(screen.getByText("Starting the session…")).toBeOnTheScreen();
    onCreated({ id: "trm_new" });
    expect(mockNav.replaceWithTerminal).toHaveBeenCalledWith("trm_new");
  });

  it("offers a retry when the session cannot start", async () => {
    mockParams = { id: "new", kind: "bogus" };
    const retry = jest.fn();
    mockHooks.launcher.mockReturnValue({ error: "pty limit", isCreating: false, retry });
    await render(<TerminalScreen />);

    expect(mockHooks.launcher.mock.calls[0][0]).toEqual({ kind: "shell" });
    expect(screen.getByText("pty limit")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Try again"));
    expect(retry).toHaveBeenCalled();
  });

  it("hosts an existing session with its close error", async () => {
    mockParams = { id: "trm_1" };
    mockHooks.terminal.mockReturnValue({
      nav: mockNav,
      session: session(),
      headerActions: [headerAction("Reconnect")],
      title: "bash",
      subtitle: "/workspace",
      badge: { label: "Connected", tone: "success" },
      closeError: "Close refused",
    });
    await render(<TerminalScreen />);

    expect(mockHooks.terminal).toHaveBeenCalledWith("trm_1");
    expect(screen.getByText("bash")).toBeOnTheScreen();
    expect(screen.getByText("Close refused")).toBeOnTheScreen();
    expect(screen.getByTestId("webview")).toBeOnTheScreen();
  });

  it("switches between the custom terminal and the system one", async () => {
    mockParams = { id: "trm_1" };
    useSettingsStore.setState({ terminalView: "custom" });
    const page = session();
    mockHooks.terminal.mockReturnValue({
      nav: mockNav,
      session: page,
      headerActions: [],
      title: "bash",
      subtitle: undefined,
      badge: { label: "Connected", tone: "success" },
      closeError: null,
    });
    await render(<TerminalScreen />);

    expect(screen.getByTestId("native-terminal")).toBeOnTheScreen();
    expect(screen.queryByTestId("webview")).toBeNull();

    await fireEvent.press(screen.getByTestId("terminal-view-system"));
    expect(screen.getByTestId("webview")).toBeOnTheScreen();
    expect(screen.queryByTestId("native-terminal")).toBeNull();
    expect(page.reconnect).toHaveBeenCalled();
    expect(useSettingsStore.getState().terminalView).toBe("system");
  });

  it("omits the footer without a close error", async () => {
    mockParams = { id: "trm_1" };
    mockHooks.terminal.mockReturnValue({
      nav: mockNav,
      session: session({ url: null, isLoading: true }),
      headerActions: [],
      title: "Terminal",
      subtitle: undefined,
      badge: { label: "Loading", tone: "neutral" },
      closeError: null,
    });
    await render(<TerminalScreen />);
    expect(screen.getByText("Opening the terminal…")).toBeOnTheScreen();
  });
});
