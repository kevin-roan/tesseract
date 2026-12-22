import { BRACKETS, closingAfter, openingBefore } from "./brackets";
import { atLineEnd, isBlank, lineEnd, lineStart, moveLines, nextChar, previousChar } from "./text";
import { Walker, wordBack, wordEnd, wordEndBack, wordForward } from "./words";

export interface ObjectContext {
  text: string;
  at: number;
  /** Other end of the visual selection, or null outside visual mode. */
  anchor: number | null;
  count: number;
}

export interface ObjectResult {
  start: number;
  end: number;
  span: "exclusive" | "inclusive" | "linewise";
}

const QUOTES = "\"'`";
const ALIASES: Readonly<Record<string, string>> = { ")": "(", b: "(", "]": "[", "}": "{", B: "{", ">": "<" };

export const OBJECT_KEYS = "wWp\"'`()b[]{}B<>";

function wordObject({ text, at, anchor, count }: ObjectContext, around: boolean, big: boolean): ObjectResult | null {
  const walker = new Walker(text, at, big);
  let start = anchor ?? at;
  let left = count;
  let inclusive = true;
  let wantsBlanks = false;
  const toRunStart = () => {
    const kind = walker.kind;
    while (!walker.atLineStart) {
      walker.back();
      if (walker.kind !== kind) {
        walker.forward();
        break;
      }
    }
  };
  if (anchor === null || anchor === at) {
    toRunStart();
    start = walker.at;
    if ((walker.kind === 0) === around) {
      if (!wordEnd(walker, 1, true, true)) return null;
    } else {
      wordForward(walker, 1, true);
      if (walker.atLineStart) walker.backSkippingEnd();
      else walker.back();
      if (around) wantsBlanks = true;
    }
    left -= 1;
  }
  for (; left > 0; left -= 1) {
    inclusive = true;
    if (anchor !== null && walker.at < start) {
      if (walker.backSkippingEnd() === -1) return null;
      if (around !== (walker.kind !== 0)) {
        if (!wordBack(walker, 1, true)) return null;
      } else {
        if (!wordEndBack(walker, 1, true)) return null;
        walker.forwardSkippingEnd();
      }
    } else {
      if (walker.forwardSkippingEnd() === -1) return null;
      if (around !== (walker.kind === 0)) {
        if (!wordForward(walker, 1, true) && left > 1) return null;
        if (walker.atLineStart) inclusive = false;
        else walker.back();
      } else if (!wordEnd(walker, 1, true, true)) return null;
    }
  }
  if (wantsBlanks && (walker.kind !== 0 || (walker.atLineStart && !inclusive))) {
    const end = walker.at;
    walker.at = start;
    if (!walker.atLineStart) {
      walker.back();
      toRunStart();
      if (walker.kind === 0 && !walker.atLineStart) start = walker.at;
    }
    walker.at = end;
  }
  return { start, end: walker.at, span: inclusive ? "inclusive" : "exclusive" };
}

const isWhiteLine = (text: string, line: number): boolean => text.slice(line, lineEnd(text, line)).trim() === "";

function extendParagraphs({ text, at, anchor, count }: ObjectContext, around: boolean): ObjectResult | null {
  const direction = at < anchor! ? -1 : 1;
  let line = lineStart(text, at);
  for (let left = count; left > 0; left -= 1) {
    let next = moveLines(text, line, direction);
    if (next === null) return null;
    for (let part = 0; part < (around ? 2 : 1) && next !== null; part += 1) {
      const white = isWhiteLine(text, next);
      do {
        line = next;
        next = moveLines(text, line, direction);
      } while (next !== null && isWhiteLine(text, next) === white);
    }
  }
  return { start: anchor!, end: line, span: "linewise" };
}

function paragraphObject(context: ObjectContext, around: boolean): ObjectResult | null {
  const { text, at, anchor, count } = context;
  if (anchor !== null && lineStart(text, anchor) !== lineStart(text, at)) return extendParagraphs(context, around);
  let start = lineStart(text, at);
  const whiteInFront = isWhiteLine(text, start);
  const extendWhile = (line: number, direction: 1 | -1, white: boolean): number => {
    let edge = line;
    for (let next = moveLines(text, edge, direction); next !== null && isWhiteLine(text, next) === white; next = moveLines(text, edge, direction)) edge = next;
    return edge;
  };
  start = extendWhile(start, -1, whiteInFront);
  let end: number | null = whiteInFront ? extendWhile(start, 1, true) : null;
  let left = !around && whiteInFront ? count - 1 : count;
  for (; left > 0; left -= 1) {
    const next: number | null = end === null ? start : moveLines(text, end, 1);
    if (next === null) return null;
    const white = !around && isWhiteLine(text, next);
    end = extendWhile(next, 1, white);
    if (left === 1 && whiteInFront && around) break;
    if (around) {
      const after = moveLines(text, end, 1);
      if (after !== null && isWhiteLine(text, after)) end = extendWhile(after, 1, true);
    }
  }
  const last = end ?? start;
  if (around && !whiteInFront && !isWhiteLine(text, last)) start = extendWhile(start, -1, true);
  if (anchor !== null && anchor === start && last === lineStart(text, at) && start !== last) return extendParagraphs(context, around);
  return { start, end: last, span: "linewise" };
}

