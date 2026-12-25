import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";
import { sampleAgentRun, sampleClaudeSession, sampleInbox, sampleProject, sampleStatus, sampleVerdict } from "@tesseract/protocol/fixtures";

import VerdictsScreen from "@/app/verdicts";
import VerdictScreen from "@/app/verdicts/[id]";
import NewVerdictScreen from "@/app/verdicts/new";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ runs: "", id: "vrd_test" }),
  get router() {
    return mockRouter;
  },
}));

const run = { ...sampleAgentRun, id: "run_live", sessionId: null, resumedSessionId: null, state: "running" as const, prompt: "Ship the release" };
const outside = { ...sampleClaudeSession, sessionId: "s1", agentRunId: null, terminalId: null, title: "Outside chat" };

const fake = {
  sessions: jest.fn(),
  listAgentRuns: jest.fn(),
  inbox: jest.fn(),
  listProjects: jest.fn(),
  status: jest.fn(),
  listVerdicts: jest.fn(),
  createVerdict: jest.fn(),
  getVerdict: jest.fn(),
  updateVerdict: jest.fn(),
};

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  fake.sessions.mockReset().mockResolvedValue([outside]);
  fake.listAgentRuns.mockReset().mockResolvedValue([run]);
  fake.inbox.mockReset().mockResolvedValue({ ...sampleInbox, items: [], unreadCount: 0, attentionCount: 0 });
  fake.listProjects.mockReset().mockResolvedValue([sampleProject]);
  fake.status.mockReset().mockResolvedValue(sampleStatus);
  fake.listVerdicts.mockReset().mockResolvedValue([]);
  fake.createVerdict.mockReset().mockResolvedValue({ id: "verdict_1" });
  (TesseractClient as unknown as jest.Mock).mockReset().mockImplementation(() => fake);
});

const wrapper = () => createWrapper(createTestQueryClient());

describe("creating a verdict", () => {
  it("starts from the empty verdicts screen", async () => {
    await render(<VerdictsScreen />, { wrapper: wrapper() });
    await waitFor(() => expect(screen.getByText("No verdicts yet")).toBeOnTheScreen());
    const buttons = screen.getAllByRole("button", { name: "New verdict" });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) await fireEvent.press(button);
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/verdicts/new", params: { runs: "" } });
  });

  it("offers another verdict while one is still watching", async () => {
    fake.listVerdicts.mockResolvedValue([sampleVerdict]);
    await render(<VerdictsScreen />, { wrapper: wrapper() });
    await waitFor(() => expect(screen.getByTestId("verdicts-create")).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId("verdicts-create"));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/verdicts/new", params: { runs: "" } });
  });

  it("picks chats in the form and starts the verdict", async () => {
    await render(<NewVerdictScreen />, { wrapper: wrapper() });
    expect(screen.getByTestId("verdict-form-submit")).toBeDisabled();
    await fireEvent.press(screen.getByTestId("verdict-form-choose-chats"));
    await waitFor(() => expect(screen.getByTestId("verdict-picker-chat-run_live")).toBeOnTheScreen());
    expect(screen.queryByText("Outside chat")).toBeNull();
    await fireEvent.changeText(screen.getByTestId("verdict-picker-search"), "nothing like it");
    expect(screen.getByText("No chats match")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId("verdict-picker-search"), "release");
    await fireEvent.press(screen.getByTestId("verdict-picker-chat-run_live"));
    await fireEvent.press(screen.getByTestId("verdict-picker-done"));
    expect(screen.getByTestId("verdict-form-chat-run_live", { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByTestId("verdict-form-submit", { includeHiddenElements: true }));
    await waitFor(() => expect(fake.createVerdict).toHaveBeenCalledWith(expect.objectContaining({ agentRunIds: ["run_live"] })));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/verdicts/verdict_1"));
  });

  it("filters the chats by status and project", async () => {
    const other = { ...sampleProject, id: "prj_other", name: "Other app" };
    const done = { ...run, id: "run_done", state: "succeeded" as const, prompt: "Fix the sidebar", projectId: other.id, startedAt: new Date().toISOString() };
    fake.listAgentRuns.mockResolvedValue([{ ...run, projectId: sampleProject.id }, done]);
    fake.listProjects.mockResolvedValue([sampleProject, other]);
    await render(<NewVerdictScreen />, { wrapper: wrapper() });
    await fireEvent.press(screen.getByTestId("verdict-form-choose-chats"));
    await waitFor(() => expect(screen.getByTestId("verdict-picker-chat-run_done")).toBeOnTheScreen());

    await fireEvent.press(screen.getByTestId("verdict-picker-status-running"));
    expect(screen.queryByTestId("verdict-picker-chat-run_done")).toBeNull();
    expect(screen.getByTestId("verdict-picker-chat-run_live")).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId("verdict-picker-status-all"));
    await fireEvent.press(screen.getByTestId("verdict-picker-project"));
    await fireEvent.press(screen.getByTestId("verdict-picker-projects-prj_other"));
    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId("verdict-picker-chat-run_done", hidden)).toBeTruthy();
    expect(screen.queryByTestId("verdict-picker-chat-run_live", hidden)).toBeNull();
  });

  it("asks the picked agent once the chats finish", async () => {
    await render(<NewVerdictScreen />, { wrapper: wrapper() });
    await fireEvent.press(screen.getByTestId("verdict-form-choose-chats"));
    await waitFor(() => expect(screen.getByTestId("verdict-picker-chat-run_live")).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId("verdict-picker-chat-run_live"));
    await fireEvent.press(screen.getByTestId("verdict-picker-done"));
    const hidden = { includeHiddenElements: true };
    await fireEvent.press(screen.getByTestId("verdict-form-add-prompt", hidden));
    await fireEvent.changeText(screen.getByTestId("verdict-step-0-text", hidden), "Ship it");
    await fireEvent.press(screen.getByTestId("verdict-step-0-agent-chip", hidden));
    await fireEvent.press(screen.getByRole("button", { name: "OpenCode" }));
    await fireEvent.press(screen.getByTestId("verdict-form-submit", hidden));
    await waitFor(() =>
      expect(fake.createVerdict).toHaveBeenCalledWith(expect.objectContaining({ actions: [{ kind: "prompt", prompt: "Ship it", agent: "opencode" }] })),
    );
  });
});

describe("a watching verdict", () => {
  it("switches the agent of its prompt", async () => {
    const actions = [{ kind: "command" as const, command: "ls" }, { kind: "prompt" as const, prompt: "Ship it", agent: "claude" as const, model: "opus" }];
    const verdict = { ...sampleVerdict, id: "vrd_test", state: "watching" as const, actions, actionResults: [] };
    fake.getVerdict.mockResolvedValue(verdict);
    fake.updateVerdict.mockImplementation(async (_id: string, body: object) => ({ ...verdict, ...body }));
    await render(<VerdictScreen />, { wrapper: wrapper() });
    await waitFor(() => expect(screen.getByText("2. Ask Claude")).toBeOnTheScreen());
    await fireEvent.press(screen.getByTestId("verdict-action-1-agent-chip"));
    await fireEvent.press(screen.getByRole("button", { name: "OpenCode" }));
    await waitFor(() => expect(fake.updateVerdict).toHaveBeenCalledWith(verdict.id, { actions: [actions[0], { kind: "prompt", prompt: "Ship it", agent: "opencode" }] }));
    await waitFor(() => expect(screen.getByText("2. Ask OpenCode", { includeHiddenElements: true })).toBeTruthy());
  });
});
