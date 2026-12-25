import { AppState, type AppStateStatus } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { sampleAgentRun, sampleProcess, sampleProject, sampleUsageReport } from "@tesseract/protocol/fixtures";
import { TesseractClient } from "@tesseract/client";

import IslandHost from "@/features/island/components/island-host";
import { useIslandStore } from "@/features/island/store/island-store";
import { useQuickRunsStore } from "@/features/floating-chat/store/quick-runs-store";
import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useSettingsStore } from "@/features/settings/store/settings-store";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { __emitAction, __reset as resetIsland, currentActivityId, endActivity, startActivity, updateActivity } from "../../mocks/tesseract-island";
import { TEST_SANDBOX, createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

let mockPathname = "/";
const mockNav = { agentRun: jest.fn(), sandboxHub: jest.fn(), newAgentRun: jest.fn(), project: jest.fn(), build: jest.fn() };

jest.mock("expo-router", () => ({ useIsFocused: () => true, usePathname: () => mockPathname, router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), canGoBack: () => false, back: jest.fn() } }));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), TesseractClient: jest.fn() }));
jest.mock("@/features/sandbox/hooks/use-sandbox-navigation", () => ({ useSandboxNavigation: () => mockNav }));

const MockClient = TesseractClient as unknown as jest.Mock;
const fake = {
  listAgentRuns: jest.fn(),
  listProcesses: jest.fn(),
  listBuilds: jest.fn(),
  listProjects: jest.fn(),
  usage: jest.fn(),
  sessions: jest.fn(),
  cancelAgentRun: jest.fn(),
  stopProcess: jest.fn(),
  cancelBuild: jest.fn(),
  registerLiveActivity: jest.fn(),
  inbox: jest.fn(),
  getAgentRun: jest.fn(),
  openAgentRun: jest.fn(),
};

beforeEach(() => {
  resetSandboxState();
  seedActiveSandbox();
  resetIsland();
  mockPathname = "/";
  for (const fn of Object.values(mockNav)) fn.mockClear();
  useIslandStore.getState().reset();
  useFloatingChatStore.getState().reset();
  useQuickRunsStore.setState({ ids: [] });
  useSettingsStore.setState({ islandPlacement: "bottomRight", liveActivity: true });
  for (const fn of Object.values(fake)) fn.mockReset();
  fake.listAgentRuns.mockResolvedValue([{ ...sampleAgentRun, attachments: [] }]);
  fake.listProcesses.mockResolvedValue([sampleProcess]);
  fake.listBuilds.mockResolvedValue([]);
  fake.listProjects.mockResolvedValue([sampleProject]);
  fake.usage.mockResolvedValue(sampleUsageReport);
  fake.sessions.mockResolvedValue([]);
  fake.inbox.mockResolvedValue({ items: [], unreadCount: 0 });
  fake.getAgentRun.mockResolvedValue({ ...sampleAgentRun, attachments: [], events: [] });
  fake.openAgentRun.mockReturnValue({ close: jest.fn() });
  fake.cancelAgentRun.mockResolvedValue({ ...sampleAgentRun, state: "cancelled" });
  fake.stopProcess.mockResolvedValue({ ...sampleProcess, state: "stopped" });
  MockClient.mockReset().mockImplementation(() => fake);
});

afterEach(() => jest.restoreAllMocks());

const renderHost = () => render(<IslandHost />, { wrapper: createWrapper(createTestQueryClient()) });

const openChat = async () => {
  await renderHost();
  await fireEvent.press(await screen.findByTestId("island-capsule"));
  await screen.findByTestId("floating-window");
};

