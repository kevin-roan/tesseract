import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import PairScreen from "@/app/pair";
import { connectComputer } from "@/features/account-devices/services/claim";
import { useClaimsStore } from "@/features/account-devices/store/claims-store";
import { useAccountStore } from "@/features/account/store/account-store";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { runningStatus, sampleSession } from "../account/fixtures";
import { createTestQueryClient, createWrapper } from "../sandbox/helpers";
import { deskNode, sandboxNode } from "./fixtures";

const mockApi = { devices: jest.fn() };
const mockStatus = runningStatus;
let mockParams: Record<string, string> = {};

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
}));
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("@/features/account/api/client", () => ({ accountApi: () => mockApi }));
jest.mock("@/features/account-devices/services/claim", () => ({ connectComputer: jest.fn() }));
jest.mock("@/features/tailnet", () => ({
  useTailnetStatus: () => mockStatus,
  useTailnetConfig: () => ({ config: null, loaded: true }),
  isTailscaleConfig: () => false,
  ownPeers: () => [],
}));

const show = () => render(<PairScreen />, { wrapper: createWrapper(createTestQueryClient()) });

beforeEach(() => {
  mockParams = { manual: "1" };
  (connectComputer as jest.Mock).mockReset().mockResolvedValue(null);
  mockApi.devices.mockReset().mockResolvedValue({ devices: [deskNode, sandboxNode] });
  useAccountStore.setState({ session: sampleSession, hydrated: true });
  useSandboxStore.setState({ sandboxes: [], activeId: null, tokens: {}, hydrated: true });
  useClaimsStore.setState({ claims: [], attempts: {}, autoConnectedFor: null, hydrated: true });
});

describe("computers on the pair screen", () => {
  it("lists the user's computers and connects one without a code", async () => {
    await show();
    await fireEvent.press(await screen.findByTestId("pair-computers-12"));
    expect(screen.getByTestId("pair-computers-11")).toBeOnTheScreen();
    await waitFor(() => expect(connectComputer).toHaveBeenCalled());
  });

  it("leaves the list out when signed out", async () => {
    useAccountStore.setState({ session: null, hydrated: true });
    await show();
    expect(screen.queryByTestId("pair-computers")).toBeNull();
  });

  it("leaves the list out when opened from a pairing link", async () => {
    mockParams = { url: "http://desk:7702", token: "secret-token" };
    await show();
    expect(screen.getByText("Opened from a pairing link")).toBeOnTheScreen();
    expect(screen.queryByTestId("pair-computers")).toBeNull();
  });
});
