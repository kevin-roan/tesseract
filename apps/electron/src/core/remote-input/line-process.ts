import { spawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import { createInterface } from "node:readline";
import { HELPER_START_TIMEOUT_MS, HELPER_TIMEOUT_MS } from "./constants";
import { INPUT_LABELS } from "./labels";

export type SpawnHelper = (file: string, args: readonly string[], options: SpawnOptions) => ChildProcess;

export interface LineProcessOptions {
  file: string;
  args: readonly string[];
  env?: NodeJS.ProcessEnv;
  spawn?: SpawnHelper;
  onLine(line: string): void;
  onExit(reason: string): void;
}

/** A long-lived child fed one line at a time on stdin. It starts on the first write and again after it exits. */
export class LineProcess {
  private child: ChildProcess | null = null;

  constructor(private readonly options: LineProcessOptions) {}

  write(line: string): void {
    if (/[\r\n]/.test(line)) throw new Error("A helper command must be a single line");
    this.start().stdin?.write(`${line}\n`);
  }

  stop(): void {
    const child = this.child;
    this.child = null;
    child?.stdin?.end();
    child?.kill();
  }

  private start(): ChildProcess {
    if (this.child) return this.child;
    const child = (this.options.spawn ?? spawn)(this.options.file, [...this.options.args], {
      env: this.options.env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;
    let stderr = "";
    const ended = (reason: string) => {
      if (this.child !== child) return;
      this.child = null;
      this.options.onExit(stderr.trim().split("\n").at(-1) || reason);
    };
    child.stdin?.on("error", () => undefined);
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-2_000);
    });
    if (child.stdout) createInterface({ input: child.stdout }).on("line", (line) => this.options.onLine(line));
    child.on("error", (error) => ended(error.message));
    child.on("close", () => ended(INPUT_LABELS.helperExited));
    return child;
  }
}

/** JSON with every non-ASCII character escaped, so the helper's stdin encoding does not matter. */
export function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-\uffff]/g, (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

interface Pending {
  resolve(value: Record<string, unknown>): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

/** Request/response over JSON lines: `{id, …}` in, `{id, ok, error?, …}` out. */
export class JsonHelper {
  private readonly process: LineProcess;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  private answered = false;

  constructor(options: Omit<LineProcessOptions, "onLine" | "onExit">) {
    this.process = new LineProcess({ ...options, onLine: (line) => this.line(line), onExit: (reason) => this.fail(reason) });
  }

  request(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => {
          this.process.stop();
          this.fail(INPUT_LABELS.helperTimeout);
        },
        this.answered ? HELPER_TIMEOUT_MS : HELPER_START_TIMEOUT_MS,
      );
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      this.process.write(asciiJson({ id, ...body }));
    });
  }

  dispose(): void {
    this.process.stop();
    this.fail(INPUT_LABELS.helperExited);
  }

  private line(line: string): void {
    let reply: Record<string, unknown>;
    try {
      reply = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }
    const waiting = typeof reply?.id === "number" ? this.pending.get(reply.id) : undefined;
    if (!waiting) return;
    this.answered = true;
    this.pending.delete(reply.id as number);
    clearTimeout(waiting.timer);
    if (reply.ok === true) waiting.resolve(reply);
    else waiting.reject(new Error(typeof reply.error === "string" ? reply.error : INPUT_LABELS.helperExited));
  }

  private fail(reason: string): void {
    this.answered = false;
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const entry of waiting) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
    }
  }
}

export function rectFrom(value: unknown): { x: number; y: number; width: number; height: number } | null {
  if (typeof value !== "object" || value === null) return null;
  const { x, y, width, height } = value as Record<string, unknown>;
  const numbers = [x, y, width, height];
  if (!numbers.every((entry): entry is number => typeof entry === "number" && Number.isFinite(entry))) return null;
  const [left, top, wide, high] = numbers as [number, number, number, number];
  return wide > 0 && high > 0 ? { x: left, y: top, width: wide, height: high } : null;
}
