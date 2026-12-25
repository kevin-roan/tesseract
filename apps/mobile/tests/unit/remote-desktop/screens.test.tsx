import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { ApiError, HostShellClient } from "@tesseract/client";

import HostDesktopScreen from "@/app/host/desktop";
import HostDesktopViewScreen from "@/app/host/desktop/view";
import { useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { useHostStore } from "@/features/host-shell/store/host-store";
import { useIslandStore } from "@/features/island/store/island-store";
import { useDesktopEntry } from "@/features/remote-desktop/hooks/use-desktop-entry";
import { useDesktopSession } from "@/features/remote-desktop/hooks/use-desktop-session";
import { DESKTOP_COPY, DESKTOP_VIEW_COPY } from "@/features/remote-desktop/utils/content";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import KeyboardCoverProvider from "@/providers/keyboard-cover-provider";

import { moveKeyboard } from "../../mocks/keyboard-controller";
import { injectJavaScript } from "../../mocks/react-native-webview";
import { createTestQueryClient, createWrapper } from "../sandbox/helpers";
import { desktopStatus, pageState, publisher } from "./fixtures";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
const mockSetOptions = jest.fn();
const mockNavigation = { setOptions: mockSetOptions };
let mockParams: Record<string, string> = {};

jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
  useNavigation: () => mockNavigation,
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-screen-orientation", () => ({ lockAsync: jest.fn(async () => undefined), OrientationLock: { PORTRAIT_UP: 3 } }));
jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), HostShellClient: jest.fn() }));

const MockClient = HostShellClient as unknown as jest.Mock;
const HOST = { name: "Workstation", baseUrl: "http://100.64.0.9:7701", addedAt: "2026-12-21T10:00:00.000Z" };
const session = {
  desktopStatus: jest.fn(),
  desktopPageUrl: jest.fn(),
  createTicket: jest.fn(),
  httpUrl: (path: string) => `${HOST.baseUrl}${path}`,
  authHeaders: () => ({ Authorization: "Bearer s" }),
};

const wrapper = () => {
  const Queries = createWrapper(createTestQueryClient());
  return ({ children }: { children: ReactNode }) => (
    <Queries>
      <KeyboardCoverProvider>{children}</KeyboardCoverProvider>
    </Queries>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  session.desktopStatus.mockResolvedValue(desktopStatus());
  session.desktopPageUrl.mockResolvedValue(`${HOST.baseUrl}/ui/desktop#ticket=t1`);
  session.createTicket.mockResolvedValue({ ticket: "fresh" });
  MockClient.mockImplementation(() => session);
  useSandboxStore.setState({ activeId: "sbx_a", hydrated: true });
  useHostStore.setState({ hosts: { sbx_a: HOST }, tokens: { sbx_a: `token-${Math.random()}` }, hydrated: true });
  useFloatingScreenStore.setState({ target: null, open: false });
});

describe("Machine tab tile", () => {
  it("is hidden until a host is paired", async () => {
    useHostStore.setState({ hosts: {}, tokens: {} });
    const { result } = await renderHook(() => useDesktopEntry(), { wrapper: wrapper() });
    expect(result.current.tile).toBeNull();
    expect(session.desktopStatus).not.toHaveBeenCalled();
  });

  it("counts the sources and opens the list", async () => {
    const { result } = await renderHook(() => useDesktopEntry(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.tile?.subtitle).toBe("2 screens · 2 windows"));
    result.current.tile?.onPress();
    expect(mockRouter.push).toHaveBeenCalledWith("/host/desktop");
  });
});

