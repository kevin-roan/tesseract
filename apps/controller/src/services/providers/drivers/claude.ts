import { CLAUDE_EFFORTS, type ProviderAuth } from "@tesseract/protocol";
import { AgentStreamParser } from "../../agent-stream";
import { claudeArgs } from "../../claude-args";
import { CLAUDE_MODELS } from "../claude-models";
import { asString, findJson, isObject, type Json } from "../json";
import type { AgentDriver } from "../types";

const title = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function authLabel(status: Json): string | null {
  const plan = asString(status.subscriptionType);
  if (plan && /^[a-z]{1,20}$/i.test(plan)) return `Claude ${title(plan)}`;
  if (/api[_-]?key/i.test(asString(status.authMethod) ?? "")) return "API key";
  return null;
}

/** `claude auth status --json` also has the account's email and organization, which stay here. */
export function parseClaudeAuth(stdout: string): ProviderAuth {
  const status = findJson(stdout);
  if (!isObject(status) || typeof status.loggedIn !== "boolean") return { state: "unknown", label: null };
  return status.loggedIn ? { state: "signed_in", label: authLabel(status) } : { state: "signed_out", label: null };
}

export const claudeDriver: AgentDriver = {
  agent: "claude",
  interactive: true,
  takesEffort: true,
  knownModels: CLAUDE_MODELS,
  knownEfforts: CLAUDE_EFFORTS,

  command(run) {
    const options = run.claude ?? { permissionMode: run.mode, hookArgs: [] };
    const { argv, stdin } = claudeArgs(run.prompt, options.permissionMode, {
      resumeSessionId: run.resumeSessionId,
      forkSession: run.forkSession,
      forkAt: run.forkAt,
      model: run.model,
      effort: run.effort,
      attachments: run.attachments,
      uploadsDir: run.uploadsDir,
      context: options.context,
      confidential: options.confidential,
      unattended: options.unattended,
    });
    // Launch arguments could add MCP servers or plugins, which a confidential project must not have.
    const launchArgs = options.confidential === undefined ? run.launchArgs : [];
    return { argv: [...launchArgs, ...options.hookArgs, ...argv], stdin };
  },

  parser: () => new AgentStreamParser(),

  async probe({ exec }) {
    const status = await exec(["auth", "status", "--json"]);
    return { auth: parseClaudeAuth(status.stdout), models: [...CLAUDE_MODELS], defaultEfforts: [...CLAUDE_EFFORTS] };
  },
};
