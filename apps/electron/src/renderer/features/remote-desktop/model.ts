import type { RemoteDesktopApproval } from "../../../shared/contracts/remoteDesktop";
import { APPROVAL_LABELS as L } from "./labels";

export function approvalHeading({ kind, control, deviceName }: RemoteDesktopApproval): string {
  if (kind === "control") return L.control(deviceName);
  return control ? L.viewAndControl(deviceName) : L.view(deviceName);
}

export function secondsLeft(expiresAt: number, now: number): number {
  return Math.max(0, Math.ceil((expiresAt - now) / 1000));
}
