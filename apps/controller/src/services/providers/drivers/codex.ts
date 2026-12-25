import { AGENT_EFFORT_PATTERN, AGENT_MODEL_PATTERN, PROVIDER_DRIVERS, type AgentRunMode, type AgentRunUsage, type ProviderAuth } from "@tesseract/protocol";
import { truncate, type AgentEventBody, type AgentStreamResult, type AgentStreamUpdate } from "../../agent-stream";
import { attachmentBlock, readableAttachments } from "../../attachments";
import { asList, asObject, asString, findJson, finishedEvent, isObject, parseJson, parseJsonLine, tokenCount, usageOf, type Json } from "../json";
import type { AgentDriver, CliModel, DriverRun, StreamParser } from "../types";

/** Codex runs commands of the model through its own code tool; only what that ran is worth showing. */
const WRAPPER_TOOL = "exec";
const SHELL_WRAPPER = /^\S*\/?(?:ba|z|da|fi)?sh -l?c (['"])([\s\S]*)\1$/;

/** `never`: nobody can approve, so an action outside the sandbox fails instead of asking. */
const SANDBOX_ARGS: Record<AgentRunMode, readonly string[]> = {
  plan: ["-c", 'approval_policy="never"', "-s", "read-only"],
  acceptEdits: ["-c", 'approval_policy="never"', "-s", "workspace-write"],
  bypassPermissions: ["--dangerously-bypass-approvals-and-sandbox"],
};

/** The sandbox options go before `resume` and `fork`, which do not take them all themselves but keep the ones of `exec`. */
function command({ prompt, mode, model, effort, resumeSessionId, forkSession, attachments, launchArgs }: DriverRun) {
  const readable = readableAttachments(attachments);
  const images = readable.filter((upload) => upload.kind === "image");
  const others = readable.filter((upload) => upload.kind !== "image");
  const argv = [
    "exec",
    ...launchArgs,
    ...images.map((upload) => `--image=${upload.path}`),
    "--json",
    "--skip-git-repo-check",
    ...SANDBOX_ARGS[mode],
    ...(model ? ["-m", model] : []),
    ...(effort ? ["--effort", effort] : []),
    ...(resumeSessionId ? [forkSession ? "fork" : "resume", resumeSessionId] : []),
    "-",
  ];
  return { argv, stdin: `${prompt}${attachmentBlock(others)}` };
}

/** API errors arrive as their JSON body. */
function errorText(value: unknown): string {
  const message = asString(value) ?? asString(asObject(value).message) ?? "";
  const body = parseJson(message);
  if (!isObject(body)) return message.trim() || "Codex reported an error";
  return asString(asObject(body.error).message) ?? asString(body.message) ?? message;
}

function commandText(value: unknown): string {
  const text = asString(value) ?? asList(value).join(" ");
  return SHELL_WRAPPER.exec(text)?.[2] ?? text;
}

function toolCall(item: Json): { tool: string; summary: string } | null {
  switch (item.type) {
    case "command_execution":
      return { tool: "Bash", summary: truncate(commandText(item.command)) };
    case "file_change":
      return { tool: "Edit", summary: truncate(asList(item.changes).map((change) => asString(asObject(change).path) ?? "").filter(Boolean).join(", ")) };
    case "mcp_tool_call":
      return { tool: [asString(item.server), asString(item.tool)].filter(Boolean).join(".") || "mcp", summary: item.arguments ? truncate(JSON.stringify(item.arguments)) : "" };
    case "web_search":
      return { tool: "WebSearch", summary: truncate(asString(item.query) ?? "") };
    case "tool_call":
      return item.tool === WRAPPER_TOOL ? null : { tool: asString(item.tool) ?? "tool", summary: "" };
    default:
      return null;
  }
}

function toolOutput(item: Json): string {
  const text = asList(asObject(item.result).content).map((part) => asString(asObject(part).text) ?? "").filter(Boolean).join("\n");
  return truncate(asString(item.aggregated_output) ?? asString(asObject(item.error).message) ?? text);
}

const isFailed = (item: Json): boolean => item.status === "failed" || item.status === "declined" || (typeof item.exit_code === "number" && item.exit_code !== 0);

/** Maps `codex exec --json` events to AgentRunEvent bodies; `finish()` builds the result once Codex exits. */
export class CodexStreamParser implements StreamParser {
  private readonly shown = new Set<string>();
  private lastText: string | null = null;
  private error: string | null = null;
  private failed = false;
  private completed = false;
  private usage: AgentRunUsage | null = null;

  constructor(private readonly prior: AgentRunUsage | null = null) {}

  parseLine(line: string): AgentStreamUpdate | null {
    const message = parseJsonLine(line);
    if (!message) return null;
    switch (message.type) {
      case "thread.started":
        return { events: [{ kind: "system", text: "Session started (Codex)" }], sessionId: asString(message.thread_id) ?? undefined };
      case "item.started":
      case "item.updated":
      case "item.completed":
        return { events: this.item(asObject(message.item), message.type === "item.completed") };
      case "turn.completed":
        this.completed = true;
        this.usage = this.ownUsage(asObject(message.usage));
        return { events: [] };
      case "turn.failed":
        this.failed = true;
        return { events: this.reportError(message.error) };
      case "error":
        return { events: this.reportError(message.message) };
      default:
        return null;
    }
  }

  private reportError(value: unknown): AgentEventBody[] {
    const text = errorText(value);
    if (text === this.error) return [];
    this.error = text;
    return [{ kind: "system", text: `Codex error: ${text}` }];
  }

  private item(item: Json, done: boolean): AgentEventBody[] {
    const id = asString(item.id) ?? "";
    if (item.type === "todo_list") {
      const items = asList(item.items);
      const summary = `${items.filter((entry) => asObject(entry).completed === true).length} of ${items.length} todos done`;
      if (this.shown.has(`${id}:${summary}`)) return [];
      this.shown.add(`${id}:${summary}`);
      return [{ kind: "tool_use", tool: "TodoWrite", summary }];
    }
    const call = toolCall(item);
    if (call) {
      const events: AgentEventBody[] = this.shown.has(id) ? [] : [{ kind: "tool_use", ...call }];
      this.shown.add(id);
      if (done) events.push({ kind: "tool_result", tool: call.tool, isError: isFailed(item), summary: toolOutput(item) });
      return events;
    }
    const text = asString(item.text)?.trim();
    if (!done) return [];
    if (item.type === "error") return [{ kind: "system", text: errorText(item.message) }];
    if (!text) return [];
    if (item.type === "reasoning") return [{ kind: "thinking", text }];
    if (item.type !== "agent_message") return [];
    this.lastText = text;
    return [{ kind: "text", text }];
  }

  /** Codex counts cached tokens as input, and a resumed or forked thread's tokens from its start. */
  private ownUsage(usage: Json): AgentRunUsage {
    const cacheRead = tokenCount(usage.cached_input_tokens);
    const cacheWrite = tokenCount(usage.cache_write_input_tokens);
    const total = {
      inputTokens: Math.max(tokenCount(usage.input_tokens) - cacheRead - cacheWrite, 0),
      outputTokens: tokenCount(usage.output_tokens),
      cacheReadTokens: cacheRead,
      cacheWriteTokens: cacheWrite,
    };
    const { prior } = this;
    if (!prior) return usageOf(total);
    return usageOf({
      inputTokens: Math.max(total.inputTokens - prior.inputTokens, 0),
      outputTokens: Math.max(total.outputTokens - prior.outputTokens, 0),
      cacheReadTokens: Math.max(total.cacheReadTokens - prior.cacheReadTokens, 0),
      cacheWriteTokens: Math.max(total.cacheWriteTokens - prior.cacheWriteTokens, 0),
    });
  }

  finish(): { events: AgentEventBody[]; result: AgentStreamResult } | null {
    if (!this.completed && this.error === null) return null;
    const isError = this.failed || !this.completed;
    return {
      events: [finishedEvent(isError, this.usage)],
      result: { isError, result: isError ? this.error : this.lastText, usage: this.usage, subtype: isError ? "error" : "success" },
    };
  }
}

/** Models of `codex debug models`, in its order of preference, without the ones it hides from its own picker. */
export function parseCodexModels(stdout: string): CliModel[] {
  const priority = (model: Json) => (typeof model.priority === "number" ? model.priority : Number.MAX_SAFE_INTEGER);
  return asList(asObject(findJson(stdout)).models)
    .filter(isObject)
    .filter((model) => model.visibility !== "hide" && AGENT_MODEL_PATTERN.test(asString(model.slug) ?? ""))
    .sort((a, b) => priority(a) - priority(b))
    .map((model) => {
      const id = asString(model.slug)!;
      const efforts = asList(model.supported_reasoning_levels).flatMap((level) => asString(asObject(level).effort) ?? asString(level) ?? []);
      return { id, label: asString(model.display_name)?.trim() || id, efforts: efforts.filter((effort) => AGENT_EFFORT_PATTERN.test(effort)) };
    });
}

/** The answer of `codex login status`; it can quote part of an API key, so only the method is kept. */
export function parseCodexAuth(output: string): ProviderAuth {
  if (/not logged in/i.test(output)) return { state: "signed_out", label: null };
  if (!/logged in/i.test(output)) return { state: "unknown", label: null };
  return { state: "signed_in", label: /chatgpt/i.test(output) ? "ChatGPT" : /api key/i.test(output) ? "API key" : null };
}

export const codexDriver: AgentDriver = {
  agent: "codex",
  interactive: false,
  takesEffort: true,
  knownModels: [],
  knownEfforts: [],
  command,
  parser: (prior) => new CodexStreamParser(prior),

  async probe({ env, exec }) {
    const [login, listed] = await Promise.all([exec(["login", "status"]), exec(["debug", "models"])]);
    const models = parseCodexModels(listed.stdout);
    const [first, ...rest] = models;
    return {
      auth: env[PROVIDER_DRIVERS.codex.apiKeyEnv!] ? { state: "signed_in", label: "API key" } : parseCodexAuth(`${login.stdout}\n${login.stderr}`),
      models,
      // Which model Codex picks by itself is up to its config, so only levels that all of them take.
      defaultEfforts: first ? first.efforts.filter((effort) => rest.every((model) => model.efforts.includes(effort))) : [],
    };
  },
};
