import { act, renderHook, waitFor } from "@testing-library/react-native";
import { ApiError, TesseractClient } from "@tesseract/client";
import { LIMITS, type AgentRun } from "@tesseract/protocol";
import { sampleAgentRun, sampleClaudeAccountList, sampleProject, sampleStatus, sampleTranscription, sampleUpload } from "@tesseract/protocol/fixtures";
import * as ImagePicker from "expo-image-picker";

import { useChatComposer } from "@/features/chat/hooks/use-chat-composer";
import { useQueueStore } from "@/features/chat/store/queue-store";
import { useAgentRunScreen } from "@/features/sandbox/hooks/use-agent-run-screen";
import { useNewAgentRun } from "@/features/sandbox/hooks/use-new-agent-run";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { useSettingsStore } from "@/features/settings/store/settings-store";
import type { AgentRunStream } from "@/features/sandbox/hooks/use-agent-run-stream";
import { useCarryStore } from "@/features/claude-account/store/carry-store";
import { choose, confirm } from "@/lib/confirm";
import {
  __reset as resetAudio,
  __setRecorderStatus,
  recorder,
  requestRecordingPermissionsAsync,
} from "../../../mocks/expo-audio";
import { __reset as resetFiles, __setFile } from "../../../mocks/expo-file-system";
import { frameworkIcon } from "@/features/sandbox/utils/icons";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), setParams: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) };
let mockStream: AgentRunStream;

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  get router() {
    return mockRouter;
  },
}));
jest.mock("@/lib/confirm", () => ({ confirm: jest.fn(), choose: jest.fn() }));
jest.mock("@/features/sandbox/hooks/use-agent-run-stream", () => ({ useAgentRunStream: () => mockStream }));

const mockDictation = { available: false, start: jest.fn() };
jest.mock("@/features/voice/services/dictation", () => ({
  isDictationAvailable: () => mockDictation.available,
  requestDictationPermission: async () => true,
  startDictation: (handlers: unknown) => mockDictation.start(handlers),
}));

const MockClient = TesseractClient as unknown as jest.Mock;
const mockConfirm = confirm as jest.Mock;
const mockChoose = choose as jest.Mock;
const fake = {
  startAgentRun: jest.fn(),
  createProject: jest.fn(),
  cancelAgentRun: jest.fn(),
  markAgentRun: jest.fn(),
  listProjects: jest.fn(),
  createUpload: jest.fn(),
  transcribe: jest.fn(),
  listAgentRuns: jest.fn(),
  status: jest.fn(),
  getAgentRunChanges: jest.fn(),
  opencodeModels: jest.fn(),
  claudeAccounts: jest.fn(),
  copyClaudeSession: jest.fn(),
  setProjectClaudeAccount: jest.fn(),
};
const mockLibrary = ImagePicker.launchImageLibraryAsync as jest.Mock;
const started: AgentRun = { ...sampleAgentRun, id: "run_next" };

const wrapper = () => createWrapper(createTestQueryClient());

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  useSettingsStore.setState({ sttProvider: "gemini" });
  mockDictation.available = false;
  mockDictation.start.mockReset();
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  mockConfirm.mockReset().mockResolvedValue(true);
  fake.startAgentRun.mockReset().mockResolvedValue(started);
  fake.createProject.mockReset().mockImplementation(async ({ name }: { name: string }) => ({ project: { ...sampleProject, id: name, name } }));
  fake.cancelAgentRun.mockReset().mockResolvedValue({ ...sampleAgentRun, state: "cancelled" });
  fake.listProjects.mockReset().mockResolvedValue([sampleProject]);
  fake.createUpload.mockReset().mockResolvedValue(sampleUpload);
  fake.transcribe.mockReset().mockResolvedValue(sampleTranscription);
  fake.listAgentRuns.mockReset().mockResolvedValue([]);
  fake.status.mockReset().mockResolvedValue(sampleStatus);
  fake.getAgentRunChanges.mockReset().mockResolvedValue({ patch: "diff --git a/src/main.ts b/src/main.ts\n@@ -1 +1 @@\n-old\n+new\n", truncated: false });
  fake.opencodeModels.mockReset().mockResolvedValue({ available: true, models: ["anthropic/claude-sonnet-4-5", "opencode/big-pickle"], efforts: { "anthropic/claude-sonnet-4-5": ["low", "high"] } });
  fake.claudeAccounts.mockReset().mockResolvedValue({ ...sampleClaudeAccountList, accounts: sampleClaudeAccountList.accounts.slice(0, 1) });
  fake.copyClaudeSession.mockReset().mockResolvedValue({ sessionId: "sess-1", fromAccountId: "claude-work", accountId: "claude", copied: true });
  fake.setProjectClaudeAccount.mockReset();
  mockChoose.mockReset().mockResolvedValue("cancel");
  useCarryStore.setState({ answered: {} });
  useQueueStore.setState({ queues: {} });
  mockLibrary.mockReset().mockResolvedValue({ canceled: true, assets: null });
  resetAudio();
  resetFiles();
  MockClient.mockReset().mockImplementation(() => fake);
  mockStream = {
    run: sampleAgentRun,
    events: [],
    state: "open",
    error: null,
    loadError: null,
    isLoading: false,
    eventsLoaded: true,
    reconnect: jest.fn(),
  };
});

