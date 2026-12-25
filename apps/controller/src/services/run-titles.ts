import type { Env } from "../core/exec";
import { truncate } from "./agent-stream";
import { askOnce, claudeOneShotArgs, parseClaudeAnswer } from "./one-shot";
import type { ProviderRuntime } from "./providers";

export const RUN_TITLE_LENGTH = 80;
const RUN_TITLE_PROMPT_CHARS = 4_000;
const RUN_TITLE_CONTEXT_CHARS = 2_000;
const RUN_TITLE_TIMEOUT_MS = 60_000;

const RUN_TITLE_SYSTEM_PROMPT = [
  "You name coding chats. Reply with only a title of 3 to 6 words, in sentence case, for the task the user describes.",
  "Do not answer or do the task. No quotes, no markdown, no trailing period.",
].join(" ");

const CONFIDENTIAL_TITLE_RULE =
  "The project is confidential: never put a project, product, company, client or person's name, an email, URL, hostname or key in the title; describe the task in generic words.";

const FOLLOW_UP_TITLE_RULE = [
  "The chat is already under way: its current title and last turn are given as context, and the new message is in <task>.",
  "Name what the chat works on now. When the new message only makes sense with the last turn (such as \"do this and deploy\"), use that turn to name the actual work.",
  "When the new message does not change the subject, reply with the current title unchanged.",
].join(" ");

const titleInstructions = (confidential: boolean, followUp = false) =>
  [RUN_TITLE_SYSTEM_PROMPT, ...(followUp ? [FOLLOW_UP_TITLE_RULE] : []), ...(confidential ? [CONFIDENTIAL_TITLE_RULE] : [])].join(" ");

export const runTitleArgs = (confidential = false): string[] => claudeOneShotArgs(titleInstructions(confidential));

export function parseRunTitle(stdout: string): string | null {
  const answer = parseClaudeAnswer(stdout);
  return answer === null ? null : cleanRunTitle(answer);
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

/** What a follow-up's title is written from besides its prompt. */
export type RunTitleContext = { title: string | null; prompt: string; reply: string | null };

/** The new message after the chat's last turn; the end of a long reply is kept, as that is what a follow-up answers. */
export function followUpTitleInput(prompt: string, { title, prompt: lastPrompt, reply }: RunTitleContext): string {
  return [
    ...(title ? [`<current_title>\n${title}\n</current_title>`] : []),
    `<last_message>\n${lastPrompt.slice(0, RUN_TITLE_CONTEXT_CHARS)}\n</last_message>`,
    ...(reply ? [`<last_reply>\n${reply.slice(-RUN_TITLE_CONTEXT_CHARS)}\n</last_reply>`] : []),
    `<task>\n${prompt.slice(0, RUN_TITLE_PROMPT_CHARS)}\n</task>`,
  ].join("\n");
}

function titleInput(prompt: string, context: RunTitleContext | undefined, isClaude: boolean): string {
  if (context) return followUpTitleInput(prompt, context);
  const task = prompt.slice(0, RUN_TITLE_PROMPT_CHARS);
  return isClaude ? task : `The task to name:\n<task>\n${task}\n</task>`;
}

export type RunTitleRequest = { runtime: ProviderRuntime; binary: string; prompt: string; context?: RunTitleContext; model?: string; env: Env; uploadsDir: string; confidential: boolean };

/** Has the chat's own provider name it: Claude with its small model, the others with the chat's model. */
export async function generateRunTitle({ runtime, prompt, context, confidential, ...request }: RunTitleRequest): Promise<string | null> {
  const answer = await askOnce({
    ...request,
    runtime,
    instructions: titleInstructions(confidential, context !== undefined),
    input: titleInput(prompt, context, runtime.driver.agent === "claude"),
    timeoutMs: RUN_TITLE_TIMEOUT_MS,
  });
  return answer === null ? null : cleanRunTitle(answer);
}
