export const GLYPH_SIZE = 16;
export const PILL_GLYPH_SIZE = 14;
export const CARET_SIZE = 12;
export const ROW_SPINNER_SIZE = 14;
export const PLACEHOLDER_SPINNER_SIZE = 20;
export const PLACEHOLDER_GLYPH_SIZE = 48;
export const CHIP_ICON_SIZE = 16;
/** With a single provider the model menu offers a search box only once its list is this long. */
export const MODEL_SEARCH_MIN_OPTIONS = 8;
export const HERO_LOGO_SIZE = 40;
export const RAIL_GLYPH_SIZE = 16;
export const GROUP_GLYPH_SIZE = 12;
/** The rail's favorites entry; provider ids start with a letter. */
export const FAVORITES_KEY = "*";

export const ACCOUNT_PICKER_KEYS = {
  accounts: ["agents", "claude-accounts"] as const,
  project: ["agents", "claude-account-project"] as const,
};

/** New `claude-<name>` logins on the host appear in the composer within this long. */
export const ACCOUNT_PICKER_REFRESH_MS = 30_000;
