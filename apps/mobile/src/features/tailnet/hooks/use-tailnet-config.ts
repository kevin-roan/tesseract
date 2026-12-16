import { useEffect } from "react";

import { tailnetConfigStorage } from "../store/tailnet-config-storage";
import { useTailnetStore } from "../store/tailnet-store";

let loading: Promise<void> | null = null;

function loadConfig(): Promise<void> {
  loading ??= tailnetConfigStorage
    .read()
    .then((config) => {
      const store = useTailnetStore.getState();
      if (!store.config && config) store.setConfig(config);
    })
    .catch(() => undefined)
    .finally(() => {
      useTailnetStore.getState().setConfigLoaded(true);
    });
  return loading;
}

/** The saved network config (which control server, which hostname), read from secure storage once. */
export function useTailnetConfig() {
  const config = useTailnetStore((state) => state.config);
  const loaded = useTailnetStore((state) => state.configLoaded);

  useEffect(() => {
    if (!loaded) void loadConfig();
  }, [loaded]);

  return { config, loaded };
}
