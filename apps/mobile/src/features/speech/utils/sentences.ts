import { ABBREVIATIONS, MAX_ABBREVIATION_LENGTH, MAX_CHUNK_LENGTH, MIN_CLAUSE_LENGTH, TRAILING_ABBREVIATIONS } from "./engine-constants";

const TERMINATOR = /[.!?…。！？｡؟।]+["'”’)\]»」』）】]*/g;
const FULL_WIDTH_TERMINATOR = /[。！？｡]/;
const CLAUSE_END = /[,;:，、；：،—]/;
const FULL_WIDTH_CLAUSE_END = /[，、；：]/;
const SPACE = /\s/;
const LETTER_CASE = (char: string) => ({ upper: char !== char.toLowerCase(), lower: char !== char.toUpperCase() });
const SILENT = /^[\s!-/:-@[-`{-~¡-§«»·‐-‧‰-⁞、-〃「-】]*$/;

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;

function endsSentence(text: string, start: number, at: number, mark: string, end: number): boolean {
  if (end >= text.length || FULL_WIDTH_TERMINATOR.test(mark)) return true;
  if (!SPACE.test(text[end])) return false;
  const next = LETTER_CASE(text[end + 1] ?? "");
  if (mark.startsWith("..") || mark.startsWith("…")) return !next.lower;
  if (!mark.startsWith(".")) return true;

  const from = Math.max(start, at - MAX_ABBREVIATION_LENGTH);
  const before = text.slice(from, at);
  const word = before.slice(before.lastIndexOf(" ") + 1).replace(/^[^\p{L}\p{N}]+/u, "");
  if (/^\d+$/.test(word) && text.slice(start, at).trim() === word) return false;
  if (/^[A-Z]$/.test(word) && word !== "I") return false;
  const known = word.toLowerCase();
  if (ABBREVIATIONS.has(known)) return false;
  return !TRAILING_ABBREVIATIONS.has(known) || next.upper;
}

function cutPoint(text: string, start: number): number {
  const limit = start + MAX_CHUNK_LENGTH;
  for (let index = limit - 1; index >= start + MIN_CLAUSE_LENGTH; index--) {
    if (CLAUSE_END.test(text[index]) && (FULL_WIDTH_CLAUSE_END.test(text[index]) || SPACE.test(text[index + 1]))) return index + 1;
  }
  for (let index = limit; index > start; index--) {
    if (SPACE.test(text[index])) return index;
  }
  return isHighSurrogate(text.charCodeAt(limit - 1)) ? limit - 1 : limit;
}

/** Splits one paragraph into the pieces to read, in order. */
export function splitSentences(text: string): string[] {
  const pieces: string[] = [];
  const add = (from: number, to: number) => {
    let start = from;
    while (to - start > MAX_CHUNK_LENGTH) {
      const cut = cutPoint(text, start);
      pieces.push(text.slice(start, cut));
      start = cut;
    }
    pieces.push(text.slice(start, to));
  };

  let start = 0;
  for (const match of text.matchAll(TERMINATOR)) {
    const end = match.index + match[0].length;
    if (!endsSentence(text, start, match.index, match[0], end)) continue;
    add(start, end);
    start = end;
  }
  add(start, text.length);
  return pieces.map((piece) => piece.trim()).filter((piece) => !SILENT.test(piece));
}
