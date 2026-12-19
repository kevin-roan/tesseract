/**
 * Splits a command-line style string into arguments: whitespace separates, single quotes keep text
 * literal, double quotes allow `\\"` and `\\\\` escapes, a backslash outside quotes escapes the next
 * character. No expansion of any kind. Throws on an unterminated quote or a trailing backslash.
 */
export function splitArgs(input: string): string[] {
  const args: string[] = [];
  let current = "";
  let inToken = false;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i]!;
    if (quote === "'") {
      if (char === "'") quote = null;
      else current += char;
    } else if (quote === '"') {
      if (char === '"') quote = null;
      else if (char === "\\") {
        const next = input[i + 1];
        if (next === undefined) throw new Error("Trailing backslash in arguments");
        if (next === '"' || next === "\\") {
          current += next;
          i += 1;
        } else current += char;
      } else current += char;
    } else if (char === "'" || char === '"') {
      quote = char;
      inToken = true;
    } else if (char === "\\") {
      const next = input[i + 1];
      if (next === undefined) throw new Error("Trailing backslash in arguments");
      current += next;
      inToken = true;
      i += 1;
    } else if (/\s/.test(char)) {
      if (inToken) {
        args.push(current);
        current = "";
        inToken = false;
      }
    } else {
      current += char;
      inToken = true;
    }
  }
  if (quote) throw new Error(`Unterminated ${quote === "'" ? "single" : "double"} quote in arguments`);
  if (inToken) args.push(current);
  return args;
}