describe("sources screen", () => {
  it("sends a computer without a paired host to the pairing screen and back", async () => {
    useHostStore.setState({ hosts: {}, tokens: {} });
    await render(<HostDesktopScreen />, { wrapper: wrapper() });
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/host", params: { next: "desktop" } });
  });

  it("opens a source with control, or view only", async () => {
    await render(<HostDesktopScreen />, { wrapper: wrapper() });
    await fireEvent.press(await screen.findByTestId("desktop-source-screen:10:0"));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/host/desktop/view", params: { source: "screen:10:0" } });

    await fireEvent.press(screen.getByTestId("desktop-access-view"));
    await fireEvent.press(screen.getByTestId("desktop-source-window:1:0"));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/host/desktop/view", params: { source: "window:1:0", view: "1" } });
  });

  it("floats a source without leaving the list", async () => {
    await render(<HostDesktopScreen />, { wrapper: wrapper() });
    const button = await screen.findByTestId("desktop-float-window:1:0");
    expect(button.props.accessibilityLabel).toBe("Float Inbox");
    expect(button.props.accessibilityState.selected).toBe(false);
    expect(within(screen.getByTestId("desktop-source-window:1:0")).queryByTestId("desktop-float-window:1:0")).toBeNull();

    await fireEvent.press(button);
    expect(useFloatingScreenStore.getState()).toMatchObject({ target: { sandboxId: "sbx_a", source: "window:1:0", name: "Inbox", control: true }, open: true });
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.getByTestId("desktop-float-window:1:0").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("desktop-float-screen:10:0").props.accessibilityState.selected).toBe(false);
  });

  it("floats view only when the list is set to view", async () => {
    await render(<HostDesktopScreen />, { wrapper: wrapper() });
    await fireEvent.press(await screen.findByTestId("desktop-access-view"));
    await fireEvent.press(screen.getByTestId("desktop-float-window:1:0"));
    expect(useFloatingScreenStore.getState().target).toMatchObject({ control: false });
  });

  it("closes the floating window when its own source opens in the viewer", async () => {
    const target = { sandboxId: "sbx_a", source: "window:1:0", name: "Inbox", control: false };
    useFloatingScreenStore.setState({ target, open: true });
    await render(<HostDesktopScreen />, { wrapper: wrapper() });

    await fireEvent.press(await screen.findByTestId("desktop-source-screen:10:0"));
    expect(useFloatingScreenStore.getState().target).toEqual(target);

    await fireEvent.press(screen.getByTestId("desktop-source-window:1:0"));
    expect(useFloatingScreenStore.getState().target).toBeNull();
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/host/desktop/view", params: { source: "window:1:0" } });
  });

  it("explains a desktop app that is off, and a daemon from before remote desktop", async () => {
    session.desktopStatus.mockResolvedValue(desktopStatus({ available: false, publisher: publisher({ policy: "off" }), sources: [] }));
    const view = await render(<HostDesktopScreen />, { wrapper: wrapper() });
    expect(await screen.findByText(DESKTOP_COPY.off)).toBeTruthy();
    expect(screen.queryByTestId("desktop-screens")).toBeNull();
    await view.unmount();

    session.desktopStatus.mockRejectedValue(new ApiError(404, "not_found", "No route"));
    await render(<HostDesktopScreen />, { wrapper: wrapper() });
    expect(await screen.findByText(DESKTOP_COPY.outdatedTitle)).toBeTruthy();
  });
});

describe("viewer screen", () => {
  const open = async (params: Record<string, string> = { source: "screen:10:0" }) => {
    mockParams = params;
    await render(<HostDesktopViewScreen />, { wrapper: wrapper() });
    return screen.findByTestId("webview");
  };
  const post = (webview: Awaited<ReturnType<typeof open>>, data: string) => fireEvent(webview, "message", { nativeEvent: { data } });
  const scripts = () => injectJavaScript.mock.calls.map(([script]) => String(script)).join("\n");

  it("opens the page and lets the screen rotate", async () => {
    await open({ source: "screen:10:0", view: "1" });
    expect(session.desktopPageUrl).toHaveBeenCalledWith({ source: "screen:10:0", view: "1" });
    expect(mockSetOptions).toHaveBeenCalledWith({ orientation: "all" });
  });

  it("floats the source before it streams and leaves", async () => {
    await open();
    await waitFor(() => expect(screen.getAllByText("Screen 10").length).toBeGreaterThan(0));
    await fireEvent.press(screen.getByLabelText(DESKTOP_VIEW_COPY.float));
    expect(useFloatingScreenStore.getState()).toMatchObject({ target: { sandboxId: "sbx_a", source: "screen:10:0", name: "Screen 10", control: true }, open: true });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    [true, pageState({ control: true })],
    [true, pageState({ controlPending: true })],
    [false, pageState()],
  ])("floats with control: %s, as the viewer had it", async (control, reported) => {
    const webview = await open();
    await post(webview, reported);
    await fireEvent.press(screen.getByLabelText(DESKTOP_VIEW_COPY.float));
    expect(useFloatingScreenStore.getState().target).toMatchObject({ control });
  });

  it("answers the page's ticket request", async () => {
    const webview = await open();
    await post(webview, JSON.stringify({ type: "desktop-need-ticket" }));
    await waitFor(() => expect(scripts()).toContain('t.reconnect("fresh")'));
  });

  it("requests control, shows the wait, and releases it", async () => {
    const webview = await open();
    await post(webview, pageState());
    await fireEvent.press(screen.getByTestId("desktop-control-control"));
    expect(scripts()).toContain('"kind":"request-control"');

    await post(webview, pageState({ controlPending: true }));
    expect(screen.getByText(DESKTOP_VIEW_COPY.pending)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("desktop-control-view"));
    expect(scripts()).toContain('"kind":"release-control"');
  });

  it("holds a modifier for one key of the shortcut bar", async () => {
    const webview = await open();
    await post(webview, pageState({ control: true }));
    await fireEvent.press(screen.getByTestId("stage-keyboard"));
    expect(scripts()).toContain('{"kind":"keyboard","open":true}');

    await fireEvent.press(screen.getByTestId("desktop-hold-ctrl"));
    await fireEvent.press(screen.getByTestId("desktop-key-l"));
    expect(scripts()).toContain('{"kind":"key","key":"l","modifiers":["ctrl"]}');
    await fireEvent.press(screen.getByTestId("desktop-key-escape"));
    expect(scripts()).toContain('{"kind":"key","key":"escape","modifiers":[]}');

    await act(async () => undefined);
    await post(webview, pageState({ control: false }));
    expect(screen.queryByTestId("desktop-key-bar")).toBeNull();
    expect(scripts()).toContain('{"kind":"keyboard","open":false}');
  });

  it("keeps the keyboard beside the exit button in full screen, clear of the chat button", async () => {
    const webview = await open();
    await post(webview, pageState({ control: true }));
    await fireEvent.press(screen.getByTestId("stage-fullscreen"));
    expect(useIslandStore.getState().immersive).toBe(true);
    await fireEvent.press(screen.getByTestId("stage-keyboard"));
    expect(scripts()).toContain('{"kind":"keyboard","open":true}');
    expect(screen.getByTestId("desktop-key-bar")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("stage-exit-fullscreen"));
    expect(useIslandStore.getState().immersive).toBe(false);
  });

  it("lifts the shortcut bar above the keyboard", async () => {
    const webview = await open();
    await post(webview, pageState({ control: true }));
    await fireEvent.press(screen.getByTestId("stage-keyboard"));
    // The style follows the keyboard on the UI thread, without rendering again.
    const lifted = async (height: number) => {
      await moveKeyboard(height);
      await waitFor(() => expect(screen.getByTestId("desktop-key-bar").parent).toHaveAnimatedStyle({ paddingBottom: height }));
    };
    await lifted(300);
    await lifted(0);
  });

  it("keeps retrying the ticket when the network is not back yet after resuming", async () => {
    const webview = await open();
    session.createTicket.mockRejectedValueOnce(new Error("offline"));
    await post(webview, JSON.stringify({ type: "desktop-need-ticket" }));
    await waitFor(() => expect(scripts()).toContain('t.reconnect("fresh")'), { timeout: 10_000 });
    expect(session.desktopPageUrl).toHaveBeenCalledTimes(1);
  });

  it.each(["denied", "source-gone", "ended", "error"])("reloads with a fresh ticket from %s", async (state) => {
    const webview = await open();
    await post(webview, pageState({ state, message: "Stopped on the computer", stats: null }));
    expect(screen.getByText("Stopped on the computer")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("desktop-retry"));
    await waitFor(() => expect(session.desktopPageUrl).toHaveBeenCalledTimes(2));
    expect(session.desktopPageUrl).toHaveBeenLastCalledWith({ source: "screen:10:0" });
  });

  it("does not ask for control again after it was refused", async () => {
    const webview = await open();
    await post(webview, pageState({ controlPending: true }));
    await post(webview, pageState());
    await post(webview, pageState({ state: "ended" }));
    await fireEvent.press(screen.getByTestId("desktop-retry"));
    await waitFor(() => expect(session.desktopPageUrl).toHaveBeenLastCalledWith({ source: "screen:10:0", view: "1" }));
  });
});

