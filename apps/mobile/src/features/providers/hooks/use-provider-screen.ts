import { useCallback, useMemo } from "react";
import { Linking } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { findProvider, PROVIDER_DRIVERS } from "@tesseract/protocol";

import { useDeleteProvider, useRefreshProviders } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { describeError } from "@/features/sandbox/utils/errors";
import { confirm } from "@/lib/confirm";

import { deleteConfirm, PROVIDER_COPY, resetConfirm } from "../utils/content";
import { needsAttention, providerDetails, setupCommands } from "../utils/status";
import { useProviderEnv } from "./use-provider-env";
import { useProviderIdentity } from "./use-provider-identity";
import { useProviderKey } from "./use-provider-key";
import { useProviderModels } from "./use-provider-models";
import { useProviderRuntime } from "./use-provider-runtime";
import { useProviderUpdate } from "./use-provider-update";
import { useProviders } from "./use-providers";

export function useProviderScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const nav = useSandboxNavigation();
  const { settings, loading, error, retry } = useProviders();
  const provider = findProvider(settings, id);
  const update = useProviderUpdate(id);
  const { mutate: runCheck, isPending: checking, error: checkError } = useRefreshProviders();
  const { mutate: runDelete, isPending: removing, error: removeError } = useDeleteProvider();

  const identity = useProviderIdentity(provider, update);
  const apiKey = useProviderKey(provider, update);
  const runtime = useProviderRuntime(provider, update);
  const env = useProviderEnv(provider, update);
  const models = useProviderModels(provider, update);

  const { save, saving } = update;
  const setEnabled = useCallback((enabled: boolean) => save("enabled", { enabled }), [save]);
  const refresh = useCallback(() => {
    if (!settings) return void retry();
    if (!checking) runCheck({ id });
  }, [settings, retry, checking, runCheck, id]);

  const name = provider?.name ?? "";
  const builtIn = provider?.builtIn ?? true;
  const { back, claudeAccount } = nav;
  const remove = useCallback(async () => {
    if (removing || !(await confirm(builtIn ? resetConfirm(name) : deleteConfirm(name)))) return;
    runDelete(id, { onSuccess: () => !builtIn && back() });
  }, [removing, builtIn, name, runDelete, id, back]);

  const status = useMemo(
    () => (provider ? { items: providerDetails(provider), message: needsAttention(provider) ? provider.message : null, commands: setupCommands(provider) } : null),
    [provider],
  );
  const failure = removeError ?? checkError;
  const docsUrl = provider ? PROVIDER_DRIVERS[provider.agent].docsUrl : null;

  return {
    back,
    provider,
    loading,
    error: error ? describeError(error) : undefined,
    retry: () => void retry(),
    refresh,
    checking,
    enabled: { value: provider?.enabled ?? false, set: setEnabled, disabled: saving !== null },
    status,
    openDocs: useCallback(() => void (docsUrl && Linking.openURL(docsUrl).catch(() => undefined)), [docsUrl]),
    openClaudeAccounts: provider?.agent === "claude" ? claudeAccount : null,
    identity,
    apiKey,
    runtime,
    env,
    models,
    saveError: failure ? describeError(failure) : env.sheet.visible ? null : update.error,
    remove: { label: builtIn ? PROVIDER_COPY.reset : PROVIDER_COPY.delete, onPress: () => void remove(), pending: removing },
  };
}
