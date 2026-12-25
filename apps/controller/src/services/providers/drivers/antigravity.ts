import { AGENT_MODEL_PATTERN, type AgentRunMode, type AgentRunUsage } from "@tesseract/protocol";
import { truncate, type AgentEventBody, type AgentStreamResult, type AgentStreamUpdate } from "../../agent-stream";
import { attachmentBlock, readableAttachments } from "../../attachments";
import { forkAcpSession } from "../acp";
import { asObject, asString, finishedEvent, firstText, parseJsonLine, tokenCount, usageOf, type Json } from "../json";
import { ProbeError, type AgentDriver, type CliModel, type DriverRun, type StreamParser } from "../types";

const PARAMETER_KEYS = ["CommandLine", "Command", "command", "Path", "AbsolutePath", "TargetFile", "path", "Query", "query", "Pattern", "pattern", "Url", "url"];

const MODE_ARGS: Record<AgentRunMode, readonly string[]> = {
  plan: ["--mode", "plan"],
  acceptEdits: ["--mode", "accept-edits"],
  bypassPermissions: ["--dangerously-skip-permissions"],
};

/** The prompt is a message on stdin; `--print` needs a value, and an empty one leaves it to stdin. */
function command({ prompt, mode, model, resumeSessionId, attachments, uploadsDir, launchArgs, ownEnv }: DriverRun) {
  const readable = readableAttachments(attachments);
  const argv = [
    ...launchArgs,
    "--print=",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    ...(ownEnv ? ["--no-server"] : []),
    ...MODE_ARGS[mode],
    ...(model ? ["--model", model] : []),
    ...(readable.length > 0 ? ["--add-dir", uploadsDir] : []),
    ...(resumeSessionId ? ["--conversation", resumeSessionId] : []),
  ];
  const message = { event: "user", message: { role: "user", content: `${prompt}${attachmentBlock(readable)}` } };
  return { argv, stdin: `${JSON.stringify(message)}\n` };
}

function summarize(parameters: unknown): string {
  const values = asObject(parameters);
  const text = firstText(values, PARAMETER_KEYS);
  return text ? truncate(text) : Object.keys(values).length > 0 ? truncate(JSON.stringify(values)) : "";
}

/** Maps `agy --output-format stream-json` events to AgentRunEvent bodies. A reply arrives in pieces and becomes one text event per step. */
export class AntigravityStreamParser implements StreamParser {
  private readonly texts = new Map<number, string>();
  private readonly tools = new Set<number>();
  private started = false;
  private lastText: string | null = null;
  private usage: AgentRunUsage | null = null;
  private outcome: Json | null = null;

  parseLine(line: string): AgentStreamUpdate | null {
    const message = parseJsonLine(line);
    if (!message) return null;
    const body = asObject(message[asString(message.event) ?? ""]);
    const sessionId = asString(message.conversation_id) || asString(body.conversation_id) || undefined;
    switch (message.event) {
      case "init": {
        if (this.started) return { events: [], sessionId };
        this.started = true;
        const model = asString(body.model);
        return { events: [{ kind: "system", text: `Session started (Antigravity${model ? `, model ${model}` : ""})` }], sessionId };
      }
      case "step_update":
        return { events: this.step(body), sessionId };
      case "result":
        this.outcome = body;
        return { events: [], sessionId };
      default:
        return null;
    }
  }

  private step(step: Json): AgentEventBody[] {
    const index = typeof step.step_index === "number" ? step.step_index : -1;
    const ended = step.state !== "ACTIVE" && step.state !== "PENDING";
    if (step.step_type === "tool") return this.tool(step, index, ended);
    if (step.step_type !== "agent_response") return [];
    this.texts.set(index, `${this.texts.get(index) ?? ""}${asString(step.text_delta) ?? ""}`);
    if (!ended) return [];
    this.addUsage(asObject(step.usage));
    return this.flush(index);
  }

  private flush(index: number): AgentEventBody[] {
    const text = this.texts.get(index)?.trim();
    this.texts.delete(index);
    if (!text) return [];
    this.lastText = text;
    return [{ kind: "text", text }];
  }

  private tool(step: Json, index: number, ended: boolean): AgentEventBody[] {
    const info = asObject(step.tool_info);
    const tool = asString(step.tool_name) ?? asString(info.name) ?? "tool";
    const events: AgentEventBody[] = this.tools.has(index) ? [] : [{ kind: "tool_use", tool, summary: summarize(info.parameters) }];
    this.tools.add(index);
    if (ended) {
      const error = firstText(info, ["error"]) ?? firstText(step, ["error"]);
      events.push({ kind: "tool_result", tool, isError: step.state !== "DONE" || error !== null, summary: truncate(error ?? asString(info.output) ?? "") });
    }
    return events;
  }

  /** Per step: the result's own count covers the whole conversation. Input leaves cache reads out; output has the thinking in it. */
  private addUsage(usage: Json): void {
    const before = this.usage;
    this.usage = usageOf({
      inputTokens: (before?.inputTokens ?? 0) + tokenCount(usage.input_tokens),
      outputTokens: (before?.outputTokens ?? 0) + tokenCount(usage.output_tokens),
      cacheReadTokens: (before?.cacheReadTokens ?? 0) + tokenCount(usage.cache_read_tokens),
      cacheWriteTokens: 0,
    });
  }

  finish(): { events: AgentEventBody[]; result: AgentStreamResult } | null {
    const events = [...this.texts.keys()].flatMap((index) => this.flush(index));
    if (!this.outcome) return null;
    const isError = this.outcome.status !== "SUCCESS";
    const reply = this.lastText ?? firstText(this.outcome, ["response"])?.trim() ?? null;
    return {
      events: [...events, finishedEvent(isError, this.usage)],
      result: {
        isError,
        result: isError ? (firstText(this.outcome, ["error"])?.trim() ?? null) : reply,
        usage: this.usage,
        subtype: isError ? "error" : "success",
      },
    };
  }
}

/** `id<TAB>label` lines of `agy models`. */
export function parseAntigravityModels(stdout: string): CliModel[] {
  return stdout.split("\n").flatMap((line) => {
    const [id = "", label = ""] = line.split("\t").map((part) => part.trim());
    return label && AGENT_MODEL_PATTERN.test(id) ? [{ id, label, efforts: [] }] : [];
  });
}

export const antigravityDriver: AgentDriver = {
  agent: "antigravity",
  interactive: false,
  /** Its models have the level in their id. */
  takesEffort: false,
  knownModels: [],
  knownEfforts: [],
  command,
  prepareFork: ({ binary, ...context }) => forkAcpSession({ ...context, argv: [binary, "acp"], name: "Antigravity" }),
  parser: () => new AntigravityStreamParser(),

  /** It has no command for its sign-in; it lists models only when signed in. */
  async probe({ exec }) {
    const listed = await exec(["models"]);
    if (listed.timedOut) throw new ProbeError("Antigravity did not list its models in time.");
    const models = parseAntigravityModels(listed.stdout);
    return { auth: { state: models.length > 0 ? "signed_in" : "signed_out", label: null }, models, defaultEfforts: [] };
  },
};
