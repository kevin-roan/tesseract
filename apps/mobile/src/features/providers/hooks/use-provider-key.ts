import { useCallback, useState } from "react";
import { PROVIDER_DRIVERS, type Provider } from "@tesseract/protocol";

import { PROVIDER_COPY } from "../utils/content";
import { hasEnvVar, withEnvVar, withoutEnvVar } from "../utils/env";
import type { ProviderUpdate } from "./use-provider-update";

/** The API key, saved as the secret variable its CLI reads; null for an agent without one. */
export function useProviderKey(provider: Provider | undefined, { save, saving }: ProviderUpdate) {
  const [draft, setDraft] = useState("");
  const driver = provider ? PROVIDER_DRIVERS[provider.agent] : null;
  const variable = driver?.apiKeyEnv ?? null;

  const saveKey = useCallback(() => {
    const value = draft.trim();
    if (!provider || !variable || !value) return;
    save("key", { env: withEnvVar(provider.env, { name: variable, secret: true, value }) }, () => setDraft(""));
  }, [draft, provider, variable, save]);
  const removeKey = useCallback(() => {
    if (provider && variable) save("key-remove", { env: withoutEnvVar(provider.env, variable) });
  }, [provider, variable, save]);

  if (!provider || !driver || !variable) return null;
  const saved = hasEnvVar(provider.env, variable);
  return {
    label: PROVIDER_COPY.keyLabel(driver.label),
    hint: saved ? PROVIDER_COPY.keySaved : PROVIDER_COPY.keyNone,
    value: draft,
    onChange: setDraft,
    save: saveKey,
    saving: saving === "key",
    remove: saved ? removeKey : undefined,
    removing: saving === "key-remove",
  };
}
