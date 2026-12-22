import type { VimOperator } from "../types";
import { atLineEnd, firstNonBlank, isBlank, lineEnd, lineStart, nextChar } from "./text";

export interface Span {
  from: number;
  to: number;
  linewise: boolean;
}

const linesOf = (text: string, from: number, to: number): Span => ({ from: lineStart(text, from), to: lineEnd(text, to), linewise: true });

const inLeadingBlanks = (text: string, at: number): boolean => at <= firstNonBlank(text, at);

/** The text an operator covers, with Vim's `o_v` exceptions that turn some ranges linewise. */
export function operatorSpan(text: string, start: number, end: number, kind: "exclusive" | "inclusive" | "linewise", operator: VimOperator | null): Span {
  if (kind === "linewise") return linesOf(text, start, end);
  const severalLines = lineStart(text, start) !== lineStart(text, end);
  let to = kind === "inclusive" && !atLineEnd(text, end) ? nextChar(text, end) : end;
  if (kind === "exclusive" && severalLines && end === lineStart(text, end)) {
    if (inLeadingBlanks(text, start)) return linesOf(text, start, end - 1);
    to = end - 1;
  }
  if (operator === "d" && inLeadingBlanks(text, start) && text.slice(start, to).includes("\n")) {
    let rest = to;
    while (isBlank(text[rest])) rest += 1;
    if (atLineEnd(text, rest)) return linesOf(text, start, to);
  }
  return { from: start, to, linewise: false };
}

export function selectionSpan(text: string, anchor: number, cursor: number, linewise: boolean): Span {
  const low = Math.min(anchor, cursor);
  const high = Math.max(anchor, cursor);
  return linewise ? linesOf(text, low, high) : { from: low, to: nextChar(text, high), linewise: false };
}

export function shiftLines(text: string, { from, to }: Span, steps: number, width: number): string {
  const shifted = text
    .slice(from, to)
    .split("\n")
    .map((line) => {
      if (line === "") return line;
      const body = line.trimStart();
      const blanks = line.slice(0, line.length - body.length);
      const indent = Array.from(blanks).reduce((column, char) => (char === "\t" ? column + width - (column % width) : column + 1), 0);
      return " ".repeat(Math.max(0, indent + steps * width)) + body;
    });
  return text.slice(0, from) + shifted.join("\n") + text.slice(to);
}

/** Joins the lines of the range; the cursor lands where the last two met. */
export function joinLines(text: string, { from, to }: Span, spaced: boolean): { text: string; cursor: number } {
  const [first = "", ...rest] = text.slice(from, to).split("\n");
  let joined = first;
  let seam = joined.length;
  for (const line of rest) {
    const next = spaced ? line.replace(/^[ \t]+/, "") : line;
    const gap = spaced && next !== "" && !next.startsWith(")") && joined !== "" && !/[ \t]$/.test(joined) ? " " : "";
    seam = joined.length;
    joined += gap + next;
  }
  return { text: text.slice(0, from) + joined + text.slice(to), cursor: from + seam };
}

/** Removes whole lines with one of their breaks; the offset is where the next line starts. */
export function deleteLines(text: string, { from, to }: Span): { text: string; line: number } {
  if (to < text.length) return { text: text.slice(0, from) + text.slice(to + 1), line: from };
  const kept = text.slice(0, Math.max(0, from - 1));
  return { text: kept, line: lineStart(kept, kept.length) };
}

