import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import NearbyComputers from "@/features/account-devices/components/nearby-computers";
import { connectComputer } from "@/features/account-devices/services/claim";
import { useClaimsStore } from "@/features/account-devices/store/claims-store";
import { useAccountStore } from "@/features/account/store/account-store";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { runningStatus, sampleSession } from "../account/fixtures";
import { createTestQueryClient, createWrapper } from "../sandbox/helpers";
import { deskNode, sandboxNode } from "./fixtures";

const mockApi = { devices: jest.fn() };
const mockStatus = runningStatus;

jest.mock("@/features/account/api/client", () => ({ accountApi: () => mockApi }));
jest.mock("@/features/account-devices/services/claim", () => ({ connectComputer: jest.fn() }));
jest.mock("@/features/tailnet", () => ({
  useTailnetStatus: () => mockStatus,
  useTailnetConfig: () => ({ config: null, loaded: true }),
  isTailscaleConfig: () => false,
  ownPeers: () => [],
}));

const connect = connectComputer as jest.Mock;
const sandbox = { id: "sbx_1", name: "sandbox", baseUrl: "http://sandbox.tesseract.internal:7700", addedAt: "" };
const show = (onConnected = jest.fn()) =>
  render(<NearbyComputers onConnected={onConnected} />, { wrapper: createWrapper(createTestQueryClient()) });

beforeEach(() => {
  connect.mockReset().mockResolvedValue({ sandbox: { id: "sbx_2" }, hostShellError: null });
  mockApi.devices.mockReset().mockResolvedValue({ devices: [deskNode, sandboxNode] });
  useAccountStore.setState({ session: sampleSession, hydrated: true });
  useSandboxStore.setState({ sandboxes: [sandbox], activeId: "sbx_1", tokens: {}, hydrated: true });
  useClaimsStore.setState({ claims: [], attempts: {}, autoConnectedFor: null, hydrated: true });
});

describe("NearbyComputers", () => {
  it("lists only computers not saved yet and hands over the one connected", async () => {
    const onConnected = jest.fn();
    await show(onConnected);
    await fireEvent.press(await screen.findByTestId("nearby-computers-12"));
    expect(screen.queryByTestId("nearby-computers-11")).toBeNull();
    await waitFor(() => expect(onConnected).toHaveBeenCalledWith("sbx_2"));
    expect(connect.mock.calls[0][1]).toMatchObject({ activate: false });
  });

  it("stays put when connecting fails", async () => {
    connect.mockResolvedValue(null);
    const onConnected = jest.fn();
    await show(onConnected);
    await fireEvent.press(await screen.findByTestId("nearby-computers-12"));
    await waitFor(() => expect(connect).toHaveBeenCalled());
    expect(onConnected).not.toHaveBeenCalled();
  });

  it("shows nothing when every computer is saved", async () => {
    mockApi.devices.mockResolvedValue({ devices: [sandboxNode] });
    await show();
    await waitFor(() => expect(screen.queryByTestId("nearby-computers")).toBeNull());
  });
});
