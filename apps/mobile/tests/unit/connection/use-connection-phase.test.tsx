import { onlineManager } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";

import { useConnectionPhase } from "@/features/connection/hooks/use-connection-phase";
import { CONNECTED_HOLD_MS, CONNECTION_GRACE_MS } from "@/features/connection/utils/constants";
import { useConnectionStore } from "@/features/sandbox/store/connection-store";

import { TEST_SANDBOX, createTestQueryClient, createWrapper, resetSandboxState, seedActiveSandbox } from "../sandbox/helpers";

jest.mock("expo-router", () => ({ useIsFocused: () => true }));

const setLink = (link: "connecting" | "open" | "closed") => act(async () => useConnectionStore.getState().setLink(TEST_SANDBOX.id, link));
const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  resetSandboxState();
  seedActiveSandbox();
  onlineManager.setOnline(true);
});

afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe("useConnectionPhase", () => {
  it("shows reconnecting after the grace period, then green, then hides", async () => {
    const { result } = await renderHook(() => useConnectionPhase(), { wrapper: createWrapper(createTestQueryClient()) });
    await setLink("open");
    await setLink("connecting");
    expect(result.current.phase).toBeNull();
    await advance(CONNECTION_GRACE_MS);
    expect(result.current.phase).toBe("reconnecting");
    expect(result.current.name).toBe(TEST_SANDBOX.name);

    await setLink("open");
    expect(result.current.phase).toBe("connected");
    await advance(CONNECTED_HOLD_MS);
    expect(result.current.phase).toBeNull();
  });

  it("never shows a blip shorter than the grace period", async () => {
    const { result } = await renderHook(() => useConnectionPhase(), { wrapper: createWrapper(createTestQueryClient()) });
    await setLink("open");
    await setLink("connecting");
    await advance(CONNECTION_GRACE_MS / 2);
    await setLink("open");
    await advance(CONNECTION_GRACE_MS);
    expect(result.current.phase).toBeNull();
  });

  it("turns red when the device goes offline", async () => {
    const { result } = await renderHook(() => useConnectionPhase(), { wrapper: createWrapper(createTestQueryClient()) });
    await setLink("open");
    await act(async () => onlineManager.setOnline(false));
    await advance(CONNECTION_GRACE_MS);
    expect(result.current.phase).toBe("offline");
    await act(async () => onlineManager.setOnline(true));
    await setLink("connecting");
    expect(result.current.phase).toBe("reconnecting");
  });
});
