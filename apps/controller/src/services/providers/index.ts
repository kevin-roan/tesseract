import { join } from "node:path";
import {
  AGENT_KINDS,
  effectiveSelection,
  EFFORT_ISSUE,
  effortFitsAgent,
  MODEL_ISSUE,
  modelFitsAgent,
  PROVIDER_DRIVERS,
  providerIdFromName,
  type AgentKind,
  type CreateProvider,
  type Provider,
  type ProviderEnvVar,
  type ProviderEnvVarInput,
  type ProviderModel,
  type ProviderSelection,
  type ProviderSettings,
  type StartAgentRun,
  type UpdateProvider,
} from "@tesseract/protocol";
import type { Config } from "../../config";
import { badRequest, conflict, notFound } from "../../core/errors";
import type { EventHub } from "../../core/events";
import { childEnv, run, type Env } from "../../core/exec";
import type { Logger } from "../../core/logger";
import type { Repositories } from "../../db/repositories";
import { claudeAccountEnv, type ClaudeAccountResolver } from "../claude-accounts";
import type { OpencodeExec } from "../opencode";
import { defaultBinary, expandHome, pathWith, resolveBinary } from "./binary";
import { AGENT_DRIVERS } from "./drivers";
import { probeProvider } from "./probe";
import { pickSmallModel, type SmallModel } from "./small-model";
import { ProviderSecrets, type SecretValues } from "./secrets";
import { blankProvider, DEFAULT_SELECTION, isBuiltIn, ProviderStore, type ProviderCheck, type SavedProvider, type SavedProviders } from "./store";
import type { AgentDriver } from "./types";

const CHECK_TTL_MS = 5 * 60 * 1000;
const OPENCODE_TIMEOUT_MS = 15_000;
const SECRETS_FILE = "provider-secrets.json";
/** Path segments of `/v1/providers/…`. */
const RESERVED_IDS = ["refresh", "default"];
/** Chats are found by their account's folder, which the Claude accounts setting picks. */
const CLAUDE_CONFIG_ENV = "CLAUDE_CONFIG_DIR";

/** What a run needs from its provider. */
export type ProviderRuntime = {
  id: string;
  name: string;
  driver: AgentDriver;
  /** The CLI's name or path as configured. */
  command: string;
  binary: string | null;
  launchArgs: readonly string[];
  /** Whether the provider sets variables of its own. */
  ownEnv: boolean;
  /** `base` with the provider's variables over it, and the CLI's folder on PATH. */
  env(base: Env): Env;
  redact(text: string): string;
};

export type RunChoice = { runtime: ProviderRuntime; model?: string; effort?: string };

type RunRequest = Pick<StartAgentRun, "agent" | "providerId" | "model" | "effort" | "resumeSessionId">;

const agentBaseEnv = (): Env => {
  const { CLAUDECODE: _nested, ...env } = childEnv();
  return env;
};

function requireFits(agent: AgentKind, name: string, model: string | undefined, effort: string | undefined): void {
  if (!modelFitsAgent({ agent, model })) throw badRequest(MODEL_ISSUE.message);
  if (!effortFitsAgent({ agent, model, effort })) throw badRequest(EFFORT_ISSUE.message);
  if (effort !== undefined && !AGENT_DRIVERS[agent].takesEffort) throw badRequest(`${name} has no separate effort levels`);
}

/** The agent providers: their settings, what their CLIs report, and which one a run uses. */
export class ProviderService {
  private readonly store: ProviderStore;
  private readonly secrets: ProviderSecrets;
  private readonly checks: Map<string, ProviderCheck>;
  private readonly checkedAt = new Map<string, number>();
  private readonly checking = new Map<string, { done: Promise<void> }>();
  private saved: SavedProviders;
  private published: string;
  private closed = false;

  constructor(
    private readonly config: Config,
    private readonly repos: Repositories,
    private readonly hub: EventHub,
    private readonly accounts: ClaudeAccountResolver,
    private readonly logger: Logger,
  ) {
    this.store = new ProviderStore(repos);
    this.secrets = new ProviderSecrets(join(config.dataDir, SECRETS_FILE));
    this.saved = this.store.load();
    this.checks = this.store.loadChecks();
    this.published = this.comparable();
  }

  /** As last checked; stale checks are renewed in the background. */
  list(): ProviderSettings {
    for (const { id, enabled } of this.saved.providers) if (enabled && this.isStale(id)) void this.check(id);
    return this.settings();
  }

