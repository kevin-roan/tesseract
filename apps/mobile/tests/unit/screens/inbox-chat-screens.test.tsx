import { fireEvent, render, screen } from "@testing-library/react-native";
import { ChecksIcon } from "phosphor-react-native";
import { sampleClaudeSession, sampleInbox } from "@tesseract/protocol/fixtures";

import ResumeChatScreen from "@/app/chats/[id]";
import ChatsScreen from "@/app/chats/index";
import InboxScreen from "@/app/inbox";
import { groupInbox } from "@/features/inbox/utils/group";
import { chatComposerState } from "../chat/fixtures";

const mockInbox = jest.fn();
const mockChats = jest.fn();
const mockResume = jest.fn();
const mockMessages = jest.fn();

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ id: "ba4ddfd2" }), useIsFocused: () => true }));
jest.mock("@/features/inbox/hooks/use-inbox-screen", () => ({ useInboxScreen: () => mockInbox() }));
jest.mock("@/features/chats/hooks/use-chats-screen", () => ({ useChatsScreen: () => mockChats() }));
jest.mock("@/features/chats/hooks/use-session-messages", () => ({ useSessionMessages: () => mockMessages() }));
jest.mock("@/features/chats/hooks/use-resume-chat", () => ({ useResumeChat: () => mockResume() }));

function inbox(overrides: object = {}) {
  return {
    hydrated: true,
    paired: true,
    back: jest.fn(),
    pair: jest.fn(),
    sections: groupInbox(sampleInbox.items),
    projectOptions: [] as { value: string; label: string }[],
    projectFilter: "all",
    selectProject: jest.fn(),
    projectName: () => "Electron hello",
    frameworkOf: () => "electron",
    titleOf: (item: { title: string }) => item.title,
    forkOf: () => null,
    unreadCount: 1,
    attentionCount: 1,
    loading: false,
    error: null,
    retry: jest.fn(),
    markError: null,
    open: jest.fn(),
    markOne: jest.fn(),
    headerActions: [{ id: "mark-all-read", icon: ChecksIcon, label: "Mark all read", onPress: jest.fn() }],
    refreshing: false,
    refresh: jest.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("InboxScreen", () => {
  it("filters by project from the segmented control", async () => {
    const state = inbox({
      projectOptions: [
        { value: "all", label: "All" },
        { value: "hello", label: "Electron hello" },
      ],
    });
    mockInbox.mockReturnValue(state);
    await render(<InboxScreen />);

    expect(screen.getByRole("tab", { name: "All" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("tab", { name: "Electron hello" }));
    expect(state.selectProject).toHaveBeenCalledWith("hello");
  });

  it("groups items and opens them on press", async () => {
    const state = inbox();
    mockInbox.mockReturnValue(state);
    await render(<InboxScreen />);

    expect(screen.getByText("Needs you")).toBeOnTheScreen();
    expect(screen.getByText("Earlier")).toBeOnTheScreen();
    const row = screen.getByRole("button", { name: new RegExp(sampleInbox.items[0].title) });
    await fireEvent.press(row);
    expect(state.open).toHaveBeenCalledWith(sampleInbox.items[0]);
    await fireEvent(row, "longPress");
    expect(state.markOne).toHaveBeenCalledWith(sampleInbox.items[0]);
    await fireEvent.press(screen.getByLabelText("Mark all read"));
    expect(state.headerActions[0].onPress).toHaveBeenCalled();
  });

  it("says which items are about a fork", async () => {
    mockInbox.mockReturnValue(inbox({ forkOf: (item: { id: string }) => (item.id === sampleInbox.items[0].id ? { title: "Fix the login", runId: null } : null) }));
    await render(<InboxScreen />);
    expect(screen.getAllByText("forked from Fix the login")).toHaveLength(1);
  });

  it("shows the empty and error states", async () => {
    mockInbox.mockReturnValue(inbox({ sections: [], headerActions: [] }));
    await render(<InboxScreen />);
    expect(screen.getByText("Nothing needs you")).toBeOnTheScreen();

    const retry = jest.fn();
    mockInbox.mockReturnValue(inbox({ error: "Offline", retry }));
    await render(<InboxScreen />);
    await fireEvent.press(screen.getByText("Retry"));
    expect(retry).toHaveBeenCalled();
  });
});

describe("chat screens", () => {
  it("lists every chat and opens one", async () => {
    const open = jest.fn();
    mockChats.mockReturnValue({
      hydrated: true,
      paired: true,
      back: jest.fn(),
      items: [sampleClaudeSession],
      loading: false,
      error: null,
      retry: jest.fn(),
      open,
      newChat: jest.fn(),
      projectName: () => null,
      forkOf: () => ({ title: null, runId: null }),
      needsMe: () => true,
      refreshing: false,
      refresh: jest.fn(),
    });
    await render(<ChatsScreen />);
    expect(screen.getByText("forked from another chat")).toBeOnTheScreen();
    expect(screen.getByLabelText("Needs me")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(sampleClaudeSession.title!));
    expect(open).toHaveBeenCalledWith(sampleClaudeSession);
  });

  it("resumes a chat with a prompt", async () => {
    const at = sampleClaudeSession.lastActiveAt;
    mockMessages.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        sessionId: sampleClaudeSession.sessionId,
        truncated: false,
        messages: [
          { id: "1", role: "user", text: "Fix the header", at },
          { id: "2", role: "assistant", text: "The header is fixed.", at },
        ],
      },
    });
    const send = jest.fn();
    mockResume.mockReturnValue({
      back: jest.fn(),
      session: sampleClaudeSession,
      title: sampleClaudeSession.title,
      project: "Electron hello",
      loading: false,
      error: null,
      composer: chatComposerState({ text: "Keep going", primary: "send", canSend: true, send }),
      headerActions: [],
      toolsMenu: { visible: false, items: [], title: "Open", onClose: jest.fn() },
      runId: null,
      showRun: jest.fn(),
    });
    await render(<ResumeChatScreen />);
    expect(screen.getByText("Fix the header")).toBeOnTheScreen();
    expect(screen.getByText("The header is fixed.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("Send"));
    expect(send).toHaveBeenCalled();
  });

  it("falls back to the preview when the computer cannot send the whole chat", async () => {
    mockMessages.mockReturnValue({ isLoading: false, data: undefined, error: Object.assign(new Error("Not found"), { status: 404 }) });
    mockResume.mockReturnValue({
      back: jest.fn(),
      session: sampleClaudeSession,
      title: sampleClaudeSession.title,
      project: null,
      error: null,
      composer: chatComposerState({}),
      headerActions: [],
      toolsMenu: { visible: false, items: [], title: "Open", onClose: jest.fn() },
      runId: null,
      showRun: jest.fn(),
    });
    await render(<ResumeChatScreen />);
    expect(screen.getByText(sampleClaudeSession.preview!)).toBeOnTheScreen();
    expect(screen.getByText(/Update Tesseract on your computer/)).toBeOnTheScreen();
  });
});
