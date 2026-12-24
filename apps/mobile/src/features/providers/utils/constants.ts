import { AGENT_KINDS, PROVIDER_DRIVERS, type AgentKind } from "@tesseract/protocol";

export const PROVIDER_ACCENTS = ["#7c5cff", "#3b82f6", "#14b8a6", "#22c55e", "#eab308", "#f97316", "#ef4444", "#ec4899"] as const;

/** Models listed before "Show all". */
export const MODELS_PREVIEW = 12;

/** Agents that can have more than their built-in provider. */
export const ADDABLE_AGENTS: readonly AgentKind[] = AGENT_KINDS.filter((kind) => PROVIDER_DRIVERS[kind].multiple);

/** Ids that are routes of the computer's API. */
export const RESERVED_PROVIDER_IDS = ["refresh", "default"] as const;

/** The check mark on an accent color, in both themes. */
export const ACCENT_INK = "#ffffff";