describe("useChatComposer", () => {
  const render = (options: Partial<Parameters<typeof useChatComposer>[0]> = {}) =>
    renderHook(() => useChatComposer({ onStarted: jest.fn(), ...options }), { wrapper: wrapper() });

  it("only sends a trimmed, non-empty prompt within the protocol limit, in Auto mode by default", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ onStarted });

    expect(result.current.primary).toBe("mic");
    expect(result.current.canSend).toBe(false);
    expect(result.current.mode).toMatchObject({ id: "bypassPermissions", label: "Auto" });
    await act(async () => result.current.send());
    expect(fake.startAgentRun).not.toHaveBeenCalled();

    await act(async () => result.current.setText("   \n  "));
    expect(result.current.canSend).toBe(false);

    await act(async () => result.current.setText("x".repeat(LIMITS.maxPromptLength + 1)));
    expect(result.current.canSend).toBe(false);

    await act(async () => result.current.setText("  fix the build  "));
    expect(result.current.primary).toBe("send");
    expect(result.current.canSend).toBe(true);
    await act(async () => result.current.send());
    await act(async () => result.current.newProject.create());

    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(started));
    expect(fake.createProject).toHaveBeenCalledWith({ name: "fix-the-build" });
    expect(fake.startAgentRun).toHaveBeenCalledWith({ autoTitle: true, prompt: "fix the build", agent: "claude", mode: "bypassPermissions", projectId: "fix-the-build" });
    await waitFor(() => expect(result.current.text).toBe(""));
    expect(result.current.error).toBeNull();
  });

  it("offers the needs-me chip while typing and sends the mark with a new chat's first message", async () => {
    const { result } = await render({ defaultProjectId: "electron-hello" });
    expect(result.current.needsMe).toBeNull();
    await act(async () => result.current.setText("fix the build"));
    expect(result.current.needsMe).toMatchObject({ active: false });
    await act(async () => result.current.needsMe!.toggle());
    expect(result.current.needsMe).toMatchObject({ active: true });
    await act(async () => result.current.send());
    await waitFor(() => expect(fake.startAgentRun).toHaveBeenCalledWith(expect.objectContaining({ prompt: "fix the build", needsMe: true })));
    await waitFor(() => expect(result.current.needsMe).toBeNull());
  });

  it("saves the mark of an open chat at once, and hides it when the computer has none", async () => {
    fake.markAgentRun.mockReset().mockResolvedValue({ ...sampleAgentRun, needsMe: false });
    const open = await render({ chatRun: { id: "run_1", needsMe: true } });
    expect(open.result.current.needsMe).toMatchObject({ active: true });
    await act(async () => open.result.current.needsMe!.toggle());
    await waitFor(() => expect(fake.markAgentRun).toHaveBeenCalledWith("run_1", { needsMe: false }));
    expect(fake.startAgentRun).not.toHaveBeenCalled();

    const old = await render({ chatRun: { id: "run_1" } });
    await act(async () => old.result.current.setText("hi"));
    expect(old.result.current.needsMe).toBeNull();
  });

  it("sends the chosen mode, the project and the session it resumes", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ defaultProjectId: "electron-hello", resumeSessionId: "sess-1", defaultMode: "acceptEdits", onStarted });

    expect(result.current.mode.id).toBe("acceptEdits");
    await act(async () => result.current.openSheet("mode"));
    expect(result.current.sheet).toBe("mode");
    await act(async () => result.current.mode.select("plan"));
    expect(result.current.sheet).toBeNull();
    expect(result.current.mode).toMatchObject({ id: "plan", label: "Plan" });

    await act(async () => result.current.setText("continue"));
    await act(async () => result.current.send());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith(
      { autoTitle: true, prompt: "continue", agent: "claude", mode: "plan", projectId: "electron-hello", resumeSessionId: "sess-1" }
    );
  });

  it("toggles the chosen project against the default", async () => {
    const { result } = await render({ defaultProjectId: "a", projectOptions: [{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }] });

    expect(result.current.projectId).toBe("a");
    expect(result.current.project?.label).toBe("Alpha");
    await act(async () => result.current.project?.select("a"));
    expect(result.current.projectId).toBeNull();
    await act(async () => result.current.project?.select("b"));
    expect(result.current.project?.label).toBe("Beta");
    await act(async () => result.current.project?.select("b"));
    expect(result.current.projectId).toBeNull();
  });

  it("moves the picked project to the same project of the machine switched to, and drops it when there is none", async () => {
    type Props = { projectOptions: { id: string; label: string }[] };
    const { result, rerender } = await renderHook(
      ({ projectOptions }: Props) => useChatComposer({ onStarted: jest.fn(), projectOptions }),
      { wrapper: wrapper(), initialProps: { projectOptions: [{ id: "tesseract", label: "tesseract" }] } },
    );
    await act(async () => result.current.project?.select("tesseract"));
    expect(result.current.projectId).toBe("tesseract");

    await act(async () => useSandboxStore.setState({ activeId: "other-machine" }));
    await rerender({ projectOptions: [{ id: "tesseract-monorepo", label: "tesseract" }] });
    expect(result.current.projectId).toBe("tesseract-monorepo");

    await rerender({ projectOptions: [{ id: "site", label: "Site" }] });
    expect(result.current.projectId).toBeNull();
    await act(async () => result.current.setText("go"));
    await act(async () => result.current.send());
    expect(fake.startAgentRun).not.toHaveBeenCalled();
    expect(result.current.newProject.visible).toBe(true);
  });

  it("has no project picker without project options", async () => {
    const { result } = await render({ defaultProjectId: "a" });
    expect(result.current.project).toBeNull();
    expect(result.current.projectId).toBe("a");
  });

  it("keeps the prompt and describes the error when starting fails", async () => {
    fake.startAgentRun.mockRejectedValue(new ApiError(409, "conflict", "Claude is already running"));
    const onStarted = jest.fn();
    const { result } = await render({ defaultProjectId: "electron-hello", onStarted });

    await act(async () => result.current.setText("go"));
    await act(async () => result.current.send());

    await waitFor(() => expect(result.current.error).toBe("Claude is already running"));
    expect(result.current.text).toBe("go");
    await waitFor(() => expect(result.current.sending).toBe(false));
    expect(onStarted).not.toHaveBeenCalled();
    await act(async () => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it("refuses to send while a run is starting", async () => {
    let resolve: (run: AgentRun) => void = () => undefined;
    fake.startAgentRun.mockImplementation(() => new Promise<AgentRun>((next) => (resolve = next)));
    const { result } = await render({ defaultProjectId: "electron-hello" });

    await act(async () => result.current.setText("go"));
    await act(async () => result.current.send());
    await waitFor(() => expect(result.current.sending).toBe(true));
    expect(result.current.canSend).toBe(false);
    await act(async () => result.current.send());
    expect(fake.startAgentRun).toHaveBeenCalledTimes(1);

    await act(async () => resolve(started));
    await waitFor(() => expect(result.current.sending).toBe(false));
  });

  it("starts one run for taps that land before the pending state renders", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ defaultProjectId: "electron-hello", onStarted });

    await act(async () => result.current.setText("where is it running?"));
    const { send } = result.current;
    await act(async () => {
      send();
      send();
      send();
    });

    await waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1));
    expect(fake.startAgentRun).toHaveBeenCalledTimes(1);
  });

  it("asks before creating a project for a new chat, suggesting a free name from the prompt", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ onStarted, projectOptions: [{ id: "where-is-it-running", label: "Taken" }] });

    await act(async () => result.current.setText("Where is it running?"));
    await act(async () => result.current.send());

    expect(result.current.newProject.visible).toBe(true);
    expect(result.current.newProject.name).toBe("where-is-it-running-2");
    expect(fake.createProject).not.toHaveBeenCalled();
    expect(fake.startAgentRun).not.toHaveBeenCalled();

    await act(async () => result.current.newProject.setName("My Site"));
    await act(async () => result.current.newProject.create());

    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.createProject).toHaveBeenCalledWith({ name: "My Site" });
    expect(fake.startAgentRun).toHaveBeenCalledWith({ autoTitle: true, prompt: "Where is it running?", agent: "claude", mode: "bypassPermissions", projectId: "My Site" });
    expect(result.current.newProject.visible).toBe(false);
  });

  it("starts a new chat without a project when the user declines", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ onStarted });

    await act(async () => result.current.setText("hello"));
    await act(async () => result.current.send());
    await act(async () => result.current.newProject.skip());

    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.createProject).not.toHaveBeenCalled();
    expect(fake.startAgentRun).toHaveBeenCalledWith({ autoTitle: true, prompt: "hello", agent: "claude", mode: "bypassPermissions" });
  });

  it("switches a new chat to opencode with its own models, dropping the Claude model and account", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ defaultProjectId: "electron-hello", onStarted });

    expect(result.current.agent).toMatchObject({ id: "claude", fixed: false });
    expect(fake.opencodeModels).not.toHaveBeenCalled();
    await act(async () => result.current.model.select("opus"));
    expect(result.current.model.value).toBe("opus");

    await act(async () => result.current.openSheet("agent"));
    expect(result.current.sheet).toBe("agent");
    await act(async () => result.current.agent.select("opencode"));
    expect(result.current.sheet).toBeNull();
    expect(result.current.agent.id).toBe("opencode");
    expect(result.current.account).toBeNull();
    expect(result.current.model.value).toBeNull();
    await waitFor(() => expect(result.current.model.options.map((option) => option.id)).toEqual(["default", "anthropic/claude-sonnet-4-5", "opencode/big-pickle"]));

    await act(async () => result.current.model.select("opus"));
    expect(result.current.model.value).toBeNull();
    await act(async () => result.current.model.select("opencode/big-pickle"));
    expect(result.current.model).toMatchObject({ id: "opencode/big-pickle", label: "big-pickle" });

    await act(async () => result.current.setText("hello"));
    await act(async () => result.current.send());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith({ autoTitle: true, prompt: "hello", agent: "opencode", mode: "bypassPermissions", model: "opencode/big-pickle", projectId: "electron-hello" });
  });

  it("offers the effort levels of the picked opencode model and drops the level with the model", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ defaultProjectId: "electron-hello", onStarted });
    await act(async () => result.current.effort?.select("max"));
    expect(result.current.effort?.value).toBe("max");
    await act(async () => result.current.model.select("opus"));
    expect(result.current.effort?.value).toBe("max");

    await act(async () => result.current.agent.select("opencode"));
    expect(result.current.effort).toMatchObject({ value: null, options: [{ id: "default" }] });
    await waitFor(() => expect(result.current.model.options).toHaveLength(3));
    await act(async () => result.current.model.select("anthropic/claude-sonnet-4-5"));
    expect(result.current.effort?.options.map((option) => option.id)).toEqual(["default", "low", "high"]);
    await act(async () => result.current.effort?.select("high"));
    await act(async () => result.current.model.select("opencode/big-pickle"));
    expect(result.current.effort).toBeNull();
    await act(async () => result.current.model.select("anthropic/claude-sonnet-4-5"));
    expect(result.current.effort?.value).toBeNull();
    await act(async () => result.current.effort?.select("high"));

    await act(async () => result.current.setText("hello"));
    await act(async () => result.current.send());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith(expect.objectContaining({ agent: "opencode", model: "anthropic/claude-sonnet-4-5", effort: "high" }));
  });

  it("keeps a follow-up on the effort its chat last used", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ resumeSessionId: "ses_abc", defaultAgent: "opencode", defaultModel: "anthropic/claude-sonnet-4-5", defaultEffort: "low", onStarted });
    expect(result.current.effort?.value).toBe("low");
    await act(async () => result.current.setText("more"));
    await act(async () => result.current.send());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith(expect.objectContaining({ effort: "low", resumeSessionId: "ses_abc" }));
  });

  it("keeps a follow-up on the agent and model its chat started with", async () => {
    const onStarted = jest.fn();
    const { result } = await render({ resumeSessionId: "ses_abc", defaultAgent: "opencode", defaultModel: "opencode/big-pickle", onStarted });

    expect(result.current.agent).toMatchObject({ id: "opencode", fixed: true });
    await act(async () => result.current.agent.select("claude"));
    expect(result.current.agent.id).toBe("opencode");
    expect(result.current.model.value).toBe("opencode/big-pickle");

    await act(async () => result.current.setText("more"));
    await act(async () => result.current.send());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith({ autoTitle: true, prompt: "more", agent: "opencode", mode: "bypassPermissions", model: "opencode/big-pickle", resumeSessionId: "ses_abc" });
  });

  it("keeps the draft when the project question is dismissed", async () => {
    const { result } = await render();

    await act(async () => result.current.setText("hello"));
    await act(async () => result.current.send());
    await act(async () => result.current.newProject.close());

    expect(result.current.newProject.visible).toBe(false);
    expect(result.current.text).toBe("hello");
    expect(fake.startAgentRun).not.toHaveBeenCalled();
  });

  it("rejects empty and taken project names in the sheet", async () => {
    fake.createProject.mockRejectedValueOnce(new ApiError(409, "conflict", "exists"));
    const { result } = await render();

    await act(async () => result.current.setText("go"));
    await act(async () => result.current.send());
    await act(async () => result.current.newProject.setName("  "));
    await act(async () => result.current.newProject.create());
    expect(result.current.newProject.error).toBe("Enter a project name.");

    await act(async () => result.current.newProject.setName("site"));
    await act(async () => result.current.newProject.create());
    await waitFor(() => expect(result.current.newProject.error).toBe("site already exists."));
    expect(result.current.newProject.visible).toBe(true);
    expect(result.current.error).toBeNull();
    expect(fake.startAgentRun).not.toHaveBeenCalled();
  });

  it("keeps a resumed session without a project where it is", async () => {
    const { result } = await render({ resumeSessionId: "sess-1" });

    await act(async () => result.current.setText("continue"));
    await act(async () => result.current.send());

    await waitFor(() => expect(fake.startAgentRun).toHaveBeenCalled());
    expect(fake.createProject).not.toHaveBeenCalled();
    expect(fake.startAgentRun).toHaveBeenCalledWith({ autoTitle: true, prompt: "continue", agent: "claude", mode: "bypassPermissions", resumeSessionId: "sess-1" });
  });

  it("uploads picked photos after the attach sheet closes and sends them with a default prompt", async () => {
    __setFile("file:///photo.jpg", "aGVsbG8=");
    mockLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///photo.jpg", fileName: "photo.jpg", mimeType: "image/jpeg", fileSize: 5, width: 1, height: 1 }],
    });
    const onStarted = jest.fn();
    const { result } = await render({ onStarted });

    await act(async () => result.current.openSheet("attach"));
    await act(async () => result.current.attach.select("library"));
    expect(mockLibrary).not.toHaveBeenCalled();
    await act(async () => result.current.onSheetDismissed());
    await waitFor(() => expect(result.current.attachments.items[0]?.status).toBe("ready"));

    expect(fake.createUpload).toHaveBeenCalledWith(
      { name: "photo.jpg", mimeType: "image/jpeg", data: "aGVsbG8=" },
      expect.objectContaining({ timeoutMs: expect.any(Number) }),
    );
    expect(result.current.primary).toBe("send");
    expect(result.current.canSend).toBe(true);

    await act(async () => result.current.send());
    await act(async () => result.current.newProject.create());
    await waitFor(() => expect(onStarted).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith(
      { autoTitle: true, prompt: "Take a look at this image.", agent: "claude", mode: "bypassPermissions", attachmentIds: [sampleUpload.id], projectId: "take-a-look-at-this-image" }
    );
    await waitFor(() => expect(result.current.attachments.items).toEqual([]));
  });

  it("blocks sending while an upload failed and retries it", async () => {
    __setFile("file:///photo.jpg", "aGVsbG8=");
    mockLibrary.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///photo.jpg", mimeType: "image/jpeg", width: 1, height: 1 }] });
    fake.createUpload.mockRejectedValueOnce(new ApiError(413, "bad_request", "Too big"));
    const { result } = await render();

    await act(async () => result.current.attachments.pick("library"));
    await waitFor(() => expect(result.current.attachments.items[0]?.status).toBe("error"));
    expect(result.current.attachments.items[0]?.error).toBe("Too big");
    expect(result.current.canSend).toBe(false);

    await act(async () => result.current.attachments.retry(result.current.attachments.items[0]!.key));
    await waitFor(() => expect(result.current.attachments.items[0]?.status).toBe("ready"));
    expect(result.current.canSend).toBe(true);
  });

  it("rejects files over the size limit before uploading", async () => {
    mockLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///huge.jpg", fileName: "huge.jpg", mimeType: "image/jpeg", fileSize: LIMITS.maxUploadBytes + 1, width: 1, height: 1 }],
    });
    const { result } = await render();

    await act(async () => result.current.attachments.pick("library"));
    expect(result.current.attachments.items).toEqual([]);
    expect(result.current.error).toMatch(/huge\.jpg is larger than/);
    expect(fake.createUpload).not.toHaveBeenCalled();
  });

  it("turns a voice message into an editable draft with its audio attached", async () => {
    __setFile("file:///cache/recording.m4a", "AAAA");
    const onStarted = jest.fn();
    const { result } = await render({ onStarted, defaultProjectId: "electron-hello" });

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    expect(recorder.record).toHaveBeenCalled();

    __setRecorderStatus({ durationMillis: 2_400 });
    await act(async () => result.current.voice.stop());

    await waitFor(() => expect(result.current.voice.phase).toBe("idle"));
    expect(fake.createUpload).toHaveBeenCalledWith(
      expect.objectContaining({ mimeType: "audio/mp4", data: "AAAA" }),
      expect.anything(),
    );
    expect(fake.transcribe).toHaveBeenCalledWith({ uploadId: sampleUpload.id, provider: "gemini" }, expect.anything());
    expect(fake.startAgentRun).not.toHaveBeenCalled();
    expect(result.current.text).toBe(sampleTranscription.text);
    expect(result.current.attachments.uploadIds).toEqual([sampleUpload.id]);
    expect(result.current.primary).toBe("send");

    await act(async () => result.current.setText("Edited transcript"));
    await act(async () => result.current.send());
    await waitFor(() => expect(onStarted).toHaveBeenCalledWith(started));
    expect(fake.startAgentRun).toHaveBeenCalledWith(
      { autoTitle: true, prompt: "Edited transcript", agent: "claude", mode: "bypassPermissions", attachmentIds: [sampleUpload.id], projectId: "electron-hello" },
    );
  });

  it("appends a second voice note's transcript to the draft", async () => {
    __setFile("file:///cache/recording.m4a", "AAAA");
    const { result } = await render({ defaultProjectId: "electron-hello" });
    await act(async () => result.current.setText("Fix the login screen."));

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    __setRecorderStatus({ durationMillis: 2_400 });
    await act(async () => result.current.voice.stop());

    await waitFor(() => expect(result.current.text).toBe(`Fix the login screen.\n${sampleTranscription.text}`));
  });

  it("uses the chosen provider and surfaces a Gemini fallback until dismissed", async () => {
    __setFile("file:///cache/recording.m4a", "AAAA");
    useSettingsStore.setState({ sttProvider: "native" });
    fake.transcribe.mockResolvedValueOnce({ ...sampleTranscription, fallbackReason: "quota exhausted" });
    const onStarted = jest.fn();
    const { result } = await render({ onStarted });

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    __setRecorderStatus({ durationMillis: 2_400 });
    await act(async () => result.current.voice.stop());

    await waitFor(() => expect(result.current.text).toBe(sampleTranscription.text));
    expect(onStarted).not.toHaveBeenCalled();
    expect(fake.transcribe).toHaveBeenCalledWith({ uploadId: sampleUpload.id, provider: "native" }, expect.anything());
    await waitFor(() => expect(result.current.voice.phase).toBe("idle"));
    expect(result.current.notice).toBe("Gemini unavailable — used native transcription: quota exhausted");
    expect(result.current.error).toBeNull();

    await act(async () => result.current.dismissNotice());
    expect(result.current.notice).toBeNull();
  });

  it("ignores taps shorter than the minimum recording length", async () => {
    const { result } = await render();

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    __setRecorderStatus({ durationMillis: 200 });
    await act(async () => result.current.voice.stop());

    await waitFor(() => expect(result.current.voice.phase).toBe("idle"));
    expect(fake.createUpload).not.toHaveBeenCalled();
  });

  it("keeps a recording whose transcription failed so it can be retried or discarded", async () => {
    __setFile("file:///cache/recording.m4a", "AAAA");
    fake.transcribe.mockRejectedValueOnce(new ApiError(503, "unavailable", "Speech-to-text is not configured"));
    const { result } = await render({ defaultProjectId: "electron-hello" });

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    __setRecorderStatus({ durationMillis: 3_000 });
    await act(async () => result.current.voice.stop());

    await waitFor(() => expect(result.current.voice.phase).toBe("failed"));
    expect(result.current.voice.error).toBe("Speech-to-text is not configured");
    expect(result.current.voice.elapsedLabel).toBe("0:03");

    await act(async () => result.current.voice.retry());
    await waitFor(() => expect(result.current.voice.phase).toBe("idle"));
    expect(fake.createUpload).toHaveBeenCalledTimes(1);
    expect(fake.transcribe).toHaveBeenCalledTimes(2);
    expect(fake.startAgentRun).not.toHaveBeenCalled();
    expect(result.current.text).toBe(sampleTranscription.text);
  });

  it("dictates into the draft on the device with Apple dictation", async () => {
    mockDictation.available = true;
    useSettingsStore.setState({ sttProvider: "apple" });
    const session = { stop: jest.fn(), cancel: jest.fn() };
    mockDictation.start.mockResolvedValue(session);
    const { result } = await render();
    await act(async () => result.current.setText("Fix the login screen."));

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    expect(recorder.record).not.toHaveBeenCalled();
    const [handlers] = mockDictation.start.mock.calls[0];
    await act(async () => handlers.onTranscript({ settled: "", interim: "then ship" }));
    expect(result.current.voice.transcript).toEqual({ settled: "", interim: "then ship" });
    expect(result.current.canSend).toBe(false);

    await act(async () => void result.current.voice.stop());
    expect(session.stop).toHaveBeenCalled();
    await act(async () => handlers.onEnd({ text: "Then ship it.", error: null }));
    expect(result.current.text).toBe("Fix the login screen. Then ship it.");
    expect(result.current.canSend).toBe(true);
    expect(fake.createUpload).not.toHaveBeenCalled();
    expect(fake.transcribe).not.toHaveBeenCalled();
  });

  it("records for the computer when a build has no Apple dictation", async () => {
    useSettingsStore.setState({ sttProvider: "apple" });
    const { result } = await render();
    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.voice.phase).toBe("recording"));
    expect(recorder.record).toHaveBeenCalled();
    expect(mockDictation.start).not.toHaveBeenCalled();
  });

  it("explains a denied microphone permission", async () => {
    requestRecordingPermissionsAsync.mockResolvedValueOnce({ granted: false, status: "denied", canAskAgain: false, expires: "never" });
    const { result } = await render();

    await act(async () => result.current.startVoice());
    await waitFor(() => expect(result.current.error).toMatch(/microphone/));
    expect(result.current.voice.phase).toBe("idle");
    expect(recorder.record).not.toHaveBeenCalled();
  });
});

