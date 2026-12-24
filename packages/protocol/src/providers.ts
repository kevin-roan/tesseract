import type { AgentKind } from "./schemas/agent";
import type { Provider, ProviderConfig, ProviderModel, ProviderSelection, ProviderSettings } from "./schemas/providers";

/** What the apps need to know about an agent to offer and explain it. */
export type ProviderDriver = {
  label: string;
  /** The CLI's usual command. */
  command: string;
  /** Shell commands to show for a CLI that is missing or signed out. */
  installCommand: string;
  loginCommand: string;
  docsUrl: string;
  /** Whether the built-in provider starts out turned on. */
  enabledByDefault: boolean;
  /** More providers of this agent can be added. Claude's accounts have their own settings. */
  multiple: boolean;
  /** `ProviderConfig` fields it takes. */
  configFields: readonly (keyof ProviderConfig)[];
  /** Variable `homePath` is passed in; null when it takes none. */
  homeEnv: string | null;
  /** The variable that signs it in with an API key; null when there is none. */
  apiKeyEnv: string | null;
};

export const PROVIDER_DRIVERS: Record<AgentKind, ProviderDriver> = {
  claude: {
    label: "Claude",
    command: "claude",
    installCommand: "npm install -g @anthropic-ai/claude-code",
    loginCommand: "claude auth login",
    docsUrl: "https://code.claude.com/docs",
    enabledByDefault: true,
    multiple: false,
    configFields: ["binaryPath", "launchArgs"],
    homeEnv: null,
    apiKeyEnv: null,
  },
  codex: {
    label: "Codex",
    command: "codex",
    installCommand: "npm install -g @openai/codex",
    loginCommand: "codex login",
    docsUrl: "https://developers.openai.com/codex",
    enabledByDefault: false,
    multiple: true,
    configFields: ["binaryPath", "homePath", "launchArgs"],
    homeEnv: "CODEX_HOME",
    apiKeyEnv: "CODEX_API_KEY",
  },
  opencode: {
    label: "OpenCode",
    command: "opencode",
    installCommand: "curl -fsSL https://opencode.ai/install | bash",
    loginCommand: "opencode auth login",
    docsUrl: "https://opencode.ai/docs",
    enabledByDefault: true,
    multiple: true,
    configFields: ["binaryPath", "launchArgs"],
    homeEnv: null,
    apiKeyEnv: null,
  },
  antigravity: {
    label: "Antigravity",
    command: "agy",
    installCommand: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
    loginCommand: "agy login",
    docsUrl: "https://antigravity.google/docs",
    enabledByDefault: false,
    multiple: true,
    configFields: ["binaryPath", "launchArgs"],
    homeEnv: null,
    apiKeyEnv: null,
  },
  cursor: {
    label: "Cursor",
    command: "cursor-agent",
    installCommand: "curl https://cursor.com/install -fsS | bash",
    loginCommand: "cursor-agent login",
    docsUrl: "https://cursor.com/docs/cli",
    enabledByDefault: false,
    multiple: true,
    configFields: ["binaryPath", "launchArgs"],
    homeEnv: null,
    apiKeyEnv: "CURSOR_API_KEY",
  },
};

export function findProvider(settings: ProviderSettings | undefined, id: string | null | undefined): Provider | undefined {
  return settings?.providers.find((provider) => provider.id === id);
}

/** Providers a new chat can pick. One that needs attention stays, so its problem can be shown. */
export function enabledProviders(settings: ProviderSettings | undefined): Provider[] {
  return settings?.providers.filter((provider) => provider.enabled) ?? [];
}

/** Models a picker lists: favorites first, hidden ones left out unless `current`, which is listed even when unknown. */
export function pickableModels(provider: Provider, current?: string | null): ProviderModel[] {
  const shown = provider.models.filter((model) => !model.hidden || model.id === current);
  const listed = [...shown.filter((model) => model.favorite), ...shown.filter((model) => !model.favorite)];
  if (!current || listed.some((model) => model.id === current)) return listed;
  return [{ id: current, label: current, efforts: [], custom: false, hidden: false, favorite: false }, ...listed];
}

export function providerEfforts(provider: Provider | undefined, model: string | null | undefined): readonly string[] {
  if (!provider) return [];
  if (!model) return provider.defaultEfforts;
  return provider.models.find((entry) => entry.id === model)?.efforts ?? [];
}

/** The saved default while its provider is on; otherwise the first ready provider, or the first one that is on. */
export function effectiveSelection(settings: ProviderSettings): ProviderSelection | null {
  const { defaultSelection } = settings;
  const enabled = enabledProviders(settings);
  if (enabled.some((provider) => provider.id === defaultSelection.providerId)) return defaultSelection;
  const fallback = enabled.find((provider) => provider.state === "ready") ?? enabled[0];
  return fallback ? { providerId: fallback.id, model: null, effort: null } : null;
}

/** A provider id from its name that is not in `taken`: "Codex Work" is `codex-work`, then `codex-work-2`. */
export function providerIdFromName(name: string, agent: AgentKind, taken: readonly string[]): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^[^a-z]+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || agent;
  if (!taken.includes(slug)) return slug;
  let count = 2;
  while (taken.includes(`${slug}-${count}`)) count += 1;
  return `${slug}-${count}`;
}
