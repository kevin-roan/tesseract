import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";
import type { TailnetStatus } from "@tesseract/protocol";

import NetworkScreen from "@/app/settings/network";
import { forgetTailnetClaims } from "@/features/account-devices";
import { useTailscaleSignIn } from "@/features/network";
import { signInWithTailscale, signOutOfTailscale } from "@/features/network/services/session";
import { NETWORK_COPY, SIGN_IN_PHASE_VIEW, TAILSCALE_COPY } from "@/features/network/utils/content";
import { networkRows, signInPhase } from "@/features/network/utils/view";
import { disconnectTailnet, loginTailnet, startTailscale } from "@/features/tailnet";
import { useTailnetStore } from "@/features/tailnet/store/tailnet-store";

import { createTestQueryClient, createWrapper } from "../sandbox/helpers";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };

jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useIsFocused: () => true,
}));
jest.mock("expo-device", () => ({ deviceName: "Dev's iPhone" }));
jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
  dismissBrowser: jest.fn(async () => ({ type: "dismiss" })),
}));
jest.mock("@/lib/confirm", () => ({ confirm: jest.fn(async () => true) }));
jest.mock("@/features/account-devices", () => ({
  forgetTailnetClaims: jest.fn(async () => undefined),
  useYourComputers: () => ({ signedIn: true, mode: "tailnet", running: true, rows: [], loading: false, searching: true, error: null, refresh: jest.fn(), press: jest.fn() }),
  YourComputers: () => null,
}));
jest.mock("@/features/tailnet", () => {
  const actual = jest.requireActual("@/features/tailnet/utils/mode");
  const { useTailnetStore: store } = jest.requireActual("@/features/tailnet/store/tailnet-store");
  return {
    ...actual,
    isTailnetAvailable: jest.fn(() => true),
    startTailscale: jest.fn(async () => undefined),
    loginTailnet: jest.fn(async () => undefined),
    disconnectTailnet: jest.fn(async () => undefined),
    waitForLoginStep: jest.requireActual("@/features/tailnet/services/tailnet").waitForLoginStep,
    useTailnetStatus: () => store((state: { status: TailnetStatus | null }) => state.status),
    useTailnetConfig: () => ({ config: store((state: { config: unknown }) => state.config), loaded: true }),
  };
});

const TAILSCALE = { loginServer: "", hostname: "devs-iphone-ab12", magicDnsSuffix: null };

const status = (state: TailnetStatus["state"], extra: Partial<TailnetStatus> = {}): TailnetStatus => ({
  state,
  hostName: "devs-iphone-ab12",
  dnsName: "devs-iphone-ab12.tail1.ts.net.",
  ips: ["100.101.0.9"],
  magicDnsSuffix: "tail1.ts.net",
  loginServer: "https://controlplane.tailscale.com",
  error: null,
  peers: [],
  authUrl: null,
  selfUser: state === "running" ? { loginName: "me@example.com", displayName: "Me" } : null,
  keyExpiry: null,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  useTailnetStore.setState({ status: null, config: null, configLoaded: true });
});

describe("sign-in phases", () => {
  it("follows the build, the saved config and the node state", () => {
    expect(signInPhase(false, true, status("running"))).toBe("unavailable");
    expect(signInPhase(true, false, status("running"))).toBe("signed_out");
    expect(signInPhase(true, true, null)).toBe("starting");
    expect(signInPhase(true, true, status("stopped"))).toBe("starting");
    expect(signInPhase(true, true, status("needs_login"))).toBe("needs_login");
    expect(signInPhase(true, true, status("running"))).toBe("running");
    expect(signInPhase(true, true, status("error"))).toBe("error");
  });

  it("shows the Tailscale login and the key expiry", () => {
    const rows = networkRows(status("running", { keyExpiry: "2027-05-30T00:00:00.000Z" }));
    expect(rows.find((row) => row.id === "account")?.value).toBe("me@example.com");
    expect(rows.find((row) => row.id === "expiry")).toBeTruthy();
    expect(networkRows(status("needs_login")).map((row) => row.id)).toEqual(["status"]);
  });
});

