import { useCallback, useMemo, useState } from "react";
import { PROVIDER_DRIVERS, type Provider, type ProviderEnvVar } from "@tesseract/protocol";

import { PROVIDER_COPY } from "../utils/content";
import { envDraftErrors, envDraftInput, envDraftOf, NEW_ENV_DRAFT, withEnvVar, withoutEnvVar, type EnvDraft, type EnvDraftErrors } from "../utils/env";
import type { ProviderUpdate } from "./use-provider-update";

const NO_ENV: ProviderEnvVar[] = [];

/** The provider's variables and the sheet that edits one. The API key has its own field and is left out here. */
export function useProviderEnv(provider: Provider | undefined, { save, saving, error }: ProviderUpdate) {
  const [draft, setDraft] = useState<EnvDraft>(NEW_ENV_DRAFT);
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<EnvDraftErrors>({});
  const [failed, setFailed] = useState(false);
  const env = provider?.env ?? NO_ENV;
  const keyVariable = provider ? PROVIDER_DRIVERS[provider.agent].apiKeyEnv : null;

  const rows = useMemo(
    () => env.filter(({ name }) => name !== keyVariable).map(({ name, secret, value }) => ({ name, detail: secret ? PROVIDER_COPY.envSecretSaved : (value ?? "") })),
    [env, keyVariable],
  );

  const show = useCallback((next: EnvDraft) => {
    setDraft(next);
    setErrors({});
    setFailed(false);
    setVisible(true);
  }, []);
  const add = useCallback(() => show(NEW_ENV_DRAFT), [show]);
  const edit = useCallback(
    (name: string) => {
      const entry = env.find((candidate) => candidate.name === name);
      if (entry) show(envDraftOf(entry));
    },
    [env, show],
  );
  const close = useCallback(() => {
    setVisible(false);
    setDraft((current) => ({ ...current, value: "" }));
  }, []);
  const change = useCallback((patch: Partial<EnvDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors({});
  }, []);

  const submit = useCallback(() => {
    const found = envDraftErrors(env, draft);
    setErrors(found);
    if (found.name || found.value) return;
    setFailed(true);
    save("env", { env: withEnvVar(env, envDraftInput(env, draft), draft.original) }, close);
  }, [env, draft, save, close]);
  const remove = useCallback(() => {
    if (draft.original === null) return;
    setFailed(true);
    save("env-remove", { env: withoutEnvVar(env, draft.original) }, close);
  }, [env, draft.original, save, close]);

  const isSaved = env.some(({ name, secret }) => name === draft.original && secret) && draft.secret;
  return {
    rows,
    add,
    edit,
    sheet: {
      visible,
      title: draft.original === null ? PROVIDER_COPY.envAddTitle : PROVIDER_COPY.envEditTitle,
      draft,
      change,
      errors,
      valueHint: isSaved ? PROVIDER_COPY.envValueSaved : undefined,
      /** A save tried from this sheet that did not go through. */
      failure: failed ? error : null,
      submit,
      saving: saving === "env",
      remove: draft.original === null ? undefined : remove,
      removing: saving === "env-remove",
      close,
    },
  };
}

export type ProviderEnvState = ReturnType<typeof useProviderEnv>;
