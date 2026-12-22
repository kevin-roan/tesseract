import type { VimFind, VimKeyArgument } from "../types";
import { matchBracket } from "./brackets";
import { atColumn, atLineEnd, clampToLine, countLines, firstNonBlank, isBlank, isEmptyLine, lineEnd, lineStart, moveLines, nextChar, previousChar } from "./text";
import { Walker, wordBack, wordEnd, wordEndBack, wordForward } from "./words";

export interface MotionContext {
  text: string;
  at: number;
  count: number | null;
  column: number;
  visual: boolean;
  /** The motion is the target of an operator. */
  operator: boolean;
  /** The operator is `c`: `cw` acts like `ce`. */
  change: boolean;
  lastFind: VimFind | null;
}

export interface MotionResult {
  at: number;
  span: "exclusive" | "inclusive" | "linewise";
  /** Column for `j`/`k` to keep; the landing column when missing. */
  column?: number;
}

function settle(context: MotionContext, at: number, span: MotionResult["span"]): MotionResult {
  if (context.visual || !atLineEnd(context.text, at) || at === lineStart(context.text, at)) return { at, span };
  return { at: previousChar(context.text, at), span: "inclusive" };
}

function moveRight(context: MotionContext, count: number): MotionResult {
  const { text, visual, operator } = context;
  let at = context.at;
  for (let left = count; left > 0; left -= 1) {
    if (atLineEnd(text, at)) break;
    const next = nextChar(text, at);
    if (!visual && atLineEnd(text, next)) return { at, span: operator ? "inclusive" : "exclusive" };
    at = next;
  }
  return { at, span: "exclusive" };
}

function moveLeft({ text, at }: MotionContext, count: number): MotionResult {
  const start = lineStart(text, at);
  let position = at;
  for (let left = count; left > 0 && position > start; left -= 1) position = previousChar(text, position);
  return { at: position, span: "exclusive" };
}

function toLine(context: MotionContext, line: number): MotionResult {
  return { at: atColumn(context.text, line, context.column, context.visual), span: "linewise", column: context.column };
}

function moveVertically(context: MotionContext, count: number): MotionResult | null {
  const line = moveLines(context.text, context.at, count);
  return line === null ? null : toLine(context, line);
}

function moveToLineEnd(context: MotionContext, count: number): MotionResult | null {
  const line = count > 1 ? moveLines(context.text, context.at, count - 1) : lineStart(context.text, context.at);
  if (line === null) return null;
  return { at: atColumn(context.text, line, Infinity, context.visual), span: "inclusive", column: Infinity };
}

function moveWord(context: MotionContext, big: boolean, count: number): MotionResult | null {
  const walker = new Walker(context.text, context.at, big);
  if (context.change && !atLineEnd(context.text, context.at) && !isBlank(context.text[context.at])) {
    wordEnd(walker, count, true, false);
    return settle(context, walker.at, "inclusive");
  }
  wordForward(walker, count, context.operator);
  return settle(context, walker.at, "exclusive");
}

function moveParagraph({ text, at }: MotionContext, direction: 1 | -1, count: number): MotionResult | null {
  let line = lineStart(text, at);
  for (let left = count; left > 0; left -= 1) {
    let skipped = false;
    for (let first = true; ; first = false) {
      const empty = isEmptyLine(text, line);
      if (!empty) skipped = true;
      if (!first && skipped && empty) break;
      const next = moveLines(text, line, direction);
      if (next === null) {
        if (left > 1) return null;
        break;
      }
      line = next;
    }
  }
  const end = lineEnd(text, line);
  if (direction === 1 && end === text.length && end > line) return { at: previousChar(text, end), span: "inclusive" };
  return { at: line, span: "exclusive" };
}

export function findInLine(text: string, at: number, { char, forward, till }: VimFind, count: number, repeated: boolean): MotionResult | null {
  const start = lineStart(text, at);
  if (forward && atLineEnd(text, at)) return null;
  let stop = !(repeated && till && count === 1);
  let position = at;
  for (let left = count; left > 0; ) {
    if (!forward && position === start) return null;
    position = forward ? nextChar(text, position) : previousChar(text, position);
    if (forward && atLineEnd(text, position)) return null;
    if (stop && text.slice(position, nextChar(text, position)) === char) left -= 1;
    stop = true;
  }
  if (till) position = forward ? previousChar(text, position) : nextChar(text, position);
  return { at: position, span: forward ? "inclusive" : "exclusive" };
}

export function findTarget({ name, char }: VimKeyArgument): VimFind | null {
  return char === undefined ? null : { char, forward: name === "f" || name === "t", till: name === "t" || name === "T" };
}

function repeatFind(context: MotionContext, count: number, reverse: boolean): MotionResult | null {
  const last = context.lastFind;
  if (!last) return null;
  return findInLine(context.text, context.at, reverse ? { ...last, forward: !last.forward } : last, count, true);
}

export function runMotion(motion: VimKeyArgument, context: MotionContext): MotionResult | null {
  const { text, at, operator } = context;
  const { name } = motion;
  const count = context.count ?? 1;
  switch (name) {
    case "h":
      return moveLeft(context, count);
    case "l":
      return moveRight(context, count);
    case "j":
      return moveVertically(context, count);
    case "k":
      return moveVertically(context, -count);
    case "0":
      return { at: lineStart(text, at), span: "exclusive" };
    case "^":
      return { at: context.visual ? firstNonBlank(text, at) : clampToLine(text, firstNonBlank(text, at)), span: "exclusive" };
    case "$":
      return moveToLineEnd(context, count);
    case "w":
    case "W":
      return moveWord(context, name === "W", count);
    case "e":
    case "E": {
      const walker = new Walker(text, at, name === "E");
      wordEnd(walker, count, false, false);
      return settle(context, walker.at, "inclusive");
    }
    case "b":
    case "B": {
      const walker = new Walker(text, at, name === "B");
      return wordBack(walker, count, false) || (!operator && walker.at !== at) ? { at: walker.at, span: "exclusive" } : null;
    }
    case "ge":
    case "gE": {
      const walker = new Walker(text, at, name === "gE");
      return wordEndBack(walker, count, false) || (!operator && walker.at !== at) ? settle(context, walker.at, "inclusive") : null;
    }
    case "G":
      return toLine(context, moveLines(text, 0, (context.count ?? countLines(text)) - 1) ?? 0);
    case "gg":
      return toLine(context, moveLines(text, 0, count - 1) ?? 0);
    case "f":
    case "t":
    case "F":
    case "T":
      return findInLine(text, at, findTarget(motion)!, count, false);
    case ";":
      return repeatFind(context, count, false);
    case ",":
      return repeatFind(context, count, true);
    case "{":
      return moveParagraph(context, -1, count);
    case "}":
      return moveParagraph(context, 1, count);
    case "%": {
      if (context.count !== null) {
        const line = moveLines(text, 0, Math.ceil((Math.min(count, 100) * countLines(text)) / 100) - 1) ?? 0;
        return { at: clampToLine(text, firstNonBlank(text, line)), span: "linewise" };
      }
      const match = matchBracket(text, at);
      return match === null ? null : { at: match, span: "inclusive" };
    }
    default:
      return null;
  }
}
