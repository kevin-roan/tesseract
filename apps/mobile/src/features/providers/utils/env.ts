import { ENV_NAME_PATTERN, LIMITS, type ProviderEnvVar, type ProviderEnvVarInput } from "@tesseract/protocol";

import { PROVIDER_COPY } from "./content";

export type EnvDraft = {
  /** Name of the variable being edited; null for a new one. */
  original: string | null;
  name: string;
  value: string;
  secret: boolean;
};

export type EnvDraftErrors = { name?: string; value?: string };

export const NEW_ENV_DRAFT: EnvDraft = { original: null, name: "", value: "", secret: true };

export const envDraftOf = ({ name, secret, value }: ProviderEnvVar): EnvDraft => ({ original: name, name, value: value ?? "", secret });

/** What to send to keep a saved list as it is: a secret without a value keeps its saved one. */
export const envInputs = (env: readonly ProviderEnvVar[]): ProviderEnvVarInput[] =>
  env.map(({ name, secret, value }) => (secret ? { name, secret } : { name, secret, value: value ?? "" }));

export function withEnvVar(env: readonly ProviderEnvVar[], entry: ProviderEnvVarInput, original: string | null = null): ProviderEnvVarInput[] {
  const inputs = envInputs(env);
  const index = inputs.findIndex(({ name }) => name === (original ?? entry.name));
  return index < 0 ? [...inputs, entry] : inputs.map((current, at) => (at === index ? entry : current));
}

export const withoutEnvVar = (env: readonly ProviderEnvVar[], name: string): ProviderEnvVarInput[] =>
  envInputs(env).filter((entry) => entry.name !== name);

export const hasEnvVar = (env: readonly ProviderEnvVar[], name: string): boolean => env.some((entry) => entry.name === name);

/** The saved secret can stay: same variable, still secret, nothing typed. */
export function keepsSecret(env: readonly ProviderEnvVar[], { original, name, value, secret }: EnvDraft): boolean {
  return secret && value === "" && original === name.trim() && env.some((entry) => entry.name === original && entry.secret);
}

export function envDraftErrors(env: readonly ProviderEnvVar[], draft: EnvDraft): EnvDraftErrors {
  const name = draft.name.trim();
  if (!ENV_NAME_PATTERN.test(name) || name.length > LIMITS.maxNameLength) return { name: PROVIDER_COPY.envNameInvalid };
  if (name !== draft.original && hasEnvVar(env, name)) return { name: PROVIDER_COPY.envNameTaken };
  if (draft.original === null && env.length >= LIMITS.maxProviderEnvVars) return { name: PROVIDER_COPY.envLimit(LIMITS.maxProviderEnvVars) };
  if (draft.value.length > LIMITS.maxProviderEnvValueLength || draft.value.includes("\0")) return { value: PROVIDER_COPY.envValueInvalid };
  if (draft.value !== "" || keepsSecret(env, draft)) return {};
  const wasSecret = env.some((entry) => entry.name === draft.original && entry.secret);
  if (wasSecret) return { value: PROVIDER_COPY.envValueMissing };
  return draft.secret ? { value: PROVIDER_COPY.envValueRequired } : {};
}

export function envDraftInput(env: readonly ProviderEnvVar[], draft: EnvDraft): ProviderEnvVarInput {
  const { value, secret } = draft;
  const name = draft.name.trim();
  return keepsSecret(env, draft) ? { name, secret } : { name, secret, value };
}
