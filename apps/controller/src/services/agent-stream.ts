import type { AgentRunEvent, AgentRunUsage } from "@tesseract/protocol";

export type AgentEventBody =
  | { kind: "text"; text: string }
  | { kind: "thinking"; text: string }
  | { kind: "tool_use"; tool: string; summary: string }
  | { kind: "tool_result"; tool: string | null; isError: boolean; summary: string }
  | { kind: "system"; text: string };

export type AgentStreamResult = {
  isError: boolean;
  result: string | null;
  usage: AgentRunUsage | null;
  subtype: string | null;
  /** 0 for a replayed notice (or a slash command), which another turn may follow. */
  turns?: number;
};

/** Claude asks whether it may use a tool and waits for the reply on stdin. */
export type ToolRequest = { id: string; tool: string; input: Record<string, unknown> };

export type AgentStreamUpdate = {
  events: AgentEventBody[];
  sessionId?: string;
  result?: AgentStreamResult;
  /** A new turn began (Claude's `system/init`). A result reported before it was not the last one. */
  turnStarted?: boolean;
  toolRequest?: ToolRequest;
  /** Id of a tool request Claude no longer waits for. */
  withdrawnRequest?: string;
  /** How many background agents are still at work (Claude's `system/background_tasks_changed`). */
  backgroundAgents?: number;
  /** When the usage limit that refused a request resets, in milliseconds. */
  limitResetsAt?: number;
};

type Json = Record<string, unknown>;

export const ASK_TOOL = "AskUserQuestion";
const SUMMARY_LENGTH = 200;
const INPUT_KEYS = ["command", "file_path", "path", "pattern", "url", "query", "description", "prompt", "notebook_path"];

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const asString = (value: unknown): string | null => (typeof value === "string" ? value : null);
const tokenCount = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/** Maps the `usage` object of a `result` message (Anthropic API field names) to AgentRunUsage; null when absent. */
function parseUsage(value: unknown): AgentRunUsage | null {
  if (!isObject(value)) return null;
  const inputTokens = tokenCount(value.input_tokens);
  const outputTokens = tokenCount(value.output_tokens);
  const cacheReadTokens = tokenCount(value.cache_read_input_tokens);
  const cacheWriteTokens = tokenCount(value.cache_creation_input_tokens);
  const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens;
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, totalTokens };
}

const isAgentTask = (task: Json): boolean => (asString(task.task_type) ?? "").includes("agent");

export function truncate(text: string, length = SUMMARY_LENGTH): string {
  const single = text.replace(/\s+/g, " ").trim();
  return single.length > length ? `${single.slice(0, length - 1)}…` : single;
}

export function summarizeToolInput(tool: string, input: unknown): string {
  if (!isObject(input)) return "";
  if (tool === ASK_TOOL && Array.isArray(input.questions)) {
    return truncate(input.questions.map((entry) => (isObject(entry) ? (asString(entry.question) ?? "") : "")).join(" "));
  }
  if (tool === "TodoWrite" && Array.isArray(input.todos)) return `${input.todos.length} todos`;
  for (const key of INPUT_KEYS) {
    const value = asString(input[key]);
    if (value) return truncate(value);
  }
  return truncate(JSON.stringify(input));
}

function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => (isObject(part) && part.type === "text" ? (asString(part.text) ?? "") : ""))
    .filter(Boolean)
    .join("\n");
}

/**
 * Maps Claude Code `--output-format stream-json` messages to AgentRunEvent
 * bodies. Unknown message types are ignored so newer CLI versions keep working.
 */
