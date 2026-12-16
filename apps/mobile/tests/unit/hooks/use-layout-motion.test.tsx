import { renderHook } from "@testing-library/react-native";
import { FadeIn, FadeOut } from "react-native-reanimated";

import { useLayoutMotion } from "@/hooks/use-layout-motion";

describe("useLayoutMotion", () => {
  it("fades in and out and keeps a stable config across renders", async () => {
    const { result, rerender } = await renderHook(() => useLayoutMotion());
    const first = result.current;
    expect(first.fadeIn).toBeInstanceOf(FadeIn);
    expect(first.fadeOut).toBeInstanceOf(FadeOut);
    await rerender({});
    expect(result.current).toBe(first);
  });
});
