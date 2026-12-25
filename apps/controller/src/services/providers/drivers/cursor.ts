import { AGENT_MODEL_PATTERN, PROVIDER_DRIVERS, type AgentRunMode, type AgentRunUsage, type ProviderAuth } from "@tesseract/protocol";
import { truncate, type AgentEventBody, type AgentStreamResult, type AgentStreamUpdate } from "../../agent-stream";
import { attachmentBlock, readableAttachments } from "../../attachments";
import { forkCursorChat } from "../cursor-chats";
import { asList, asObject, asString, findJson, finishedEvent, firstText, isObject, parseJsonLine, tokenCount, usageOf, type Json } from "../json";
import type { AgentDriver, CliModel, DriverRun, StreamParser } from "../types";

const ARGUMENT_KEYS = ["command", "path", "filePath", "globPattern", "pattern", "query", "url", "description", "prompt"];
const RESULT_KEYS = ["stdout", "output", "content", "stderr", "error", "errorMessage", "message", "reason"];
const TOOL_SUFFIX = /ToolCall$/;
const ANSI = /\u001b\[[0-9;]*m/g;
const MODEL_LINE = /^(\S+)\s+-\s+(.+?)(?:\s+\((?:current|default)(?:,\s*(?:current|default))*\))?$/;

const MODE_ARGS: Record<AgentRunMode, readonly string[]> = { plan: ["--mode", "plan"], acceptEdits: [], bypassPermissions: ["--force"] };

function command({ prompt, mode, model, resumeSessionId, attachments, uploadsDir, launchArgs }: DriverRun) {
  const readable = readableAttachments(attachments);
  const argv = [
    ...launchArgs,
    "-p",
    "--output-format",
    "stream-json",
    "--trust",
    ...MODE_ARGS[mode],
    ...(model ? ["--model", model] : []),
    ...(readable.length > 0 ? ["--add-dir", uploadsDir] : []),
    ...(resumeSessionId ? [`--resume=${resumeSessionId}`] : []),
  ];
  return { argv, stdin: `${prompt}${attachmentBlock(readable)}` };
}

type ToolCall = { name: string; args: Json; result: unknown };

/** `{ shellToolCall: { args, result } }`. */
function toolCallOf(value: unknown): ToolCall {
  const entry = Object.entries(asObject(value)).find(([key, body]) => TOOL_SUFFIX.test(key) && isObject(body));
  if (!entry) return { name: "tool", args: {}, result: undefined };
  const body = asObject(entry[1]);
  const name = entry[0].replace(TOOL_SUFFIX, "");
  return { name: name === "mcp" ? (asString(asObject(body.args).toolName) ?? asString(asObject(body.args).name) ?? name) : name, args: asObject(body.args), result: body.result };
}

function summarize(args: Json): string {
  if (Array.isArray(args.todos)) return `${args.todos.length} todos`;
  const text = firstText(args, ARGUMENT_KEYS);
  return text ? truncate(text) : Object.keys(args).length > 0 ? truncate(JSON.stringify(args)) : "";
}

/** `{ success: {…} }`, or another key that names what went wrong. */
function outcomeOf(result: unknown): { isError: boolean; summary: string } {
  const entries = Object.entries(asObject(result));
  const success = entries.find(([key]) => key === "success");
  const [key, value] = success ?? entries[0] ?? [];
  if (key === undefined) return { isError: false, summary: truncate(asString(result) ?? "") };
  const detail = asString(value) ?? firstText(asObject(value), RESULT_KEYS);
  return { isError: !success, summary: truncate(detail ?? (success ? "" : key)) };
}

/**
 * Maps `cursor-agent --output-format stream-json` messages to AgentRunEvent bodies. Written from the CLI's code
 * (2026.07.23), not from a real run, so unknown messages and fields are skipped.
 */
export class CursorStreamParser implements StreamParser {
  private readonly tools = new Map<string, string>();
  private started = false;
  private thinking = "";
  private lastText: string | null = null;
  private outcome: Json | null = null;

  parseLine(line: string): AgentStreamUpdate | null {
    const message = parseJsonLine(line);
    if (!message) return null;
    const sessionId = asString(message.session_id) || undefined;
    if (message.type === "thinking") return { events: this.think(message), sessionId };
    const events = [...this.flushThinking(), ...this.events(message)];
    return events.length > 0 || sessionId ? { events, sessionId } : null;
  }

  private events(message: Json): AgentEventBody[] {
    switch (message.type) {
      case "system": {
        if (message.subtype !== "init" || this.started) return [];
        this.started = true;
        const model = asString(message.model);
        return [{ kind: "system", text: `Session started (Cursor${model ? `, model ${model}` : ""})` }];
      }
      case "assistant":
        return this.assistant(message);
      case "tool_call":
        return this.tool(message);
      case "result":
        this.outcome = message;
        return [];
      default:
        return [];
    }
  }

  private think(message: Json): AgentEventBody[] {
    this.thinking += asString(message.text) ?? "";
    return message.subtype === "completed" ? this.flushThinking() : [];
  }

  private flushThinking(): AgentEventBody[] {
    const text = this.thinking.trim();
    this.thinking = "";
    return text ? [{ kind: "thinking", text }] : [];
  }

  private assistant(message: Json): AgentEventBody[] {
    const { content } = asObject(message.message);
    const text = (asString(content) ?? asList(content).map((part) => asString(asObject(part).text) ?? "").join("")).trim();
    if (!text) return [];
    this.lastText = text;
    return [{ kind: "text", text }];
  }

  private tool(message: Json): AgentEventBody[] {
    const { name, args, result } = toolCallOf(message.tool_call);
    const id = asString(message.call_id) ?? "";
    const events: AgentEventBody[] = [];
    if (!this.tools.has(id)) events.push({ kind: "tool_use", tool: name, summary: summarize(name === "createPlan" ? {} : args) });
    this.tools.set(id, name);
    if (message.subtype !== "completed") return events;
    this.tools.delete(id);
    const plan = name === "createPlan" ? asString(args.plan)?.trim() : null;
    if (plan) {
      this.lastText = plan;
      events.push({ kind: "text", text: plan });
    }
    return [...events, { kind: "tool_result", tool: name, ...outcomeOf(result) }];
  }

  /** Cursor's input count leaves the cached tokens out. */
  private usage(): AgentRunUsage | null {
    const usage = this.outcome?.usage;
    if (!isObject(usage)) return null;
    return usageOf({
      inputTokens: tokenCount(usage.inputTokens),
      outputTokens: tokenCount(usage.outputTokens),
      cacheReadTokens: tokenCount(usage.cacheReadTokens),
      cacheWriteTokens: tokenCount(usage.cacheWriteTokens),
    });
  }

  finish(): { events: AgentEventBody[]; result: AgentStreamResult } | null {
    const events = this.flushThinking();
    if (!this.outcome) return null;
    const subtype = asString(this.outcome.subtype);
    const isError = this.outcome.is_error === true || (subtype !== null && subtype !== "success");
    const usage = this.usage();
    const text = firstText(this.outcome, isError ? ["error", "result"] : ["result"]);
    return {
      events: [...events, finishedEvent(isError, usage)],
      result: { isError, result: isError ? text : (this.lastText ?? text), usage, subtype },
    };
  }
}

/** `id - label` lines of `cursor-agent --list-models`. */
export function parseCursorModels(stdout: string): CliModel[] {
  return stdout.replace(ANSI, "").split("\n").flatMap((line) => {
    const [, id = "", label = ""] = MODEL_LINE.exec(line.trim()) ?? [];
    return AGENT_MODEL_PATTERN.test(id) ? [{ id, label, efforts: [] }] : [];
  });
}

/** `cursor-agent status --format json` can name the account, which stays here. */
export function parseCursorAuth(stdout: string): ProviderAuth {
  const status = findJson(stdout);
  if (!isObject(status) || typeof status.isAuthenticated !== "boolean") return { state: "unknown", label: null };
  return { state: status.isAuthenticated ? "signed_in" : "signed_out", label: null };
}

export const cursorDriver: AgentDriver = {
  agent: "cursor",
  interactive: false,
  takesEffort: false,
  knownModels: [],
  knownEfforts: [],
  command,
  prepareFork: forkCursorChat,
  parser: () => new CursorStreamParser(),

  async probe({ env, exec }) {
    const auth: ProviderAuth = env[PROVIDER_DRIVERS.cursor.apiKeyEnv!]
      ? { state: "signed_in", label: "API key" }
      : parseCursorAuth((await exec(["status", "--format", "json"])).stdout);
    const models = auth.state === "signed_out" ? [] : parseCursorModels((await exec(["--list-models"])).stdout);
    return { auth, models, defaultEfforts: [] };
  },
};