describe("<IslandHost />", () => {
  it("keeps the chat button on screen with nothing running", async () => {
    fake.listAgentRuns.mockResolvedValue([]);
    fake.listProcesses.mockResolvedValue([]);
    await renderHost();
    expect(await screen.findByText("Chat")).toBeOnTheScreen();
    expect(screen.queryByTestId("floating-window")).toBeNull();
  });

  it("opens the floating chat with everything that runs, and stops it from there", async () => {
    await renderHost();
    const button = await screen.findByTestId("island-capsule");
    expect(await screen.findByLabelText("Working, 2 tasks")).toBeOnTheScreen();
    await fireEvent.press(button);

    expect(useFloatingChatStore.getState().open).toBe(true);
    await fireEvent.press(await screen.findByLabelText("Stop Build the Windows installer"));
    await waitFor(() => expect(fake.cancelAgentRun).toHaveBeenCalledWith(sampleAgentRun.id));
    await fireEvent.press(screen.getByLabelText("Stop dev"));
    await waitFor(() => expect(fake.stopProcess).toHaveBeenCalledWith(sampleProcess.id));
  });

  it("minimizes into the button with the window still mounted, and closes for good", async () => {
    await openChat();
    await fireEvent.press(screen.getByLabelText("Minimize"));
    expect(useFloatingChatStore.getState()).toMatchObject({ open: false, mounted: true });
    expect(screen.getByTestId("floating-window", { includeHiddenElements: true })).toBeTruthy();

    await fireEvent.press(screen.getByTestId("island-capsule"));
    await fireEvent.press(screen.getByLabelText("Close"));
    await waitFor(() => expect(useFloatingChatStore.getState()).toMatchObject({ open: false, mounted: false }));
    expect(screen.queryByTestId("floating-window", { includeHiddenElements: true })).toBeNull();
  });

  it("opens a command's output on the screen underneath and gets out of the way", async () => {
    await openChat();
    await fireEvent.press(await screen.findByLabelText("dev"));
    expect(mockNav.project).toHaveBeenCalledWith(sampleProcess.projectId, sampleProcess.id);
    expect(useFloatingChatStore.getState().open).toBe(false);
  });

  it("expands the open chat to the full screen, unless it is already there", async () => {
    await openChat();
    await act(async () => useFloatingChatStore.getState().select(sampleAgentRun.id));
    await fireEvent.press(screen.getByLabelText("Open in Tesseract"));
    await waitFor(() => expect(mockNav.agentRun).toHaveBeenCalledWith(sampleAgentRun.id));
    expect(useFloatingChatStore.getState()).toMatchObject({ open: false, runId: null });

    mockNav.agentRun.mockClear();
    mockPathname = `/sandbox/agent/${sampleAgentRun.id}`;
    await act(async () => useFloatingChatStore.getState().show({ runId: sampleAgentRun.id }));
    await fireEvent.press(screen.getByLabelText("Open in Tesseract"));
    await waitFor(() => expect(useFloatingChatStore.getState()).toMatchObject({ open: false, runId: null }));
    expect(mockNav.agentRun).not.toHaveBeenCalled();
  });

  it("stops a command or a run from the Live Activity stop button", async () => {
    await renderHost();
    await screen.findByTestId("island-capsule");
    await act(async () => __emitAction({ action: "stop", runId: sampleProcess.id }));
    await waitFor(() => expect(fake.stopProcess).toHaveBeenCalledWith(sampleProcess.id));
    expect(fake.cancelAgentRun).not.toHaveBeenCalled();

    await act(async () => __emitAction({ action: "stop", runId: sampleAgentRun.id }));
    await waitFor(() => expect(fake.cancelAgentRun).toHaveBeenCalledWith(sampleAgentRun.id));
  });

  it("hides the button when the chat is left to the system island", async () => {
    useSettingsStore.setState({ islandPlacement: "hidden" });
    await renderHost();
    await waitFor(() => expect(fake.listAgentRuns).toHaveBeenCalled());
    expect(screen.queryByTestId("island-capsule")).toBeNull();
  });

  it("hides the button while a remote screen is in full screen", async () => {
    await renderHost();
    await screen.findByTestId("island-capsule");
    await act(async () => useIslandStore.getState().setImmersive(true));
    expect(screen.queryByTestId("island-capsule")).toBeNull();
    await act(async () => useIslandStore.getState().setImmersive(false));
    expect(screen.getByTestId("island-capsule")).toBeOnTheScreen();
  });

  it("starts the live activity for running work", async () => {
    await renderHost();
    await screen.findByText("2 tasks");
    await act(async () => {
      jest.useFakeTimers();
      jest.advanceTimersByTime(1500);
      jest.useRealTimers();
    });
    expect(startActivity).toHaveBeenCalledWith(expect.objectContaining({ sandboxId: "sbx_test", runs: [expect.objectContaining({ id: sampleAgentRun.id })] }));
  });

  it("tries a live activity that could not start again when the app returns", async () => {
    const listeners: ((status: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      listeners.push(listener);
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    const start = startActivity.getMockImplementation()!;
    startActivity.mockRejectedValue(new Error("Target is not foreground"));
    await renderHost();
    await screen.findByText("2 tasks");
    await waitFor(() => expect(startActivity).toHaveBeenCalled(), { timeout: 3000 });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 1500)));

    startActivity.mockReset().mockImplementation(start);
    await act(async () => listeners.forEach((listener) => listener("active")));
    await waitFor(() => expect(startActivity).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it("replaces the live activity when another sandbox becomes active", async () => {
    const other = { ...TEST_SANDBOX, id: "sbx_other", name: "Other box", baseUrl: "http://127.0.0.2:7700" };
    useSandboxStore.setState((state) => ({
      sandboxes: [...state.sandboxes, other],
      tokens: { ...state.tokens, [other.id]: "other-token-0123456789" },
    }));
    await renderHost();
    await screen.findByText("2 tasks");
    await act(async () => {
      jest.useFakeTimers();
      jest.advanceTimersByTime(1500);
      jest.useRealTimers();
    });
    expect(currentActivityId()).not.toBeNull();
    startActivity.mockClear();

    await act(async () => useSandboxStore.getState().setActive(other.id));
    expect(endActivity).toHaveBeenCalled();
    const shown = () => [...startActivity.mock.calls, ...updateActivity.mock.calls].map(([state]) => state.sandboxId);
    await waitFor(() => expect(shown()).toContain(other.id), { timeout: 3000 });
  });
});
