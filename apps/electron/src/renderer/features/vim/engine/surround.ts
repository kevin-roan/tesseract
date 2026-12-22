import { BRACKETS } from "./brackets";
import { bracketPair, followingPair, quotePair } from "./objects";
import { lineEnd, lineStart, nextChar } from "./text";

const ALIASES: Readonly<Record<string, string>> = { a: ">", b: ")", B: "}", r: "]" };
const QUOTES = ['"', "'", "`"] as const;
const GROUPS: Readonly<Record<string, readonly string[]>> = { q: QUOTES, s: ["}", "]", ")", ">", ...QUOTES] };
const OPENING: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(BRACKETS).map(([open, close]) => [close, open]));

export interface Surround {
  open: { from: number; to: number };
  close: { from: number; to: number };
}

/** An opening bracket adds inner spaces, a closing one does not. */
export function delimiters(char: string): { before: string; after: string } {
  const key = ALIASES[char] ?? char;
  if (key in BRACKETS) return { before: `${key} `, after: ` ${BRACKETS[key]}` };
  return { before: OPENING[key] ?? key, after: key };
}

function precedingPair(text: string, at: number, bracket: string): { open: number; close: number } | null {
  for (let close = text.lastIndexOf(BRACKETS[bracket]!, at); close > 0; close = text.lastIndexOf(BRACKETS[bracket]!, close - 1)) {
    const pair = bracketPair(text, close, bracket, 1);
    if (pair) return pair;
  }
  return null;
}

function precedingQuotes(text: string, at: number, quote: string): { open: number; close: number } | null {
  const line = lineStart(text, at);
  const last = text.slice(line, at).lastIndexOf(quote);
  return last === -1 ? null : quotePair(text, line + last, quote);
}

function findOne(text: string, at: number, key: string): Surround | null {
  const bracket = key in BRACKETS ? key : OPENING[key];
  if (bracket) {
    const pair = bracketPair(text, at, bracket, 1) ?? followingPair(text, at, bracket) ?? precedingPair(text, at, bracket);
    if (!pair) return null;
    const spaced = key === bracket;
    const to = pair.open + (spaced && text[pair.open + 1] === " " ? 2 : 1);
    const from = pair.close - (spaced && text[pair.close - 1] === " " && pair.close - 1 >= to ? 1 : 0);
    return { open: { from: pair.open, to }, close: { from, to: pair.close + 1 } };
  }
  const pair = quotePair(text, at, key) ?? precedingQuotes(text, at, key);
  return pair && { open: { from: pair.open, to: nextChar(text, pair.open) }, close: { from: pair.close, to: nextChar(text, pair.close) } };
}

export function findSurround(text: string, at: number, char: string): Surround | null {
  const found = (GROUPS[char] ?? [ALIASES[char] ?? char]).map((key) => findOne(text, at, key)).filter((pair) => pair !== null);
  const inside = found.filter(({ open, close }) => open.from <= at && at < close.to);
  if (inside.length > 0) return inside.reduce((best, pair) => (pair.open.from > best.open.from ? pair : best));
  return found.length === 0 ? null : found.reduce((best, pair) => (pair.open.from < best.open.from ? pair : best));
}

/** Swaps the delimiters; next to a line break they get no inner space. */
export function changeSurround(text: string, { open, close }: Surround, before: string, after: string): string {
  const inside = text.slice(open.to, close.from);
  const trailing = /^[ \t]*(?=\n)/.exec(inside)?.[0];
  const startsLine = /\n[ \t]*$/.test(inside);
  const body = trailing === undefined ? inside : inside.slice(trailing.length);
  return text.slice(0, open.from) + (trailing === undefined ? before : before.trimEnd()) + body + (startsLine ? after.trimStart() : after) + text.slice(close.to);
}

export function deleteSurround(text: string, { open, close }: Surround): string {
  return text.slice(0, open.from) + text.slice(open.to, close.from) + text.slice(close.to);
}

/** Delimiters hug the text: blanks at both ends of the range stay outside. */
export function addSurround(text: string, from: number, to: number, char: string): { text: string; cursor: number } {
  const { before, after } = delimiters(char);
  let start = from;
  let end = to;
  while (start < lineEnd(text, from) && /\s/.test(text[start]!)) start += 1;
  while (end > lineStart(text, to) && /\s/.test(text[end - 1]!)) end -= 1;
  if (start > end) return { text, cursor: from };
  return { text: text.slice(0, start) + before + text.slice(start, end) + after + text.slice(end), cursor: start };
}

export function addSurroundLines(text: string, from: number, to: number, char: string): { text: string; cursor: number } {
  const { before, after } = delimiters(char);
  return { text: `${text.slice(0, from)}${before.trimEnd()}\n${text.slice(from, to)}\n${after.trimStart()}${text.slice(to)}`, cursor: from };
}
