import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseJson } from "@tesseract/protocol";
import type { Env } from "../core/exec";
import { guardDecision, sensitiveTerms, type GuardInput } from "../services/confidential-guard";
import type { Output } from "./output";

/** Claude Code's `PreToolUse` exit code that refuses the call and shows stderr to Claude. */
export const GUARD_BLOCK_EXIT = 2;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function realpathOr(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}

/**
 * `tesseract-controller guard [--as <pseudonym>]`: the `PreToolUse` hook of a confidential project's Claude. Refuses
 * claude.ai connector tools, and outbound calls (web tools, MCP tools, `git commit`/`push`, `gh`, `curl`, …) that
 * contain the project's real name, a remote, or an author. Exits 0 to allow, 2 with the reason on stderr to refuse.
 */
export async function guard(args: string[], env: Env, readStdin: () => Promise<string>, output: Output): Promise<number> {
  const { values } = parseArgs({ args, options: { as: { type: "string" } }, strict: false });
  const parsed = parseJson(await readStdin());
  if (!parsed.ok || !isRecord(parsed.value)) return 0;
  const input = parsed.value as GuardInput;
  const cwd = typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd();
  const pseudonym = typeof values.as === "string" ? values.as : null;
  const paths = [cwd, realpathOr(cwd), env.HOME ?? ""].filter(Boolean).sort((a, b) => b.length - a.length);
  const decision = guardDecision(input, sensitiveTerms(cwd, pseudonym), paths);
  if (decision.allow) return 0;
  output.err(decision.reason);
  return GUARD_BLOCK_EXIT;
}
