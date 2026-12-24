import { act, renderHook } from "@testing-library/react-native";

import { useRunTools } from "@/features/sandbox/hooks/use-run-tools";

const mockNav = {
  newTerminal: jest.fn(),
  projectFiles: jest.fn(),
  files: jest.fn(),
  terminals: jest.fn(),
  project: jest.fn(),
};
jest.mock("@/features/sandbox/hooks/use-sandbox-navigation", () => ({ useSandboxNavigation: () => mockNav }));

describe("useRunTools", () => {
  beforeEach(() => jest.clearAllMocks());

  it("opens a menu with the project's shell, Claude CLI, files, terminals and project", async () => {
    const { result } = await renderHook(() => useRunTools({ projectId: "app", sessionId: "s-1", running: true }));
    expect(result.current.menu.visible).toBe(false);
    await act(async () => result.current.action.onPress());
    expect(result.current.menu.visible).toBe(true);

    const items = result.current.menu.items;
    expect(items.map(({ id }) => id)).toEqual(["shell", "claude-cli", "files", "terminals", "project"]);
    items.forEach((item) => item.onPress?.());
    expect(mockNav.newTerminal).toHaveBeenCalledWith({ kind: "shell", projectId: "app" });
    expect(mockNav.newTerminal).toHaveBeenCalledWith({ kind: "claude", projectId: "app", resumeSessionId: "s-1", forkSession: true });
    expect(mockNav.projectFiles).toHaveBeenCalledWith("app");
    expect(mockNav.terminals).toHaveBeenCalled();
    expect(mockNav.project).toHaveBeenCalledWith("app");

    await act(async () => result.current.menu.onClose());
    expect(result.current.menu.visible).toBe(false);
  });

  it("drops the Claude CLI and project rows when the chat has neither", async () => {
    const { result } = await renderHook(() => useRunTools({ projectId: null, sessionId: null, running: false }));
    expect(result.current.menu.items.map((item) => item.id)).toEqual(["shell", "files", "terminals"]);
    result.current.menu.items.find((item) => item.id === "files")?.onPress?.();
    expect(mockNav.files).toHaveBeenCalled();
  });

  it("offers a fork when the chat can be forked", async () => {
    const onFork = jest.fn();
    const { result } = await renderHook(() => useRunTools({ projectId: null, sessionId: "s-1", running: false, onFork }));
    result.current.menu.items.find((item) => item.id === "fork")?.onPress?.();
    expect(onFork).toHaveBeenCalled();
  });
});
