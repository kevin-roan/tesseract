import { lineEnd } from "./text";

export const BRACKETS: Readonly<Record<string, string>> = { "(": ")", "[": "]", "{": "}", "<": ">" };

const MATCHED = "([{)]}";

/** Position of the `open` bracket around `at` (exclusive), counting nested pairs. */
export function openingBefore(text: string, at: number, open: string): number | null {
  const close = BRACKETS[open]!;
  let depth = 0;
  for (let index = at - 1; index >= 0; index -= 1) {
    if (text[index] === close) depth += 1;
    else if (text[index] === open) {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return null;
}

/** Position of the bracket closing `open`, searching after `at`. */
export function closingAfter(text: string, at: number, open: string): number | null {
  const close = BRACKETS[open]!;
  let depth = 0;
  for (let index = at + 1; index < text.length; index += 1) {
    if (text[index] === open) depth += 1;
    else if (text[index] === close) {
      if (depth === 0) return index;
      depth -= 1;
    }
  }
  return null;
}

/** `%`: the partner of the first bracket at or after the cursor on its line. */
export function matchBracket(text: string, at: number): number | null {
  const end = lineEnd(text, at);
  for (let index = at; index < end; index += 1) {
    const found = MATCHED.indexOf(text[index]!);
    if (found === -1) continue;
    return found < 3 ? closingAfter(text, index, MATCHED[found]!) : openingBefore(text, index, MATCHED[found - 3]!);
  }
  return null;
}
