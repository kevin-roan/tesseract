import { isAuthError } from "@tesseract/client";

import { getSandboxClient } from "@/features/sandbox/api/client";
import { selectActiveSandbox, selectActiveToken, useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { recoverTailnet } from "@/features/tailnet";

export const REACH_TIMEOUT_MS = 15_000;
const PROBE_TIMEOUT_MS = 4_000;
const PROBE_INTERVAL_MS = 500;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Resolves once the active computer answers. Actions from the island can arrive while iOS holds the app in the
 * background, where no foreground event refreshes the network, so the first failed probe asks for that itself.
 */
export async function reachComputer(timeoutMs = REACH_TIMEOUT_MS): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  await useSandboxStore.getState().hydrate();
  const state = useSandboxStore.getState();
  const sandbox = selectActiveSandbox(state);
  const token = selectActiveToken(state);
  if (!sandbox || !token) throw new Error("No computer is added.");
  const client = getSandboxClient(sandbox, token);

  for (let attempt = 0; ; attempt += 1) {
    try {
      await client.health({ timeoutMs: Math.max(1, Math.min(PROBE_TIMEOUT_MS, deadline - Date.now())) });
      return;
    } catch (error) {
      if (isAuthError(error) || Date.now() + PROBE_INTERVAL_MS >= deadline) throw error;
    }
    if (attempt === 0) void recoverTailnet().catch(() => undefined);
    await sleep(PROBE_INTERVAL_MS);
  }
}
