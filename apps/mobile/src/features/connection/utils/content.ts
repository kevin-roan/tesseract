import { BANNER_COLORS } from "@/components/ui/banner";

import type { ConnectionPhase } from "../types";

export const CONNECTION_COPY = { retry: "Try Again" } as const;

export const PHASE_COLORS = {
  offline: BANNER_COLORS.danger,
  reconnecting: BANNER_COLORS.warning,
  connected: BANNER_COLORS.success,
} as const;

export function phaseLabel(phase: ConnectionPhase, name: string | null): string {
  if (phase === "offline") return "Disconnected";
  if (phase === "reconnecting") return name ? `Connecting to ${name}…` : "Connecting…";
  return name ? `Connected to ${name}` : "Connected";
}
