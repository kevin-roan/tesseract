import { AVAILABILITY_NOTICES, type AvailabilityNotice } from "./content";

export type AccountAvailability = { configured: boolean; tailnetAvailable: boolean; notice: AvailabilityNotice | null };

export function accountAvailability(configured: boolean, tailnetAvailable: boolean): AccountAvailability {
  const notice = !configured
    ? AVAILABILITY_NOTICES.notConfigured
    : !tailnetAvailable
      ? AVAILABILITY_NOTICES.tailnetUnavailable
      : null;
  return { configured, tailnetAvailable, notice };
}
