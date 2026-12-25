import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { SkPath } from "@shopify/react-native-skia";

import { LaunchIntro } from "@/features/launch-intro";
import { createEmbers } from "@/features/launch-intro/utils/embers";
import { WORDMARK_GLYPHS, WORDMARK_HEIGHT } from "@/features/launch-intro/utils/wordmark";
import { IntroMotion } from "@/theme";

const mockReduced = jest.fn(() => false);

jest.mock("react-native-reanimated", () => {
  const actual = jest.requireActual<typeof import("react-native-reanimated")>("react-native-reanimated");
  return new Proxy(actual, { get: (target, key) => (key === "useReducedMotion" ? () => mockReduced() : Reflect.get(target, key)) });
});

const total = IntroMotion.delay + IntroMotion.form + IntroMotion.settle + IntroMotion.exit;
const hidden = { includeHiddenElements: true };

describe("LaunchIntro", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    mockReduced.mockReturnValue(false);
    jest.useRealTimers();
  });

  it("covers the app, then removes itself", async () => {
    await render(<LaunchIntro />);
    expect(screen.getByTestId("launch-intro", hidden)).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(total + 500));
    expect(screen.queryByTestId("launch-intro", hidden)).toBeNull();
  });

  it("skips on tap", async () => {
    await render(<LaunchIntro />);
    await fireEvent.press(screen.getByTestId("launch-intro-skip", hidden));
    await act(async () => jest.advanceTimersByTime(IntroMotion.exit + 100));
    expect(screen.queryByTestId("launch-intro", hidden)).toBeNull();
  });

  it("never shows under reduced motion", async () => {
    mockReduced.mockReturnValue(true);
    await render(<LaunchIntro />);
    expect(screen.queryByTestId("launch-intro", hidden)).toBeNull();
  });
});

describe("createEmbers", () => {
  const paths = WORDMARK_GLYPHS.map(() => ({ contains: () => true }) as unknown as SkPath);

  it("is deterministic and lands every ember on its letter before the word is formed", () => {
    const embers = createEmbers(paths, 90);
    expect(createEmbers(paths, 90)).toEqual(embers);
    embers.forEach((ember, index) => {
      const { left, right } = WORDMARK_GLYPHS[index % paths.length];
      expect(ember.toX).toBeGreaterThanOrEqual(left);
      expect(ember.toX).toBeLessThanOrEqual(right);
      expect(ember.toY).toBeLessThanOrEqual(WORDMARK_HEIGHT);
      expect(ember.landsAt).toBeLessThan(1);
    });
  });
});