describe("desktop session", () => {
  const OTHER = { name: "Laptop", baseUrl: "http://100.64.0.10:7701", addedAt: "2026-12-21T11:00:00.000Z" };

  it("stays on the pinned computer while another one is active", async () => {
    useHostStore.setState((state) => ({ hosts: { ...state.hosts, sbx_b: OTHER }, tokens: { ...state.tokens, sbx_b: "token-b" } }));
    const { result } = await renderHook(
      () => useDesktopSession({ source: "screen:10:0", viewOnly: true, sandboxId: "sbx_b", surface: "float" }),
      { wrapper: wrapper() },
    );
    await waitFor(() => expect(result.current.page.url).not.toBeNull());
    expect(result.current.host).toEqual(OTHER);
    expect(MockClient).toHaveBeenCalledWith(expect.objectContaining({ baseUrl: OTHER.baseUrl, token: "token-b" }));
    expect(MockClient).not.toHaveBeenCalledWith(expect.objectContaining({ baseUrl: HOST.baseUrl }));

    await act(async () => useSandboxStore.setState({ activeId: "sbx_c" }));
    expect(result.current.host).toEqual(OTHER);
  });

  it("does not redirect when the pinned computer has no host", async () => {
    const { result } = await renderHook(
      () => useDesktopSession({ source: "screen:10:0", viewOnly: true, sandboxId: "sbx_gone", surface: "float" }),
      { wrapper: wrapper() },
    );
    expect(result.current.client).toBeNull();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it("loads its own page URL for each surface", async () => {
    const useBoth = () => [
      useDesktopSession({ source: "screen:10:0", viewOnly: true, surface: "screen" }),
      useDesktopSession({ source: "screen:10:0", viewOnly: true, surface: "float" }),
    ];
    const { result } = await renderHook(useBoth, { wrapper: wrapper() });
    await waitFor(() => expect(result.current.every(({ page }) => page.url !== null)).toBe(true));
    expect(session.desktopPageUrl).toHaveBeenCalledTimes(2);
  });
});
