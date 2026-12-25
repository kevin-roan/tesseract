import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Env } from "../core/exec";
import type { ProviderRuntime } from "./providers";

export const CLAUDE_SMALL_MODEL = "haiku";

export type OneShotRequest = {
  runtime: ProviderRuntime;
  binary: string;
  /** What to do with `input`. */
  instructions: string;
  input: string;
  /** For the agents other than Claude, which answers with `claudeModel`. */
  model?: string;
  /** Defaults to Claude's small model. */
  claudeModel?: string;
  effort?: string;
  env: Env;
  uploadsDir: string;
  timeoutMs: number;
};

/** A tool-less claude call that leaves no transcript and runs no hooks, MCP servers or project settings. */
export function claudeOneShotArgs(instructions: string, model: string = CLAUDE_SMALL_MODEL): string[] {
  return [
    "-p",
    "--model",
    model,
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
    instructions,
  ];
}

/** The answer in claude's `--output-format json` reply; null when there is none. */
export function parseClaudeAnswer(stdout: string): string | null {
  let reply: unknown;
  try {
    reply = JSON.parse(stdout.trim());
  } catch {
    return null;
  }
  if (typeof reply !== "object" || reply === null) return null;
  const { is_error: isError, result } = reply as { is_error?: unknown; result?: unknown };
  return isError === true || typeof result !== "string" ? null : result;
}

function parseAgentAnswer({ driver }: ProviderRuntime, stdout: string): string | null {
  const parser = driver.parser(null);
  let result = null;
  for (const line of stdout.split("\n")) if (line.trim()) result = parser.parseLine(line)?.result ?? result;
  result = parser.finish?.()?.result ?? result;
  return result && !result.isError ? result.result : null;
}

async function readReply(argv: string[], stdin: string, cwd: string, env: Env, timeoutMs: number): Promise<string | null> {
  const proc = Bun.spawn(argv, { cwd, env, stdin: "pipe", stdout: "pipe", stderr: "ignore" });
  proc.stdin.write(stdin);
  void proc.stdin.end();
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  try {
    const [stdout] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return proc.exitCode === 0 ? stdout : null;
  } finally {
    clearTimeout(timer);
  }
}

/** One question to a provider outside any chat; null when it fails, times out or says nothing. */
export async function askOnce({ runtime, binary, instructions, input, model, claudeModel, effort, env, uploadsDir, timeoutMs }: OneShotRequest): Promise<string | null> {
  if (runtime.driver.agent === "claude") {
    const stdout = await readReply([binary, ...claudeOneShotArgs(instructions, claudeModel)], input, tmpdir(), env, timeoutMs);
    return stdout === null ? null : parseClaudeAnswer(stdout);
  }
  // These agents look around in their folder, so it is an empty one, and they may only read.
  const cwd = await mkdtemp(join(tmpdir(), "tesseract-ask-"));
  try {
    const { launchArgs, ownEnv, driver } = runtime;
    const { argv, stdin } = driver.command({ prompt: `${instructions}\n\n${input}`, mode: "plan", model, effort, attachments: [], uploadsDir, launchArgs, ownEnv });
    const stdout = await readReply([binary, ...argv], stdin, cwd, { ...env, PWD: cwd }, timeoutMs);
    return stdout === null ? null : parseAgentAnswer(runtime, stdout);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
