import type { ProjectRuntime } from "@tesseract/protocol";
import { isActiveDirect } from "./active-direct";
import { useConnectionState } from "./hooks";
import type { ConnectionState } from "./types";

type RuntimeState = Pick<ConnectionState, "health" | "config" | "machines">;

export function machineRuntime(state: RuntimeState): ProjectRuntime {
  return state.health?.runtime ?? (isActiveDirect(state) ? "host" : "sandbox");
}

const isHost = (state: ConnectionState) => machineRuntime(state) === "host";

/** The active machine runs on its host's files (direct access), without display, sync or linked emulator. */
export function useHostRuntime(): boolean {
  return useConnectionState(isHost);
}

export function useActiveDirect(): boolean {
  return useConnectionState(isActiveDirect);
}
