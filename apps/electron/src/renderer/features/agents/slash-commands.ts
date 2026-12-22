import { ApiError, type FetchLike, type TesseractClient } from "@tesseract/client";
import { ClaudeCommandListSchema, errorCodeForStatus, restPaths, type ClaudeCommand } from "@tesseract/protocol";
import type { SlashCommand } from "../../components/Composer";
import { CLEAR_COMMAND, NEW_WINDOW_COMMAND, SLASH_PREFIX } from "./constants";
import { CLEAR_LABELS, NEW_WINDOW_LABELS, SLASH_TAG_LABELS } from "./labels";

export function slashTag(command: ClaudeCommand): string {
  return command.source === "project" || command.source === "user" ? SLASH_TAG_LABELS[command.source] : SLASH_TAG_LABELS[command.kind];
}

export function toSlashCommands(commands: readonly ClaudeCommand[]): SlashCommand[] {
  return commands.map((command) => ({
    command: `${SLASH_PREFIX}${command.name}`,
    description: command.description || undefined,
    tag: slashTag(command),
    ...(command.kind === "skill" ? { skill: true } : {}),
  }));
}

const APP_COMMANDS = {
  clear: { command: CLEAR_COMMAND, description: CLEAR_LABELS.description, tag: SLASH_TAG_LABELS.app },
  newWindow: { command: NEW_WINDOW_COMMAND, description: NEW_WINDOW_LABELS.description, tag: SLASH_TAG_LABELS.app },
} satisfies Record<string, SlashCommand>;

/** Commands the app handles itself, merged into Claude's list by name: `/new` everywhere, `/clear` in a conversation. */
export function withAppCommands(commands: readonly SlashCommand[], conversation = false): SlashCommand[] {
  const own = conversation ? [APP_COMMANDS.clear, APP_COMMANDS.newWindow] : [APP_COMMANDS.newWindow];
  const names = new Set(own.map((entry) => entry.command));
  return [...commands.filter((entry) => !names.has(entry.command)), ...own].sort((a, b) => a.command.localeCompare(b.command));
}

/** The prompt of `/new <prompt>`, or null when the text is something else. */
export function newWindowPrompt(text: string): string | null {
  const match = /^\/new(?:\s+([\s\S]*))?$/i.exec(text.trim());
  const prompt = match?.[1]?.trim() ?? "";
  return match && prompt ? prompt : null;
}

export function isClearCommand(text: string): boolean {
  return text.trim().toLowerCase() === CLEAR_COMMAND;
}

export async function fetchClaudeCommands(client: TesseractClient, fetch: FetchLike, projectId: string | null | undefined, signal: AbortSignal): Promise<ClaudeCommand[]> {
  const path = restPaths.claudeCommands(projectId ? { projectId } : undefined);
  const response = await fetch(client.httpUrl(path), { method: "GET", headers: { Accept: "application/json", ...client.authHeaders() }, signal });
  if (!response.ok) throw new ApiError(response.status, errorCodeForStatus(response.status), response.statusText);
  return ClaudeCommandListSchema.parse(JSON.parse(await response.text()));
}