  async refresh(id?: string): Promise<ProviderSettings> {
    const targets = id === undefined ? this.saved.providers : [this.require(id)];
    await Promise.all(targets.filter(({ enabled }) => enabled).map((provider) => this.check(provider.id)));
    return this.settings();
  }

  create({ agent, name, id: wanted, ...fields }: CreateProvider): ProviderSettings {
    const driver = PROVIDER_DRIVERS[agent];
    if (!driver.multiple) throw badRequest(`${driver.label} has one provider; add its accounts instead`);
    const taken = [...RESERVED_IDS, ...AGENT_KINDS, ...this.saved.providers.map(({ id }) => id)];
    if (wanted !== undefined && taken.includes(wanted)) throw conflict(`The provider id ${wanted} is taken`);
    const id = wanted ?? providerIdFromName(name, agent, taken);
    const created = this.apply(blankProvider(id, agent, name), fields);
    this.checks.delete(id);
    this.saveProviders([...this.saved.providers, created]);
    return this.changed(id);
  }

  update(id: string, body: UpdateProvider): ProviderSettings {
    const before = this.require(id);
    const secretsBefore = JSON.stringify(this.secrets.get(id));
    const next = this.apply(before, body);
    this.saveProviders(this.saved.providers.map((provider) => (provider.id === id ? next : provider)));
    const cliChanged =
      next.enabled !== before.enabled ||
      JSON.stringify([next.config, next.env]) !== JSON.stringify([before.config, before.env]) ||
      JSON.stringify(this.secrets.get(id)) !== secretsBefore;
    if (cliChanged) return this.changed(id);
    this.publish();
    return this.settings();
  }

  /** Deletes an added provider; a built-in one goes back to its defaults. */
  remove(id: string): ProviderSettings {
    const { agent } = this.require(id);
    this.secrets.set(id, {});
    this.checks.delete(id);
    if (isBuiltIn(id)) {
      this.saveProviders(this.saved.providers.map((provider) => (provider.id === id ? blankProvider(id, agent) : provider)));
      return this.changed(id);
    }
    if (this.saved.defaultSelection.providerId === id) this.saved = { ...this.saved, defaultSelection: DEFAULT_SELECTION };
    this.checking.delete(id);
    this.checkedAt.delete(id);
    this.saveProviders(this.saved.providers.filter((provider) => provider.id !== id));
    this.store.saveChecks(this.checks);
    this.publish();
    return this.settings();
  }

  setDefault(selection: ProviderSelection): ProviderSettings {
    const provider = this.require(selection.providerId);
    requireFits(provider.agent, this.nameOf(provider), selection.model ?? undefined, selection.effort ?? undefined);
    this.saved = { ...this.saved, defaultSelection: selection };
    this.store.save(this.saved);
    this.publish();
    return this.settings();
  }

  /**
   * The provider a run uses. A follow-up stays with its chat's provider. Without an agent, provider or model it is
   * the default selection; a model alone means Claude, as it did before there were providers.
   */
  choose({ agent, providerId, model, effort, resumeSessionId }: RunRequest): RunChoice {
    const chat = resumeSessionId === undefined ? null : this.repos.chatRun(resumeSessionId);
    const chatProviderId = chat ? (chat.providerId ?? chat.agent) : null;
    const named = providerId ?? (agent !== undefined && agent !== chat?.agent ? agent : null);
    if (chatProviderId !== null && named !== null && named !== chatProviderId) throw badRequest(`This chat belongs to ${this.labelOf(chatProviderId)}; start a new chat to use another provider`);

    const pick = named ?? chatProviderId ?? (resumeSessionId !== undefined || model !== undefined || effort !== undefined ? "claude" : null);
    const selection = pick === null ? effectiveSelection(this.settings()) : { providerId: pick, model: model ?? null, effort: effort ?? null };
    if (!selection) throw conflict("Every agent provider is turned off. Turn one on in Settings → Providers.");

    const provider = this.saved.providers.find(({ id }) => id === selection.providerId);
    if (!provider) throw chatProviderId === selection.providerId ? conflict(`This chat's provider (${selection.providerId}) was deleted; start a new chat`) : notFound(`Provider ${selection.providerId} not found`);
    if (agent !== undefined && agent !== provider.agent) throw badRequest(`Provider ${provider.id} runs ${PROVIDER_DRIVERS[provider.agent].label}, not ${PROVIDER_DRIVERS[agent].label}`);
    const name = this.nameOf(provider);
    if (!provider.enabled) throw conflict(`${name} is turned off. Turn it on in Settings → Providers.`);
    requireFits(provider.agent, name, selection.model ?? undefined, selection.effort ?? undefined);
    return { runtime: this.runtime(provider), model: selection.model ?? undefined, effort: selection.effort ?? undefined };
  }

