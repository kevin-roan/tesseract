import type { AgentRunUsage } from "@tesseract/protocol";
import type { AgentEventBody } from "../agent-stream";

export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
export const asObject = (value: unknown): Json => (isObject(value) ? value : {});
export const asString = (value: unknown): string | null => (typeof value === "string" ? value : null);
export const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const tokenCount = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** The first of `keys` that holds text. */
export function firstText(source: Json, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = asString(source[key]);
    if (value?.trim()) return value;
  }
  return null;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** One line of a CLI's NDJSON output; null for anything else it prints. */
export function parseJsonLine(line: string): Json | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) return null;
  const value = parseJson(trimmed);
  return isObject(value) ? value : null;
}

/** The first JSON object or array in `text`, which may have log lines around it. */
export function findJson(text: string): unknown {
  const whole = parseJson(text.trim());
  if (whole !== undefined) return whole;
  const start = text.search(/^\s*[[{]/m);
  return start === -1 ? undefined : parseJson(text.slice(start, Math.max(text.lastIndexOf("}"), text.lastIndexOf("]")) + 1));
}

export function usageOf(tokens: Omit<AgentRunUsage, "totalTokens">): AgentRunUsage {
  const { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens } = tokens;
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, totalTokens: inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens };
}

export function finishedEvent(isError: boolean, usage: AgentRunUsage | null): AgentEventBody {
  const tokens = usage ? `, ${usage.totalTokens.toLocaleString("en-US")} tokens` : "";
  return { kind: "system", text: `${isError ? "Run failed" : "Run finished"}${tokens}` };
}
