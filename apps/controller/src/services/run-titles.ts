import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Env } from "../core/exec";
import { truncate } from "./agent-stream";
import type { ProviderRuntime } from "./providers";

export const RUN_TITLE_MODEL = "haiku";
export const RUN_TITLE_LENGTH = 80;
const RUN_TITLE_PROMPT_CHARS = 4_000;
const RUN_TITLE_TIMEOUT_MS = 60_000;

const RUN_TITLE_SYSTEM_PROMPT = [
  "You name coding chats. Reply with only a title of 3 to 6 words, in sentence case, for the task the user describes.",
  "Do not answer or do the task. No quotes, no markdown, no trailing period.",
].join(" ");

const CONFIDENTIAL_TITLE_RULE =
  "The project is confidential: never put a project, product, company, client or person's name, an email, URL, hostname or key in the title; describe the task in generic words.";

/** A one-shot, tool-less claude call that leaves no transcript and runs no hooks, MCP servers or project settings. */
export function runTitleArgs(confidential = false): string[] {
  return [
    "-p",
    "--model",
    RUN_TITLE_MODEL,
    "--output-format",
    "json",
    "--no-session-persistence",
    "--tools",
    "",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--setting-sources",
    "",
    "--system-prompt",
    confidential ? `${RUN_TITLE_SYSTEM_PROMPT} ${CONFIDENTIAL_TITLE_RULE}` : RUN_TITLE_SYSTEM_PROMPT,
  ];
}

/** The title in claude's `--output-format json` reply, cleaned to one short line; null when there is none. */
export function parseRunTitle(stdout: string): string | null {
  let reply: unknown;
  try {
    reply = JSON.parse(stdout.trim());
  } catch {
    return null;
  }
  if (typeof reply !== "object" || reply === null) return null;
  const { is_error: isError, result } = reply as { is_error?: unknown; result?: unknown };
  return isError === true || typeof result !== "string" ? null : cleanRunTitle(result);
}

/** An agent's reply as one short line; null when it is blank. */
export function cleanRunTitle(reply: string): string | null {
  const line = reply
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find((part) => part.length > 0);
  if (!line) return null;
  const title = line
    .replace(/^#+\s*/, "")
    .replace(/^(title:\s*)/i, "")
    .replace(/^["'`*_]+|["'`*_]+$/g, "")
    .replace(/\.$/, "")
    .trim();
  return title ? truncate(title, RUN_TITLE_LENGTH) : null;
}

/** The title call of an agent without Claude's one-shot options: read-only, with the instructions in the prompt. */
export function agentTitleCommand(runtime: Pick<ProviderRuntime, "driver" | "launchArgs" | "ownEnv">, prompt: string, model: string | undefined, uploadsDir: string) {
  return runtime.driver.command({
    prompt: `${RUN_TITLE_SYSTEM_PROMPT}\n\nThe task to name:\n<task>\n${prompt.slice(0, RUN_TITLE_PROMPT_CHARS)}\n</task>`,
    mode: "plan",
    model,
    attachments: [],
    uploadsDir,
    launchArgs: runtime.launchArgs,
    ownEnv: runtime.ownEnv,
  });
}

export function parseAgentTitle(runtime: Pick<ProviderRuntime, "driver">, stdout: string): string | null {
  const parser = runtime.driver.parser(null);
  for (const line of stdout.split("\n")) if (line.trim()) parser.parseLine(line);
  const result = parser.finish?.()?.result;
  return result && !result.isError && result.result ? cleanRunTitle(result.result) : null;
}

async function readReply(argv: string[], stdin: string, cwd: string, env: Env): Promise<string | null> {
  const proc = Bun.spawn(argv, { cwd, env, stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  proc.stdin.write(stdin);
  void proc.stdin.end();
  const timer = setTimeout(() => proc.kill(), RUN_TITLE_TIMEOUT_MS);
  try {
    const [stdout] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return proc.exitCode === 0 ? stdout : null;
  } finally {
    clearTimeout(timer);
  }
}

export type RunTitleRequest = { runtime: ProviderRuntime; binary: string; prompt: string; model?: string; env: Env; uploadsDir: string; confidential: boolean };

/** Has the chat's own provider name it: Claude with its small model, the others with the chat's model. */
export async function generateRunTitle({ runtime, binary, prompt, model, env, uploadsDir, confidential }: RunTitleRequest): Promise<string | null> {
  if (runtime.driver.agent === "claude") {
    const stdout = await readReply([binary, ...runTitleArgs(confidential)], prompt.slice(0, RUN_TITLE_PROMPT_CHARS), tmpdir(), env);
    return stdout === null ? null : parseRunTitle(stdout);
  }
  // These agents look around in their folder, so it is an empty one.
  const cwd = await mkdtemp(join(tmpdir(), "tesseract-title-"));
  try {
    const { argv, stdin } = agentTitleCommand(runtime, prompt, model, uploadsDir);
    const stdout = await readReply([binary, ...argv], stdin, cwd, { ...env, PWD: cwd });
    return stdout === null ? null : parseAgentTitle(runtime, stdout);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
