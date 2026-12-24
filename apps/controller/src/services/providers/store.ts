import {
  AccentColorSchema,
  AGENT_KINDS,
  AgentEffortSchema,
  AgentKindSchema,
  AgentModelSchema,
  CustomModelSchema,
  DEFAULT_AGENT_KIND,
  PROVIDER_DRIVERS,
  ProviderAuthSchema,
  ProviderConfigSchema,
  ProviderEnvVarSchema,
  ProviderIdSchema,
  ProviderSelectionSchema,
  TimestampSchema,
  type AgentKind,
  type ProviderSelection,
} from "@tesseract/protocol";
import { z } from "zod";
import { nowIso } from "../../core/time";
import type { Repositories } from "../../db/repositories";
import { asList, asObject, parseJson } from "./json";

const CONFIG_SETTING = "providers";
const CHECKS_SETTING = "providers.checks";
const VERSION = 1;

const SavedProviderSchema = z.object({
  id: ProviderIdSchema,
  agent: AgentKindSchema,
  name: z.string().min(1).nullable().catch(null),
  accentColor: AccentColorSchema.nullable().catch(null),
  enabled: z.boolean(),
  config: ProviderConfigSchema,
  env: z.array(ProviderEnvVarSchema),
  customModels: z.array(CustomModelSchema).catch([]),
  hiddenModels: z.array(AgentModelSchema).catch([]),
  favoriteModels: z.array(AgentModelSchema).catch([]),
  modelOrder: z.array(AgentModelSchema).catch([]),
});
export type SavedProvider = z.infer<typeof SavedProviderSchema>;

const ProviderCheckSchema = z.object({
  state: z.enum(["checking", "ready", "not_installed", "signed_out", "error"]),
  message: z.string().nullable(),
  version: z.string().nullable(),
  resolvedPath: z.string().nullable(),
  auth: ProviderAuthSchema,
  models: z.array(z.object({ id: AgentModelSchema, label: z.string().min(1), efforts: z.array(AgentEffortSchema) })),
  defaultEfforts: z.array(AgentEffortSchema),
  checkedAt: TimestampSchema.nullable(),
});
export type ProviderCheck = z.infer<typeof ProviderCheckSchema>;

export const DEFAULT_SELECTION: ProviderSelection = { providerId: DEFAULT_AGENT_KIND, model: null, effort: null };

export const isBuiltIn = (id: string): boolean => (AGENT_KINDS as readonly string[]).includes(id);

export function blankProvider(id: string, agent: AgentKind, name: string | null = null): SavedProvider {
  return {
    id,
    agent,
    name,
    accentColor: null,
    enabled: name !== null || PROVIDER_DRIVERS[agent].enabledByDefault,
    config: { binaryPath: null, homePath: null, launchArgs: [] },
    env: [],
    customModels: [],
    hiddenModels: [],
    favoriteModels: [],
    modelOrder: [],
  };
}

export type SavedProviders = { providers: SavedProvider[]; defaultSelection: ProviderSelection };

/** Provider settings in the `settings` table. Each entry is read by itself, so a bad one does not lose the others. */
export class ProviderStore {
  constructor(private readonly repos: Repositories) {}

  load(): SavedProviders {
    const saved = asObject(parseJson(this.repos.setting(CONFIG_SETTING) ?? ""));
    const read = new Map<string, SavedProvider>();
    for (const entry of asList(saved.providers)) {
      const provider = SavedProviderSchema.safeParse(entry);
      if (provider.success && (!isBuiltIn(provider.data.id) || provider.data.id === provider.data.agent)) read.set(provider.data.id, provider.data);
    }
    const selection = ProviderSelectionSchema.safeParse(saved.defaultSelection);
    return {
      providers: [...AGENT_KINDS.map((agent) => read.get(agent) ?? blankProvider(agent, agent)), ...[...read.values()].filter(({ id }) => !isBuiltIn(id))],
      defaultSelection: selection.success ? selection.data : DEFAULT_SELECTION,
    };
  }

  save(settings: SavedProviders): void {
    this.repos.saveSetting(CONFIG_SETTING, JSON.stringify({ version: VERSION, ...settings }), nowIso());
  }

  loadChecks(): Map<string, ProviderCheck> {
    const checks = new Map<string, ProviderCheck>();
    for (const [id, entry] of Object.entries(asObject(parseJson(this.repos.setting(CHECKS_SETTING) ?? "")))) {
      const check = ProviderCheckSchema.safeParse(entry);
      if (check.success) checks.set(id, check.data);
    }
    return checks;
  }

  saveChecks(checks: ReadonlyMap<string, ProviderCheck>): void {
    this.repos.saveSetting(CHECKS_SETTING, JSON.stringify(Object.fromEntries(checks)), nowIso());
  }
}