  /** What a small side job of a chat runs with, such as putting a reply into spoken words. */
  smallModel(id: string, chatModel?: string): SmallModel {
    return pickSmallModel(this.models(this.require(id), this.checks.get(id)), chatModel);
  }

  /** Runs the built-in OpenCode provider's CLI; null while it is missing or turned off. */
  opencodeExec(): OpencodeExec | null {
    const provider = this.require("opencode");
    const { binary, env } = this.runtime(provider);
    if (!provider.enabled || !binary) return null;
    return (args) => run([binary, ...args], { env: env(agentBaseEnv()), timeoutMs: OPENCODE_TIMEOUT_MS });
  }

  close(): void {
    this.closed = true;
  }

  private require(id: string): SavedProvider {
    const provider = this.saved.providers.find((candidate) => candidate.id === id);
    if (!provider) throw notFound(`Provider ${id} not found`);
    return provider;
  }

  private nameOf({ name, agent }: SavedProvider): string {
    return name ?? PROVIDER_DRIVERS[agent].label;
  }

  private labelOf(id: string): string {
    const provider = this.saved.providers.find((candidate) => candidate.id === id);
    return provider ? this.nameOf(provider) : id;
  }

  private runtime(provider: SavedProvider): ProviderRuntime {
    const { id, agent, config } = provider;
    const { homeEnv } = PROVIDER_DRIVERS[agent];
    const secrets = this.secrets.get(id);
    const own: Record<string, string> = {};
    for (const { name, secret, value } of provider.env) {
      const set = secret ? secrets[name] : value;
      if (set !== undefined && set !== null) own[name] = set;
    }
    if (homeEnv && config.homePath) own[homeEnv] = expandHome(config.homePath, this.config.home);
    const command = config.binaryPath ?? defaultBinary(this.config, agent);
    const binary = resolveBinary(command, this.config.home, { ...process.env, ...own });
    return {
      id,
      name: this.nameOf(provider),
      driver: AGENT_DRIVERS[agent],
      command,
      binary,
      launchArgs: config.launchArgs,
      ownEnv: Object.keys(own).length > 0,
      env: (base) => {
        const env = { ...base, ...own };
        return binary ? { ...env, PATH: pathWith(binary, env.PATH) } : env;
      },
      redact: (text) => this.secrets.redact(id, text),
    };
  }

