import { statSync } from "node:fs";
import { join } from "node:path";
import type { AgentRunMode, OpencodeModelList, Upload } from "@tesseract/protocol";
import { childEnv, resolveExecutable } from "../core/exec";
import type { Config } from "../config";
import { attachmentBlock, readableAttachments } from "./agent-runs";
import { parseOpencodeModels } from "./opencode-stream";

const MODELS_TIMEOUT_MS = 15_000;
const MODELS_TTL_MS = 60_000;
/** Attachment kinds opencode takes as message parts (`--file`); the rest it reads with its tools. */
const FILE_PART_KINDS = new Set<Upload["kind"]>(["image", "pdf"]);

export function resolveOpencode(config: Pick<Config, "opencodeBin" | "home">): string | null {
  const found = resolveExecutable(config.opencodeBin);
  if (found) return found;
  const installed = join(config.home, ".opencode", "bin", "opencode");
  try {
    return statSync(installed).isFile() ? installed : null;
  } catch {
    return null;
  }
}

export type OpencodeArgsOptions = {
  /** opencode takes its directory from `--dir` (else `$PWD`), not the process working directory. */
  dir?: string;
  resumeSessionId?: string;
  model?: string;
  attachments?: readonly Upload[];
};

/**
 * Plan runs use opencode's read-only `plan` agent, full access auto-approves every permission
 * (`--auto`), and Edit keeps opencode's own permission rules. The prompt goes to stdin.
 */
export function opencodeArgs(prompt: string, mode: AgentRunMode, options: OpencodeArgsOptions = {}): { argv: string[]; stdin: string } {
  const readable = readableAttachments(options.attachments ?? []);
  const parts = readable.filter((upload) => FILE_PART_KINDS.has(upload.kind));
  const others = readable.filter((upload) => !FILE_PART_KINDS.has(upload.kind));
  const argv = [
    "run",
    "--format",
    "json",
    ...(options.dir ? ["--dir", options.dir] : []),
    ...(mode === "plan" ? ["--agent", "plan"] : []),
    ...(mode === "bypassPermissions" ? ["--auto"] : []),
    ...(options.model ? ["--model", options.model] : []),
    ...parts.flatMap((upload) => ["--file", upload.path]),
    ...(options.resumeSessionId ? ["--session", options.resumeSessionId] : []),
  ];
  return { argv, stdin: `${prompt}${attachmentBlock(others)}` };
}

export class OpencodeModelService {
  private cached: { at: number; list: OpencodeModelList } | null = null;
  private pending: Promise<OpencodeModelList> | null = null;

  constructor(private readonly config: Pick<Config, "opencodeBin" | "home">) {}

  list(): Promise<OpencodeModelList> {
    if (this.cached && Date.now() - this.cached.at < MODELS_TTL_MS) return Promise.resolve(this.cached.list);
    this.pending ??= this.load().finally(() => (this.pending = null));
    return this.pending;
  }

  private async load(): Promise<OpencodeModelList> {
    const bin = resolveOpencode(this.config);
    if (!bin) return { available: false, models: [] };
    const proc = Bun.spawn([bin, "models"], { env: childEnv(), stdin: "ignore", stdout: "pipe", stderr: "ignore" });
    const timer = setTimeout(() => proc.kill(), MODELS_TIMEOUT_MS);
    try {
      const [stdout] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
      const list = { available: true, models: parseOpencodeModels(stdout) };
      if (proc.exitCode === 0) this.cached = { at: Date.now(), list };
      return list;
    } finally {
      clearTimeout(timer);
    }
  }
}
