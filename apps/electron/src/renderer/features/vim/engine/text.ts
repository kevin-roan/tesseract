const EXTENDER = /^[\p{M}\u200d\ufe0e\ufe0f\u{1f3fb}-\u{1f3ff}]/u;
const WORD = /^[\p{L}\p{N}_]/u;
const FIRST_COMPLEX_UNIT = 0x300;
const JOINER = "\u200d";
const SCRIPTS = [/^\p{Script=Han}/u, /^\p{Script=Hiragana}/u, /^\p{Script=Katakana}/u, /^\p{Script=Hangul}/u];

export const isBlank = (char: string | undefined): boolean => char === " " || char === "\t";

export function atLineEnd(text: string, at: number): boolean {
  return at >= text.length || text[at] === "\n";
}

export function lineStart(text: string, at: number): number {
  return at <= 0 ? 0 : text.lastIndexOf("\n", at - 1) + 1;
}

export function lineEnd(text: string, at: number): number {
  const end = text.indexOf("\n", at);
  return end === -1 ? text.length : end;
}

export const isEmptyLine = (text: string, at: number): boolean => lineStart(text, at) === lineEnd(text, at);

function codePointLength(text: string, at: number): number {
  return (text.codePointAt(at) ?? 0) > 0xffff ? 2 : 1;
}

/** Offset after the character at `at`, keeping combining marks and joined emoji together. */
export function nextChar(text: string, at: number): number {
  if (at >= text.length) return text.length;
  let end = at + codePointLength(text, at);
  if (text[at] === "\n") return end;
  while (end < text.length && text.charCodeAt(end) >= FIRST_COMPLEX_UNIT && (text[end - 1] === JOINER || EXTENDER.test(text.slice(end, end + 2)))) {
    end += codePointLength(text, end);
  }
  return end;
}

function codePointBefore(text: string, at: number): number {
  const low = text.charCodeAt(at - 1);
  return at > 1 && low >= 0xdc00 && low <= 0xdfff ? at - 2 : at - 1;
}

export function previousChar(text: string, at: number): number {
  if (at <= 0) return 0;
  let start = codePointBefore(text, at);
  while (start > 0 && text[start - 1] !== "\n" && text.charCodeAt(start) >= FIRST_COMPLEX_UNIT && (text[start - 1] === JOINER || EXTENDER.test(text.slice(start, start + 2)))) {
    start = codePointBefore(text, start);
  }
  return start;
}

export function firstNonBlank(text: string, at: number): number {
  let index = lineStart(text, at);
  while (isBlank(text[index])) index += 1;
  return index;
}

/** Normal mode cannot rest on the line break, except on an empty line. */
export function clampToLine(text: string, at: number): number {
  const position = Math.min(Math.max(at, 0), text.length);
  return atLineEnd(text, position) && position > lineStart(text, position) ? previousChar(text, position) : position;
}

export function columnOf(text: string, at: number): number {
  let column = 0;
  for (let index = lineStart(text, at); index < at; index = nextChar(text, index)) column += 1;
  return column;
}

export function atColumn(text: string, line: number, column: number, pastEnd: boolean): number {
  const end = lineEnd(text, line);
  let index = lineStart(text, line);
  if (column === Infinity) index = end;
  else for (let left = column; left > 0 && index < end; left -= 1) index = nextChar(text, index);
  return pastEnd ? index : clampToLine(text, index);
}

/** Start of the line `count` lines away, stopping at the edges, or null when there is no line that way. */
export function moveLines(text: string, at: number, count: number): number | null {
  const origin = lineStart(text, at);
  let line = origin;
  for (let left = Math.abs(count); left > 0; left -= 1) {
    if (count > 0) {
      const end = lineEnd(text, line);
      if (end === text.length) break;
      line = end + 1;
    } else {
      if (line === 0) break;
      line = lineStart(text, line - 1);
    }
  }
  return line === origin && count !== 0 ? null : line;
}

export function countLines(text: string): number {
  let lines = 1;
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) lines += 1;
  return lines;
}

/** Vim's character class: blanks and line ends 0, punctuation 1, word characters 2 and up. */
export function classAt(text: string, at: number, big: boolean): number {
  if (atLineEnd(text, at) || isBlank(text[at])) return 0;
  if (big) return 1;
  const char = String.fromCodePoint(text.codePointAt(at)!);
  if (!WORD.test(char)) return 1;
  if (char.charCodeAt(0) < FIRST_COMPLEX_UNIT) return 2;
  const script = SCRIPTS.findIndex((pattern) => pattern.test(char));
  return script === -1 ? 2 : script + 3;
}

export function swapCase(text: string): string {
  return Array.from(text, (char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase())).join("");
}
