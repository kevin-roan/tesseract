import type { ClaudeAuthMethod } from "@tesseract/protocol";
import type { HostClaudeLogin } from "../../../../shared/contracts/claude";

export const SECTION_LABELS = {
  title: "Claude",
  hostGroup: "This computer",
  hostDescription: "Claude Code accounts on this machine (~/.claude and ~/.claude-<name>)",
  sandboxGroup: "Active Tesseract",
  sandboxDescription: "Claude Code on the active Tesseract uses this computer's ~/.claude folders",
  accountsGroup: "Accounts",
  accountsDescription: "Accounts the active Tesseract can use, and the long-lived token. The default is used by projects that don't pick one.",
  tokenAccount: "Long-lived token",
  primary: "primary",
  accountAbsent: "Not available on the active Tesseract",
  accountsEmpty: "No accounts",
  login: "Login",
  account: "Account",
  plan: "Plan",
  tokenExpiry: "Access token",
  settings: "Settings",
  loggedIn: "Signed in",
  notLoggedIn: "Not signed in",
  expiresIn: (duration: string) => `Expires in ${duration}`,
  expired: (duration: string) => `Expired ${duration} ago · Claude Code refreshes it on next use`,
  settingsNone: "No settings found",
  settingsJson: "settings.json",
  claudeMd: "CLAUDE.md",
  skills: "skill file",
  agents: "agent file",
  commands: "command file",
  outputStyles: "output style file",
  unavailable: "Claude Code is not installed on the active Tesseract",
  settingsPresent: "settings.json present",
  settingsMissing: "No settings.json",
  outdated:
    "This sandbox is too old for Claude sign-in. Rebuild and restart it: `bun run sandbox build` then `bun run sandbox up`.",
  accountsOutdated:
    "This sandbox is too old for multiple Claude accounts. Rebuild and restart it: `bun run sandbox build` then `bun run sandbox up`.",
} as const;

export const LOGIN_LABELS: Record<HostClaudeLogin, string> = {
  "signed-in": "Signed in",
  missing: "Login not found",
  invalid: "Login file is unreadable",
  keychain: "Login not found (macOS keychain not supported)",
};

export const METHOD_LABELS: Record<ClaudeAuthMethod, string> = {
  oauth_token: "Signed in with a long-lived token",
  credentials: "Signed in with this computer's login",
  api_key: "Using an API key",
  none: "Not signed in",
};

export const METHOD_OAUTH_ENV = "Signed in with a long-lived token from the environment";

export const TOKEN_LABELS = {
  title: "Long-lived token",
  description:
    "A token from claude setup-token, saved in the sandbox as the claude-token account. It sits next to the linked ~/.claude accounts: pick it below as the default, or per project, and switch back any time.",
  token: "Token",
  placeholder: "sk-ant-oat01-…",
  help: "Run claude setup-token on any machine signed in to the account you want, then paste the token here.",
  configured: "A token is saved. Paste a new one to replace it.",
  missing: "No token. Claude uses the linked accounts only.",
  badge: { saved: "Saved", missing: "Not set" },
  save: "Save",
  clear: "Remove token",
} as const;

export const CLAUDE_TOASTS = {
  defaultChanged: (id: string) => `Default Claude account set to ${id}`,
  defaultFailed: (error: string) => `Couldn't change the default Claude account: ${error}`,
  tokenSaved: "Claude token saved as the claude-token account",
  tokenCleared: "Claude token removed",
  tokenFailed: (error: string) => `Couldn't save the Claude token: ${error}`,
  tokenClearFailed: (error: string) => `Couldn't remove the Claude token: ${error}`,
} as const;

export const CHAT_TITLE_LABELS = {
  title: "Chats",
  description: "How chats are named in the sidebar and the chat list.",
  claudeTitles: "Titles written by AI",
  claudeTitlesSubtitle: "The chat's provider writes a short title for each message you send, in one extra request: Claude with Haiku, others with the chat's model. Off: the first line of the prompt.",
} as const;
