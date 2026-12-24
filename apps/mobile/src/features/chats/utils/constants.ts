import { LIMITS, type AgentKind } from "@tesseract/protocol";

export const RECENT_CHATS_LIMIT = 5;
export const CHAT_LIST_LIMIT = 50;
/** The most a controller without `all` accepts. */
export const ALL_SESSIONS_LIMIT = LIMITS.maxSessionsList;
export const AGE_REFRESH_MS = 60_000;

/** Sessions the computer lists are Claude Code's. */
export const SESSION_AGENT: AgentKind = "claude";
