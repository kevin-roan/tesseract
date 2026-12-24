import { act, renderHook, waitFor } from "@testing-library/react-native";
import { ApiError, TesseractClient } from "@tesseract/client";
import { sampleAgentRun, sampleProviderSettings } from "@tesseract/protocol/fixtures";

import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useQuickRunsStore } from "@/features/floating-chat/store/quick-runs-store";
import { useIslandActions } from "@/features/island/hooks/use-island-actions";
import { useLiveActivity } from "@/features/island/hooks/use-live-activity";
import { useIslandStore } from "@/features/island/store/island-store";
import { islandState } from "@/features/island/utils/state";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import {
  __emitAction,
  __emitPushToken,
  __queueActions,
  __reset as resetIsland,
  completeAction,
  endActivity,
  startActivity,
  updateActivity,
} from "../../mocks/tesseract-island";
import { TEST_SANDBOX, createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("@/features/sandbox/hooks/use-sandbox-navigation", () => ({ useSandboxNavigation: () => ({}) }));
jest.mock("@/features/attachments/services/read-file", () => ({ fileSize: () => 4, readBase64: async () => "AAAA" }));

const fake = {
  providers: jest.fn(),
  health: jest.fn(),
  startAgentRun: jest.fn(),
  createUpload: jest.fn(),
  getAgentRun: jest.fn(),
  answerAgentQuestion: jest.fn(),
  registerLiveActivity: jest.fn(),
  unregisterLiveActivity: jest.fn(),
};
const started = { ...sampleAgentRun, id: "run_started" };
const question = { id: "q1", questions: [{ question: "Ship it?", header: "", multiSelect: false, options: [{ label: "Yes", description: "" }] }] };

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  resetIsland();
  completeAction.mockClear();
  useIslandStore.getState().reset();
  useFloatingChatStore.getState().reset();
  useQuickRunsStore.setState({ ids: [] });
  for (const fn of Object.values(fake)) fn.mockReset();
  fake.health.mockResolvedValue({});
  fake.providers.mockResolvedValue(sampleProviderSettings);
  fake.startAgentRun.mockResolvedValue(started);
  fake.createUpload.mockResolvedValue({ id: "upl_1" });
  fake.getAgentRun.mockResolvedValue({ ...sampleAgentRun, events: [], pendingQuestion: question });
  fake.answerAgentQuestion.mockResolvedValue(sampleAgentRun);
  fake.registerLiveActivity.mockResolvedValue({});
  fake.unregisterLiveActivity.mockResolvedValue({});
  (TesseractClient as unknown as jest.Mock).mockReset().mockImplementation(() => fake);
});

const wrapper = () => createWrapper(createTestQueryClient());
const renderActions = async () => {
  await renderHook(() => useIslandActions(), { wrapper: wrapper() });
  await act(async () => undefined);
};

