import { ApiError, type TesseractClient } from "@tesseract/client";

import { getSandboxClient } from "@/features/sandbox/api/client";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { createLogger } from "@/lib/logger";
import type { IslandPushToken } from "@/modules/tesseract-island";

const log = createLogger("island");

export function reportIslandError(error: unknown): void {
  log.warn("live activity request failed", error);
}

/** Every token handed to a computer since launch, so that removing the computer can take them back. */
const issued = new Set<string>();

export function registerActivityToken(client: TesseractClient, { kind, token, activityId }: IslandPushToken): void {
  issued.add(token);
  client.registerLiveActivity({ kind, token, activityId }).catch(reportIslandError);
}

/** Takes the token back from every paired computer: any of them could open the Live Activity with it. */
export async function withdrawActivityToken(token: string): Promise<void> {
  const { sandboxes, tokens } = useSandboxStore.getState();
  await Promise.all(
    sandboxes.map(async (sandbox) => {
      const auth = tokens[sandbox.id];
      if (!auth) return;
      try {
        await getSandboxClient(sandbox, auth).unregisterLiveActivity(token);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) reportIslandError(error);
      }
    }),
  );
}

export function unregisterActivityTokens(sandboxId: string): void {
  const { sandboxes, tokens } = useSandboxStore.getState();
  const sandbox = sandboxes.find((entry) => entry.id === sandboxId);
  const auth = tokens[sandboxId];
  if (!sandbox || !auth) return;
  const client = getSandboxClient(sandbox, auth);
  for (const token of issued) {
    client.unregisterLiveActivity(token).catch((error) => {
      if (!(error instanceof ApiError && error.status === 404)) reportIslandError(error);
    });
  }
}
