import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";
import type { AgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleClaudeAccountList, sampleClaudeSession, sampleProject, sampleStatus } from "@tesseract/protocol/fixtures";

import { useResumeChat } from "@/features/chats/hooks/use-resume-chat";
import RunFeed from "@/features/sandbox/components/run-feed";
import RunFooter from "@/features/sandbox/components/run-footer";
import { useAgentRunScreen } from "@/features/sandbox/hooks/use-agent-run-screen";
import type { AgentRunStream } from "@/features/sandbox/hooks/use-agent-run-stream";
import { useRetryAgentRun } from "@/features/sandbox/hooks/use-retry-agent-run";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "./helpers";

const first: AgentRun = {
  ...sampleAgentRun,
  id: "run_1",
  prompt: "First prompt",
  sessionId: "sess-1",
  resumedSessionId: null,
  forkedFromSessionId: null,
  forkedFromRunId: null,
  state: "succeeded",
  startedAt: "2026-09-23T10:00:00.000Z",
  endedAt: "2026-09-23T10:01:00.000Z",
  result: "First reply.",
};
const second: AgentRun = { ...first, id: "run_2", prompt: "Second prompt", resumedSessionId: "sess-1", state: "running", startedAt: "2026-09-23T10:02:00.000Z", endedAt: null, result: null };
const forked: AgentRun = { ...first, id: "run_f", sessionId: null, forkedFromSessionId: "sess-1", forkedFromRunId: "run_1", state: "failed", startedAt: "2026-09-23T10:05:00.000Z", result: null };
let mockRuns: Record<string, AgentRun> = {};

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  usePathname: () => "/",
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@/features/attachments/hooks/use-upload-source", () => ({ useUploadSource: () => null }));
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
  startAgentRun: jest.fn(),
  listProjects: jest.fn(async () => [sampleProject]),
  listAgentRuns: jest.fn(),
  getAgentRun: jest.fn(async () => ({ ...first, events: [] })),
  sessions: jest.fn(async () => [{ ...sampleClaudeSession, sessionId: "sess-1", agentRunId: null }]),
  status: jest.fn(async () => sampleStatus),
  getAgentRunChanges: jest.fn(async () => ({ patch: "", truncated: false })),
  opencodeModels: jest.fn(async () => ({ available: false, models: [], efforts: {} })),
  claudeAccounts: jest.fn(async () => ({ ...sampleClaudeAccountList, accounts: sampleClaudeAccountList.accounts.slice(0, 1) })),
};
const wrapper = () => createWrapper(createTestQueryClient());
const onSwitch = jest.fn();

const Chat = ({ id }: { id: string }) => {
  const state = useAgentRunScreen(id, onSwitch);
  return (
    <>
      <RunFeed screen={state} />
      <RunFooter screen={state} />
    </>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  resetSandboxState();
  seedActiveSandbox();
  mockRuns = { run_1: first, run_2: second };
  client.listAgentRuns.mockResolvedValue([second, first]);
  client.startAgentRun.mockResolvedValue({ ...forked, state: "running" });
  (TesseractClient as unknown as jest.Mock).mockImplementation(() => client);
});

describe("forking a chat", () => {
  it("drafts a fork from an earlier reply while the newest turn runs, and only sending starts it", async () => {
    await render(<Chat id="run_2" />, { wrapper: wrapper() });
    await fireEvent.press(await screen.findByTestId("turn-run_1-fork"));

    expect(screen.getByTestId("fork-notice")).toBeOnTheScreen();
    expect(screen.getByText("First prompt")).toBeOnTheScreen();
    expect(screen.queryByText("Second prompt")).toBeNull();
    expect(client.startAgentRun).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText("Message the new chat…"), "try it differently");
    await fireEvent.press(screen.getByLabelText("Send"));
    await waitFor(() => expect(onSwitch).toHaveBeenCalledWith("run_f"));
    const body = client.startAgentRun.mock.calls[0]![0];
    expect(body).toMatchObject({ prompt: "try it differently", agent: "claude", fork: { runId: "run_1" } });
    expect(body).not.toHaveProperty("resumeSessionId");
  });

  it("goes back to the chat on Cancel", async () => {
    await render(<Chat id="run_2" />, { wrapper: wrapper() });
    await fireEvent.press(await screen.findByTestId("turn-run_1-fork"));
    await fireEvent.press(screen.getByLabelText("Cancel"));
    expect(screen.queryByTestId("fork-notice")).toBeNull();
    expect(screen.getByText("Second prompt")).toBeOnTheScreen();
  });

  it("offers the newest finished turn in the menu, and nothing on a computer that cannot fork", async () => {
    const { result } = await renderHook(() => useAgentRunScreen("run_2", onSwitch), { wrapper: wrapper() });
    const item = () => result.current.toolsMenu.items.find(({ id }) => id === "fork");
    await waitFor(() => expect(item()).toBeDefined());
    await act(async () => item()!.onPress?.());
    expect(result.current.fork.source?.id).toBe("run_1");

    const old = { ...first, forkedFromSessionId: undefined };
    mockRuns = { run_1: old };
    client.listAgentRuns.mockResolvedValue([old]);
    const other = await renderHook(() => useAgentRunScreen("run_1", onSwitch), { wrapper: wrapper() });
    await waitFor(() => expect(client.listAgentRuns).toHaveBeenCalledTimes(2));
    expect(other.result.current.fork.canFork(old)).toBe(false);
    expect(other.result.current.toolsMenu.items.some(({ id }) => id === "fork")).toBe(false);
  });

  it("forks a session that was not started from the app", async () => {
    const { result } = await renderHook(() => useResumeChat("sess-1"), { wrapper: wrapper() });
    const item = () => result.current.toolsMenu.items.find(({ id }) => id === "fork");
    await waitFor(() => expect(item()).toBeDefined());
    await act(async () => item()!.onPress?.());
    await act(async () => result.current.composer.setText("go on here"));
    await act(async () => result.current.composer.send());
    await waitFor(() => expect(result.current.runId).toBe("run_f"));
    expect(client.startAgentRun.mock.calls[0]![0]).toMatchObject({ prompt: "go on here", fork: { sessionId: "sess-1" } });
  });

  it("retries a fork without a session from the same reply", async () => {
    const { result } = await renderHook(() => useRetryAgentRun(forked, jest.fn()), { wrapper: wrapper() });
    await act(async () => result.current.retry());
    await waitFor(() => expect(client.startAgentRun).toHaveBeenCalled());
    expect(client.startAgentRun.mock.calls[0]![0]).toMatchObject({ fork: { runId: "run_1" } });
  });
});
