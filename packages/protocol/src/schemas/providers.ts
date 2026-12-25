import { z } from "zod";
import { LIMITS, ENV_NAME_PATTERN, PROVIDER_AUTH_STATES, PROVIDER_STATES } from "../constants";
import { AgentEffortSchema, AgentKindSchema, AgentModelSchema } from "./agent";
import { AccentColorSchema, NameSchema, ProviderIdSchema, TimestampSchema } from "./primitives";

export { AccentColorSchema };

export const ProviderStateSchema = z.enum(PROVIDER_STATES);
export type ProviderState = z.infer<typeof ProviderStateSchema>;

export const ProviderAuthSchema = z.object({
  state: z.enum(PROVIDER_AUTH_STATES),
  /** How it is signed in, e.g. "ChatGPT" or "API key". Never an email address or a key. */
  label: z.string().nullable(),
});
export type ProviderAuth = z.infer<typeof ProviderAuthSchema>;

const PathSettingSchema = z.string().trim().min(1).max(LIMITS.maxProviderPathLength);
const LaunchArgsSchema = z.array(z.string().min(1).max(LIMITS.maxProviderArgLength)).max(LIMITS.maxProviderArgs);

export const ProviderConfigSchema = z.object({
  /** Path or name of the CLI; null looks it up. */
  binaryPath: PathSettingSchema.nullable(),
  /** The CLI's own config directory (e.g. `CODEX_HOME`), for a second account; null is the CLI's default. */
  homePath: PathSettingSchema.nullable(),
  /** Extra arguments for every run. */
  launchArgs: LaunchArgsSchema,
});
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

const EnvNameSchema = z.string().trim().max(LIMITS.maxNameLength).regex(ENV_NAME_PATTERN, "Invalid environment variable name");

/** `value` is null for a secret: it is saved, but never returned. */
export const ProviderEnvVarSchema = z.object({ name: EnvNameSchema, secret: z.boolean(), value: z.string().nullable() });
export type ProviderEnvVar = z.infer<typeof ProviderEnvVarSchema>;

export const ProviderModelSchema = z.object({
  id: AgentModelSchema,
  label: z.string().min(1),
  /** Effort levels it takes, lowest first; empty when it has none. */
  efforts: z.array(AgentEffortSchema),
  /** Added by the user; the CLI did not report it. */
  custom: z.boolean(),
  hidden: z.boolean(),
  favorite: z.boolean(),
});
export type ProviderModel = z.infer<typeof ProviderModelSchema>;

export const ProviderSchema = z.object({
  id: ProviderIdSchema,
  agent: AgentKindSchema,
  /** Every agent has one built-in provider: it can be turned off and reset, not deleted. */
  builtIn: z.boolean(),
  name: z.string().min(1),
  accentColor: AccentColorSchema.nullable(),
  enabled: z.boolean(),
  state: ProviderStateSchema,
  /** What is wrong, or what to do about it; null when there is nothing to say. */
  message: z.string().nullable(),
  version: z.string().nullable(),
  /** The CLI in use; null when it was not found. */
  resolvedPath: z.string().nullable(),
  auth: ProviderAuthSchema,
  config: ProviderConfigSchema,
  env: z.array(ProviderEnvVarSchema),
  /** All its models in the user's order, hidden ones included. */
  models: z.array(ProviderModelSchema),
  /** Effort levels to offer while no model is chosen. */
  defaultEfforts: z.array(AgentEffortSchema),
  checkedAt: TimestampSchema.nullable(),
});
export type Provider = z.infer<typeof ProviderSchema>;

/** What a new chat uses when it names no provider; a null model or effort is the CLI's own default. */
export const ProviderSelectionSchema = z.object({
  providerId: ProviderIdSchema,
  model: AgentModelSchema.nullable(),
  effort: AgentEffortSchema.nullable(),
});
export type ProviderSelection = z.infer<typeof ProviderSelectionSchema>;

/** `providers` lists the built-in ones first, in `AGENT_KINDS` order. */
export const ProviderSettingsSchema = z.object({
  providers: z.array(ProviderSchema),
  defaultSelection: ProviderSelectionSchema,
  /** The controller can copy a chat to another provider (`StartAgentRun.handoff`). Older ones leave the field out and would ignore the request's. */
  handoff: z.boolean().optional(),
});
export type ProviderSettings = z.infer<typeof ProviderSettingsSchema>;

/** A secret without a `value` keeps its saved one. */
export const ProviderEnvVarInputSchema = z
  .object({ name: EnvNameSchema, secret: z.boolean(), value: z.string().max(LIMITS.maxProviderEnvValueLength).refine((value) => !value.includes("\0"), "Must not contain NUL").optional() })
  .refine((entry) => entry.secret || entry.value !== undefined, { message: "A variable needs a value", path: ["value"] });
export type ProviderEnvVarInput = z.infer<typeof ProviderEnvVarInputSchema>;

const ProviderEnvInputSchema = z
  .array(ProviderEnvVarInputSchema)
  .max(LIMITS.maxProviderEnvVars)
  .refine((env) => new Set(env.map(({ name }) => name)).size === env.length, "Each variable can be set once");

export const CustomModelSchema = z.object({ id: AgentModelSchema, label: NameSchema.optional() });
export type CustomModel = z.infer<typeof CustomModelSchema>;

const ModelIdsSchema = z.array(AgentModelSchema).max(LIMITS.maxProviderModels);

const providerFields = {
  enabled: z.boolean().optional(),
  accentColor: AccentColorSchema.nullable().optional(),
  /** Only the named fields change. */
  config: ProviderConfigSchema.partial().optional(),
  /** Replaces the whole list. */
  env: ProviderEnvInputSchema.optional(),
};

/** `POST /v1/providers`: another provider for an agent, e.g. a second Codex account. */
export const CreateProviderSchema = z.object({
  agent: AgentKindSchema,
  name: NameSchema,
  /** Made from the name when left out. */
  id: ProviderIdSchema.optional(),
  ...providerFields,
});
export type CreateProvider = z.infer<typeof CreateProviderSchema>;

/** `PATCH /v1/providers/:id`: omitted fields stay, `null` goes back to the default; each list replaces the saved one. */
export const UpdateProviderSchema = z
  .object({
    name: NameSchema.nullable().optional(),
    ...providerFields,
    customModels: z.array(CustomModelSchema).max(LIMITS.maxProviderModels).optional(),
    hiddenModels: ModelIdsSchema.optional(),
    favoriteModels: ModelIdsSchema.optional(),
    /** Models not named follow in the CLI's order. */
    modelOrder: ModelIdsSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), "Nothing to update");
export type UpdateProvider = z.infer<typeof UpdateProviderSchema>;

/** `POST /v1/providers/refresh`: check one provider's CLI again, or all of them. */
export const RefreshProvidersSchema = z.object({ id: ProviderIdSchema.optional() });
export type RefreshProviders = z.infer<typeof RefreshProvidersSchema>;
