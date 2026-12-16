import { renderHook, waitFor } from "@testing-library/react-native";
import type { TailnetStatus } from "@tesseract/protocol";

import { useAutoConnect } from "@/features/account-devices/hooks/use-auto-connect";
import { connectComputer } from "@/features/account-devices/services/claim";
import { useClaimsStore } from "@/features/account-devices/store/claims-store";
import { useAccountStore } from "@/features/account/store/account-store";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { useTailnetStatus } from "@/features/tailnet";

import { runningStatus, sampleSession } from "../account/fixtures";
import { createTestQueryClient, createWrapper } from "../sandbox/helpers";
import { deskNode, offlineServer, phoneNode, sandboxComputer, sandboxNode } from "./fixtures";

const mockApi = { devices: jest.fn() };

jest.mock("@/features/account/api/client", () => ({ accountApi: () => mockApi }));
jest.mock("@/features/account-devices/services/claim", () => ({ connectComputer: jest.fn(async () => null) }));
jest.mock("@/features/tailnet", () => ({
  useTailnetStatus: jest.fn(() => null),
  useTailnetConfig: () => ({ config: null, loaded: true }),
  isTailscaleConfig: () => false,
  ownPeers: () => [],
}));

const connect = connectComputer as jest.Mock;
const starting: TailnetStatus = { ...runningStatus, state: "starting" };

const render = () => renderHook(() => useAutoConnect(), { wrapper: createWrapper(createTestQueryClient()) });

beforeEach(() => {
  connect.mockClear();
  mockApi.devices.mockReset().mockResolvedValue({ devices: [offlineServer, deskNode, phoneNode, sandboxNode] });
  (useTailnetStatus as jest.Mock).mockReturnValue(runningStatus);
  useAccountStore.setState({ session: sampleSession, hydrated: true });
  useSandboxStore.setState({ sandboxes: [], activeId: null, tokens: {}, hydrated: true });
  useClaimsStore.setState({ claims: [], attempts: {}, autoConnectedFor: null, hydrated: true });
});

describe("useAutoConnect", () => {
  it("connects the first online sandbox once after sign-in and activates it on a fresh phone", async () => {
    const { rerender } = await render();
    await waitFor(() => expect(connect).toHaveBeenCalledTimes(1));
    expect(connect).toHaveBeenCalledWith(
      { ...sandboxComputer, host: "sandbox.tesseract.internal" },
      { ownerId: "acc_1", credentials: { mode: "account", token: sampleSession.token }, activate: true },
    );
    expect(useClaimsStore.getState().autoConnectedFor).toBe("acc_1");
    await rerender({});
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("adds without switching when computers are already paired", async () => {
    useSandboxStore.setState({ sandboxes: [{ id: "sbx_x", name: "x", baseUrl: "http://x", addedAt: "" }], activeId: "sbx_x", tokens: {}, hydrated: true });
    await render();
    await waitFor(() => expect(connect).toHaveBeenCalled());
    expect(connect.mock.calls[0][1]).toMatchObject({ activate: false });
  });

  it("waits for the network and skips accounts that already claimed a computer", async () => {
    (useTailnetStatus as jest.Mock).mockReturnValue(starting);
    await render();
    await waitFor(() => expect(mockApi.devices).toHaveBeenCalled());
    expect(connect).not.toHaveBeenCalled();

    (useTailnetStatus as jest.Mock).mockReturnValue(runningStatus);
    useClaimsStore.setState({
      claims: [{ nodeId: "12", accountId: "acc_1", service: "host-workspace", sandboxId: "sbx_d", deviceId: "d", claimedAt: "" }],
    });
    await render();
    await waitFor(() => expect(useClaimsStore.getState().autoConnectedFor).toBe("acc_1"));
    expect(connect).not.toHaveBeenCalled();
  });

  it("does nothing when signed out", async () => {
    useAccountStore.setState({ session: null, hydrated: true });
    await render();
    expect(mockApi.devices).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });
});
