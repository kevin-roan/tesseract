import { AGENT_EFFORT_PATTERN, type AgentRunUsage } from "@tesseract/protocol";
import { truncate, type AgentEventBody, type AgentStreamResult, type AgentStreamUpdate } from "./agent-stream";

type Json = Record<string, unknown>;

const INPUT_KEYS = ["command", "filePath", "path", "pattern", "url", "query", "description", "prompt"];

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const asString = (value: unknown): string | null => (typeof value === "string" ? value : null);
const tokenCount = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

function summarizeInput(input: unknown): string {
  if (!isObject(input)) return "";
  if (Array.isArray(input.todos)) return `${input.todos.length} todos`;
  for (const key of INPUT_KEYS) {
    const value = asString(input[key]);
    if (value) return truncate(value);
  }
  return Object.keys(input).length > 0 ? truncate(JSON.stringify(input)) : "";
}

function errorMessage(error: unknown): string {
  if (!isObject(error)) return "opencode reported an error";
  const data = isObject(error.data) ? error.data : null;
  return asString(data?.message) ?? asString(error.message) ?? asString(error.name) ?? "opencode reported an error";
}

/**
 * Maps `opencode run --format json` events to AgentRunEvent bodies. opencode sends no final result
 * message, so `finish()` builds one from the last reply and the tokens of every step once it exits.
 */
export class OpencodeStreamParser {
  private started = false;
  private lastText: string | null = null;
  private error: string | null = null;
  private usage: AgentRunUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 0 };
  private steps = 0;

  parseLine(line: string): AgentStreamUpdate | null {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) return null;
    let message: unknown;
    try {
      message = JSON.parse(trimmed);
    } catch {
      return null;
    }
    return isObject(message) ? this.parseMessage(message) : null;
  }

  parseMessage(message: Json): AgentStreamUpdate | null {
    const sessionId = asString(message.sessionID) ?? undefined;
    const part = isObject(message.part) ? message.part : {};
    const events: AgentEventBody[] = [];
    if (!this.started && sessionId) {
      this.started = true;
      events.push({ kind: "system", text: "Session started (opencode)" });
    }
    switch (message.type) {
      case "text": {
        const text = asString(part.text);
        if (text?.trim()) {
          this.lastText = text;
          events.push({ kind: "text", text });
        }
        break;
      }
      case "reasoning": {
        const text = asString(part.text);
        if (text?.trim()) events.push({ kind: "thinking", text: text.trim() });
        break;
      }
      case "tool_use":
        events.push(...this.tool(part));
        break;
      case "step_finish":
        this.addTokens(part.tokens);
        break;
      case "error": {
        this.error = errorMessage(message.error);
        events.push({ kind: "system", text: `opencode error: ${this.error}` });
        break;
      }
    }
    return events.length > 0 || sessionId ? { events, sessionId } : null;
  }

  private tool(part: Json): AgentEventBody[] {
    const tool = asString(part.tool) ?? "tool";
    const state = isObject(part.state) ? part.state : {};
    const events: AgentEventBody[] = [{ kind: "tool_use", tool, summary: summarizeInput(state.input) }];
    if (state.status === "completed" || state.status === "error") {
      const output = asString(state.output) ?? asString(state.error) ?? "";
      events.push({ kind: "tool_result", tool, isError: state.status === "error", summary: truncate(output) });
    }
    return events;
  }

  private addTokens(value: unknown): void {
    if (!isObject(value)) return;
    this.steps += 1;
    const cache = isObject(value.cache) ? value.cache : {};
    const usage = this.usage;
    usage.inputTokens += tokenCount(value.input);
    usage.outputTokens += tokenCount(value.output) + tokenCount(value.reasoning);
    usage.cacheReadTokens += tokenCount(cache.read);
    usage.cacheWriteTokens += tokenCount(cache.write);
    usage.totalTokens = usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  }

  /** The run's result once opencode exited; null when it said nothing at all. */
  finish(): { events: AgentEventBody[]; result: AgentStreamResult } | null {
    if (!this.started && this.error === null) return null;
    const isError = this.error !== null;
    const usage = this.steps > 0 ? { ...this.usage } : null;
    const tokens = usage ? `, ${usage.totalTokens.toLocaleString("en-US")} tokens` : "";
    const steps = this.steps > 0 ? `, ${this.steps} steps` : "";
    return {
      events: [{ kind: "system", text: `${isError ? "Run failed" : "Run finished"}${steps}${tokens}` }],
      result: { isError, result: isError ? this.error : this.lastText, usage, subtype: isError ? "error" : "success" },
    };
  }
}

/** `provider/model` lines of `opencode models`. */
export function parseOpencodeModels(stdout: string): string[] {
  return stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[A-Za-z0-9][\w.-]*\/\S+$/.test(line));
}

/** Effort levels ("variants") by `provider/model`, from opencode's `GET /api/model`. */
export function parseOpencodeEfforts(stdout: string): Record<string, string[]> {
  let body: unknown;
  try {
    body = JSON.parse(stdout);
  } catch {
    return {};
  }
  const efforts: Record<string, string[]> = {};
  for (const model of isObject(body) && Array.isArray(body.data) ? body.data : []) {
    if (!isObject(model) || !Array.isArray(model.variants)) continue;
    const levels = model.variants.flatMap((variant) => {
      const id = isObject(variant) ? asString(variant.id) : null;
      return id && AGENT_EFFORT_PATTERN.test(id) ? [id] : [];
    });
    if (levels.length > 0) efforts[`${model.providerID}/${model.id}`] = levels;
  }
  return efforts;
}
