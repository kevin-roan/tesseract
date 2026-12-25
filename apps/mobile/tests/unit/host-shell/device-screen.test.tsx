import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { HostShellClient } from "@tesseract/client";

import FloatingScreenHost from "@/features/floating-screen/components/floating-screen-host";
import { useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { DEFAULT_BUBBLE_DOCK } from "@/features/floating-screen/utils/constants";
import { FLOATING_SCREEN_COPY } from "@/features/floating-screen/utils/content";
import HostDeviceScreen from "@/features/host-shell/components/host-device-screen";
import { useHostStore } from "@/features/host-shell/store/host-store";
import { parseDeviceState } from "@/features/host-shell/utils/device-page";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { injectJavaScript } from "../../mocks/react-native-webview";
import { createTestQueryClient, createWrapper, TEST_SANDBOX } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useIsFocused: () => true,
  useNavigation: () => ({ setOptions: jest.fn() }),
  useLocalSearchParams: () => ({ serial: "emulator-5554" }),
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@tesseract/client", () => ({ ...jest.requireActual("@tesseract/client"), HostShellClient: jest.fn() }));

const HOST = { name: "Workstation", baseUrl: "http://100.64.0.9:7701", addedAt: "2026-12-21T10:00:00.000Z" };
const TARGET = { sandboxId: "sbx_a", device: "android" as const, source: "emulator-5554", name: "Pixel", control: true };
const session = {
  androidScreenPageUrl: jest.fn(),
  androidStatus: jest.fn(() => new Promise(() => {})),
  createTicket: jest.fn(),
  httpUrl: (path: string) => `${HOST.baseUrl}${path}`,
  authHeaders: () => ({ Authorization: "Bearer s" }),
};
const store = () => useFloatingScreenStore.getState();
const state = (patch: object = {}) =>
  JSON.stringify({ type: "android-state", state: "connected", commands: true, reason: null, deviceName: "Pixel", width: 1080, height: 2340, ...patch });
const post = (data: string) => fireEvent(screen.getByTestId("webview"), "message", { nativeEvent: { data } });
const scripts = () => injectJavaScript.mock.calls.map(([script]) => String(script)).join("\n");

beforeEach(() => {
  jest.clearAllMocks();
  session.androidScreenPageUrl.mockResolvedValue(`${HOST.baseUrl}/ui/android#ticket=t`);
  (HostShellClient as unknown as jest.Mock).mockImplementation(() => session);
  useSandboxStore.setState({ sandboxes: [{ ...TEST_SANDBOX, id: "sbx_a" }], activeId: "sbx_a", hydrated: true });
  useHostStore.setState({ hosts: { sbx_a: HOST }, tokens: { sbx_a: `token-${Math.random()}` }, hydrated: true });
  useFloatingScreenStore.setState({ target: null, open: false, frame: null, dock: DEFAULT_BUBBLE_DOCK });
});

const show = async (element = <HostDeviceScreen kind="android" />) => {
  await render(element, { wrapper: createWrapper(createTestQueryClient()) });
  return screen.findByTestId("webview");
};

describe("<HostDeviceScreen />", () => {
  it("draws its own toolbar and drives the device with it", async () => {
    await show();
    await post(state());
    expect(scripts()).toContain('"kind":"key-bar","visible":false');
    await fireEvent.press(screen.getByTestId("device-recents"));
    expect(scripts()).toContain('"kind":"key","key":"app_switch"');
    await fireEvent.press(screen.getByTestId("device-rotate-device"));
    expect(scripts()).toContain('"kind":"rotate"');
    await fireEvent.press(screen.getByTestId("device-keyboard"));
    expect(scripts()).toContain('"kind":"keyboard","open":true');
  });

  it("disables the toolbar until the device is connected", async () => {
    await show();
    await post(state({ state: "connecting" }));
    expect(screen.getByTestId("device-back")).toBeDisabled();
  });

  it("leaves the keys to a page that takes no commands", async () => {
    await show();
    await post('{"type":"android-state","state":"connected"}');
    expect(screen.queryByTestId("device-toolbar")).toBeNull();
    expect(scripts()).not.toContain("key-bar");
  });

  it("floats the device and goes back", async () => {
    await show();
    await post(state());
    await fireEvent.press(screen.getByLabelText("Float over the app"));
    expect(store()).toMatchObject({ target: TARGET, open: true });
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it("takes the place of the same device floating", async () => {
    store().float(TARGET);
    await show();
    expect(store().target).toBeNull();
  });
});

describe("a floating device", () => {
  it("has no access button, fills the window, and expands to its full screen", async () => {
    store().float(TARGET);
    const webview = await show(<FloatingScreenHost />);
    await fireEvent(webview, "load");
    await post(state());
    expect(scripts()).toContain("t.setImmersive(true)");
    expect(screen.queryByTestId("floating-screen-access")).toBeNull();
    await act(async () => fireEvent.press(screen.getByLabelText(FLOATING_SCREEN_COPY.expand)));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/host/android", params: { serial: "emulator-5554" } });
    expect(store().target).toBeNull();
  });
});

describe("parseDeviceState", () => {
  it("ignores other pages and broken messages", () => {
    expect(parseDeviceState(state(), "ios")).toBeNull();
    expect(parseDeviceState("{", "android")).toBeNull();
    expect(parseDeviceState("null", "android")).toBeNull();
    expect(parseDeviceState(state({ state: "odd" }), "android")).toBeNull();
    expect(parseDeviceState(state({ width: "1" }), "android")).toMatchObject({ width: null, height: 2340 });
  });
});
