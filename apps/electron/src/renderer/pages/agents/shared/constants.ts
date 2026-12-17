export const GLYPH_SIZE = 16;
export const PILL_GLYPH_SIZE = 14;
export const ROW_SPINNER_SIZE = 14;
export const PLACEHOLDER_SPINNER_SIZE = 20;
export const PLACEHOLDER_GLYPH_SIZE = 48;
export const CHIP_ICON_SIZE = 16;

export const ACCOUNT_PICKER_KEYS = {
  accounts: ["agents", "claude-accounts"] as const,
  project: ["agents", "claude-account-project"] as const,
};
export const OPENCODE_MODELS_KEY = ["agents", "opencode-models"] as const;
/** opencode's model list changes only when providers are added on the host. */
export const OPENCODE_MODELS_STALE_MS = 60_000;

/** New `claude-<name>` logins on the host appear in the composer within this long. */
export const ACCOUNT_PICKER_REFRESH_MS = 30_000;
