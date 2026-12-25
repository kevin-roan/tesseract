import type { DefineContract } from "../ipc-types";

export type ConnectionSource = "file" | "env" | "docker";

export interface ConnectionConfig {
  apiUrl: string;
  token: string;
  name: string | null;
  pairingUrl: string | null;
  source: ConnectionSource;
  container?: string;
}

export interface ConnectionInput {
  apiUrl: string;
  token: string;
  name?: string | null;
  pairingUrl?: string | null;
}

export type MachineStatus = "online" | "offline" | "unknown";

export interface DirectPairingInfo {
  link: string;
  url: string;
  name: string;
  local: boolean;
  active: boolean;
}

export interface MachineHost {
  url: string;
  name: string | null;
}

export interface SavedMachine {
  id: string;
  apiUrl: string;
  name: string | null;
  active: boolean;
  local: boolean;
  direct?: boolean;
  status: MachineStatus;
  host: MachineHost | null;
}

export interface AddMachineOptions {
  hostLink?: string | null;
  activate?: boolean;
}

/** A sandbox or computer on the user's tailnet that isn't saved here yet. */
export interface NetworkMachine {
  url: string;
  name: string;
  kind: "sandbox" | "computer";
}

export interface ConnectionSnapshot {
  config: ConnectionConfig | null;
  configFile: string;
  machines: SavedMachine[];
  /** Id of the local sandbox direct access took over from; shown until answered. */
  directNotice?: string | null;
}

export type ProbeOutcome = "ok" | "unreachable";

export type DiscoveryResult =
  | { ok: true; config: ConnectionConfig; message: string; tried: [string, ProbeOutcome][] }
  | { ok: false; error: string };

export type ConnectionContract = DefineContract<{
  methods: {
    load(): ConnectionSnapshot;
    save(input: ConnectionInput): ConnectionSnapshot;
    forget(): ConnectionSnapshot;
    discover(): DiscoveryResult;
    switchTo(id: string): ConnectionSnapshot;
    rename(id: string, name: string): ConnectionSnapshot;
    remove(id: string): ConnectionSnapshot;
    add(input: ConnectionInput, options?: AddMachineOptions): ConnectionSnapshot;
    setHostLink(id: string, link: string | null): ConnectionSnapshot;
    refreshStatus(): ConnectionSnapshot;
    dismissDirectNotice(): ConnectionSnapshot;
    directPairing(): DirectPairingInfo | null;
    network(): NetworkMachine[];
    /** Pairs with a machine `network()` listed; the result is saved with `add`. */
    claimNetwork(url: string): ConnectionInput;
  };
  events: {
    changed: ConnectionSnapshot;
  };
}>;
