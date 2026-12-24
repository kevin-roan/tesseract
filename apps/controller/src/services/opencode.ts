import type { AgentRunMode, OpencodeModelList, Upload } from "@tesseract/protocol";
import type { RunResult } from "../core/exec";
import { attachmentBlock, readableAttachments } from "./attachments";
import { parseOpencodeEfforts, parseOpencodeModels } from "./opencode-stream";

const MODELS_TTL_MS = 60_000;
/** Attachment kinds opencode takes as message parts (`--file`); the rest it reads with its tools. */
const FILE_PART_KINDS = new Set<Upload["kind"]>(["image", "pdf"]);

export type OpencodeArgsOptions = {
  resumeSessionId?: string;
  /** Continue a copy of `resumeSessionId` under a new id. */
  forkSession?: boolean;
  model?: string;
  /** One of the model's variants; goes with `model`. */
  effort?: string;
  attachments?: readonly Upload[];
  /** Runs its own server instead of the shared background one, which has another environment. */
  standalone?: boolean;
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
    ...(options.standalone ? ["--standalone"] : []),
    ...(mode === "plan" ? ["--agent", "plan"] : []),
    ...(mode === "bypassPermissions" ? ["--auto"] : []),
    ...(options.model ? ["--model", options.effort ? `${options.model}#${options.effort}` : options.model] : []),
    ...parts.flatMap((upload) => ["--file", upload.path]),
    ...(options.resumeSessionId ? ["--session", options.resumeSessionId, ...(options.forkSession ? ["--fork"] : [])] : []),
  ];
  return { argv, stdin: `${prompt}${attachmentBlock(others)}` };
}

export type OpencodeExec = (args: readonly string[]) => Promise<RunResult<string>>;

/** The models opencode lists and their effort levels. An opencode without `api` has no levels to offer. */
export async function listOpencodeModels(exec: OpencodeExec): Promise<OpencodeModelList & { ok: boolean }> {
  const listed = await exec(["models"]);
  const models = parseOpencodeModels(listed.stdout);
  if (models.length === 0) return { ok: listed.ok, available: true, models, efforts: {} };
  // The same directory as `opencode models`, which waited for its providers to load.
  const directory = encodeURIComponent(process.cwd());
  const api = await exec(["api", "GET", `/api/model?location%5Bdirectory%5D=${directory}`]);
  return { ok: listed.ok, available: true, models, efforts: api.ok ? parseOpencodeEfforts(api.stdout) : {} };
}

/** `GET /v1/opencode/models`, which apps from before `GET /v1/providers` use. */
export class OpencodeModelService {
  private cached: { at: number; list: OpencodeModelList } | null = null;
  private pending: Promise<OpencodeModelList> | null = null;

  /** `exec` is null when opencode is missing or turned off. */
  constructor(private readonly exec: () => OpencodeExec | null) {}

  list(): Promise<OpencodeModelList> {
    const exec = this.exec();
    if (!exec) return Promise.resolve({ available: false, models: [], efforts: {} });
    if (this.cached && Date.now() - this.cached.at < MODELS_TTL_MS) return Promise.resolve(this.cached.list);
    this.pending ??= this.load(exec).finally(() => (this.pending = null));
    return this.pending;
  }

  private async load(exec: OpencodeExec): Promise<OpencodeModelList> {
    const { ok, ...list } = await listOpencodeModels(exec);
    if (ok) this.cached = { at: Date.now(), list };
    return list;
  }
}
