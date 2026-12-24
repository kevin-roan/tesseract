import { PROVIDER_DRIVERS, type Provider } from "@tesseract/protocol";

import { formatRelativeTime } from "@/features/sandbox/utils/format";
import type { DetailItem } from "@/features/settings/types";
import type { Tone } from "@/lib/tone";

import { PROVIDER_COPY, PROVIDER_STATUS_COPY } from "./content";

type StatusSource = Pick<Provider, "enabled" | "state" | "auth">;

export type SetupCommand = { id: "install" | "login"; label: string; command: string };

export function providerHeadline({ enabled, state, auth }: StatusSource): string {
  if (!enabled || state === "disabled") return PROVIDER_STATUS_COPY.disabled;
  if (state !== "ready") return PROVIDER_STATUS_COPY[state];
  if (auth.label) return PROVIDER_STATUS_COPY.signedInWith(auth.label);
  return auth.state === "signed_in" ? PROVIDER_STATUS_COPY.signedIn : PROVIDER_STATUS_COPY.ready;
}

/** On, checked, and not usable as it is. */
export const needsAttention = ({ enabled, state }: Pick<Provider, "enabled" | "state">): boolean =>
  enabled && (state === "not_installed" || state === "signed_out" || state === "error");

export function providerTone(provider: StatusSource): Tone {
  if (!provider.enabled || provider.state === "disabled") return "neutral";
  if (provider.state === "ready") return "success";
  if (provider.state === "checking") return "info";
  return provider.state === "error" ? "danger" : "warning";
}

/** What the last check found. */
export function providerDetails(provider: Provider): DetailItem[] {
  const { version, resolvedPath, checkedAt } = provider;
  return [
    { id: "status", label: PROVIDER_COPY.status, value: providerHeadline(provider), tone: providerTone(provider) },
    ...(version ? [{ id: "version", label: PROVIDER_COPY.version, value: version }] : []),
    ...(resolvedPath ? [{ id: "path", label: PROVIDER_COPY.path, value: resolvedPath, monospace: true }] : []),
    ...(checkedAt ? [{ id: "checked", label: PROVIDER_COPY.checked, value: formatRelativeTime(checkedAt) }] : []),
  ];
}

const shellQuote = (value: string): string => (/^[\w@%+=:,./~-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`);

/** Signs in this provider rather than the agent's default account: with its own CLI and config directory. */
export function loginCommand({ agent, config }: Pick<Provider, "agent" | "config">): string {
  const { command, homeEnv, loginCommand: login } = PROVIDER_DRIVERS[agent];
  const run = config.binaryPath && login.startsWith(command) ? `${shellQuote(config.binaryPath)}${login.slice(command.length)}` : login;
  return homeEnv && config.homePath ? `${homeEnv}=${shellQuote(config.homePath)} ${run}` : run;
}

/** What to run on the computer to get a provider going; empty when it is fine. */
export function setupCommands(provider: Pick<Provider, "agent" | "config" | "enabled" | "state">): SetupCommand[] {
  if (!provider.enabled) return [];
  const login: SetupCommand = { id: "login", label: PROVIDER_STATUS_COPY.loginCommand, command: loginCommand(provider) };
  if (provider.state === "signed_out") return [login];
  if (provider.state !== "not_installed") return [];
  return [{ id: "install", label: PROVIDER_STATUS_COPY.installCommand, command: PROVIDER_DRIVERS[provider.agent].installCommand }, login];
}
