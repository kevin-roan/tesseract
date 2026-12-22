import { z } from "zod";
import { CLAUDE_ACCOUNT_ID_PATTERN, CLAUDE_ACCOUNT_KINDS, CLAUDE_AUTH_METHODS, CLAUDE_COMMAND_NAME_PATTERN, CLAUDE_OAUTH_TOKEN_PATTERN, LIMITS } from "../constants";

export const ClaudeAuthMethodSchema = z.enum(CLAUDE_AUTH_METHODS);
export type ClaudeAuthMethod = z.infer<typeof ClaudeAuthMethodSchema>;

export const ClaudeAccountSchema = z.object({
  email: z.string().nullable(),
  displayName: z.string().nullable(),
  organization: z.string().nullable(),
});
export type ClaudeAccount = z.infer<typeof ClaudeAccountSchema>;

/** `GET /v1/claude/auth`. Never contains a secret. */
export const ClaudeAuthStatusSchema = z.object({
  /** The `claude` executable was found. */
  available: z.boolean(),
  /** Credential the sandbox's Claude Code will use (first present of: oauth_token, credentials, api_key). */
  method: ClaudeAuthMethodSchema,
  loggedIn: z.boolean(),
  sources: z.object({
    /** `CLAUDE_CODE_OAUTH_TOKEN` is set in the controller's environment. */
    oauthToken: z.boolean(),
    /** `$CLAUDE_CONFIG_DIR/.credentials.json` holds a `claudeAiOauth` login. */
    credentials: z.boolean(),
    apiKey: z.boolean(),
  }),
  /** The oauth token came from the environment (always equals `sources.oauthToken`). */
  oauthTokenFromEnv: z.boolean(),
  account: ClaudeAccountSchema.nullable(),
  subscriptionType: z.string().nullable(),
  /** Access-token expiry of the credentials login (ISO); refreshed by Claude Code itself. */
  credentialsExpiresAt: z.string().nullable(),
  settingsPresent: z.boolean(),
  configDir: z.string(),
  /** Last `POST /v1/claude/import` (ISO) or null. */
  importedAt: z.string().nullable(),
});
export type ClaudeAuthStatus = z.infer<typeof ClaudeAuthStatusSchema>;

/** The `claudeAiOauth` object of `~/.claude/.credentials.json`, extra fields kept. */
export const ClaudeOauthCredentialsSchema = z
  .object({
    accessToken: z.string().min(1),
    refreshToken: z.string().min(1).optional(),
    expiresAt: z.number().optional(),
    scopes: z.array(z.string()).optional(),
    subscriptionType: z.string().nullable().optional(),
  })
  .loose();
export type ClaudeOauthCredentials = z.infer<typeof ClaudeOauthCredentialsSchema>;

/** A file relative to `$CLAUDE_CONFIG_DIR`; the controller only accepts `CLAUDE_IMPORT_PATHS`. */
export const ClaudeImportFileSchema = z.object({
  path: z.string().min(1).max(512),
  content: z.string().max(LIMITS.maxClaudeImportFileBytes),
});
export type ClaudeImportFile = z.infer<typeof ClaudeImportFileSchema>;

/**
 * `POST /v1/claude/import`: host → sandbox copy, sent by the desktop app. Every part is optional.
 * `account` is a subset of the host `~/.claude.json`; only `CLAUDE_IMPORT_ACCOUNT_KEYS` are merged.
 */
export const ClaudeImportSchema = z.object({
  credentials: ClaudeOauthCredentialsSchema.optional(),
  account: z.record(z.string(), z.unknown()).optional(),
  files: z.array(ClaudeImportFileSchema).max(LIMITS.maxClaudeImportFiles).optional(),
});
export type ClaudeImport = z.infer<typeof ClaudeImportSchema>;

export const ClaudeImportResultSchema = z.object({
  status: ClaudeAuthStatusSchema,
  written: z.array(z.string()),
  skipped: z.array(z.object({ path: z.string(), reason: z.string() })),
});
export type ClaudeImportResult = z.infer<typeof ClaudeImportResultSchema>;

export const ClaudeAccountIdSchema = z.string().regex(CLAUDE_ACCOUNT_ID_PATTERN, "Invalid Claude account id");
export type ClaudeAccountId = z.infer<typeof ClaudeAccountIdSchema>;

export const ClaudeAccountKindSchema = z.enum(CLAUDE_ACCOUNT_KINDS);
export type ClaudeAccountKind = z.infer<typeof ClaudeAccountKindSchema>;

/**
 * One Claude Code config dir linked from the host (`~/.claude` or `~/.claude-<name>`), or the long-lived token
 * account (`claude-token`, kind `token`, which uses the primary's dir). Never contains a secret.
 */
