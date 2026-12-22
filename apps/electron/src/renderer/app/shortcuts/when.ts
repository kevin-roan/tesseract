export const KEY_CONTEXTS = ["terminalFocus", "textFocus", "vimNormal", "chatOpen", "terminalOpen"] as const;
export type KeyContext = (typeof KEY_CONTEXTS)[number];
export type KeyContextValues = Record<KeyContext, boolean>;

type Condition = (values: KeyContextValues) => boolean;

const TOKEN = /\s*(&&|\|\||!|\(|\)|[A-Za-z]+)/y;

function tokenize(expression: string): string[] | null {
  const tokens: string[] = [];
  const text = expression.trimEnd();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const match = TOKEN.exec(text);
    if (!match) return null;
    tokens.push(match[1]!);
  }
  return tokens;
}

/** `!a && (b || c)` over the known contexts; null when it does not parse. */
export function parseWhen(expression: string): Condition | null {
  if (expression.trim() === "") return () => true;
  const tokens = tokenize(expression);
  if (!tokens) return null;
  let at = 0;

  const primary = (): Condition | null => {
    const token = tokens[at++];
    if (token === "!") {
      const inner = primary();
      return inner && ((values) => !inner(values));
    }
    if (token === "(") {
      const inner = either();
      return tokens[at++] === ")" ? inner : null;
    }
    const name = KEY_CONTEXTS.find((context) => context === token);
    return name ? (values) => values[name] : null;
  };
  const chain = (operator: string, next: () => Condition | null, join: (a: Condition, b: Condition) => Condition) => (): Condition | null => {
    let left = next();
    while (left && tokens[at] === operator) {
      at += 1;
      const right = next();
      left = right && join(left, right);
    }
    return left;
  };
  const both = chain("&&", primary, (a, b) => (values) => a(values) && b(values));
  const either = chain("||", both, (a, b) => (values) => a(values) || b(values));

  const condition = either();
  return at === tokens.length ? condition : null;
}
