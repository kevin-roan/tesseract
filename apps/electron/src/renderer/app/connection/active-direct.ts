import type { ConnectionState } from "./types";

export function isActiveDirect(state: Pick<ConnectionState, "config" | "machines">): boolean {
  return state.machines.some((machine) => machine.direct === true && machine.id === state.config?.apiUrl);
}
