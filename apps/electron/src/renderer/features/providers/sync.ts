import type { QueryClient } from "@tanstack/react-query";
import type { ProviderSettings } from "@tesseract/protocol";
import type { Unsubscribe } from "../../../shared/contracts/common";
import { connectionController, ensureConnectionRuntime } from "../../app/connection";
import { DATA_KEYS } from "../../app/data";
import { PROVIDERS_KEY } from "./constants";

interface SharedSync {
  users: number;
  stop: Unsubscribe;
}

const syncs = new WeakMap<QueryClient, SharedSync>();

export const providersQueryKey = (baseUrl: string) => DATA_KEYS.api(baseUrl, ...PROVIDERS_KEY);

/** Drops a request already under way first, so its older answer can't replace these settings. */
export function writeProviders(queryClient: QueryClient, baseUrl: string, settings: ProviderSettings): void {
  const queryKey = providersQueryKey(baseUrl);
  void queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<ProviderSettings | null>(queryKey, settings);
}

function subscribe(queryClient: QueryClient): Unsubscribe {
  ensureConnectionRuntime();
  const controller = connectionController();
  const stops = [
    controller.subscribe("providers.updated", ({ settings }) => {
      if (controller.currentClient) writeProviders(queryClient, controller.currentClient.baseUrl, settings);
    }),
    controller.subscribe("hello", () => {
      if (controller.currentClient) void queryClient.invalidateQueries({ queryKey: providersQueryKey(controller.currentClient.baseUrl) });
    }),
  ];
  return () => stops.forEach((stop) => stop());
}

/** One event subscription per query client, however many components show providers. */
export function shareProvidersSync(queryClient: QueryClient): Unsubscribe {
  const sync = syncs.get(queryClient) ?? { users: 0, stop: subscribe(queryClient) };
  sync.users += 1;
  syncs.set(queryClient, sync);
  return () => {
    sync.users -= 1;
    if (sync.users > 0) return;
    sync.stop();
    syncs.delete(queryClient);
  };
}