export const ClaudeAccountProfileSchema = z.object({
  /** `claude` for the host's `~/.claude`, `claude-<name>` for `~/.claude-<name>` (the host alias name), `claude-token` for the token. */
  id: ClaudeAccountIdSchema,
  /** Absent from controllers older than the token account. */
  kind: ClaudeAccountKindSchema.default("config_dir"),
  primary: z.boolean(),
  /** The config dir is mounted in the sandbox. */
  present: z.boolean(),
  loggedIn: z.boolean(),
  account: ClaudeAccountSchema.nullable(),
  subscriptionType: z.string().nullable(),
  credentialsExpiresAt: z.string().nullable(),
  settingsPresent: z.boolean(),
  configDir: z.string(),
});
export type ClaudeAccountProfile = z.infer<typeof ClaudeAccountProfileSchema>;

/** `GET /v1/claude/accounts`. */
export const ClaudeAccountListSchema = z.object({
  defaultAccountId: ClaudeAccountIdSchema,
  accounts: z.array(ClaudeAccountProfileSchema),
});
export type ClaudeAccountList = z.infer<typeof ClaudeAccountListSchema>;

/** `PUT /v1/claude/accounts/default`. */
export const SetDefaultClaudeAccountSchema = z.object({ accountId: ClaudeAccountIdSchema });
export type SetDefaultClaudeAccount = z.infer<typeof SetDefaultClaudeAccountSchema>;

/** `PUT /v1/claude/token`: the long-lived token (`claude setup-token`) the `claude-token` account signs in with. */
export const SetClaudeTokenSchema = z.object({
  token: z.string().trim().regex(CLAUDE_OAUTH_TOKEN_PATTERN, "The token must be printable ASCII without spaces (from `claude setup-token`)"),
});
export type SetClaudeToken = z.infer<typeof SetClaudeTokenSchema>;

/** `PUT /v1/projects/:id/claude-account`: null follows the default account. */
export const SetProjectClaudeAccountSchema = z.object({ accountId: ClaudeAccountIdSchema.nullable() });
export type SetProjectClaudeAccount = z.infer<typeof SetProjectClaudeAccountSchema>;

/** `POST /v1/sessions/:id/copy`: copy a chat's transcript into another account's config dir on this machine. */
export const CopyClaudeSessionSchema = z.object({ accountId: ClaudeAccountIdSchema });
export type CopyClaudeSession = z.infer<typeof CopyClaudeSessionSchema>;

/** `copied: false` when `accountId` already held the newest transcript. */
export const CopiedClaudeSessionSchema = z.object({
  sessionId: z.string(),
  fromAccountId: ClaudeAccountIdSchema.nullable(),
  accountId: ClaudeAccountIdSchema,
  copied: z.boolean(),
});
export type CopiedClaudeSession = z.infer<typeof CopiedClaudeSessionSchema>;

export const CLAUDE_COMMAND_SOURCES = ["builtin", "managed", "user", "project"] as const;

/** A slash command Claude Code accepts in the sandbox: a skill or a custom command. */
export const ClaudeCommandSchema = z.object({
  /** Without the leading `/`, e.g. `deploy` or `frontend:review`. */
  name: z.string().min(1).max(LIMITS.maxNameLength).regex(CLAUDE_COMMAND_NAME_PATTERN, "Invalid command name"),
  description: z.string().max(LIMITS.maxStatusMessageLength),
  kind: z.enum(["skill", "command"]),
  source: z.enum(CLAUDE_COMMAND_SOURCES),
});
export type ClaudeCommand = z.infer<typeof ClaudeCommandSchema>;

export const ClaudeCommandListSchema = z.array(ClaudeCommandSchema);

/** One plan limit window (5-hour session, weekly, ...). */
export const ClaudeLimitSchema = z.object({
  /** Share of the window used, 0-100. */
  utilization: z.number().min(0),
  /** When the window resets; null before the first message of a window. */
  resetsAt: z.string().nullable(),
});
export type ClaudeLimit = z.infer<typeof ClaudeLimitSchema>;

export const ClaudeAccountLimitsSchema = z.object({
  accountId: ClaudeAccountIdSchema,
  /** Null when the account has no subscription login or the usage lookup failed. */
  session: ClaudeLimitSchema.nullable(),
  weekly: ClaudeLimitSchema.nullable(),
  weeklyOpus: ClaudeLimitSchema.nullable(),
  weeklySonnet: ClaudeLimitSchema.nullable(),
  /** Why no limits are shown, or null. */
  error: z.string().nullable(),
});
export type ClaudeAccountLimits = z.infer<typeof ClaudeAccountLimitsSchema>;

/** `GET /v1/claude/limits`: subscription usage limits per Claude account. */
export const ClaudeLimitsSchema = z.object({
  fetchedAt: z.string(),
  accounts: z.array(ClaudeAccountLimitsSchema),
});
export type ClaudeLimits = z.infer<typeof ClaudeLimitsSchema>;