function nextQuote(text: string, from: number, end: number, quote: string, escapes: boolean): number {
  for (let index = from; index < end; index += 1) {
    if (escapes && text[index] === "\\") index += 1;
    else if (text[index] === quote) return index;
  }
  return -1;
}

function previousQuote(text: string, from: number, start: number, quote: string): number {
  let index = from;
  while (index > start) {
    index -= 1;
    let escapes = 0;
    while (index - escapes > start && text[index - escapes - 1] === "\\") escapes += 1;
    if (escapes % 2 === 1) index -= escapes;
    else if (text[index] === quote) return index;
  }
  return -1;
}

/** Offsets of the quotes around the cursor, or of the next pair on the line. */
export function quotePair(text: string, at: number, quote: string): { open: number; close: number } | null {
  const line = lineStart(text, at);
  const end = lineEnd(text, at);
  if (text[at] === quote) {
    for (let from = line; ; ) {
      const open = nextQuote(text, from, end, quote, false);
      if (open === -1 || open > at) return null;
      const close = nextQuote(text, open + 1, end, quote, true);
      if (close === -1) return null;
      if (at <= close) return { open, close };
      from = close + 1;
    }
  }
  let open = previousQuote(text, at, line, quote);
  if (open === -1) open = nextQuote(text, at, end, quote, false);
  if (open === -1) return null;
  const close = nextQuote(text, open + 1, end, quote, true);
  return close === -1 ? null : { open, close };
}

function quoteObject({ text, at, count }: ObjectContext, around: boolean, quote: string): ObjectResult | null {
  const pair = quotePair(text, at, quote);
  if (!pair) return null;
  let { open: start, close: end } = pair;
  if (!around) return count < 2 ? { start: start + 1, end, span: "exclusive" } : { start, end: end + 1, span: "exclusive" };
  end += 1;
  if (isBlank(text[end])) while (isBlank(text[end])) end += 1;
  else while (start > lineStart(text, at) && isBlank(text[start - 1])) start -= 1;
  return { start, end, span: "exclusive" };
}

export function bracketPair(text: string, at: number, open: string, count: number): { open: number; close: number } | null {
  let from = text[at] === open ? at + 1 : at;
  let found: number | null = null;
  for (let left = count; left > 0; left -= 1) {
    const outer = openingBefore(text, from, open);
    if (outer === null) return null;
    found = outer;
    from = outer;
  }
  if (found === null) return null;
  const close = closingAfter(text, found, open);
  return close === null ? null : { open: found, close };
}

function inIndent(text: string, at: number): boolean {
  return !atLineEnd(text, at) && text.slice(lineStart(text, at), nextChar(text, at)).trim() === "";
}

const skipBreakForward = (text: string, at: number): number => {
  const next = nextChar(text, at);
  return text[next] === "\n" && next > lineStart(text, next) ? next + 1 : next;
};

const skipBreakBack = (text: string, at: number): number => {
  const previous = previousChar(text, at);
  return text[previous] === "\n" && previous > lineStart(text, previous) ? previousChar(text, previous) : previous;
};

function innerBlock(text: string, pair: { open: number; close: number }, open: string): ObjectResult {
  const start = skipBreakForward(text, pair.open);
  let startsLine = pair.close === lineStart(text, pair.close);
  let end = skipBreakBack(text, pair.close);
  if (open === "{") {
    while (inIndent(text, end)) {
      startsLine = true;
      const wasLineStart = end === lineStart(text, end);
      end = skipBreakBack(text, end);
      if (wasLineStart) break;
    }
  }
  if (startsLine) return { start, end: Math.max(start, skipBreakForward(text, end)), span: "exclusive" };
  return start <= end ? { start, end, span: "inclusive" } : { start, end: start, span: "exclusive" };
}

function blockObject({ text, at, anchor, count }: ObjectContext, around: boolean, open: string): ObjectResult | null {
  const selecting = anchor !== null && anchor !== at;
  const low = selecting ? Math.min(anchor, at) : at;
  const high = selecting ? Math.max(anchor, at) : at;
  let from = low;
  if (!selecting && open === "{") while (inIndent(text, from)) from = nextChar(text, from);
  let pair = selecting ? enclosing(text, from, open, count) : (bracketPair(text, from, open, count) ?? followingPair(text, from, open, count));
  while (pair) {
    const result = around ? ({ start: pair.open, end: pair.close, span: "inclusive" } as const) : innerBlock(text, pair, open);
    if (!selecting || result.start < low || result.end > high) return result;
    pair = enclosing(text, pair.open, open, 1);
  }
  return null;
}

function enclosing(text: string, at: number, open: string, count: number): { open: number; close: number } | null {
  const found = openingBefore(text, at, open);
  return found === null ? null : bracketPair(text, found, open, count);
}

/** Outside any pair the next one is taken, like Neovim does. */
export function followingPair(text: string, at: number, open: string, count = 1): { open: number; close: number } | null {
  const next = count === 1 ? text.indexOf(open, at) : -1;
  return next === -1 ? null : bracketPair(text, next, open, 1);
}

export function selectObject(object: string, around: boolean, context: ObjectContext): ObjectResult | null {
  const name = ALIASES[object] ?? object;
  if (name === "w" || name === "W") return wordObject(context, around, name === "W");
  if (name === "p") return paragraphObject(context, around);
  if (QUOTES.includes(name)) return quoteObject(context, around, name);
  return name in BRACKETS ? blockObject(context, around, name) : null;
}
