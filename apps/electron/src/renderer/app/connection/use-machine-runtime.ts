import type { ProjectRuntime } from "@tesseract/protocol";
import { featureEnabled } from "../runtime";
import { isActiveDirect } from "./active-direct";
import { useConnectionState } from "./hooks";
import type { ConnectionState } from "./types";

type RuntimeState = Pick<ConnectionState, "health" | "config" | "machines">;

export function machineRuntime(state: RuntimeState): ProjectRuntime {
  return state.health?.runtime ?? (isActiveDirect(state) ? "host" : "sandbox");
}

/** The active machine is known to be a sandbox, also while it is down: a saved local machine that is not direct access. */
export function isSandboxMachine(state: RuntimeState): boolean {
  if (state.health) return state.health.runtime === "sandbox";
  return state.machines.some((machine) => machine.id === state.config?.apiUrl && machine.local && !machine.direct);
}

const isHost = (state: ConnectionState) => machineRuntime(state) === "host";

/** The active machine runs on its host's files (direct access), without display, sync or linked emulator. */
export function useHostRuntime(): boolean {
  return useConnectionState(isHost);
}

export function useActiveDirect(): boolean {
  return useConnectionState(isActiveDirect);
}

/** Containers, domains, display and their settings: always with the sandbox feature, else while a sandbox is the active machine. */
export function useSandboxUi(): boolean {
  return useConnectionState(isSandboxMachine) || featureEnabled("sandbox");
}
