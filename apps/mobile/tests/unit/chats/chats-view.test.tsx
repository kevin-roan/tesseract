import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";
import { sampleAgentRun, sampleClaudeSession, sampleInbox, sampleProject, sampleStatus } from "@tesseract/protocol/fixtures";

import ChatsView from "@/features/chats/components/chats-view";
import { CHATS_TAB_COPY } from "@/features/chats/utils/content";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissTo: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("@/features/machines/components/machine-header", () => ({ __esModule: true, default: () => null }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  get router() {
    return mockRouter;
  },
}));

const MockClient = TesseractClient as unknown as jest.Mock;
const recently = new Date().toISOString();
const session = { ...sampleClaudeSession, startedAt: recently, sessionId: "s1", agentRunId: null, terminalId: null, active: false };
const run = { ...sampleAgentRun, startedAt: recently, id: "run_live", sessionId: null, resumedSessionId: null, state: "running" as const, prompt: "Ship the release" };

const fake = {
  sessions: jest.fn(),
  listAgentRuns: jest.fn(),
  inbox: jest.fn(),
  listProjects: jest.fn(),
  listBuilds: jest.fn(),
  status: jest.fn(),
  claudeCommands: jest.fn(),
};

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  fake.sessions.mockReset().mockResolvedValue([session]);
  fake.listAgentRuns.mockReset().mockResolvedValue([run]);
  fake.inbox.mockReset().mockResolvedValue({ ...sampleInbox, items: [], unreadCount: 0, attentionCount: 0 });
  fake.listProjects.mockReset().mockResolvedValue([sampleProject]);
  fake.listBuilds.mockReset().mockResolvedValue([]);
  fake.status.mockReset().mockResolvedValue(sampleStatus);
  MockClient.mockReset().mockImplementation(() => fake);
});

const show = () => render(<ChatsView />, { wrapper: createWrapper(createTestQueryClient()) });

describe("<ChatsView />", () => {
  it("lists chats, narrows to running ones and opens one", async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId("chat-s1")).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId("chats-filter-running"));
    expect(screen.queryByTestId("chat-s1")).toBeNull();
    await fireEvent.press(screen.getByTestId("chat-run_live"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/sandbox/agent/[id]", params: { id: "run_live" } });
  });

  it("puts the project picked in the rail on the composer, and takes it off again", async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId(`chats-project-${sampleProject.id}`)).toBeOnTheScreen());
    await waitFor(() => expect(screen.getByRole("button", { name: "No project" })).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId(`chats-project-${sampleProject.id}`));
    expect(screen.queryByRole("button", { name: "No project" })).toBeNull();
    await fireEvent.press(screen.getByTestId(`chats-project-${sampleProject.id}`));
    expect(screen.getByRole("button", { name: "No project" })).toBeOnTheScreen();
  });

  it("shows the agent's own logo on the composer", async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId("composer-agent-chip")).toBeOnTheScreen());
    expect(screen.getByTestId("image-icon-claude")).toBeOnTheScreen();
  });

  it("searches and clears a search without matches", async () => {
    await show();
    await waitFor(() => expect(screen.getByTestId("chats-search-toggle")).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId("chats-search-toggle"));
    await fireEvent.changeText(screen.getByTestId("chats-search"), "nothing like it");
    expect(screen.getByText("No chats match")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Clear filters"));
    expect(screen.getByTestId("chat-run_live")).toBeOnTheScreen();
  });

  it("groups Claude Code chats by project with its framework, and by folder outside every project", async () => {
    fake.sessions.mockResolvedValue([session, { ...session, sessionId: "s2", projectId: null, cwd: "/home/me/scratch" }]);
    fake.listAgentRuns.mockResolvedValue([]);
    await show();
    await waitFor(() => expect(screen.getByTestId("chat-s2")).toBeOnTheScreen());
    expect(screen.getByTestId("chats-section-framework-electron-hello")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "scratch" })).toBeOnTheScreen();
  });

  it("says chats from the computer appear on their own when there are none", async () => {
    fake.sessions.mockResolvedValue([]);
    fake.listAgentRuns.mockResolvedValue([]);
    await show();
    await waitFor(() => expect(screen.getByText(CHATS_TAB_COPY.emptyMessage)).toBeOnTheScreen());
    expect(screen.queryByText(/sync|add a project/i)).toBeNull();
  });

  it("says when Claude is waiting", async () => {
    fake.inbox.mockResolvedValue({ ...sampleInbox, attentionCount: 1 });
    await show();
    await waitFor(() => expect(screen.getByTestId("home-status-inbox")).toBeOnTheScreen());
    await fireEvent.press(screen.getByLabelText("Open inbox"));
    expect(mockRouter.push).toHaveBeenCalledWith("/inbox");
  });
});
