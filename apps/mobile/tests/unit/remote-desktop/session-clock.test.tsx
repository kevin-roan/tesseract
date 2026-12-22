import { act, renderHook } from "@testing-library/react-native";

import { useSessionClock } from "@/features/remote-desktop/hooks/use-session-clock";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

it("counts from the first picture, through reconnects, and starts over after the session ended", async () => {
  const { result, rerender } = await renderHook(({ streaming, ended }: { streaming: boolean; ended: boolean }) => useSessionClock(streaming, ended), {
    initialProps: { streaming: false, ended: false },
  });
  await wait(30_000);
  expect(result.current).toBeNull();

  await rerender({ streaming: true, ended: false });
  expect(result.current).toBe("0:00");
  await wait(5_000);
  await rerender({ streaming: false, ended: false });
  await wait(5_000);
  expect(result.current).toBe("0:10");

  await rerender({ streaming: false, ended: true });
  expect(result.current).toBeNull();
  await wait(20_000);
  await rerender({ streaming: false, ended: false });
  await wait(1_000);
  await rerender({ streaming: true, ended: false });
  expect(result.current).toBe("0:00");
});
