import { ENV_NAME_PATTERN, PROVIDER_DRIVERS, type Provider, type ProviderEnvVar, type ProviderEnvVarInput } from "@tesseract/protocol";
import { ENV_LABELS } from "./labels";

export interface EnvRow {
  key: string;
  name: string;
  value: string;
  secret: boolean;
  /** The name its secret is saved under; null when there is no saved secret. */
  savedAs: string | null;
}

const apiKeyVariable = (provider: Pick<Provider, "agent">) => PROVIDER_DRIVERS[provider.agent].apiKeyEnv;

const savedInput = ({ name, secret, value }: ProviderEnvVar): ProviderEnvVarInput => (secret ? { name, secret } : { name, secret, value: value ?? "" });

const byApiKey = (provider: Provider, wanted: boolean) => provider.env.filter(({ name }) => (name === apiKeyVariable(provider)) === wanted);

export function hasApiKey(provider: Provider): boolean {
  return byApiKey(provider, true).length > 0;
}

/** The saved variables with the API key replaced, or removed for null. */
export function withApiKey(provider: Provider, key: string | null): ProviderEnvVarInput[] {
  const others = byApiKey(provider, false).map(savedInput);
  const name = apiKeyVariable(provider);
  return key && name ? [...others, { name, secret: true, value: key }] : others;
}

/** The API key has its own field, so it is not in this list. */
export function envRows(provider: Provider): EnvRow[] {
  return byApiKey(provider, false).map(({ name, secret, value }) => ({ key: `saved:${name}`, name, value: value ?? "", secret, savedAs: secret ? name : null }));
}

export function newEnvRow(rows: readonly EnvRow[]): EnvRow {
  let index = rows.length;
  while (rows.some((row) => row.key === `new:${index}`)) index += 1;
  return { key: `new:${index}`, name: "", value: "", secret: false, savedAs: null };
}

export const keepsSecret = (row: EnvRow): boolean => row.secret && row.value === "" && row.savedAs !== null && row.savedAs === row.name.trim();

export function envInput(provider: Provider, rows: readonly EnvRow[]): ProviderEnvVarInput[] {
  const variables = rows.map((row) => {
    const name = row.name.trim();
    return keepsSecret(row) ? { name, secret: true } : { name, secret: row.secret, value: row.value };
  });
  return [...variables, ...byApiKey(provider, true).map(savedInput)];
}

export function envChanged(provider: Provider, rows: readonly EnvRow[] | undefined): boolean {
  return rows !== undefined && JSON.stringify(envInput(provider, rows)) !== JSON.stringify(envInput(provider, envRows(provider)));
}

export function envErrors(provider: Provider, rows: readonly EnvRow[]): Record<string, string> {
  const { errors } = ENV_LABELS;
  const errorOf = (row: EnvRow, index: number): string | null => {
    const name = row.name.trim();
    if (!ENV_NAME_PATTERN.test(name)) return errors.name;
    if (name === apiKeyVariable(provider)) return errors.apiKey;
    if (rows.some((other, at) => at < index && other.name.trim() === name)) return errors.duplicate;
    if (row.value !== "" || keepsSecret(row)) return null;
    if (row.savedAs !== null) return errors.savedValue;
    return row.secret ? errors.value : null;
  };
  return Object.fromEntries(rows.flatMap((row, index) => {
    const error = errorOf(row, index);
    return error ? [[row.key, error]] : [];
  }));
}
