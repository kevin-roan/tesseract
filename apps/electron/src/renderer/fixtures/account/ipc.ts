import { isPlaceholderAccountUrl, type AccountDevice } from "@tesseract/protocol";
import type { AccountState } from "../../../shared/contracts/account";
import type { HostTailnetState } from "../../../shared/contracts/tailnet";
import type { ServiceName } from "../../../shared/ipc";
import { currentScenario } from "../scenario";
import { defineIpcFixtures } from "../types";
import { ACCOUNT_SCENARIOS, FIXTURE_DEVICES, SIGNED_IN, SIGNED_OUT, TAILNET_NEEDS_LOGIN, TAILNET_RUNNING } from "./data";

let account: AccountState | null = null;
let devices: AccountDevice[] = [...FIXTURE_DEVICES];
let tailnet: HostTailnetState | null = null;

function emit(service: ServiceName, event: string, payload: unknown): void {
  void import("../registry").then(({ emitFixtureEvent }) => emitFixtureEvent(service, event, payload));
}

function accountState(): AccountState {
  account ??= currentScenario() === ACCOUNT_SCENARIOS.signedOut ? SIGNED_OUT : SIGNED_IN;
  return account;
}

function tailnetState(): HostTailnetState {
  tailnet ??= currentScenario() === ACCOUNT_SCENARIOS.signedOut ? TAILNET_NEEDS_LOGIN : TAILNET_RUNNING;
  return tailnet;
}

function setTailnet(next: HostTailnetState): HostTailnetState {
  tailnet = next;
  emit("tailnet", "state", next);
  return next;
}

function setAccount(next: AccountState): AccountState {
  account = next;
  emit("account", "state", next);
  return next;
}

export function resetAccountFixture(): void {
  account = null;
  tailnet = null;
  devices = [...FIXTURE_DEVICES];
}

export const accountFixtures = defineIpcFixtures({
  account: {
    state: () => accountState(),
    setServer: (serverUrl) =>
      setAccount(serverUrl ? { ...SIGNED_OUT, serverUrl, serverSource: "saved", placeholder: isPlaceholderAccountUrl(serverUrl) } : SIGNED_OUT),
    signIn: (email) => setAccount({ ...SIGNED_IN, account: { ...SIGNED_IN.account!, email } }),
    signUp: (email, _password, displayName) => setAccount({ ...SIGNED_IN, account: { ...SIGNED_IN.account!, email, displayName: displayName ?? null } }),
    signOut: () => setAccount(SIGNED_OUT),
    refresh: () => accountState(),
    devices: () => devices,
    removeDevice: (id) => {
      devices = devices.filter((device) => device.id !== id);
      return devices;
    },
    deleteAccount: () => setAccount(SIGNED_OUT),
  },
  tailnet: {
    state: () => tailnetState(),
    setMode: (mode) =>
      setTailnet(
        mode === "off"
          ? { ...tailnetState(), mode, enabled: false, status: "off", shellUrl: null, workspaceUrl: null, authUrl: null, node: null }
          : { ...TAILNET_RUNNING, mode },
      ),
    restart: () => tailnetState(),
    signIn: () => setTailnet({ ...TAILNET_RUNNING, mode: tailnetState().mode }),
    signOut: () => setTailnet({ ...TAILNET_NEEDS_LOGIN, mode: tailnetState().mode }),
    avatar: () => null,
    openTaildrop: () => undefined,
    received: () => [],
    openReceived: () => undefined,
  },
});

export default accountFixtures;
