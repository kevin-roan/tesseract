import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";
import type { AgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleClaudeAccountList, sampleProject, sampleStatus } from "@tesseract/protocol/fixtures";

import RunFeed from "@/features/sandbox/components/run-feed";
import { useAgentRunScreen, type AgentRunScreenState } from "@/features/sandbox/hooks/use-agent-run-screen";
import type { AgentRunStream } from "@/features/sandbox/hooks/use-agent-run-stream";
import SettingsView from "@/features/settings/components/settings-view";
import { isSpeechAvailable, speechPlayer } from "@/features/speech/services/speech-player";
import { IDLE_SPEECH, useSpeechStore } from "@/features/speech/store/speech-store";
import { LEAVE_GRACE_MS } from "@/features/speech/utils/viewers";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

const first: AgentRun = { ...sampleAgentRun, id: "run_1", sessionId: "sess-1", resumedSessionId: null, state: "succeeded", startedAt: "2026-09-23T10:00:00.000Z", endedAt: "2026-09-23T10:01:00.000Z", result: "First reply." };
const second: AgentRun = { ...first, id: "run_2", resumedSessionId: "sess-1", startedAt: "2026-09-23T10:02:00.000Z", endedAt: "2026-09-23T10:03:00.000Z", result: "Second reply." };
let mockRuns: Record<string, AgentRun> = {};

jest.mock("@/features/speech/services/speech-player", () => ({
  isSpeechAvailable: jest.fn(() => true),
  listVoices: jest.fn(async () => []),
  speechPlayer: { play: jest.fn(), toggle: jest.fn(), pause: jest.fn(), resume: jest.fn(), stop: jest.fn(), skip: jest.fn() },
}));
jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  usePathname: () => "/",
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@/features/attachments/hooks/use-upload-source", () => ({ useUploadSource: () => null }));
jest.mock("@/features/account/hooks/use-account-entry", () => ({ useAccountEntry: () => ({ title: "Account", open: jest.fn() }) }));
jest.mock("@/features/network/hooks/use-network-entry", () => ({ useNetworkEntry: () => ({ title: "Network", open: jest.fn() }) }));
jest.mock("@/features/claude-account/hooks/use-claude-account-entry", () => ({ useClaudeAccountEntry: () => ({ title: "Claude", open: jest.fn() }) }));
jest.mock("@/features/host-shell/hooks/use-host-entry", () => ({ useHostEntry: () => ({ title: "Host", open: jest.fn() }) }));
jest.mock("@/features/sandbox/hooks/use-agent-run-stream", () => ({
  useAgentRunStream: (id: string): AgentRunStream => ({
    run: mockRuns[id],
    events: [],
    state: "open",
    error: null,
    loadError: null,
    isLoading: !mockRuns[id],
    eventsLoaded: true,
    reconnect: jest.fn(),
  }),
}));

const client = {
  listProjects: jest.fn(async () => [sampleProject]),
  listAgentRuns: jest.fn(async () => [first]),
  status: jest.fn(async () => sampleStatus),
  getAgentRunChanges: jest.fn(async () => ({ patch: "", truncated: false })),
  opencodeModels: jest.fn(async () => ({ available: false, models: [], efforts: {} })),
  claudeAccounts: jest.fn(async () => sampleClaudeAccountList),
};
const wrapper = () => createWrapper(createTestQueryClient());
const pass = () => act(async () => new Promise((resolve) => setTimeout(resolve, LEAVE_GRACE_MS + 50)));

beforeEach(() => {
  jest.clearAllMocks();
  resetSandboxState();
  seedActiveSandbox();
  mockRuns = { run_1: first };
  (TesseractClient as unknown as jest.Mock).mockImplementation(() => client);
  useSpeechStore.setState(IDLE_SPEECH);
});

describe("reading in a chat", () => {
  it("goes on across tabs and turns, and stops on leaving", async () => {
    const onSwitch = jest.fn();
    const { result, rerender, unmount } = await renderHook(({ id }: { id: string }) => useAgentRunScreen(id, onSwitch), {
      wrapper: wrapper(),
      initialProps: { id: "run_1" },
    });
    await waitFor(() => expect(client.listAgentRuns).toHaveBeenCalled());
    await act(async () => useSpeechStore.setState({ activeId: "run_1", status: "speaking" }));

    await act(async () => result.current.setTab("changes"));
    await pass();
    await rerender({ id: "run_2" });
    await pass();
    mockRuns = { run_1: first, run_2: second };
    await rerender({ id: "run_2" });
    await waitFor(() => expect(result.current.history.map(({ id }) => id)).toEqual(["run_1"]));
    await pass();
    expect(speechPlayer.stop).not.toHaveBeenCalled();

    await unmount();
    await pass();
    expect(speechPlayer.stop).toHaveBeenCalledTimes(1);
  });

  it("offers copy then speaker under the reply, and the bar below the list", async () => {
    let state!: AgentRunScreenState;
    const Feed = () => {
      state = useAgentRunScreen("run_1", jest.fn());
      return <RunFeed screen={state} />;
    };
    await render(<Feed />, { wrapper: wrapper() });
    const ids = screen.getAllByRole("button").map((button) => button.props.testID);
    expect(ids.indexOf("run-speak-reply")).toBe(ids.indexOf("run-copy-reply") + 1);
    expect(screen.queryByTestId("speech-bar")).toBeNull();
    await act(async () => useSpeechStore.setState({ activeId: "run_1", status: "speaking" }));
    expect(screen.getByTestId("speech-bar")).toBeOnTheScreen();
    expect(state.reply).toBe("First reply.");
  });
});

describe("the settings row", () => {
  it("opens the controls, and is hidden without speech", async () => {
    const view = await render(<SettingsView />, { wrapper: wrapper() });
    await fireEvent.press(screen.getByTestId("profile-read-aloud"));
    expect(screen.getByTestId("speech-sheet")).toBeOnTheScreen();
    await view.unmount();
    jest.mocked(isSpeechAvailable).mockReturnValue(false);
    await render(<SettingsView />, { wrapper: wrapper() });
    expect(screen.queryByTestId("profile-read-aloud")).toBeNull();
  });
});
