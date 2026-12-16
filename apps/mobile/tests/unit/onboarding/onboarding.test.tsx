import { fireEvent, render, screen } from "@testing-library/react-native";
import type { AccountDevice } from "@tesseract/protocol";

import WelcomeScreen from "@/app/(onboarding)/welcome";
import type { YourComputersState } from "@/features/account-devices";
import { COMPUTERS_COPY } from "@/features/account-devices/utils/content";
import { computerFromDevice, type Computer } from "@/features/account-devices/utils/computers";
import { computerRows } from "@/features/account-devices/utils/view";
import type { TailscaleSignInState } from "@/features/network";
import { SIGN_IN_PHASE_VIEW, TAILSCALE_COPY } from "@/features/network/utils/content";
import type { SignInPhase } from "@/features/network/utils/view";
import { ONBOARDING_COPY, SETUP_STEPS } from "@/features/onboarding/utils/content";
import { PAIR_MANUAL_PARAMS } from "@/features/sandbox/utils/pair-content";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
const mockAccount = { signedIn: false, title: "Tesseract account", subtitle: "Sign in", cta: "Sign in", open: jest.fn() };
const mockNetwork = { signedIn: false, title: "Tesseract Network", subtitle: "me@example.com", open: jest.fn() };
const mockConfig = { accounts: false };

const mockSignIn = {} as TailscaleSignInState;
const setPhase = (phase: SignInPhase, extra: Partial<TailscaleSignInState> = {}) =>
  Object.assign(mockSignIn, {
    loaded: true,
    phase,
    view: SIGN_IN_PHASE_VIEW[phase],
    available: phase !== "unavailable",
    signedIn: phase === "running",
    pending: phase === "starting" || phase === "needs_login",
    login: phase === "running" ? "me@example.com" : null,
    authUrl: null,
    signIn: jest.fn(),
    signingIn: false,
    error: null,
    ...extra,
  });

const desk: AccountDevice = {
  id: "7",
  hostname: "desk",
  dnsName: "desk.tesseract.internal.",
  ips: ["100.64.0.7"],
  kind: "desktop",
  online: true,
  lastSeen: null,
};

const mockComputers: YourComputersState = {
  signedIn: false,
  mode: "tailnet",
  running: false,
  rows: [],
  loading: false,
  searching: false,
  error: null,
  refresh: jest.fn(),
  press: jest.fn(),
};

jest.mock("expo-router", () => ({
  get router() {
    return mockRouter;
  },
  useIsFocused: () => true,
}));
jest.mock("@/features/account/hooks/use-account-entry", () => ({ useAccountEntry: () => mockAccount }));
jest.mock("@/features/account/utils/config", () => ({ isAccountServiceConfigured: () => mockConfig.accounts }));
jest.mock("@/features/network/hooks/use-network-entry", () => ({ useNetworkEntry: () => mockNetwork }));
jest.mock("@/features/network/hooks/use-tailscale-sign-in", () => ({ useTailscaleSignIn: () => mockSignIn }));
jest.mock("@/features/account-devices/hooks/use-your-computers", () => ({ useYourComputers: () => mockComputers }));

beforeEach(() => {
  jest.clearAllMocks();
  mockAccount.signedIn = false;
  mockConfig.accounts = false;
  setPhase("signed_out");
  Object.assign(mockComputers, { signedIn: false, running: false, rows: [], searching: false });
});

describe("onboarding", () => {
  it("leads with Tailscale, hides the account sign-in and keeps pairing codes under Pair manually", async () => {
    await render(<WelcomeScreen />);
    expect(screen.getByText(ONBOARDING_COPY.title)).toBeOnTheScreen();
    expect(screen.getByText(ONBOARDING_COPY.subtitle)).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-manual-section")).toBeNull();
    expect(screen.queryByTestId("onboarding-sign-in")).toBeNull();
    await fireEvent.press(screen.getByTestId("onboarding-tailscale"));
    expect(mockSignIn.signIn).toHaveBeenCalled();
  });

  it("leads with pairing the computer and never mentions sandbox setup", async () => {
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByTestId("onboarding-manual-toggle"));
    expect(screen.getByText("Pair with your computer")).toBeOnTheScreen();
    expect(screen.queryByText(/docker|colima|sandbox|sync/i)).toBeNull();
  });

  it("offers the self-hosted account only when its URL is configured", async () => {
    mockConfig.accounts = true;
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByTestId("onboarding-sign-in"));
    expect(mockRouter.push).toHaveBeenLastCalledWith("/sign-in");
    await fireEvent.press(screen.getByTestId("onboarding-sign-up"));
    expect(mockRouter.push).toHaveBeenLastCalledWith("/sign-up");
  });

  it("shows the Tailscale login step and reopens the sign-in page", async () => {
    setPhase("needs_login", { authUrl: "https://login.tailscale.com/a/x" });
    await render(<WelcomeScreen />);
    expect(screen.queryByTestId("onboarding-tailscale")).toBeNull();
    expect(screen.getByText(SIGN_IN_PHASE_VIEW.needs_login.label)).toBeOnTheScreen();
    await fireEvent.press(screen.getByText(TAILSCALE_COPY.openSignIn));
    expect(mockSignIn.signIn).toHaveBeenCalled();
  });

  it("shows the manual steps, the direct access notice and the commands", async () => {
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByTestId("onboarding-manual-toggle"));
    expect(screen.getByText(ONBOARDING_COPY.notice)).toBeOnTheScreen();
    for (const step of SETUP_STEPS.desktop) expect(screen.getByText(step.title)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("onboarding-mode-cli"));
    expect(screen.getByText("tesseract add --qr")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("onboarding-mode-server"));
    expect(screen.getByText("tesseract server pair")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("onboarding-pair"));
    expect(mockRouter.push).toHaveBeenLastCalledWith("/pair");
    await fireEvent.press(screen.getByTestId("onboarding-manual"));
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/pair", params: PAIR_MANUAL_PARAMS });
  });

  it("opens manual pairing and disables sign-in when this build has no network library", async () => {
    setPhase("unavailable");
    await render(<WelcomeScreen />);
    expect(screen.getByText(ONBOARDING_COPY.unavailableTitle)).toBeOnTheScreen();
    expect(screen.getByTestId("onboarding-manual-section")).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-manual-toggle")).toBeNull();
    await fireEvent.press(screen.getByTestId("onboarding-tailscale"));
    expect(mockSignIn.signIn).not.toHaveBeenCalled();
  });

  it("looks for the user's computers once signed in", async () => {
    setPhase("running");
    Object.assign(mockComputers, { signedIn: true, running: true, searching: true });
    await render(<WelcomeScreen />);
    expect(screen.getByText(ONBOARDING_COPY.signedInTitle)).toBeOnTheScreen();
    expect(screen.getByText(COMPUTERS_COPY.looking)).toBeOnTheScreen();
    expect(screen.queryByTestId("onboarding-tailscale")).toBeNull();
    await fireEvent.press(screen.getByTestId("onboarding-account"));
    expect(mockNetwork.open).toHaveBeenCalled();
  });

  it("connects a discovered computer from its row", async () => {
    setPhase("running");
    const rows = computerRows([computerFromDevice(desk, null) as Computer], { accountId: "acc_1", claims: [], attempts: {}, sandboxes: [] });
    Object.assign(mockComputers, { signedIn: true, running: true, rows });
    await render(<WelcomeScreen />);
    expect(screen.getByText("desk")).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId("onboarding-computers-7"));
    expect(mockComputers.press).toHaveBeenCalledWith(rows[0]);
  });
});
