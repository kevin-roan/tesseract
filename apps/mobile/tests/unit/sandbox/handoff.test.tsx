import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { ApiError, TesseractClient } from "@tesseract/client";
import { HANDOFF_PROMPT, type AgentRun, type ProviderSettings } from "@tesseract/protocol";
import { sampleAgentRun, sampleClaudeAccountList, sampleProject, sampleProviderSettings, sampleStatus, sampleUpload } from "@tesseract/protocol/fixtures";

import { earlierTurns, latestTurnOf, ownTurns } from "@/features/chat/utils/messages";
import { HANDOFF_COPY } from "@/features/chat/utils/content";
import RunFeed from "@/features/sandbox/components/run-feed";
import RunFooter from "@/features/sandbox/components/run-footer";
import { useAgentRunScreen } from "@/features/sandbox/hooks/use-agent-run-screen";
import type { AgentRunStream } from "@/features/sandbox/hooks/use-agent-run-stream";
import { useRetryAgentRun } from "@/features/sandbox/hooks/use-retry-agent-run";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "./helpers";

const source: AgentRun = {
  ...sampleAgentRun,
  id: "run_1",
  projectId: sampleProject.id,
  prompt: "Build the page",
  agent: "claude",
  providerId: null,
  mode: "acceptEdits",
  sessionId: "sess-1",
  resumedSessionId: null,
  forkedFromSessionId: null,
  forkedFromRunId: null,
  limitResetsAt: null,
  autoResumeAt: null,
  state: "failed",
  startedAt: "2026-12-25T10:00:00.000Z",
  endedAt: "2026-12-25T10:01:00.000Z",
  result: null,
  error: "You've hit your limit",
};
const copy: AgentRun = {
  ...source,
  id: "run_c",
  prompt: HANDOFF_PROMPT,
  agent: "antigravity",
  providerId: "antigravity",
  sessionId: null,
  forkedFromSessionId: "sess-1",
  forkedFromRunId: "run_1",
  state: "running",
  startedAt: "2026-12-25T10:05:00.000Z",
  endedAt: null,
  error: null,
};
const failedCopy: AgentRun = { ...copy, state: "failed" };
const settings: ProviderSettings = {
  ...sampleProviderSettings,
  handoff: true,
  providers: sampleProviderSettings.providers.map((provider) => (provider.id === "antigravity" ? { ...provider, enabled: true, state: "ready" as const } : provider)),
};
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
  listProjects: jest.fn(),
  listAgentRuns: jest.fn(),
  getAgentRun: jest.fn(),
  sessions: jest.fn(async () => []),
  status: jest.fn(async () => sampleStatus),
  getAgentRunChanges: jest.fn(async () => ({ patch: "", truncated: false })),
  opencodeModels: jest.fn(async () => ({ available: false, models: [], efforts: {} })),
  claudeAccounts: jest.fn(async () => ({ ...sampleClaudeAccountList, accounts: sampleClaudeAccountList.accounts.slice(0, 1) })),
  providers: jest.fn(),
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

const show = (run: AgentRun) => {
  mockRuns = { [run.id]: run };
  client.listAgentRuns.mockResolvedValue([run]);
};

beforeEach(() => {
  jest.clearAllMocks();
  resetSandboxState();
  seedActiveSandbox();
  show(source);
  client.listProjects.mockResolvedValue([{ ...sampleProject, confidential: false }]);
  client.providers.mockResolvedValue(settings);
  client.startAgentRun.mockResolvedValue(copy);
  client.getAgentRun.mockResolvedValue({ ...source, events: [] });
  (TesseractClient as unknown as jest.Mock).mockImplementation(() => client);
});

