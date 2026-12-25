import { act, renderHook, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";
import {
  sampleAgentRun,
  sampleBuild,
  sampleClaudeSession,
  sampleIdentity,
  sampleInbox,
  sampleProject,
  sampleUsageReport,
} from "@tesseract/protocol/fixtures";

import { useChatsScreen } from "@/features/chats/hooks/use-chats-screen";
import { useResumeChat } from "@/features/chats/hooks/use-resume-chat";
import { useUsage } from "@/features/home/hooks/use-usage";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  get router() {
    return mockRouter;
  },
}));

const MockClient = TesseractClient as unknown as jest.Mock;
const fake = {
  usage: jest.fn(),
  sessions: jest.fn(),
  inbox: jest.fn(),
  listProjects: jest.fn(),
  identity: jest.fn(),
  startAgentRun: jest.fn(),
  listBuilds: jest.fn(),
};

const wrapper = () => ({ wrapper: createWrapper(createTestQueryClient()) });

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  fake.usage.mockReset().mockResolvedValue(sampleUsageReport);
  fake.sessions.mockReset().mockResolvedValue([sampleClaudeSession]);
  fake.inbox.mockReset().mockResolvedValue(sampleInbox);
  fake.listProjects.mockReset().mockResolvedValue([sampleProject]);
  fake.identity.mockReset().mockResolvedValue(sampleIdentity);
  fake.startAgentRun.mockReset().mockResolvedValue({ ...sampleAgentRun, id: "run_resumed" });
  fake.listBuilds.mockReset().mockResolvedValue([sampleBuild]);
  MockClient.mockReset().mockImplementation(() => fake);
});

describe("useUsage", () => {
  it("asks the controller for the selected range", async () => {
    const { result } = await renderHook(() => useUsage(30), wrapper());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(fake.usage).toHaveBeenCalledWith({ days: 30 }, { signal: expect.any(Object) });
  });
});

describe("chat screens", () => {
  it("lists up to fifty sessions", async () => {
    fake.sessions.mockResolvedValue([{ ...sampleClaudeSession, startedAt: new Date().toISOString() }]);
    const { result } = await renderHook(() => useChatsScreen(), wrapper());
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    await waitFor(() => expect(result.current.projectName(sampleProject.id)).toBe(sampleProject.name));
    expect(fake.sessions).toHaveBeenCalledWith({ limit: 50 }, expect.anything());
  });

  it("lists chats older than a month only when all are asked for", async () => {
    const { result } = await renderHook(() => useChatsScreen(), wrapper());
    await waitFor(() => expect(result.current.onlyOlder).toBe(true));
    expect(result.current.items).toHaveLength(0);

    await act(async () => result.current.toggleRange());
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(fake.sessions).toHaveBeenLastCalledWith({ limit: 200, all: true }, expect.anything());
  });

  it("resumes a session with a new agent run and shows it in the same screen", async () => {
    const id = sampleClaudeSession.sessionId;
    const { result } = await renderHook(() => useResumeChat(id), wrapper());
    await waitFor(() => expect(result.current.session).not.toBeNull());
    await waitFor(() => expect(result.current.project).toBe(sampleProject.name));
    expect(result.current.title).toBe(sampleClaudeSession.title);
    expect(result.current.project).toBe(sampleProject.name);

    await act(async () => result.current.composer.setText("Keep going"));
    await act(async () => result.current.composer.send());
    await waitFor(() => expect(result.current.runId).toBe("run_resumed"));
    expect(fake.startAgentRun).toHaveBeenCalledWith({
      autoTitle: true,
      prompt: "Keep going",
      agent: "claude",
      mode: "bypassPermissions",
      projectId: sampleProject.id,
      resumeSessionId: id,
    });
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});
