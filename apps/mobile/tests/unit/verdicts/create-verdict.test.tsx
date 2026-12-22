import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TesseractClient } from "@tesseract/client";
import { sampleAgentRun, sampleClaudeSession, sampleInbox, sampleProject, sampleStatus } from "@tesseract/protocol/fixtures";

import VerdictsScreen from "@/app/verdicts";
import NewVerdictScreen from "@/app/verdicts/new";

import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ runs: "" }),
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
});
