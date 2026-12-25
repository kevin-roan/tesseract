import type { QueryClient } from "@tanstack/react-query";

import { useHostStore } from "@/features/host-shell/store/host-store";
import { forgetPushRegistration, unregisterPushToken } from "@/features/inbox/api/push";
import { unregisterActivityTokens } from "@/features/island/api/live-activity";

import { useConnectionStore } from "../store/connection-store";
import { useSandboxStore } from "../store/sandbox-store";
import { PUSH_WITHDRAW_TIMEOUT_MS } from "../utils/constants";
import { forgetSandboxClient } from "./client";
import { sandboxKeys } from "./query-keys";

/** Takes this phone's push tokens back from a computer. */
async function withdrawPushes(sandboxId: string): Promise<void> {
  await Promise.all([unregisterPushToken(sandboxId), unregisterActivityTokens(sandboxId)]);
}

/** Forgets a saved computer: its token, client, link state, host shell pairing and cached queries. */
async function forgetPairedSandbox(sandboxId: string, queryClient?: QueryClient): Promise<void> {
  await useSandboxStore.getState().removeSandbox(sandboxId);
  forgetPushRegistration(sandboxId);
  forgetSandboxClient(sandboxId);
  useConnectionStore.getState().clearLink(sandboxId);
  await useHostStore.getState().forget(sandboxId).catch(() => undefined);
  queryClient?.removeQueries({ queryKey: sandboxKeys.all(sandboxId) });
}

/** Removes a saved computer. The network stays up, so taking the push tokens back does not hold up the UI. */
export async function removePairedSandbox(sandboxId: string, queryClient?: QueryClient): Promise<void> {
  void withdrawPushes(sandboxId);
  await forgetPairedSandbox(sandboxId, queryClient);
}

/**
 * Removes the computers of someone signing out. It waits (up to a limit, a computer may be off) for them to drop this
 * phone's push tokens: the tailnet goes down next, and the next person on this phone must not get their notifications.
 */
export async function removeSignedOutSandboxes(sandboxIds: readonly string[], queryClient?: QueryClient): Promise<void> {
  if (sandboxIds.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, PUSH_WITHDRAW_TIMEOUT_MS);
  });
  await Promise.race([Promise.all(sandboxIds.map(withdrawPushes)), limit]);
  clearTimeout(timer);
  for (const sandboxId of sandboxIds) await forgetPairedSandbox(sandboxId, queryClient).catch(() => undefined);
}
