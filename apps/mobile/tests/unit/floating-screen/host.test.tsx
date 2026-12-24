import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { getAnimatedStyle } from "react-native-reanimated";
import { HostShellClient } from "@tesseract/client";

import FloatingScreenHost from "@/features/floating-screen/components/floating-screen-host";
import { useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { DEFAULT_BUBBLE_DOCK, SCREEN_HEADER_HEIGHT } from "@/features/floating-screen/utils/constants";
import { FLOATING_SCREEN_COPY } from "@/features/floating-screen/utils/content";
import { useHostStore } from "@/features/host-shell/store/host-store";
import { useIslandStore } from "@/features/island/store/island-store";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { injectJavaScript } from "../../mocks/react-native-webview";
import { desktopStatus, pageState } from "../remote-desktop/fixtures";
import { createTestQueryClient, createWrapper, TEST_SANDBOX } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useIsFocused: () => true,
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), HostShellClient: jest.fn() }));

const HOST = { name: "Workstation", baseUrl: "http://100.64.0.9:7701", addedAt: "2026-12-21T10:00:00.000Z" };
const TARGET = { sandboxId: "sbx_a", source: "screen:10:0", name: "Screen 10", control: false };
const HIDDEN = { includeHiddenElements: true };
const session = {
  desktopStatus: jest.fn(),
  desktopPageUrl: jest.fn(),
  createTicket: jest.fn(),
  httpUrl: (path: string) => `${HOST.baseUrl}${path}`,
  authHeaders: () => ({ Authorization: "Bearer s" }),
};
const store = () => useFloatingScreenStore.getState();

beforeEach(() => {
  jest.clearAllMocks();
  let ticket = 0;
  session.desktopStatus.mockResolvedValue(desktopStatus());
  session.desktopPageUrl.mockImplementation(async () => `${HOST.baseUrl}/ui/desktop#ticket=t${(ticket += 1)}`);
  session.createTicket.mockResolvedValue({ ticket: "fresh" });
  (HostShellClient as unknown as jest.Mock).mockImplementation(() => session);
  useIslandStore.getState().reset();
  useSandboxStore.setState({
    sandboxes: [
      { ...TEST_SANDBOX, id: "sbx_a" },
      { ...TEST_SANDBOX, id: "sbx_b" },
    ],
    activeId: "sbx_a",
    hydrated: true,
  });
  useHostStore.setState({ hosts: { sbx_a: HOST }, tokens: { sbx_a: `token-${Math.random()}` }, hydrated: true });
  useFloatingScreenStore.setState({ target: null, open: false, frame: null, dock: DEFAULT_BUBBLE_DOCK });
});

const post = (data: string) => fireEvent(screen.getByTestId("webview", HIDDEN), "message", { nativeEvent: { data } });
const scripts = () => injectJavaScript.mock.calls.map(([script]) => String(script)).join("\n");

const float = async () => {
  store().float(TARGET);
  await render(<FloatingScreenHost />, { wrapper: createWrapper(createTestQueryClient()) });
  return screen.findByTestId("webview");
};

