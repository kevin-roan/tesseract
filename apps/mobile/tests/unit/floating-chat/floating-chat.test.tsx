import { AppState } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { sampleAgentRun, sampleProject, sampleUsageReport } from "@tesseract/protocol/fixtures";
import { TesseractClient } from "@tesseract/client";
import type { AgentRun, StartAgentRun } from "@tesseract/protocol";

import FloatingChat from "@/features/floating-chat/components/floating-chat";
import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useQuickRunsStore } from "@/features/floating-chat/store/quick-runs-store";
import { FLOATING_CHAT_COPY as L } from "@/features/floating-chat/utils/constants";
import { useIslandStore } from "@/features/island/store/island-store";
import { useSettingsStore } from "@/features/settings/store/settings-store";

import { launchImageLibraryAsync } from "../../mocks/expo-image-picker";
import { createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), canGoBack: () => false, back: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));

const MockClient = TesseractClient as unknown as jest.Mock;
const run = (id: string, prompt: string): AgentRun => ({
  ...sampleAgentRun,
  id,
  prompt,
  state: "running",
  title: null,
  sessionId: null,
  attachments: [],
  projectId: null,
});
let runs: AgentRun[] = [];
const fake = {
  listAgentRuns: jest.fn(async () => runs),
  startAgentRun: jest.fn(async ({ prompt, projectId }: StartAgentRun) => {
    const started = { ...run(`run_quick_${runs.length + 1}`, prompt), projectId: projectId ?? null };
    runs = [started, ...runs];
    return started;
  }),
  listProcesses: jest.fn(async () => []),
  listBuilds: jest.fn(async () => []),
  listProjects: jest.fn(async () => [sampleProject]),
  usage: jest.fn(async () => sampleUsageReport),
  sessions: jest.fn(async () => []),
  inbox: jest.fn(async () => ({ items: [], unreadCount: 0 })),
  getAgentRun: jest.fn(async (id: string) => ({ ...runs.find((entry) => entry.id === id)!, events: [] })),
  openAgentRun: jest.fn(() => ({ close: jest.fn() })),
  createUpload: jest.fn(() => new Promise(() => undefined)),
};
const host = { onMinimize: jest.fn(), onExpand: jest.fn(), onClose: jest.fn() };

beforeEach(() => {
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
  resetSandboxState();
  seedActiveSandbox();
  runs = [];
  jest.clearAllMocks();
  useIslandStore.getState().reset();
  useFloatingChatStore.getState().reset();
  useFloatingChatStore.getState().show();
  useQuickRunsStore.setState({ ids: [] });
  useSettingsStore.setState({ incognito: false });
  MockClient.mockImplementation(() => fake);
});

const open = () => render(<FloatingChat host="app" {...host} />, { wrapper: createWrapper(createTestQueryClient()) });

async function send(prompt: string) {
  await fireEvent.changeText(await screen.findByLabelText(L.placeholder), prompt);
  await fireEvent.press(screen.getByLabelText("Send"));
  await screen.findByLabelText(prompt);
}

describe("<FloatingChat />", () => {
  it("stays on the composer and stacks a card per message, newest first, in the workspace root", async () => {
    await open();
    await send("First prompt");
    await send("Second prompt");
    expect(screen.getByLabelText(L.placeholder).props.value).toBe("");
    expect(useQuickRunsStore.getState().ids).toEqual(["run_quick_2", "run_quick_1"]);
    expect(fake.startAgentRun).toHaveBeenCalledWith(expect.not.objectContaining({ projectId: expect.anything() }));
    expect(screen.queryByText("New chat")).toBeNull();
  });

  it("opens a card in the window, goes back, and settles it", async () => {
    await open();
    await send("Fix the build");
    await fireEvent.press(screen.getByLabelText("Fix the build"));
    expect(useFloatingChatStore.getState().runId).toBe("run_quick_1");
    expect(await screen.findByTestId("run-composer")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText(L.back));
    await fireEvent.press(await screen.findByLabelText(L.settleRun("Fix the build")));
    expect(useQuickRunsStore.getState().ids).toEqual([]);
  });

  it("hands the shown chat to the full app and returns to the composer", async () => {
    await open();
    await send("Fix the build");
    await fireEvent.press(screen.getByLabelText("Fix the build"));
    await fireEvent.press(await screen.findByLabelText(L.expand));
    expect(host.onExpand).toHaveBeenCalledWith("run_quick_1");
    expect(useFloatingChatStore.getState().runId).toBeNull();
  });

  it("hides names and titles in incognito", async () => {
    await open();
    await send("Secret plan");
    await fireEvent.press(screen.getByLabelText(L.incognitoOff));
    expect(screen.queryByLabelText("Secret plan")).toBeNull();
    expect(screen.getByLabelText(L.incognitoOn)).toBeOnTheScreen();
    expect(screen.getByLabelText(L.settleRun(L.hidden))).toBeOnTheScreen();
  });

  it("puts shared text and the island's draft into its own composer", async () => {
    useIslandStore.getState().queueSharedItems([
      { id: "a", kind: "url", uri: null, text: "https://x.y", name: "x", mimeType: "text/plain", sizeBytes: null, createdAt: "" },
    ]);
    await open();
    await fireEvent.press(await screen.findByText(L.attachSharedAction));
    expect(screen.getByLabelText(L.placeholder).props.value).toBe("https://x.y");
    await act(async () => useIslandStore.getState().setPendingDraft({ text: "from capture", files: [], source: "capture" }));
    await waitFor(() => expect(screen.getByLabelText(L.placeholder).props.value).toBe("https://x.y\nfrom capture"));
  });

  it("opens the picker a button outside asked for, once", async () => {
    useFloatingChatStore.getState().show({ attach: "photos" });
    await open();
    await waitFor(() => expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1));
    expect(useFloatingChatStore.getState().attach).toBeNull();
  });
});
