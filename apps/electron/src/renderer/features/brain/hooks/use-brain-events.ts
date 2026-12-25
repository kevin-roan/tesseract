import { useServerEvent } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { useBrainActivity } from "../activity-store";
import { useBrainAnnouncer } from "./use-brain-announcer";
import { useBrainCache } from "./use-brain-cache";

/** Keeps the contexts live from the events socket, and tells when a summary this window asked for is done. */
export function useBrainEvents(): void {
  const client = useApiClient();
  const cache = useBrainCache();
  const announce = useBrainAnnouncer();

  /** Events missed while disconnected. */
  const catchUp = async () => {
    cache.refresh();
    const ids = Object.keys(useBrainActivity.getState().awaited);
    if (!client || ids.length === 0) return;
    const contexts = await client.listBrainContexts();
    cache.setList(contexts);
    for (const id of ids) {
      const context = contexts.find((entry) => entry.id === id);
      if (context) announce(context);
      else useBrainActivity.getState().forget(id);
    }
  };

  useServerEvent("brain.updated", ({ context }) => {
    useBrainActivity.getState().hear(context);
    cache.upsert(context);
    announce(context);
  });
  useServerEvent("brain.deleted", ({ id }) => {
    useBrainActivity.getState().forget(id);
    cache.remove(id);
  });
  useServerEvent("hello", () => void catchUp().catch(() => undefined));
}
