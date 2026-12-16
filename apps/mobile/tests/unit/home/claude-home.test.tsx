import { fireEvent, render, screen } from "@testing-library/react-native";

import ClaudeMark from "@/components/claude-mark";
import { starburstRays } from "@/components/claude-mark/utils/rays";
import StatusBanner from "@/features/chats/components/status-banner";
import { homeStatus } from "@/features/home/utils/status";

describe("starburstRays", () => {
  it("radiates twelve strokes that stay inside the box", () => {
    const rays = starburstRays(40, 3);
    expect(rays).toHaveLength(12);
    for (const ray of rays) {
      for (const value of [ray.x1, ray.y1, ray.x2, ray.y2]) {
        expect(value).toBeGreaterThanOrEqual(1.5);
        expect(value).toBeLessThanOrEqual(38.5);
      }
    }
    expect(rays[0].x2).toBeCloseTo(20);
    expect(rays[0].y2).toBeCloseTo(1.5);
  });

  it("renders the mark", async () => {
    await render(<ClaudeMark testID="mark" />);
    expect(screen.getByTestId("mark", { includeHiddenElements: true })).toBeTruthy();
  });
});

describe("homeStatus", () => {
  const openInbox = jest.fn();
  const build = { title: "Building APK", message: "Compile", progress: 0.5, view: jest.fn() };

  it("puts an unreachable computer first", () => {
    const view = jest.fn();
    expect(homeStatus({ offline: { view }, attention: "1 request needs you", openInbox, build })).toMatchObject({
      id: "offline",
      title: "Computer unreachable",
      onAction: view,
    });
  });

  it("prefers the inbox, then a build, else nothing", () => {
    expect(homeStatus({ attention: "1 request needs you", openInbox, build })).toMatchObject({
      id: "inbox",
      message: "1 request needs you",
      onAction: openInbox,
    });
    expect(homeStatus({ attention: null, openInbox, build })).toMatchObject({ id: "build", progress: 0.5, onAction: build.view });
    expect(homeStatus({ attention: null, openInbox, build: null })).toBeNull();
  });
});

describe("<StatusBanner />", () => {
  it("shows the status with its action and build progress", async () => {
    const onAction = jest.fn();
    await render(<StatusBanner status={{ id: "build", title: "Building", message: "Compile", progress: 0.3, actionLabel: "View", onAction }} />);
    expect(screen.getByRole("progressbar").props.accessibilityValue).toMatchObject({ now: 30 });
    await fireEvent.press(screen.getByLabelText("View"));
    expect(onAction).toHaveBeenCalled();
  });
});
