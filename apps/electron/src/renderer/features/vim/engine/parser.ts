import type { VimCommand, VimInvocation, VimKeyArgument, VimOperator, VimTarget } from "../types";
import { OBJECT_KEYS } from "./objects";

export type ParseResult = { status: "pending" } | { status: "invalid" } | ({ status: "done" } & VimInvocation);

const PENDING = { status: "pending" } as const;
const INVALID = { status: "invalid" } as const;

const MOTION_ALIASES: Readonly<Record<string, string>> = {
  ArrowLeft: "h",
  Backspace: "h",
  ArrowRight: "l",
  " ": "l",
  ArrowDown: "j",
  ArrowUp: "k",
  Home: "0",
  End: "$",
};
const PLAIN_MOTIONS = "hjklwbeWBE0^$G;,{}%";
const FIND_MOTIONS = "fFtT";
const G_MOTIONS = "geE";
const OPERATORS = "dcy><";
const CASE_OPERATORS = "uU~";
const NORMAL_ACTIONS = ["x", "X", "D", "C", "Y", "s", "S", "J", "~", "p", "P", "i", "a", "I", "A", "o", "O", "u", ".", "v", "V", "R", "Delete", "Ctrl+r", "Ctrl+a"];
const VISUAL_ACTIONS = ["x", "X", "D", "C", "Y", "s", "R", "J", "~", "p", "P", "u", "U", "o", "O", "I", "A", "v", "V", "Delete", "Ctrl+a"];
const NORMAL_G_ACTIONS = ["J", "i", "v"];
const VISUAL_G_ACTIONS = ["J", "v"];

type Partial<T> = T | "pending" | null;

function parseCount(keys: readonly string[], from: number): { count: number | null; next: number } {
  let digits = "";
  let next = from;
  while (/^\d$/.test(keys[next] ?? "") && (digits !== "" || keys[next] !== "0")) {
    digits += keys[next];
    next += 1;
  }
  return { count: digits === "" ? null : Number(digits), next };
}

const isChar = (key: string): boolean => Array.from(key).length === 1;

function parseMotion(keys: readonly string[], from: number): Partial<VimKeyArgument> {
  const key = keys[from];
  if (key === undefined) return "pending";
  const name = MOTION_ALIASES[key] ?? key;
  if (name.length !== 1) return null;
  if (PLAIN_MOTIONS.includes(name)) return { name };
  const next = keys[from + 1];
  if (FIND_MOTIONS.includes(name)) return next === undefined ? "pending" : isChar(next) ? { name, char: next } : null;
  if (name !== "g") return null;
  if (next === undefined) return "pending";
  return next.length === 1 && G_MOTIONS.includes(next) ? { name: `g${next}` } : null;
}

function parseObject(keys: readonly string[], from: number): Partial<{ object: string; around: boolean }> {
  const key = keys[from];
  if (key !== "i" && key !== "a") return null;
  const object = keys[from + 1];
  if (object === undefined) return "pending";
  return object.length === 1 && OBJECT_KEYS.includes(object) ? { object, around: key === "a" } : null;
}

function targetLength(target: VimTarget): number {
  if (target.kind === "object") return 2;
  if (target.kind === "line") return 1;
  return target.motion.char === undefined ? target.motion.name.length : 2;
}

function parseTarget(keys: readonly string[], from: number, doubled: readonly string[]): Partial<VimTarget> {
  if (doubled.includes(keys[from] ?? "")) return { kind: "line" };
  const object = parseObject(keys, from);
  if (object) return object === "pending" ? object : { kind: "object", ...object };
  const motion = parseMotion(keys, from);
  return motion === null || motion === "pending" ? motion : { kind: "motion", motion };
}

function parseSurround(keys: readonly string[], from: number, operator: string): Partial<{ command: VimCommand; count: number | null }> {
  const first = keys[from];
  const second = keys[from + 1];
  if (first !== undefined && operator !== "y" && !isChar(first)) return null;
  if (operator === "d") return first === undefined ? "pending" : { command: { kind: "surround-delete", char: first }, count: null };
  if (operator === "c") {
    if (first === undefined || second === undefined) return "pending";
    return isChar(second) ? { command: { kind: "surround-change", from: first, to: second }, count: null } : null;
  }
  const { count, next } = parseCount(keys, from);
  const target = parseTarget(keys, next, ["s"]);
  if (target === null || target === "pending") return target;
  const char = keys[next + targetLength(target)];
  if (char === undefined) return "pending";
  return isChar(char) ? { command: { kind: "surround-add", target, char }, count } : null;
}

function parseOperator(keys: readonly string[], from: number): Partial<{ command: VimCommand; count: number | null }> {
  const key = keys[from]!;
  const after = keys[from + 1];
  if (key !== "g" && after === "s" && "dcy".includes(key)) return parseSurround(keys, from + 2, key);
  const operator = (key === "g" ? `g${after}` : key) as VimOperator;
  const { count, next } = parseCount(keys, from + operator.length);
  const caseKey = operator[1];
  if (caseKey !== undefined && keys[next] === "g" && keys[next + 1] === caseKey) return { command: { kind: "operator", operator, target: { kind: "line" } }, count };
  const target = parseTarget(keys, next, [caseKey ?? key]);
  return target === null || target === "pending" ? target : { command: { kind: "operator", operator, target }, count };
}

function parseCommand(keys: readonly string[], from: number, visual: boolean): Partial<{ command: VimCommand; count: number | null }> {
  const key = keys[from]!;
  const after = keys[from + 1];
  const single = (command: VimCommand) => ({ command, count: null });
  if (key === "r" || (visual && key === "S")) {
    if (after === undefined) return "pending";
    return isChar(after) || (key === "r" && after === "Enter") ? single({ kind: "action", name: key, char: after === "Enter" ? "\n" : after }) : null;
  }
  if (key === "g") {
    if (after === undefined) return "pending";
    if ((visual ? VISUAL_G_ACTIONS : NORMAL_G_ACTIONS).includes(after)) return single({ kind: "action", name: `g${after}` });
    if (CASE_OPERATORS.includes(after)) return visual ? single({ kind: "action", name: `g${after}` }) : parseOperator(keys, from);
  }
  if (key.length === 1 && OPERATORS.includes(key)) return visual ? single({ kind: "action", name: key }) : parseOperator(keys, from);
  if (visual) {
    const object = parseObject(keys, from);
    if (object) return object === "pending" ? object : single({ kind: "object", ...object });
  }
  if ((visual ? VISUAL_ACTIONS : NORMAL_ACTIONS).includes(key)) return single({ kind: "action", name: key });
  const motion = parseMotion(keys, from);
  return motion === null || motion === "pending" ? motion : single({ kind: "motion", motion });
}

export function parseKeys(keys: readonly string[], visual: boolean): ParseResult {
  let next = 0;
  let register: string | null = null;
  let count: number | null = null;
  const multiply = (value: number | null) => {
    if (value !== null) count = (count ?? 1) * value;
  };
  for (;;) {
    const parsed = parseCount(keys, next);
    multiply(parsed.count);
    next = parsed.next;
    if (keys[next] !== '"') break;
    const name = keys[next + 1];
    if (name === undefined) return PENDING;
    if (!isChar(name)) return INVALID;
    register = name;
    next += 2;
  }
  if (keys[next] === undefined) return PENDING;
  const parsed = parseCommand(keys, next, visual);
  if (parsed === null) return INVALID;
  if (parsed === "pending") return PENDING;
  multiply(parsed.count);
  return { status: "done", command: parsed.command, count, register };
}
