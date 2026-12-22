import type { TesseractClient } from "@tesseract/client";
import type { HostShellState } from "../../../../shared/contracts/hostShell";
import { createHostClient } from "../client";
import { hostAccess } from "../model";
import type { HostAccess } from "../types";
import { useHostShellState, type HostShellStateOptions } from "./use-host-shell-state";

export interface HostAccessState {
  state: HostShellState | null;
  access: HostAccess;
  client: TesseractClient | null;
}

export function useHostAccess(options: HostShellStateOptions = {}): HostAccessState {
  const state = useHostShellState(options);
  const access = hostAccess(state);
  const url = access === "ready" ? (state?.pairing?.url ?? null) : null;
  return { state, access, client: url ? createHostClient(url) : null };
}

export function useHostClient(): TesseractClient | null {
  return useHostAccess().client;
}
