import type { ConnectionPhase } from "../types";

export const CONNECTION_COPY = {
  offline: { short: "Offline", long: "No internet connection" },
  reconnecting: { short: "Reconnecting", long: (name: string | null) => (name ? `Reconnecting to ${name}…` : "Reconnecting…") },
  connected: { short: "Connected", long: "Back online" },
} as const;

export const shortLabel = (phase: ConnectionPhase): string => CONNECTION_COPY[phase].short;

export function longLabel(phase: ConnectionPhase, name: string | null): string {
  if (phase === "reconnecting") return CONNECTION_COPY.reconnecting.long(name);
  return CONNECTION_COPY[phase].long;
}
