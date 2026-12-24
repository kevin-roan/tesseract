import { useCallback, useMemo } from "react";

import { useRefreshProviders, useUpdateProvider } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { describeError } from "@/features/sandbox/utils/errors";

import { needsAttention, providerHeadline } from "../utils/status";
import { useDefaultProvider } from "./use-default-provider";
import { useProviders } from "./use-providers";

export function useProvidersScreen() {
  const nav = useSandboxNavigation();
  const { settings, unsupported, loading, error, retry } = useProviders();
  const check = useRefreshProviders();
  const { mutate: update, isPending: updating, variables, error: updateError } = useUpdateProvider();
  const defaults = useDefaultProvider(settings);

  const items = useMemo(
    () =>
      settings?.providers.map((provider) => ({
        id: provider.id,
        agent: provider.agent,
        name: provider.name,
        accent: provider.accentColor,
        status: providerHeadline(provider),
        attention: needsAttention(provider),
        version: provider.enabled ? (provider.version ?? undefined) : undefined,
        enabled: updating && variables?.id === provider.id && variables.enabled !== undefined ? variables.enabled : provider.enabled,
      })) ?? [],
    [settings, updating, variables],
  );
  const setEnabled = useCallback(
    (id: string, enabled: boolean) => {
      if (!updating) update({ id, enabled });
    },
    [updating, update],
  );

  const { mutate: runCheck, isPending: checking } = check;
  const refresh = useCallback(() => {
    if (!settings) return void retry();
    if (!checking) runCheck({});
  }, [settings, retry, checking, runCheck]);
  const saveError = updateError ?? check.error;

  return {
    back: nav.back,
    open: nav.provider,
    add: nav.addProvider,
    items,
    ready: settings !== undefined,
    unsupported,
    loading,
    error: error ? describeError(error) : undefined,
    retry: () => void retry(),
    refresh,
    refreshing: checking,
    updating,
    setEnabled,
    saveError: saveError ? describeError(saveError) : defaults.error,
    defaults,
  };
}

export type ProviderItem = ReturnType<typeof useProvidersScreen>["items"][number];
