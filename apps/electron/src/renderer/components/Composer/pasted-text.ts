import { PASTE_COLLAPSE } from "./constants";
import { COMPOSER_LABELS, formatLabel } from "./labels";

export interface TextEdit {
  text: string;
  caret: number;
}

const TOKEN = /\[Pasted \d+ (?:lines|characters)(?: #\d+)?\]/g;

/** Full text behind each token. Shared by the window's composers, since a draft outlives the composer showing it. */
const pastes = new Map<string, string>();

const lineCount = (text: string): number => text.replace(/\n+$/, "").split("\n").length;

export function isLongPaste(text: string): boolean {
  return lineCount(text) > PASTE_COLLAPSE.maxLines || text.length > PASTE_COLLAPSE.maxChars;
}

function tokenFor(content: string): string {
  const lines = lineCount(content);
  const label =
    lines > PASTE_COLLAPSE.maxLines
      ? formatLabel(COMPOSER_LABELS.pastedLines, { count: String(lines) })
      : formatLabel(COMPOSER_LABELS.pastedChars, { count: String(content.length) });
  let token = `[${label}]`;
  for (let copy = 2; pastes.has(token) && pastes.get(token) !== content; copy += 1) token = `[${label} #${copy}]`;
  pastes.set(token, content);
  return token;
}

/** Puts a long paste in the text as a token; pasting the same text again opens that token up for editing. */
export function pasteCollapsed(text: string, start: number, end: number, pasted: string): TextEdit | null {
  const content = pasted.replace(/\r\n?/g, "\n");
  if (!isLongPaste(content)) return null;
  const token = tokenFor(content);
  const existing = text.indexOf(token);
  const range = existing === -1 ? { start, end, insert: token } : { start: existing, end: existing + token.length, insert: content };
  const before = text.slice(0, range.start) + range.insert;
  return { text: before + text.slice(range.end), caret: before.length };
}

export function expandPastedText(text: string): string {
  return text.replace(TOKEN, (token) => pastes.get(token) ?? token);
}

/** Backspace or Delete next to a token removes all of it, so no half token is left to be sent. */
export function deletePastedToken(text: string, caret: number, key: string): TextEdit | null {
  for (const match of text.matchAll(TOKEN)) {
    const start = match.index;
    const end = start + match[0].length;
    const hit = key === "Backspace" ? caret > start && caret <= end : key === "Delete" && caret >= start && caret < end;
    if (hit && pastes.has(match[0])) return { text: text.slice(0, start) + text.slice(end), caret: start };
  }
  return null;
}
