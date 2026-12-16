import type { AccountDeviceKind, ClaimService } from "@tesseract/protocol";

/** Device kinds a claim assertion may target per service. */
export const SERVICE_KINDS: Record<ClaimService, readonly AccountDeviceKind[]> = {
  sandbox: ["sandbox"],
  "host-shell": ["desktop", "server"],
  "host-workspace": ["desktop", "server"],
};

/** Kinds the demo (App Review) account may target with an assertion. */
export const DEMO_ASSERTION_KINDS: readonly AccountDeviceKind[] = ["sandbox"];

/** Kinds the demo account may create device keys for. */
export const DEMO_DEVICE_KEY_KINDS: readonly AccountDeviceKind[] = ["sandbox", "mobile"];

export function kindFitsService(kind: AccountDeviceKind | null, service: ClaimService): boolean {
  return kind !== null && SERVICE_KINDS[service].includes(kind);
}
