import { LIMITS, PROVIDER_DRIVERS, type AgentKind, type ProviderConfig } from "@tesseract/protocol";

import { PROVIDER_COPY } from "./content";

export type RuntimeField = keyof ProviderConfig;

/** Edited fields as typed; the others show what is saved. */
export type RuntimeDraft = Partial<Record<RuntimeField, string>>;

export type RuntimeFieldView = { id: RuntimeField; label: string; hint: string; placeholder?: string; multiline: boolean };

export function runtimeFields(agent: AgentKind): RuntimeFieldView[] {
  const { command, homeEnv, configFields } = PROVIDER_DRIVERS[agent];
  const views: Record<RuntimeField, RuntimeFieldView> = {
    binaryPath: { id: "binaryPath", label: PROVIDER_COPY.binaryPath, hint: PROVIDER_COPY.binaryPathHint(command), placeholder: command, multiline: false },
    homePath: { id: "homePath", label: PROVIDER_COPY.homePath, hint: homeEnv ? PROVIDER_COPY.homePathHint(homeEnv) : "", multiline: false },
    launchArgs: { id: "launchArgs", label: PROVIDER_COPY.launchArgs, hint: PROVIDER_COPY.launchArgsHint, multiline: true },
  };
  return configFields.map((field) => views[field]);
}

export function runtimeText(config: ProviderConfig, field: RuntimeField): string {
  return field === "launchArgs" ? config.launchArgs.join("\n") : (config[field] ?? "");
}

const parseArgs = (text: string): string[] => text.split(/\r?\n/).filter((line) => line.trim() !== "");

/** Only what differs from the saved config; null when nothing does. */
export function runtimePatch(config: ProviderConfig, draft: RuntimeDraft): Partial<ProviderConfig> | null {
  const patch: Partial<ProviderConfig> = {};
  for (const field of ["binaryPath", "homePath"] as const) {
    if (draft[field] === undefined) continue;
    const next = draft[field].trim() || null;
    if (next !== config[field]) patch[field] = next;
  }
  if (draft.launchArgs !== undefined) {
    const next = parseArgs(draft.launchArgs);
    if (next.join("\n") !== config.launchArgs.join("\n")) patch.launchArgs = next;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

export function runtimeError(field: RuntimeField, text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  if (field !== "launchArgs") return text.trim().length > LIMITS.maxProviderPathLength ? PROVIDER_COPY.runtimeTooLong : undefined;
  const args = parseArgs(text);
  if (args.length > LIMITS.maxProviderArgs) return PROVIDER_COPY.runtimeTooManyArgs(LIMITS.maxProviderArgs);
  return args.some((arg) => arg.length > LIMITS.maxProviderArgLength) ? PROVIDER_COPY.runtimeTooLong : undefined;
}