  private apply(provider: SavedProvider, body: Omit<UpdateProvider, "name"> & { name?: string | null }): SavedProvider {
    const { env, config, ...fields } = body;
    if (body.name === null && !isBuiltIn(provider.id)) throw badRequest("An added provider needs a name");
    const next: SavedProvider = { ...provider, ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) };
    if (config) next.config = this.applyConfig(provider, config);
    if (env) next.env = this.applyEnv(provider, env);
    return next;
  }

  private applyConfig({ agent, config }: SavedProvider, change: NonNullable<UpdateProvider["config"]>): SavedProvider["config"] {
    const { configFields, label } = PROVIDER_DRIVERS[agent];
    const next = { ...config, ...Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined)) };
    if (next.homePath !== null && !configFields.includes("homePath")) throw badRequest(`${label} takes no home path`);
    if (next.homePath !== null && !/^(\/|~(\/|$))/.test(next.homePath)) throw badRequest("The home path must be absolute, or start with ~/");
    if (next.binaryPath?.includes("/") && !/^(\/|~\/)/.test(next.binaryPath)) throw badRequest("The binary path must be a command name or an absolute path");
    return next;
  }

  private applyEnv({ id, agent, env: before }: SavedProvider, input: readonly ProviderEnvVarInput[]): ProviderEnvVar[] {
    const saved = this.secrets.get(id);
    const secrets: SecretValues = {};
    const env = input.map(({ name, secret, value }): ProviderEnvVar => {
      if (agent === "claude" && name === CLAUDE_CONFIG_ENV) throw badRequest(`${CLAUDE_CONFIG_ENV} is set by the Claude account; add an account instead`);
      if (!secret) return { name, secret, value: value ?? "" };
      const kept = value ?? saved[name] ?? before.find((entry) => entry.name === name)?.value;
      if (kept === undefined || kept === null) throw badRequest(`${name} needs a value`);
      secrets[name] = kept;
      return { name, secret, value: null };
    });
    this.secrets.set(id, secrets);
    return env;
  }

  private models(provider: SavedProvider, check: ProviderCheck | undefined): ProviderModel[] {
    const { knownModels, knownEfforts } = AGENT_DRIVERS[provider.agent];
    const reported = check && check.models.length > 0 ? check.models : knownModels;
    const custom = provider.customModels.filter(({ id }) => !reported.some((model) => model.id === id));
    const all = [
      ...reported.map((model) => ({ ...model, custom: false })),
      ...custom.map(({ id, label }) => ({ id, label: label ?? id, efforts: [...knownEfforts], custom: true })),
    ];
    const position = new Map(provider.modelOrder.map((id, index) => [id, index]));
    const place = (id: string) => position.get(id) ?? provider.modelOrder.length;
    return all
      .sort((a, b) => place(a.id) - place(b.id))
      .map((model) => ({ ...model, efforts: [...model.efforts], hidden: provider.hiddenModels.includes(model.id), favorite: provider.favoriteModels.includes(model.id) }));
  }

  private describe(provider: SavedProvider): Provider {
    const check = this.checks.get(provider.id);
    return {
      id: provider.id,
      agent: provider.agent,
      builtIn: isBuiltIn(provider.id),
      name: this.nameOf(provider),
      accentColor: provider.accentColor,
      enabled: provider.enabled,
      state: provider.enabled ? (check?.state ?? "checking") : "disabled",
      message: provider.enabled ? (check?.message ?? null) : null,
      version: check?.version ?? null,
      resolvedPath: check?.resolvedPath ?? null,
      auth: check?.auth ?? { state: "unknown", label: null },
      config: provider.config,
      env: provider.env,
      models: this.models(provider, check),
      defaultEfforts: [...(check && check.models.length > 0 ? check.defaultEfforts : AGENT_DRIVERS[provider.agent].knownEfforts)],
      checkedAt: check?.checkedAt ?? null,
    };
  }

  private settings(): ProviderSettings {
    return { providers: this.saved.providers.map((provider) => this.describe(provider)), defaultSelection: this.saved.defaultSelection, handoff: true };
  }

  private saveProviders(providers: SavedProvider[]): void {
    this.saved = { ...this.saved, providers };
    this.store.save(this.saved);
  }

  /** After a change to how the CLI runs: the last check says nothing about it anymore, only its models are kept. */
  private changed(id: string): ProviderSettings {
    const before = this.checks.get(id);
    if (before) this.checks.set(id, { ...before, state: "checking", message: null });
    this.checking.delete(id);
    this.checkedAt.delete(id);
    if (this.require(id).enabled) void this.check(id);
    this.publish();
    return this.settings();
  }

  private isStale(id: string): boolean {
    const at = this.checkedAt.get(id);
    return at === undefined || Date.now() - at > CHECK_TTL_MS;
  }

  /** One check at a time per provider; `changed` forgets a running one, whose answer is then dropped. */
  private check(id: string): Promise<void> {
    const running = this.checking.get(id);
    if (running) return running.done;
    const provider = this.require(id);
    const entry = { done: Promise.resolve() };
    this.checking.set(id, entry);
    const { driver, command, binary, env, redact } = this.runtime(provider);
    const probeEnv = () => {
      const base = agentBaseEnv();
      return env(provider.agent === "claude" ? claudeAccountEnv(this.accounts.resolve(null), base) : base);
    };
    entry.done = probeProvider({ driver, command, binary, env: probeEnv, redact }, this.checks.get(id)).then((check) => {
      if (this.checking.get(id) !== entry || this.closed) return;
      this.checking.delete(id);
      this.checkedAt.set(id, Date.now());
      this.checks.set(id, check);
      this.store.saveChecks(this.checks);
      this.logger.debug("provider checked", { id, state: check.state });
      this.publish();
    });
    return entry.done;
  }

  private comparable(): string {
    const { providers, defaultSelection } = this.settings();
    return JSON.stringify({ defaultSelection, providers: providers.map((provider) => ({ ...provider, checkedAt: null })) });
  }

  private publish(): void {
    const current = this.comparable();
    if (current === this.published) return;
    this.published = current;
    this.hub.publish({ type: "providers.updated", settings: this.settings() });
  }
}