describe("continuing a chat with another provider", () => {
  it("explains the copy, starts it with the picked provider and opens it", async () => {
    await render(<Chat id="run_1" />, { wrapper: wrapper() });
    await fireEvent.press(await screen.findByTestId("run-handoff"));

    expect(screen.queryByTestId("handoff-provider-claude")).toBeNull();
    expect(screen.queryByTestId("handoff-provider-cursor")).toBeNull();
    await fireEvent.press(screen.getByTestId("handoff-provider-antigravity"));
    expect(screen.getByText(/copied to Antigravity as a new chat. The original chat and its history stay as they are/)).toBeOnTheScreen();
    expect(screen.getByText("The text of this chat is sent to Antigravity.")).toBeOnTheScreen();
    expect(screen.queryByText(/no longer continues by itself/)).toBeNull();
    expect(screen.getByTestId("handoff-message").props.value).toBe(HANDOFF_PROMPT);

    await fireEvent.press(screen.getByTestId("handoff-submit"));
    await waitFor(() => expect(onSwitch).toHaveBeenCalledWith("run_c"));
    const body = client.startAgentRun.mock.calls[0]![0];
    expect(body).toEqual({
      prompt: HANDOFF_PROMPT,
      autoTitle: true,
      agent: "antigravity",
      providerId: "antigravity",
      mode: "acceptEdits",
      handoff: { runId: "run_1" },
      projectId: sampleProject.id,
    });
  });

  it("starts from the composer's draft, which it clears, and keeps it when the start fails", async () => {
    const { result } = await renderHook(() => useAgentRunScreen("run_1", onSwitch), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.handoff.available).toBe(true));
    await act(async () => result.current.composer.setText("do the footer next"));
    await act(async () => result.current.handoff.open());
    expect(result.current.handoff.message).toBe("do the footer next");

    client.startAgentRun.mockRejectedValueOnce(new Error("nope"));
    await act(async () => result.current.handoff.submit());
    await waitFor(() => expect(result.current.handoff.error).toBeTruthy());
    expect(result.current.handoff.visible).toBe(true);
    expect(result.current.composer.text).toBe("do the footer next");

    await act(async () => result.current.handoff.submit());
    await waitFor(() => expect(onSwitch).toHaveBeenCalledWith("run_c"));
    expect(result.current.composer.text).toBe("");
    expect(result.current.handoff.visible).toBe(false);
  });

  it("is in the menu of a finished chat, but not while it runs, is cleared or the computer is too old", async () => {
    const menuOf = async (run: AgentRun) => {
      show(run);
      const { result } = await renderHook(() => useAgentRunScreen(run.id, onSwitch), { wrapper: wrapper() });
      await waitFor(() => expect(client.providers).toHaveBeenCalled());
      await act(async () => undefined);
      return { result, has: () => result.current.toolsMenu.items.some(({ id }) => id === "handoff") };
    };
    const done = await menuOf({ ...source, state: "succeeded", error: null });
    await waitFor(() => expect(done.has()).toBe(true));
    await act(async () => done.result.current.composer.setText("/clear"));
    await act(async () => done.result.current.composer.send());
    expect(done.has()).toBe(false);

    expect((await menuOf({ ...source, state: "running" })).has()).toBe(false);
    client.providers.mockResolvedValue({ ...settings, handoff: undefined });
    expect((await menuOf({ ...source, id: "run_old" })).has()).toBe(false);
  });

  it("offers nothing but Claude in a confidential project, and says when an auto-resume ends", async () => {
    client.listProjects.mockResolvedValue([{ ...sampleProject, confidential: true }]);
    const { result } = await renderHook(() => useAgentRunScreen("run_1", onSwitch), { wrapper: wrapper() });
    await waitFor(() => expect(client.listProjects).toHaveBeenCalled());
    await waitFor(() => expect(result.current.handoff.available).toBe(false));

    show({ ...source, id: "run_r", limitResetsAt: "2099-01-01T00:00:00.000Z", autoResumeAt: "2099-01-01T00:00:00.000Z" });
    const waiting = await renderHook(() => useAgentRunScreen("run_r", onSwitch), { wrapper: wrapper() });
    expect(waiting.result.current.handoff.stopsAutoResume).toBe(true);
  });

  it("shows the copied turns in the new chat without tying the two together", () => {
    const runs = [copy, source];
    expect(earlierTurns(runs, copy).map(({ id }) => id)).toEqual(["run_1"]);
    expect(latestTurnOf(runs, source).id).toBe("run_1");
    expect(latestTurnOf(runs, copy).id).toBe("run_c");
    expect(ownTurns([source], copy)).toEqual([]);
    const reply = { ...copy, id: "run_d", sessionId: "agy-1", resumedSessionId: "agy-1", forkedFromSessionId: null, forkedFromRunId: null };
    expect(ownTurns([source, copy], reply).map(({ id }) => id)).toEqual(["run_c"]);
  });

  it("offers it under a chat that ended on its usage limit, and closes once the chat goes on by itself", async () => {
    const at = "2099-01-01T00:00:00.000Z";
    show({ ...source, limitResetsAt: at, autoResumeAt: at });
    const view = await render(<Chat id="run_1" />, { wrapper: wrapper() });
    expect(await screen.findByTestId("run-handoff")).toBeOnTheScreen();
    expect(screen.getByTestId("limit-notice")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("run-handoff"));
    expect(screen.getByText(HANDOFF_COPY.autoResume)).toBeOnTheScreen();

    mockRuns = { run_1: { ...source, state: "running" } };
    await view.rerender(<Chat id="run_1" />);
    await waitFor(() => expect(screen.queryByTestId("handoff-sheet")).toBeNull());
  });

  it("starts one run however often it is tapped, also while the sheet slides away", async () => {
    let finish: (run: AgentRun) => void = () => undefined;
    client.startAgentRun.mockReturnValue(new Promise<AgentRun>((resolve) => (finish = resolve)));
    const { result } = await renderHook(() => useAgentRunScreen("run_1", onSwitch), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.handoff.available).toBe(true));
    await act(async () => result.current.handoff.open());
    await act(async () => {
      result.current.handoff.submit();
      result.current.handoff.submit();
    });
    await act(async () => result.current.handoff.close());
    expect(result.current.handoff.visible).toBe(true);

    const beforeSuccess = result.current.handoff;
    await act(async () => finish(copy));
    await waitFor(() => expect(onSwitch).toHaveBeenCalledTimes(1));
    await act(async () => {
      beforeSuccess.submit();
      result.current.handoff.submit();
    });
    expect(client.startAgentRun).toHaveBeenCalledTimes(1);
  });

  it("picks another provider again when the copy itself is handed off in the same screen", async () => {
    mockRuns = { run_1: source, run_c: { ...copy, sessionId: "agy-1", state: "succeeded" } };
    const { result, rerender } = await renderHook(({ id }: { id: string }) => useAgentRunScreen(id, onSwitch), { wrapper: wrapper(), initialProps: { id: "run_1" } });
    await waitFor(() => expect(result.current.handoff.available).toBe(true));
    await act(async () => result.current.handoff.choice.agent.select("antigravity"));
    expect(result.current.handoff.target?.id).toBe("antigravity");

    await act(async () => rerender({ id: "run_c" }));
    await act(async () => result.current.handoff.open());
    expect(result.current.handoff.target?.id).toBe("claude");
    expect(result.current.handoff.canStart).toBe(true);
  });

  it("takes along attachments without text, says so, and waits for one that failed", async () => {
    const { result } = await renderHook(() => useAgentRunScreen("run_1", onSwitch), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.handoff.available).toBe(true));
    await act(async () => result.current.composer.attachments.addUploaded(sampleUpload, "file:///a.png"));
    await act(async () => result.current.composer.attachments.add([{ uri: "file:///b.png", name: "b.png", mimeType: "image/png", sizeBytes: 10 }], "files"));
    await waitFor(() => expect(result.current.composer.attachments.hasFailed).toBe(true));
    await act(async () => result.current.handoff.open());
    expect(result.current.handoff).toMatchObject({ message: HANDOFF_PROMPT, attached: 2, blocked: HANDOFF_COPY.uploadFailed, canStart: false });

    const failed = result.current.composer.attachments.items.find(({ status }) => status === "error")!;
    await act(async () => result.current.composer.attachments.remove(failed.key));
    expect(result.current.handoff).toMatchObject({ attached: 1, blocked: null, canStart: true });
    await act(async () => result.current.handoff.submit());
    await waitFor(() => expect(onSwitch).toHaveBeenCalledWith("run_c"));
    expect(client.startAgentRun.mock.calls[0]![0]).toMatchObject({ prompt: HANDOFF_PROMPT, attachmentIds: [sampleUpload.id] });
    expect(result.current.composer.attachments.items).toEqual([]);
  });

  it.each([
    ["the list has not loaded", () => new Promise<AgentRun[]>(() => undefined)],
    ["the source is not listed", async () => [failedCopy]],
  ])("looks up what a failed copy was copied from when %s, once", async (_case, list) => {
    client.listAgentRuns.mockImplementation(list);
    const { result } = await renderHook(() => useRetryAgentRun(failedCopy, jest.fn()), { wrapper: wrapper() });
    await act(async () => {
      result.current.retry();
      result.current.retry();
    });
    await waitFor(() => expect(client.startAgentRun).toHaveBeenCalled());
    expect(client.getAgentRun).toHaveBeenCalledTimes(1);
    expect(client.getAgentRun.mock.calls[0]![0]).toBe("run_1");
    expect(client.startAgentRun).toHaveBeenCalledTimes(1);
    const body = client.startAgentRun.mock.calls[0]![0];
    expect(body).toMatchObject({ providerId: "antigravity", handoff: { runId: "run_1" } });
    expect(body).not.toHaveProperty("fork");
  });

  it("starts nothing when the copied chat is gone or cannot be looked up, and can be tried again", async () => {
    client.listAgentRuns.mockResolvedValue([failedCopy]);
    client.getAgentRun.mockRejectedValueOnce(new ApiError(404, "not_found", "Agent run run_1 not found")).mockRejectedValueOnce(new Error("offline"));
    const { result } = await renderHook(() => useRetryAgentRun(failedCopy, jest.fn()), { wrapper: wrapper() });
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.error).toBe(HANDOFF_COPY.sourceGone));
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.error).toBe("offline"));
    expect(client.startAgentRun).not.toHaveBeenCalled();
    await act(async () => result.current.retry());
    await waitFor(() => expect(client.startAgentRun).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.error).toBeNull());
  });

  it("retries a copy that ended before it had a session as a copy again", async () => {
    const failed = failedCopy;
    client.listAgentRuns.mockResolvedValue([failed, source]);
    const { result } = await renderHook(() => useRetryAgentRun(failed, jest.fn()), { wrapper: wrapper() });
    await waitFor(() => expect(client.listAgentRuns).toHaveBeenCalled());
    await act(async () => undefined);
    await act(async () => result.current.retry());
    await waitFor(() => expect(client.startAgentRun).toHaveBeenCalled());
    const body = client.startAgentRun.mock.calls[0]![0];
    expect(body).toMatchObject({ providerId: "antigravity", handoff: { runId: "run_1" } });
    expect(body).not.toHaveProperty("fork");
  });
});