describe("<FloatingScreenHost />", () => {
  it("renders nothing and connects to nothing without a target", async () => {
    await render(<FloatingScreenHost />, { wrapper: createWrapper(createTestQueryClient()) });
    expect(screen.toJSON()).toBeNull();
    expect(session.desktopPageUrl).not.toHaveBeenCalled();
  });

  it("starts view only when floated so, with the source's name and four controls", async () => {
    await float();
    expect(session.desktopPageUrl).toHaveBeenCalledWith({ source: TARGET.source, view: "1" });
    expect(screen.getByText("Screen 10")).toBeOnTheScreen();
    const buttons = within(screen.getByTestId("floating-screen")).getAllByRole("button");
    expect(buttons.map((button) => button.props.accessibilityLabel)).toEqual([
      FLOATING_SCREEN_COPY.askControl,
      FLOATING_SCREEN_COPY.expand,
      FLOATING_SCREEN_COPY.minimize,
      FLOATING_SCREEN_COPY.close,
    ]);
    expect(screen.getByTestId("floating-screen-access")).toBeDisabled();
  });

  it("asks for control from the start when floated with it", async () => {
    store().float({ ...TARGET, control: true });
    await render(<FloatingScreenHost />, { wrapper: createWrapper(createTestQueryClient()) });
    await screen.findByTestId("webview");
    expect(session.desktopPageUrl).toHaveBeenCalledWith({ source: TARGET.source });
    await post(pageState({ control: true }));
    expect(screen.getByLabelText(FLOATING_SCREEN_COPY.viewOnly)).toBeOnTheScreen();
  });

  it("lets the page fill the window and hide its own badge", async () => {
    const webview = await float();
    await fireEvent(webview, "load");
    expect(scripts()).toContain('t.setInsets({"top":0,"bottom":0})');
    expect(scripts()).toContain("t.setImmersive(true)");
  });

  it("asks for control, cancels the wait and releases it", async () => {
    await float();
    await post(pageState());
    await fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.askControl));
    expect(scripts()).toContain('"kind":"request-control"');

    await post(pageState({ controlPending: true }));
    await fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.cancelControl));
    expect(scripts()).toContain('"kind":"release-control"');

    injectJavaScript.mockClear();
    await post(pageState({ control: true }));
    await fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.viewOnly));
    expect(scripts()).toContain('"kind":"release-control"');

    await post(pageState({ input: false, inputReason: "No input here" }));
    expect(screen.getByLabelText("No input here")).toBeDisabled();
  });

  it("scrolls with one finger, again after a reconnect", async () => {
    await float();
    const mode = '"kind":"pointer-mode","mode":"scroll"';
    expect(scripts()).not.toContain(mode);
    await post(pageState());
    expect(scripts()).toContain(mode);
    injectJavaScript.mockClear();
    await post(pageState({ state: "reconnecting" }));
    await post(pageState());
    expect(scripts()).toContain(mode);
  });

  it("takes the picture's shape", async () => {
    await float();
    await post(pageState({ width: 1000, height: 1000 }));
    await waitFor(() => {
      const { width, height } = getAnimatedStyle(screen.getByTestId("floating-screen") as never) as { width: number; height: number };
      expect(height).toBeCloseTo(SCREEN_HEADER_HEIGHT + width);
    });
  });

  it("minimizes with the page still mounted, and restores", async () => {
    await float();
    await post(pageState());
    await fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.minimize));
    expect(screen.queryByTestId("webview")).toBeNull();
    expect(screen.getByTestId("webview", HIDDEN)).toBeTruthy();
    expect(screen.getByTestId("floating-screen", HIDDEN).props.pointerEvents).toBe("none");

    await fireEvent.press(screen.getByLabelText("Screen 1, Connected"));
    expect(store().open).toBe(true);
    expect(screen.getByTestId("webview")).toBeTruthy();
    expect(session.desktopPageUrl).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the header", async () => fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.close))],
    [
      "a long press on the bubble",
      async () => {
        await act(async () => store().minimize());
        await fireEvent(screen.getByTestId("floating-screen-bubble"), "longPress");
      },
    ],
    [
      "the bubble's accessibility action",
      async () => {
        await act(async () => store().minimize());
        await fireEvent(screen.getByTestId("floating-screen-bubble"), "accessibilityAction", { nativeEvent: { actionName: "close" } });
      },
    ],
  ])("closes from %s", async (_name, close) => {
    await float();
    await close();
    expect(store()).toMatchObject({ target: null, open: false });
    expect(screen.queryByTestId("webview", HIDDEN)).toBeNull();
  });

  it("expands to the full viewer on the floated computer, with control only when it had it", async () => {
    await float();
    await post(pageState());
    await fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.expand));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/host/desktop/view", params: { source: TARGET.source, view: "1" } });
    expect(store().target).toBeNull();

    await act(async () => {
      useSandboxStore.getState().setActive("sbx_b");
      store().float(TARGET);
    });
    await screen.findByTestId("webview");
    await post(pageState({ control: true }));
    await fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.expand));
    expect(useSandboxStore.getState().activeId).toBe("sbx_a");
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/host/desktop/view", params: { source: TARGET.source } });
  });

  it.each(["denied", "source-gone", "ended", "error"])("offers to reconnect from %s", async (state) => {
    await float();
    await post(pageState({ state, message: "Stopped on the computer", stats: null }));
    expect(screen.getByText("Stopped on the computer")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("floating-screen-reconnect"));
    await waitFor(() => expect(session.desktopPageUrl).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId("floating-screen-cover")).toBeNull());
  });

  it("offers to reconnect when the page can't be opened", async () => {
    const webview = await float();
    await fireEvent(webview, "error", { nativeEvent: { description: "net::ERR" } });
    expect(screen.getByTestId("floating-screen-reconnect")).toBeOnTheScreen();
  });

  it("starts a fresh session for another source", async () => {
    await float();
    await act(async () => store().float({ ...TARGET, source: "window:1:0", name: "Inbox" }));
    await waitFor(() => expect(session.desktopPageUrl).toHaveBeenLastCalledWith({ source: "window:1:0", view: "1" }));
    expect(screen.getByText("Inbox")).toBeOnTheScreen();
  });

  it("closes once its computer is unpaired, not when another one is active", async () => {
    await float();
    await act(async () => useSandboxStore.getState().setActive("sbx_b"));
    expect(store().target).toEqual(TARGET);
    await act(async () => useHostStore.setState({ hosts: {}, tokens: {} }));
    expect(store().target).toBeNull();
  });

  it("gets out of the way while the screen is captured", async () => {
    await float();
    await act(async () => useIslandStore.getState().openCapture());
    expect(screen.getByTestId("floating-screen-host", HIDDEN)).toHaveStyle({ opacity: 0 });
    expect(screen.queryByTestId("floating-screen-bubble", HIDDEN)).toBeNull();
    expect(screen.getByTestId("webview", HIDDEN)).toBeTruthy();
  });
});