describe("signInWithTailscale", () => {
  it("starts the node with this phone's name and asks for a URL when the node has none", async () => {
    (startTailscale as jest.Mock).mockImplementationOnce(async () => useTailnetStore.getState().setStatus(status("needs_login")));
    (loginTailnet as jest.Mock).mockImplementationOnce(async () =>
      useTailnetStore.getState().setStatus(status("needs_login", { authUrl: "https://login.tailscale.com/a/1" })),
    );
    await expect(signInWithTailscale()).resolves.toEqual({ state: "needs_login", authUrl: "https://login.tailscale.com/a/1" });
    expect((startTailscale as jest.Mock).mock.calls[0][0]).toMatch(/^devs-iphone-[a-z0-9]{4}$/);
  });

  it("signs out of Tailscale and forgets the computers claimed through it", async () => {
    await signOutOfTailscale();
    expect(forgetTailnetClaims).toHaveBeenCalled();
    expect(disconnectTailnet).toHaveBeenCalledWith({ logout: true });
  });
});

describe("useTailscaleSignIn", () => {
  it("opens Tailscale's login page and closes it once signed in", async () => {
    (startTailscale as jest.Mock).mockImplementationOnce(async () => {
      useTailnetStore.setState({ config: TAILSCALE });
      useTailnetStore.getState().setStatus(status("needs_login", { authUrl: "https://login.tailscale.com/a/9" }));
    });
    const { result } = await renderHook(() => useTailscaleSignIn(), { wrapper: createWrapper(createTestQueryClient()) });
    expect(result.current.phase).toBe("signed_out");

    await act(async () => result.current.signIn());
    await waitFor(() => expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith("https://login.tailscale.com/a/9", { createTask: false }));
    expect(result.current.phase).toBe("needs_login");

    await act(async () => useTailnetStore.getState().setStatus(status("running")));
    expect(result.current).toMatchObject({ phase: "running", signedIn: true, login: "me@example.com" });
  });

  it("reopens the current login URL instead of starting over", async () => {
    useTailnetStore.setState({ config: TAILSCALE, status: status("needs_login", { authUrl: "https://login.tailscale.com/a/3" }) });
    const { result } = await renderHook(() => useTailscaleSignIn(), { wrapper: createWrapper(createTestQueryClient()) });
    await act(async () => result.current.signIn());
    await waitFor(() => expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith("https://login.tailscale.com/a/3", { createTask: false }));
    expect(startTailscale).not.toHaveBeenCalled();
  });
});

describe("network screen", () => {
  it("offers Continue with Tailscale when signed out", async () => {
    (startTailscale as jest.Mock).mockImplementationOnce(async () => useTailnetStore.getState().setStatus(status("running")));
    await render(<NetworkScreen />, { wrapper: createWrapper(createTestQueryClient()) });
    expect(screen.getByText(TAILSCALE_COPY.title)).toBeOnTheScreen();
    expect(screen.queryByTestId("network-sign-out")).toBeNull();
    await fireEvent.press(screen.getByTestId("network-sign-in"));
    await waitFor(() => expect(startTailscale).toHaveBeenCalled());
  });

  it("shows the account, received files and signs out", async () => {
    useTailnetStore.setState({ config: TAILSCALE, status: status("running") });
    await render(<NetworkScreen />, { wrapper: createWrapper(createTestQueryClient()) });
    expect(screen.getByText("me@example.com")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("network-received-files"));
    expect(mockRouter.push).toHaveBeenCalledWith("/settings/received-files");
    await fireEvent.press(screen.getByTestId("network-sign-out"));
    await waitFor(() => expect(disconnectTailnet).toHaveBeenCalledWith({ logout: true }));
  });

  it("explains a pending login", async () => {
    useTailnetStore.setState({ config: TAILSCALE, status: status("needs_login", { authUrl: "https://login.tailscale.com/a/4" }) });
    await render(<NetworkScreen />, { wrapper: createWrapper(createTestQueryClient()) });
    expect(screen.getByText(SIGN_IN_PHASE_VIEW.needs_login.label)).toBeOnTheScreen();
    expect(screen.getByText(NETWORK_COPY.screenTitle)).toBeOnTheScreen();
  });
});