describe("island actions", () => {
  it("opens the floating chat with a picker", async () => {
    await renderActions();
    await act(async () => __emitAction({ action: "chat", attach: "photos" }));
    expect(useFloatingChatStore.getState()).toMatchObject({ open: true, attach: "photos", runId: null });
  });

  it("starts a chat once from a queued action the listener repeats, with its files", async () => {
    const action = { action: "ask" as const, id: "ask-1", text: " Fix it ", uris: ["file:///shot.png"] };
    __queueActions([action]);
    await renderActions();
    await act(async () => __emitAction(action));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ask-1", { ok: true, message: "Sent." }));
    expect(fake.startAgentRun).toHaveBeenCalledTimes(1);
    expect(fake.startAgentRun).toHaveBeenCalledWith(expect.objectContaining({ prompt: "Fix it", agent: "claude", attachmentIds: ["upl_1"] }));
    expect(useQuickRunsStore.getState().ids).toEqual(["run_started"]);
  });

  it("keeps a message that did not go out as a draft", async () => {
    fake.startAgentRun.mockRejectedValue(new Error("Disk full."));
    await renderActions();
    await act(async () => __emitAction({ action: "ask", id: "ask-2", text: "Keep me" }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ask-2", { ok: false, message: expect.stringContaining("Disk full.") }));
    expect(useIslandStore.getState().pendingDraft).toMatchObject({ text: "Keep me" });
    expect(useQuickRunsStore.getState().ids).toEqual([]);
  });

  it("waits for a computer that is slow to come back", async () => {
    fake.health.mockRejectedValueOnce(new Error("offline"));
    await renderActions();
    await act(async () => __emitAction({ action: "ask", id: "ask-3", text: "Later" }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ask-3", { ok: true, message: "Sent." }), { timeout: 3_000 });
    expect(fake.health).toHaveBeenCalledTimes(2);
  });

  it("answers the waiting question and refuses a stale one", async () => {
    await renderActions();
    await act(async () => __emitAction({ action: "answer", id: "ans-1", runId: sampleAgentRun.id, questionId: "q1", answer: "Yes" }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ans-1", { ok: true, message: "Answered." }));
    expect(fake.answerAgentQuestion).toHaveBeenCalledWith(sampleAgentRun.id, { questionId: "q1", answers: [["Yes"]] });

    await act(async () => __emitAction({ action: "answer", id: "ans-2", runId: sampleAgentRun.id, questionId: "old", answer: "Yes" }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ans-2", expect.objectContaining({ ok: false })));
    fake.answerAgentQuestion.mockRejectedValue(new ApiError(409, "conflict", "gone"));
    await act(async () => __emitAction({ action: "answer", id: "ans-3", runId: sampleAgentRun.id, questionId: "q1", answer: "Yes" }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ans-3", { ok: false, message: "This question is no longer waiting for an answer." }));
    expect(fake.answerAgentQuestion).toHaveBeenCalledTimes(2);
  });

  it("fails plainly without a computer", async () => {
    useSandboxStore.setState({ sandboxes: [], activeId: null, tokens: {} });
    await renderActions();
    await act(async () => __emitAction({ action: "answer", id: "ans-4", runId: sampleAgentRun.id, questionId: "q1", answer: "Yes" }));
    await waitFor(() => expect(completeAction).toHaveBeenCalledWith("ans-4", { ok: false, message: "No computer is added." }));
  });
});

describe("Live Activity with nothing running", () => {
  const idle = islandState({ sandbox: TEST_SANDBOX });
  const busy = islandState({ sandbox: TEST_SANDBOX, runs: [{ ...sampleAgentRun, state: "running" }] });
  const renderActivity = (state: typeof idle) =>
    renderHook((props: { state: typeof idle }) => useLiveActivity(props.state), { wrapper: wrapper(), initialProps: { state } });
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 1_200)));

  it("does not start when the floating chat is minimized", async () => {
    await renderActivity(idle);
    await act(async () => useFloatingChatStore.getState().minimize());
    await settle();
    expect(startActivity).not.toHaveBeenCalled();
  });

  it("ends at once, without showing an empty state, and starts again for the same work", async () => {
    const hook = await renderActivity(busy);
    await waitFor(() => expect(startActivity).toHaveBeenCalledTimes(1));
    await hook.rerender({ state: idle });
    expect(endActivity).toHaveBeenCalledTimes(1);
    expect(updateActivity).not.toHaveBeenCalled();
    await hook.rerender({ state: busy });
    await waitFor(() => expect(startActivity).toHaveBeenCalledTimes(2), { timeout: 3_000 });
  });

  it("drops a start that was still waiting", async () => {
    const hook = await renderActivity(busy);
    await waitFor(() => expect(startActivity).toHaveBeenCalledTimes(1));
    await hook.rerender({ state: idle });
    await hook.rerender({ state: busy });
    await hook.rerender({ state: idle });
    await settle();
    expect(startActivity).toHaveBeenCalledTimes(1);
  });

  it("ends an activity whose work finished while it was starting", async () => {
    let finish = () => {};
    const start = startActivity.getMockImplementation()!;
    startActivity.mockImplementationOnce(async (state) => {
      await new Promise<void>((resolve) => (finish = resolve));
      return start(state);
    });
    const hook = await renderActivity(busy);
    await waitFor(() => expect(startActivity).toHaveBeenCalledTimes(1));
    await hook.rerender({ state: idle });
    expect(endActivity).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(endActivity).toHaveBeenCalledTimes(1);
  });
});

describe("Live Activity turned off", () => {
  const idle = islandState({ sandbox: TEST_SANDBOX });
  const starter = { kind: "push-to-start" as const, token: "cd".repeat(32), activityId: null };

  it("takes the push-to-start token back so the computer cannot open one", async () => {
    await renderHook(() => useLiveActivity(idle, false), { wrapper: wrapper() });
    await act(async () => __emitPushToken(starter));
    expect(fake.unregisterLiveActivity).toHaveBeenCalledWith(starter.token);
    expect(fake.registerLiveActivity).not.toHaveBeenCalled();
  });

  it("follows the setting with the token it already has", async () => {
    const hook = await renderHook(({ enabled }: { enabled: boolean }) => useLiveActivity(idle, enabled), {
      wrapper: wrapper(),
      initialProps: { enabled: true },
    });
    await act(async () => __emitPushToken(starter));
    expect(fake.registerLiveActivity).toHaveBeenCalledTimes(1);
    await hook.rerender({ enabled: false });
    expect(fake.unregisterLiveActivity).toHaveBeenCalledWith(starter.token);
    await hook.rerender({ enabled: true });
    expect(fake.registerLiveActivity).toHaveBeenCalledTimes(2);
  });
});
