import { ApiError, type TesseractClient } from "@tesseract/client";

import { getSandboxClient } from "@/features/sandbox/api/client";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import type { IslandPushToken } from "@/modules/tesseract-island";

export function reportIslandError(error: unknown): void {
  if (__DEV__) console.warn("[island]", error);
}

export function registerActivityToken(client: TesseractClient, { kind, token, activityId }: IslandPushToken, pinned: boolean): void {
  client.registerLiveActivity({ kind, token, activityId, ...(kind === "activity" && pinned ? { pinned } : {}) }).catch(reportIslandError);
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
