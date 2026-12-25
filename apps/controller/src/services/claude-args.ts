import type { Upload } from "@tesseract/protocol";
import { ASK_TOOL } from "./agent-stream";
import { attachmentBlock, readableAttachments } from "./attachments";
import { confidentialClaudeArgs } from "./confidential";

/** Come with the stdio permission prompt; without a way to approve plans they would only fail. */
const PLAN_TOOLS = ["EnterPlanMode", "ExitPlanMode"];

export type ClaudeArgsOptions = {
  resumeSessionId?: string;
  /** Continue a copy of `resumeSessionId` under a new id. */
  forkSession?: boolean;
  /** With `forkSession`: the message the copy ends with; without it the whole session is copied. */
  forkAt?: string;
  model?: string;
  effort?: string;
  attachments?: readonly Upload[];
  uploadsDir?: string;
  /** Text the agent gets ahead of the prompt, as a block of its own so transcripts can tell it from what the user typed. */
  context?: string;
  /** The pseudonym of a confidential project: adds `confidentialClaudeArgs`. */
  confidential?: string;
  /** Nobody is there to answer: Claude cannot ask questions. */
  unattended?: boolean;
};

/**
 * The prompt always goes to stdin: as an argument, a prompt such as "--mcp-config=…"
 * or "install" would be parsed by the claude CLI as an option or a subcommand.
 * It is a stream-json message, so stdin can stay open for answers to Claude's questions.
 */
export function claudeArgs(prompt: string, permissionMode: string, options: ClaudeArgsOptions = {}): { argv: string[]; stdin: string } {
  const readable = readableAttachments(options.attachments ?? []);
  const argv = [
    "-p",
    "--output-format",
    "stream-json",
    "--input-format",
    "stream-json",
    "--permission-prompt-tool",
    "stdio",
    `--disallowedTools=${[...PLAN_TOOLS, ...(options.unattended ? [ASK_TOOL] : [])].join(",")}`,
    "--verbose",
    "--permission-mode",
    permissionMode,
    ...(options.model ? ["--model", options.model] : []),
    ...(options.effort ? ["--effort", options.effort] : []),
    ...(readable.length > 0 && options.uploadsDir ? ["--add-dir", options.uploadsDir] : []),
    ...(options.confidential ? confidentialClaudeArgs(options.confidential) : []),
    ...(options.resumeSessionId ? ["--resume", options.resumeSessionId] : []),
    ...(options.resumeSessionId && options.forkSession ? ["--fork-session", ...(options.forkAt ? ["--resume-session-at", options.forkAt] : [])] : []),
  ];
  const text = `${prompt}${attachmentBlock(readable)}`;
  const content = options.context ? [{ type: "text", text: options.context }, { type: "text", text }] : text;
  const message = { type: "user", message: { role: "user", content } };
  return { argv, stdin: `${JSON.stringify(message)}\n` };
}
