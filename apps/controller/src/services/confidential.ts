import { REDACTED } from "@tesseract/protocol";

export type ConfidentialProjects = { isConfidential(projectId: string): boolean };

/** Turns off the claude.ai connectors (Projects, Artifacts, Docs, Drive, …) in a confidential project's Claude. */
export const CONFIDENTIAL_CLAUDE_ENV: Readonly<Record<string, string>> = { ENABLE_CLAUDEAI_MCP_SERVERS: "false" };

/** Appended to Claude's system prompt (`--append-system-prompt`) in a confidential project. */
export function confidentialPrompt(projectId: string): string {
  return `CONFIDENTIALITY MODE: this project is highly confidential. Refer to it only as "${projectId}".

Never reveal, repeat or write down anything that identifies it, including:
- the real project, product, company, client or repository name
- names, usernames, emails or handles of authors, committers or other people
- git remote URLs, repository links, hostnames, domains, IPs, API or base URLs, endpoints
- API keys, tokens, passwords, secrets, private keys, connection strings, .env values

This applies to everything you write: chat replies, summaries, titles, commit messages, PR or issue text, code comments, docs, logs, test fixtures and terminal output you quote. Write ${REDACTED} in place of any such detail. If a task can't be done without exposing one, stop and ask the user instead.

Do not send project content to any outside service. Do not create claude.ai Projects, Artifacts, Docs or any other shared or published resource, and do not use claude.ai connectors or other MCP tools that publish, share or upload. \`tesseract-controller share\` is disabled. Do not print secrets when reading files: say that a value exists, never what it is.`;
}

/** Claude Code args for a confidential project: the prompt, and no MCP servers but the ones passed on the command line (none). */
export function confidentialClaudeArgs(projectId: string): string[] {
  return ["--append-system-prompt", confidentialPrompt(projectId), "--strict-mcp-config"];
}

const SECRET_PATTERNS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  /\bsk-[A-Za-z0-9_-]{20,}/g,
  /\b(?:ghp|gho|ghs|ghu|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
];
const SECRET_ASSIGNMENT = /\b([A-Za-z0-9_]*(?:api[_-]?key|secret|token|passw(?:or)?d|credential)[A-Za-z0-9_]*["']?\s*[:=]\s*["']?)([^\s"'`,;]{8,})/gi;

/** `text` with emails, keys, tokens and `SECRET=value` values replaced by `REDACTED`, for a confidential project's git views. */
export function redactSecrets(text: string): string {
  let redacted = text;
  for (const pattern of SECRET_PATTERNS) redacted = redacted.replace(pattern, REDACTED);
  return redacted.replace(SECRET_ASSIGNMENT, (match, key: string, value: string) => (value === REDACTED ? match : `${key}${REDACTED}`));
}
