import { AppState } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

import { useDeviceShake } from "@/features/floating-chat/hooks/use-device-shake";

type Sample = { x: number; y: number; z: number };
const mockListeners = new Set<(sample: Sample) => void>();

jest.mock("expo-sensors", () => ({
  Accelerometer: {
    setUpdateInterval: jest.fn(),
    addListener: (listener: (sample: Sample) => void) => {
      mockListeners.add(listener);
      return { remove: () => mockListeners.delete(listener) };
    },
  },
}));

const shake = () => {
  for (let swing = 0; swing < 3; swing += 1) {
    jest.advanceTimersByTime(200);
    mockListeners.forEach((listener) => listener({ x: 3, y: 0, z: 0 }));
  }
};

beforeEach(() => {
  jest.useFakeTimers();
  mockListeners.clear();
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true });
});

afterEach(() => jest.useRealTimers());

describe("useDeviceShake", () => {
  it("calls back on a shake and only listens while the app is in front", async () => {
    let change: (state: "active" | "background") => void = () => undefined;
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
      change = listener as typeof change;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    const onShake = jest.fn();
    const { unmount } = await renderHook(() => useDeviceShake(onShake));
    await act(async () => shake());
    expect(onShake).toHaveBeenCalledTimes(1);

    change("background");
    expect(mockListeners.size).toBe(0);
    change("active");
    expect(mockListeners.size).toBe(1);
    await unmount();
    expect(mockListeners.size).toBe(0);
  });

  it("leaves the sensor off when disabled", async () => {
    await renderHook(() => useDeviceShake(jest.fn(), false));
    expect(mockListeners.size).toBe(0);
  });
});
