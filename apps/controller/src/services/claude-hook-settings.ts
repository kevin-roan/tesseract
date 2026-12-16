import type { Config } from "../config";
import { selfCommand } from "../core/self-command";

/** The Claude Code events `tesseract-controller hook` turns into inbox items (see `ClaudeHookService`). */
export const CLAUDE_HOOK_EVENTS = ["Notification", "Stop", "StopFailure", "UserPromptSubmit"] as const;

const HOOK_TIMEOUT_S = 5;
const GUARD_TIMEOUT_S = 15;

const shellQuote = (value: string): string => `'${value.replaceAll("'", `'\\''`)}'`;

/** The hook command line: the env `tesseract-controller hook` needs to find this controller, then the binary itself. */
export function hostHookCommand(config: Pick<Config, "workspace" | "host" | "port" | "tokenFile">, command: readonly string[] = selfCommand()): string {
  const env = {
    TESSERACT_WORKSPACE: config.workspace,
    TESSERACT_HOST: config.host,
    TESSERACT_PORT: String(config.port),
    TESSERACT_TOKEN_FILE: config.tokenFile,
  };
  return [...Object.entries(env).map(([name, value]) => `${name}=${shellQuote(value)}`), ...command.map(shellQuote), "hook"].join(" ");
}

/** The `PreToolUse` command that keeps a confidential project's identifying details out of outbound calls. */
export function guardHookCommand(pseudonym: string, command: readonly string[] = selfCommand()): string {
  return [...command, "guard", "--as", pseudonym].map(shellQuote).join(" ");
}

/**
 * Claude Code args that install the inbox hooks. The sandbox image ships them in Claude Code's managed settings; on
 * the host (direct access) nothing does, so without these no `needs_input`/`permission` items (nor their pushes) exist.
 * `confidential` (the project's pseudonym) adds the `PreToolUse` guard on both runtimes.
 */
export function claudeHookArgs(
  config: Pick<Config, "runtime" | "workspace" | "host" | "port" | "tokenFile">,
  command: readonly string[] = selfCommand(),
  confidential: string | null = null,
): string[] {
  const hooks: Record<string, unknown> = {};
  if (config.runtime === "host") {
    const entry = [{ hooks: [{ type: "command", command: hostHookCommand(config, command), timeout: HOOK_TIMEOUT_S }] }];
    for (const event of CLAUDE_HOOK_EVENTS) hooks[event] = entry;
  }
  if (confidential !== null) hooks.PreToolUse = guardHookSettings(confidential, command).PreToolUse;
  return Object.keys(hooks).length > 0 ? ["--settings", JSON.stringify({ hooks })] : [];
}

/** `hooks` settings with only the confidential guard, for Claude started outside a controller (the host shell). */
export function guardHookSettings(pseudonym: string, command: readonly string[] = selfCommand()): { PreToolUse: unknown[] } {
  return { PreToolUse: [{ matcher: "*", hooks: [{ type: "command", command: guardHookCommand(pseudonym, command), timeout: GUARD_TIMEOUT_S }] }] };
}