describe("a chat on another Claude account", () => {
  const project = { ...sampleProject, claudeAccountId: "claude" };
  const renderChat = async (resumeAccountId: string) => {
    fake.claudeAccounts.mockResolvedValue(sampleClaudeAccountList);
    fake.listProjects.mockResolvedValue([project]);
    const view = await renderHook(
      () => useChatComposer({ onStarted: jest.fn(), defaultProjectId: project.id, resumeSessionId: "sess-1", resumeAccountId }),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(view.result.current.account?.id).toBe("claude"));
    return view;
  };

  it.each([
    ["primary", 1, 1],
    ["secondary", 0, 1],
    ["cancel", 0, 0],
  ])("sending asks first: %s", async (choice, copies, runs) => {
    mockChoose.mockResolvedValue(choice);
    const { result } = await renderChat("claude-work");
    await act(async () => result.current.setText("carry on"));
    await act(async () => result.current.send());
    await waitFor(() => expect(mockChoose).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fake.startAgentRun).toHaveBeenCalledTimes(runs));
    expect(fake.copyClaudeSession).toHaveBeenCalledTimes(copies);
    if (copies) expect(fake.copyClaudeSession).toHaveBeenCalledWith("sess-1", { accountId: "claude" });
    await waitFor(() => expect(result.current.text).toBe(runs ? "" : "carry on"));
  });

  it("does not send when the copy fails", async () => {
    mockChoose.mockResolvedValue("primary");
    fake.copyClaudeSession.mockRejectedValue(new ApiError(503, "unavailable", "disk full"));
    const { result } = await renderChat("claude-work");
    await act(async () => result.current.setText("carry on"));
    await act(async () => result.current.send());
    await waitFor(() => expect(fake.copyClaudeSession).toHaveBeenCalled());
    expect(fake.startAgentRun).not.toHaveBeenCalled();
    expect(result.current.text).toBe("carry on");
  });

  it("asks right after a switch, once the new account is saved", async () => {
    mockChoose.mockResolvedValue("primary");
    fake.setProjectClaudeAccount.mockImplementation(async () => {
      const updated = { ...project, claudeAccountId: "claude-work" };
      fake.listProjects.mockResolvedValue([updated]);
      return updated;
    });
    const { result } = await renderChat("claude");
    expect(mockChoose).not.toHaveBeenCalled();
    await act(async () => result.current.account?.select("claude-work"));
    await waitFor(() => expect(fake.copyClaudeSession).toHaveBeenCalledWith("sess-1", { accountId: "claude-work" }));
    expect(mockChoose).toHaveBeenCalledTimes(1);
    expect(fake.setProjectClaudeAccount.mock.invocationCallOrder[0]).toBeLessThan(mockChoose.mock.invocationCallOrder[0]!);
  });

  it("hands a queued message back as a draft when the question is cancelled", async () => {
    fake.claudeAccounts.mockResolvedValue(sampleClaudeAccountList);
    fake.listProjects.mockResolvedValue([project]);
    const run: AgentRun = { ...sampleAgentRun, projectId: project.id, sessionId: "sess-1", claudeAccountId: "claude-work", state: "running", endedAt: null };
    mockStream = { ...mockStream, run };
    const { result, rerender } = await renderHook(() => useAgentRunScreen(run.id), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.composer.account?.id).toBe("claude"));
    await act(async () => result.current.composer.setText("next step"));
    await act(async () => result.current.composer.send());
    mockStream = { ...mockStream, run: { ...run, state: "succeeded", endedAt: run.startedAt } };
    await act(async () => rerender({}));
    await waitFor(() => expect(result.current.composer.text).toBe("next step"));
    expect(mockChoose).toHaveBeenCalledTimes(1);
    expect(fake.startAgentRun).not.toHaveBeenCalled();
  });
});

