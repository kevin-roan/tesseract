export interface KeyBinding {
  /** Strokes separated by spaces, e.g. `Prefix p`, `Leader f f`, `CmdOrCtrl+K`. */
  keys: string;
  /** Context expression, e.g. `!terminalFocus && chatOpen`; empty is always. */
  when: string;
}

/** The bindings of each changed command. They replace all of its defaults; an empty list leaves it unassigned. */
export type KeybindingOverrides = Record<string, KeyBinding[]>;

export const DEFAULT_KEY_PREFIX = "Ctrl+N";
export const DEFAULT_KEY_LEADER = "Space";
export const DEFAULT_VIM_ESCAPE = "jk";
export const VIM_ESCAPE_MAX = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseBinding(value: unknown): KeyBinding | null {
  if (!isRecord(value) || typeof value.keys !== "string") return null;
  const keys = value.keys.trim().replace(/\s+/g, " ");
  if (keys === "") return null;
  return { keys, when: typeof value.when === "string" ? value.when.trim() : "" };
}

export function parseKeybindingOverrides(value: unknown): KeybindingOverrides {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([command, bindings]) =>
      Array.isArray(bindings) ? [[command, bindings.map(parseBinding).filter((binding) => binding !== null)]] : [],
    ),
  );
}

export function parseStroke(value: unknown, fallback: string): string {
  return typeof value === "string" && !/\s/.test(value.trim()) ? value.trim() : fallback;
}

export function parseVimEscape(value: unknown): string {
  return typeof value === "string" && value.length !== 1 && value.length <= VIM_ESCAPE_MAX && /^[\x21-\x7e]*$/.test(value) ? value : DEFAULT_VIM_ESCAPE;
}