export class AgentStreamParser {
  private readonly toolNames = new Map<string, string>();
  /** Descriptions of the background agents Claude started, by task id. */
  private readonly backgroundAgents = new Map<string, string>();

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
    const sessionId = asString(message.session_id) ?? undefined;
    switch (message.type) {
      case "system":
        return this.system(message, sessionId);
      case "assistant":
        return { events: this.assistant(message), sessionId };
      case "user":
        return { events: this.toolResults(message), sessionId };
      case "result":
        return this.result(message, sessionId);
      case "rate_limit_event":
        return this.rateLimit(message, sessionId);
      case "control_request":
        return this.toolRequest(message);
      case "control_cancel_request": {
        const withdrawnRequest = asString(message.request_id);
        return withdrawnRequest ? { events: [], withdrawnRequest } : null;
      }
      default:
        return sessionId ? { events: [], sessionId } : null;
    }
  }

  private rateLimit(message: Json, sessionId: string | undefined): AgentStreamUpdate {
    const info = isObject(message.rate_limit_info) ? message.rate_limit_info : {};
    const refused = info.status === "rejected" && typeof info.resetsAt === "number" && Number.isFinite(info.resetsAt);
    return { events: [], sessionId, ...(refused ? { limitResetsAt: (info.resetsAt as number) * 1_000 } : {}) };
  }

  private toolRequest(message: Json): AgentStreamUpdate | null {
    const id = asString(message.request_id);
    const request = isObject(message.request) ? message.request : null;
    if (!id || request?.subtype !== "can_use_tool") return null;
    return { events: [], toolRequest: { id, tool: asString(request.tool_name) ?? "a tool", input: isObject(request.input) ? request.input : {} } };
  }

  private system(message: Json, sessionId: string | undefined): AgentStreamUpdate {
    if (message.subtype === "background_tasks_changed") return { events: [], sessionId, backgroundAgents: this.pendingAgents(message.tasks) };
    if (message.subtype === "task_started") return { events: this.agentStarted(message), sessionId };
    if (message.subtype === "task_notification") return { events: this.agentEnded(message), sessionId };
    if (message.subtype !== "init") return { events: [], sessionId };
    const model = asString(message.model);
    const cwd = asString(message.cwd);
    const details = [model && `model ${model}`, cwd && `cwd ${cwd}`].filter(Boolean).join(", ");
    return { events: [{ kind: "system", text: `Session started${details ? ` (${details})` : ""}` }], sessionId, turnStarted: true };
  }

  /**
   * Background shells (dev servers, watchers) can run for hours, so only agents count: Claude
   * starts another turn once they report back, and that turn still belongs to the run.
   */
  private pendingAgents(tasks: unknown): number {
    if (!Array.isArray(tasks)) return 0;
    return tasks.filter((task) => isObject(task) && isAgentTask(task)).length;
  }

  private agentStarted(message: Json): AgentEventBody[] {
    const id = asString(message.task_id);
    if (!id || message.is_backgrounded !== true || message.owned_by_subagent === true || !isAgentTask(message)) return [];
    this.backgroundAgents.set(id, asString(message.description) ?? "agent");
    return [];
  }

  private agentEnded(message: Json): AgentEventBody[] {
    const id = asString(message.task_id);
    const description = id ? this.backgroundAgents.get(id) : undefined;
    if (!id || description === undefined) return [];
    this.backgroundAgents.delete(id);
    const status = asString(message.status) ?? "completed";
    return [{ kind: "system", text: `Background agent ${status === "completed" ? "finished" : status}: ${description}` }];
  }

  private assistant(message: Json): AgentEventBody[] {
    const inner = isObject(message.message) ? message.message : null;
    const content = Array.isArray(inner?.content) ? inner.content : [];
    const events: AgentEventBody[] = [];
    for (const block of content) {
      if (!isObject(block)) continue;
      if (block.type === "text") {
        const text = asString(block.text);
        if (text?.trim()) events.push({ kind: "text", text });
      } else if (block.type === "thinking") {
        const thinking = asString(block.thinking);
        if (thinking?.trim()) events.push({ kind: "thinking", text: thinking.trim() });
      } else if (block.type === "tool_use") {
        const tool = asString(block.name) ?? "tool";
        const id = asString(block.id);
        if (id) this.toolNames.set(id, tool);
        events.push({ kind: "tool_use", tool, summary: summarizeToolInput(tool, block.input) });
      }
    }
    return events;
  }

  private toolResults(message: Json): AgentEventBody[] {
    const inner = isObject(message.message) ? message.message : null;
    const content = Array.isArray(inner?.content) ? inner.content : [];
    const events: AgentEventBody[] = [];
    for (const block of content) {
      if (!isObject(block) || block.type !== "tool_result") continue;
      const id = asString(block.tool_use_id);
      events.push({
        kind: "tool_result",
        tool: id ? (this.toolNames.get(id) ?? null) : null,
        isError: block.is_error === true,
        summary: truncate(resultText(block.content)),
      });
    }
    return events;
  }

  private result(message: Json, sessionId: string | undefined): AgentStreamUpdate {
    const subtype = asString(message.subtype);
    const isError = message.is_error === true || (subtype !== null && subtype !== "success");
    const usage = parseUsage(message.usage);
    const duration = typeof message.duration_ms === "number" ? ` in ${(message.duration_ms / 1000).toFixed(1)} s` : "";
    const turns = typeof message.num_turns === "number" ? `, ${message.num_turns} turns` : "";
    const tokens = usage ? `, ${usage.totalTokens.toLocaleString("en-US")} tokens` : "";
    return {
      sessionId,
      events: [{ kind: "system", text: `${isError ? `Run failed (${subtype ?? "error"})` : "Run finished"}${duration}${turns}${tokens}` }],
      result: { isError, result: asString(message.result), usage, subtype, ...(typeof message.num_turns === "number" ? { turns: message.num_turns } : {}) },
    };
  }
}

export function toEvent(body: AgentEventBody, seq: number, ts: string): AgentRunEvent {
  return { ...body, seq, ts } as AgentRunEvent;
}
