import type { ValidPairing } from "@/features/sandbox/utils/pairing";

import { useHostStore } from "../store/host-store";
import type { PairedHost } from "../types";
import { hostName } from "../utils/pairing";
import { createHostProbeClient } from "./client";

/** Checks the host shell answers with this token, then saves it for `sandboxId` (the active computer by default). */
export async function pairHost(input: ValidPairing, sandboxId?: string): Promise<PairedHost> {
  const probe = createHostProbeClient(input.baseUrl, input.token);
  const health = await probe.hostHealth();
  await probe.listTerminals();
  return useHostStore.getState().pair({ name: hostName(input.name, health.hostId), baseUrl: input.baseUrl, token: input.token }, sandboxId);
}
