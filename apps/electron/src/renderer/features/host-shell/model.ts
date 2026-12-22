import type { HostAndroidStatus, HostIosStatus } from "@tesseract/protocol";
import type { HostShellState } from "../../../shared/contracts/hostShell";
import { HOST_GATE_ICONS } from "./constants";
import { HOST_GATE_ACTION_LABELS, HOST_GATE_LABELS } from "./labels";
import type { HostAccess, HostGateAction, HostGateModel } from "./types";

export function hostAccess(state: HostShellState | null): HostAccess {
  if (state === null) return "loading";
  switch (state.status) {
    case "stopped":
    case "stopping":
      return "stopped";
    case "starting":
      return "starting";
    case "failed":
      return "failed";
    default:
      break;
  }
  return state.pairing === null ? "noHost" : "ready";
}

const GATE_ACTIONS: Record<Exclude<HostAccess, "ready">, [HostGateAction | null, HostGateAction | null]> = {
  loading: [null, null],
  stopped: ["start", "preferences"],
  starting: [null, null],
  failed: ["preferences", null],
  noHost: ["preferences", null],
};

const BUSY: readonly HostAccess[] = ["loading", "starting"];

export function hostGate(access: HostAccess, error: string | null = null): HostGateModel | null {
  if (access === "ready") return null;
  const label = HOST_GATE_LABELS[access];
  const [action, secondary] = GATE_ACTIONS[access];
  return {
    icon: HOST_GATE_ICONS[access],
    title: label.title,
    message: access === "failed" ? error || label.message : label.message,
    loading: BUSY.includes(access),
    action,
    actionLabel: action ? HOST_GATE_ACTION_LABELS[action] : null,
    secondary,
    secondaryLabel: secondary ? HOST_GATE_ACTION_LABELS[secondary] : null,
  };
}

export function emulatorBusy(status: HostAndroidStatus | null): boolean {
  const state = status?.emulator.state;
  return state === "starting" || state === "stopping";
}

export function simulatorBusy(status: HostIosStatus | null): boolean {
  return status?.devices.some((device) => device.state === "booting" || device.state === "shutting_down") ?? false;
}
