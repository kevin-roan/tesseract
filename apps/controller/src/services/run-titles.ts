import { tmpdir } from "node:os";
import type { Env } from "../core/exec";
import { truncate } from "./agent-stream";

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
  if (isError === true || typeof result !== "string") return null;
  const line = result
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

export async function generateRunTitle(claude: string, prompt: string, env: Env, confidential = false): Promise<string | null> {
  const proc = Bun.spawn([claude, ...runTitleArgs(confidential)], {
    cwd: tmpdir(),
    env,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "ignore",
  });
  proc.stdin.write(prompt.slice(0, RUN_TITLE_PROMPT_CHARS));
  void proc.stdin.end();
  const timer = setTimeout(() => proc.kill(), RUN_TITLE_TIMEOUT_MS);
  try {
    const [stdout] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return proc.exitCode === 0 ? parseRunTitle(stdout) : null;
  } finally {
    clearTimeout(timer);
  }
}