describe("useNewAgentRun", () => {
  it("offers the projects as choices and opens the started run in place", async () => {
    const { result } = await renderHook(() => useNewAgentRun("electron-hello"), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.projectOptions).toHaveLength(1));
    expect(result.current.projectOptions[0]).toEqual({
      id: sampleProject.id,
      label: sampleProject.name,
      icon: frameworkIcon(sampleProject.framework),
    });
    expect(result.current.composer.projectId).toBe("electron-hello");
    expect(result.current.composer.project?.label).toBe(sampleProject.name);

    await act(async () => result.current.composer.setText("hello"));
    await act(async () => result.current.composer.send());
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/sandbox/agent/[id]", params: { id: started.id } }),
    );
  });

  it("has no options before the projects load", async () => {
    fake.listProjects.mockReturnValue(new Promise(() => undefined));
    const { result } = await renderHook(() => useNewAgentRun(null), { wrapper: wrapper() });
    expect(result.current.projectOptions).toEqual([]);
    expect(result.current.composer.projectId).toBeNull();
  });
});

describe("useAgentRunScreen", () => {
  const render = () => renderHook(() => useAgentRunScreen(sampleAgentRun.id), { wrapper: wrapper() });

  it("offers Stop while running and cancels only after confirmation", async () => {
    const { result } = await render();

    expect(result.current.running).toBe(true);
    expect(result.current.canContinue).toBe(false);
    expect(result.current.badge).toEqual({ label: "Running", tone: "info" });
    expect(result.current.brief).toBeNull();
    await waitFor(() => expect(result.current.headerActions).toHaveLength(4));
    expect(result.current.headerActions[0]).toMatchObject({ id: "cancel", label: "Stop run" });
    expect(result.current.headerActions[1]).toMatchObject({ id: "diff", label: "View diff" });
    expect(result.current.headerActions[2]).toMatchObject({ id: "more", label: "More" });
    expect(result.current.headerActions[3]).toMatchObject({ id: "sync", label: "Sync" });

    mockConfirm.mockResolvedValueOnce(false);
    await act(async () => result.current.headerActions[0].onPress());
    expect(fake.cancelAgentRun).not.toHaveBeenCalled();

    await act(async () => result.current.headerActions[0].onPress());
    await waitFor(() => expect(fake.cancelAgentRun).toHaveBeenCalledWith(sampleAgentRun.id));
    expect(mockConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ destructive: true, confirmLabel: "Stop run" }));
  });

  it("lists this chat's own changes and offers no sync on a host machine", async () => {
    fake.status.mockResolvedValue({ ...sampleStatus, runtime: "host" });
    const { result } = await render();
    await waitFor(() => expect(result.current.changes.count).toBe(1));
    expect(fake.getAgentRunChanges).toHaveBeenCalledWith(sampleAgentRun.id, expect.anything());
    expect(result.current.changes.rows[0]).toMatchObject({ type: "file", file: { path: "src/main.ts" } });
    expect(result.current.headerActions.map(({ id }) => id)).toEqual(["cancel", "diff", "more"]);
  });

  it("reports a failed cancel", async () => {
    fake.cancelAgentRun.mockRejectedValue(new Error("nope"));
    const { result } = await render();
    await act(async () => result.current.headerActions[0].onPress());
    await waitFor(() => expect(result.current.cancelError).toBe("nope"));
  });

  it("lets a finished run be continued in the same session and reloaded", async () => {
    mockStream = {
      ...mockStream,
      events: [{ kind: "text", seq: 1, ts: sampleAgentRun.startedAt, text: "Starting the build." }],
      run: {
        ...sampleAgentRun,
        state: "succeeded",
        endedAt: "2026-09-23T10:01:30.000Z",
        result: "Starting the build.",
        usage: { inputTokens: 8000, outputTokens: 4300, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 12_300 },
      },
    };
    const { result } = await render();

    expect(result.current.running).toBe(false);
    expect(result.current.canContinue).toBe(true);
    expect(result.current.brief).toBe("Succeeded in 1m 30s · 12.3k tokens · 8k in · 4.3k out");
    expect(result.current.result).toBeNull();
    expect(result.current.headerActions[0]).toMatchObject({ id: "reconnect", label: "Reload" });
    result.current.headerActions[0].onPress();
    expect(mockStream.reconnect).toHaveBeenCalled();
    expect(result.current.retry).toBe(mockStream.reconnect);

    await act(async () => result.current.composer.setText("and now the mac build"));
    await act(async () => result.current.composer.send());
    await waitFor(() => expect(fake.startAgentRun).toHaveBeenCalled());
    expect(fake.startAgentRun).toHaveBeenCalledWith(
      {
        autoTitle: true,
        prompt: "and now the mac build",
        agent: "claude",
        mode: sampleAgentRun.mode,
        model: sampleAgentRun.model,
        effort: sampleAgentRun.effort,
        projectId: sampleAgentRun.projectId,
        resumeSessionId: sampleAgentRun.sessionId,
      }
    );
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/sandbox/agent/[id]", params: { id: started.id } }),
    );
  });

  it("holds queued messages while a chat waits for a usage limit to reset", async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const waiting = { ...sampleAgentRun, state: "failed" as const, error: "limit", limitResetsAt: at, autoResumeAt: at };
    useQueueStore.getState().enqueue(waiting.id, { prompt: "then deploy", attachmentIds: [], attachments: [], brainContexts: [] });
    mockStream = { ...mockStream, run: waiting };
    const { result } = await render();
    expect(result.current.queued.messages).toHaveLength(1);
    expect(result.current.composer.text).toBe("");
    expect(fake.startAgentRun).not.toHaveBeenCalled();
    await act(async () => useQueueStore.getState().take(waiting.id));
  });

  it("retries a failed run with the same prompt, attachments and session", async () => {
    mockStream = { ...mockStream, run: { ...sampleAgentRun, state: "failed", error: "API Error: 529 Overloaded" } };
    const { result } = await render();

    expect(result.current.canRetryRun).toBe(true);
    await act(async () => result.current.retryRun());
    await waitFor(() =>
      expect(fake.startAgentRun).toHaveBeenCalledWith({
        autoTitle: true,
        prompt: sampleAgentRun.prompt,
        agent: "claude",
        mode: sampleAgentRun.mode,
        model: sampleAgentRun.model,
        effort: sampleAgentRun.effort,
        projectId: sampleAgentRun.projectId,
        attachmentIds: sampleAgentRun.attachments.map((upload) => upload.id),
        resumeSessionId: sampleAgentRun.sessionId,
      }),
    );
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/sandbox/agent/[id]", params: { id: started.id } }),
    );
  });

  it("queues messages sent while Claude works and sends them one at a time as each run ends", async () => {
    const { result, rerender } = await render();

    expect(result.current.composer.locked).toBe(false);
    await act(async () => result.current.composer.setText("also fix the header"));
    expect(result.current.composer.canSend).toBe(true);
    await act(async () => result.current.composer.send());
    await act(async () => result.current.composer.setText("and the footer"));
    await act(async () => result.current.composer.send());

    expect(result.current.composer.text).toBe("");
    expect(result.current.queued.messages.map((message) => message.prompt)).toEqual(["also fix the header", "and the footer"]);
    expect(fake.startAgentRun).not.toHaveBeenCalled();

    await act(async () => result.current.queued.onRemove(result.current.queued.messages[1]!.id));
    await act(async () => result.current.composer.setText("one more"));
    await act(async () => result.current.composer.send());

    mockStream = { ...mockStream, run: { ...sampleAgentRun, state: "succeeded", endedAt: "2026-09-23T10:01:30.000Z" } };
    await rerender({});
    await waitFor(() =>
      expect(fake.startAgentRun).toHaveBeenCalledWith({
        autoTitle: true,
        prompt: "also fix the header",
        agent: "claude",
        mode: sampleAgentRun.mode,
        model: sampleAgentRun.model,
        effort: sampleAgentRun.effort,
        projectId: sampleAgentRun.projectId,
        resumeSessionId: sampleAgentRun.sessionId,
      }),
    );
    expect(fake.startAgentRun).toHaveBeenCalledTimes(1);
    expect(result.current.queued.messages).toEqual([]);
    expect(useQueueStore.getState().queues[started.id]?.map((message) => message.prompt)).toEqual(["one more"]);
  });

  it("hands queued messages back as a draft when the run is stopped", async () => {
    const { result, rerender } = await render();
    await act(async () => result.current.composer.setText("try another way"));
    await act(async () => result.current.composer.send());

    mockStream = { ...mockStream, run: { ...sampleAgentRun, state: "cancelled", endedAt: "2026-09-23T10:01:30.000Z" } };
    await rerender({});
    await waitFor(() => expect(result.current.composer.text).toBe("try another way"));
    expect(fake.startAgentRun).not.toHaveBeenCalled();
  });

  it("shows earlier messages of the same chat above the run", async () => {
    const earlier = { ...sampleAgentRun, id: "run_earlier", state: "succeeded" as const, startedAt: "2026-09-23T09:00:00.000Z", result: "Done." };
    const otherChat = { ...earlier, id: "run_other", sessionId: "another-session" };
    fake.listAgentRuns.mockResolvedValue([sampleAgentRun, otherChat, earlier]);
    const { result } = await render();
    await waitFor(() => expect(result.current.history.map((run) => run.id)).toEqual(["run_earlier"]));
  });

  it("cannot continue a finished run without a session", async () => {
    mockStream = { ...mockStream, run: { ...sampleAgentRun, state: "failed", sessionId: null } };
    const { result } = await render();
    expect(result.current.canContinue).toBe(false);
    expect(result.current.badge).toEqual({ label: "Failed", tone: "danger" });
  });

  it("exposes loading and load errors before the run is known", async () => {
    mockStream = { ...mockStream, run: undefined, isLoading: true, loadError: new Error("gone"), error: "stream dropped" };
    const { result } = await render();

    expect(result.current.running).toBe(false);
    expect(result.current.badge).toBeUndefined();
    expect(result.current.brief).toBeNull();
    expect(result.current.canContinue).toBe(false);
    expect(result.current.isLoading).toBe(true);
    expect(result.current.loadError).toBe("gone");
  });
});
