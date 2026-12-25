import type { AgentRunUsage } from "@tesseract/protocol";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";

export const TOOL_LABELS = { input: CONVERSATION_LABELS.toolInput, output: CONVERSATION_LABELS.toolOutput } as const;

export const ACTIVITY_LABELS = {
  working: "Working",
  worked: "Worked for",
  thought: "Thought",
  thinking: "Thinking",
  ready: "Getting ready…",
  steps: (count: number) => (count === 1 ? "1 step" : `${count} steps`),
  earlier: (count: number) => (count === 1 ? "Show 1 earlier step" : `Show ${count} earlier steps`),
  show: "Show steps",
  hide: "Hide steps",
} as const;

export const BRIEF_LABELS = {
  in: " in ",
  error: "Error",
} as const;

export const USAGE_PARTS: readonly { key: keyof Omit<AgentRunUsage, "totalTokens">; label: string }[] = [
  { key: "inputTokens", label: "in" },
  { key: "outputTokens", label: "out" },
  { key: "cacheReadTokens", label: "cache read" },
  { key: "cacheWriteTokens", label: "cache write" },
];
