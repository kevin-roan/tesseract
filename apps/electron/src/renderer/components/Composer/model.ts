export type AttachKind = "files" | "images" | "paste";

export interface SlashCommand {
  command: string;
  description?: string;
  tag?: string;
  skill?: boolean;
}

export interface FileMentions {
  paths: readonly string[];
  /** Shown instead of paths, e.g. when there is no project to search. */
  message: string | null;
  /** The text after `@` while a mention is typed, null otherwise. */
  search(query: string | null): void;
}

export interface ComposerHint {
  id: string;
  label: string;
  insert: string;
  description?: string;
  tag?: string;
  redact?: boolean;
}

export interface HintToken {
  kind: "skill" | "file";
  query: string;
  start: number;
  end: number;
}

export type SlashHintsPlacement = "above" | "below";

export interface SubmitState {
  text: string;
  hasAttachments?: boolean;
  busy?: boolean;
  locked?: boolean;
  attachmentsBlocked?: boolean;
}

export function canSubmitComposer({ text, hasAttachments = false, busy = false, locked = false, attachmentsBlocked = false }: SubmitState): boolean {
  return (text.trim() !== "" || hasAttachments) && !busy && !locked && !attachmentsBlocked;
}

export interface KeyLike {
  key: string;
  shiftKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
}

export function isSubmitKey(event: KeyLike): boolean {
  if (event.isComposing || event.keyCode === 229) return false;
  return event.key === "Enter" && !event.shiftKey;
}

const SLASH_QUERY = /^\/(\S*)$/;

export function slashQuery(text: string): string | null {
  const match = SLASH_QUERY.exec(text);
  return match ? (match[1] ?? "").toLowerCase() : null;
}

export function matchSlashCommands(text: string, commands: readonly SlashCommand[], limit: number): SlashCommand[] {
  const query = slashQuery(text);
  if (query === null) return [];
  const normalized = (command: string) => command.replace(/^\//, "").toLowerCase();
  return commands.filter((entry) => normalized(entry.command).startsWith(query)).slice(0, limit);
}

export function commandHint({ command, description, tag }: SlashCommand): ComposerHint {
  const name = `/${command.replace(/^\//, "")}`;
  return { id: name, label: name, insert: name, description, tag };
}

const HINT_TOKEN = /(?:^|\s)(?:\$([A-Za-z][\w:.-]*)?|@([^\s@]*))$/;

/** The `$skill` or `@file` being typed right before `caret`. */
export function hintToken(text: string, caret: number): HintToken | null {
  const match = HINT_TOKEN.exec(text.slice(0, caret));
  if (!match || /^\S/.test(text.slice(caret))) return null;
  const file = match[2];
  const query = file ?? match[1] ?? "";
  return { kind: file === undefined ? "skill" : "file", query, start: caret - query.length - 1, end: caret };
}

export function matchSkills(query: string, commands: readonly SlashCommand[], limit: number): SlashCommand[] {
  const skills = commands.filter((entry) => entry.skill);
  const needle = query.toLowerCase();
  const starts = skills.filter((entry) => entry.command.replace(/^\//, "").toLowerCase().startsWith(needle));
  const contains = skills.filter((entry) => !starts.includes(entry) && entry.command.toLowerCase().includes(needle));
  return [...starts, ...contains].slice(0, limit);
}

export function fileHint(path: string): ComposerHint {
  const slash = path.lastIndexOf("/");
  return {
    id: path,
    label: path.slice(slash + 1),
    insert: /\s/.test(path) ? `@"${path}"` : `@${path}`,
    description: slash > 0 ? path.slice(0, slash) : undefined,
    redact: true,
  };
}

export function insertHint(text: string, range: { start: number; end: number }, insert: string): { text: string; caret: number } {
  const before = `${text.slice(0, range.start)}${insert} `;
  return { text: `${before}${text.slice(range.end).replace(/^ /, "")}`, caret: before.length };
}

export function clampHeight(content: number, min: number, max: number): number {
  return Math.min(Math.max(content, min), max);
}

export function wrapIndex(index: number, length: number): number {
  if (length === 0) return 0;
  return ((index % length) + length) % length;
}

export function middleEllipsis(text: string, max: number): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const keep = max - 1;
  const head = Math.ceil(keep / 2);
  return `${chars.slice(0, head).join("")}…${chars.slice(chars.length - (keep - head)).join("")}`;
}
