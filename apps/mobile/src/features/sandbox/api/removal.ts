import type { QueryClient } from "@tanstack/react-query";

import { useHostStore } from "@/features/host-shell/store/host-store";
import { unregisterPushToken } from "@/features/inbox/api/push";
import { unregisterActivityTokens } from "@/features/island/api/live-activity";

import { useConnectionStore } from "../store/connection-store";
import { useSandboxStore } from "../store/sandbox-store";
import { forgetSandboxClient } from "./client";
import { sandboxKeys } from "./query-keys";

/** Forgets a saved computer: its token, client, link state, host shell pairing and cached queries. */
export async function removePairedSandbox(sandboxId: string, queryClient?: QueryClient): Promise<void> {
  unregisterPushToken(sandboxId);
  unregisterActivityTokens(sandboxId);
  await useSandboxStore.getState().removeSandbox(sandboxId);
  forgetSandboxClient(sandboxId);
  useConnectionStore.getState().clearLink(sandboxId);
  await useHostStore.getState().forget(sandboxId).catch(() => undefined);
  queryClient?.removeQueries({ queryKey: sandboxKeys.all(sandboxId) });
}
