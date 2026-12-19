import { readFileSync, statSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { z } from "zod";
import {
  createId,
  StartHostAppRunSchema,
  type StartHostAppRun,
  type HostAppRun,
  type HostAppRunLogLine,
  type HostAppRunLogs,
  type HostAppRunActionRequest,
  type StopSignal,
} from "@tesseract/protocol";
import { badRequest, conflict, errorMessage, HttpError, notFound, unavailable } from "../core/errors";
import type { Env } from "../core/exec";
import type { Logger } from "../core/logger";
import { isInside, realpathOrNull } from "../core/paths";
import { terminateGroup } from "../core/process-group";
import { nowIso } from "../core/time";
import { flutterEventText } from "../services/app-runs";
import { flutterRunArgv, maskFlutterArgv, secretDefineValues } from "../services/flutter-argv";
import { hostToolPath } from "./config";
import type { HostDisplay } from "./display";
import { hostShellEnv } from "./terminals";

export type HostProject = { id: string; path: string };

export { StartHostAppRunSchema };
export type { StartHostAppRun };

export type HostAppRunsOptions = {
  env?: Env;
  platform?: NodeJS.Platform;
  /** The host repositories a run may use (default: the linked projects of the host workspace). */
  projects: () => HostProject[];
  /** Resolves the Flutter binary (tests fake it). */
  which?: (bin: string) => string | null;
  /** Starts the Flutter process (tests fake it). */
  spawn?: (argv: string[], options: { cwd: string; env: Env }) => FlutterProcess;
  stopGraceMs?: number;
  /** How long a reload or restart may take before it fails (default 30 s). */
  requestTimeoutMs?: number;
};

export type FlutterProcess = {
  pid: number;
  stdout: ReadableStream<Uint8Array>;
  stderr: ReadableStream<Uint8Array>;
  exited: Promise<number>;
  /** Writes a line to the process' stdin (the machine protocol); false when it cannot. */
  write: (text: string) => boolean;
};

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> };

type Run = {
  info: HostAppRun;
  proc: FlutterProcess;
  argv: string[];
  stderrTail: string[];
  /** Last `LOG_LINES` lines of output, secret define values masked. */
  logs: HostAppRunLogLine[];
  lastSeq: number;
  secrets: string[];
  appId: string | null;
  nextId: number;
  pending: Map<number, Pending>;
  stopping: boolean;
  finished: Promise<void>;
};

const MAX_RUNS_KEPT = 20;
const STDERR_LINES = 8;
const LOG_LINES = 1000;
const DEFAULT_GRACE_MS = 5_000;
const REQUEST_TIMEOUT_MS = 30_000;
type HostAction = HostAppRunActionRequest["action"];
const HOST_ACTIONS: HostAction[] = ["reload", "restart"];
const badGateway = (message: string) => new HttpError("unavailable", message, 502);
const ONE_ACTIVE = new Set(["starting", "ready"]);

function defaultSpawn(argv: string[], options: { cwd: string; env: Env }): FlutterProcess {
  const proc = Bun.spawn(argv, { cwd: options.cwd, env: options.env, stdin: "pipe", stdout: "pipe", stderr: "pipe", detached: true });
  const write = (text: string): boolean => {
    try {
      proc.stdin.write(text);
      void proc.stdin.flush();
      return true;
    } catch {
      return false;
    }
  };
  return { pid: proc.pid, stdout: proc.stdout, stderr: proc.stderr, exited: proc.exited, write };
}

async function eachLine(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void): Promise<void> {
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for await (const chunk of stream) {
      buffer += decoder.decode(chunk, { stream: true });
      let index = buffer.indexOf("\n");
      while (index >= 0) {
        onLine(buffer.slice(0, index).replace(/\r$/, ""));
        buffer = buffer.slice(index + 1);
        index = buffer.indexOf("\n");
      }
      if (buffer.length > 64 * 1024) buffer = buffer.slice(-1024);
    }
  } catch {
    // stream closed
  }
  if (buffer) onLine(buffer);
}

/** The event name of a Flutter machine-protocol line (`[{"event":"app.started",...}]`), or null. */
export function machineEvent(line: string): string | null {
  if (!line.startsWith("[{")) return null;
  try {
    const parsed: unknown = JSON.parse(line);
    const first = Array.isArray(parsed) ? parsed[0] : null;
    return first && typeof first === "object" && typeof (first as { event?: unknown }).event === "string" ? (first as { event: string }).event : null;
  } catch {
    return null;
  }
}

type DaemonMessage = { id?: unknown; event?: unknown; params?: Record<string, unknown>; result?: unknown; error?: unknown };

/** The messages of a Flutter machine-protocol line (`[{...}]`), or null for other output. */
export function machineMessages(line: string): DaemonMessage[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("[{") || !trimmed.endsWith("}]")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item): item is DaemonMessage => item !== null && typeof item === "object" && !Array.isArray(item));
  } catch {
    return null;
  }
}

function isFlutterProject(dir: string): boolean {
  try {
    const pubspec = readFileSync(join(dir, "pubspec.yaml"), "utf8");
    return /^\s*sdk:\s*flutter\b/m.test(pubspec);
  } catch {
    return false;
  }
}

/** Flutter Linux runs on the host machine, drawn on the host display. In memory only, like terminals. */
export class HostAppRuns {
  private readonly runs = new Map<string, Run>();
  private readonly env: Env;
  private readonly platform: NodeJS.Platform;
  private readonly which: (bin: string) => string | null;
  private readonly spawn: (argv: string[], options: { cwd: string; env: Env }) => FlutterProcess;
  private readonly graceMs: number;
  private readonly requestTimeoutMs: number;

  constructor(
    private readonly display: HostDisplay,
    private readonly logger: Logger,
    private readonly options: HostAppRunsOptions,
  ) {
    this.env = options.env ?? process.env;
    this.platform = options.platform ?? process.platform;
    this.which = options.which ?? ((bin) => Bun.which(bin, { PATH: hostToolPath(this.env, this.platform) }));
    this.spawn = options.spawn ?? defaultSpawn;
    this.graceMs = options.stopGraceMs ?? DEFAULT_GRACE_MS;
    this.requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
  }

  list(): HostAppRun[] {
    return [...this.runs.values()].map((run) => run.info);
  }

  get(id: string): HostAppRun {
    return this.require(id).info;
  }

  /** The folder a request names, inside a linked host project; `projectId` null when it matches none. */
  resolveFolder(body: Pick<StartHostAppRun, "cwd" | "projectId" | "dir">): { project: HostProject; cwd: string; dir: string | null } {
    const projects = this.options.projects();
    let project: HostProject | undefined;
    let target: string;
    if (body.cwd) {
      if (!isAbsolute(body.cwd)) throw badRequest("cwd must be an absolute path");
      const real = realpathOrNull(body.cwd);
      if (!real) throw notFound("The project folder does not exist");
      target = real;
      project = projects.find((candidate) => isInside(candidate.path, real));
    } else if (body.projectId) {
      project = projects.find((candidate) => candidate.id === body.projectId);
      if (!project) throw notFound(`Project ${body.projectId} is not linked on this computer`);
      const dir = body.dir ?? "";
      if (isAbsolute(dir) || dir.split(/[\\/]/).includes("..") || dir.includes("\0")) throw badRequest("dir must stay inside the project");
      const real = realpathOrNull(join(project.path, dir));
      if (!real) throw notFound("The project folder does not exist");
      target = real;
    } else {
      throw badRequest("Give a cwd or a projectId");
    }
    if (!project || !isInside(project.path, target)) throw badRequest("The folder is not inside a project linked on this computer");
    if (!statSync(target).isDirectory()) throw badRequest("cwd must be a folder");
    const dir = relative(project.path, target);
    return { project, cwd: target, dir: dir === "" ? null : dir };
  }

  async start(body: StartHostAppRun): Promise<HostAppRun> {
    if (body.target !== "flutter-linux") throw badRequest("The host runs flutter-linux only");
    const { project, cwd, dir } = this.resolveFolder(body);
    if (!isFlutterProject(cwd)) throw badRequest("The folder is not a Flutter project (no pubspec.yaml with the Flutter SDK)");
    const flutter = this.which("flutter");
    if (!flutter) throw unavailable("Flutter SDK is not installed on this computer");
    for (const run of this.runs.values()) {
      if (ONE_ACTIVE.has(run.info.state) && run.info.projectId === project.id && run.info.dir === dir) throw conflict("This app is already running");
    }
    await this.display.ensure();
    const argv = flutterRunArgv({ flutter, target: "flutter-linux", dartDefines: body.dartDefines, args: body.args });
    const env = this.display.guiEnv({ ...hostShellEnv(this.env), PATH: hostToolPath(this.env, this.platform) });
    let proc: FlutterProcess;
    try {
      proc = this.spawn(argv, { cwd, env });
    } catch (error) {
      throw unavailable(`Could not start flutter: ${errorMessage(error)}`);
    }
    const info: HostAppRun = {
      id: createId("appRun"),
      projectId: project.id,
      target: "flutter-linux",
      dir,
      state: "starting",
      port: null,
      processIds: [],
      viewer: null,
      actions: [],
      error: null,
      startedAt: nowIso(),
      readyAt: null,
      endedAt: null,
    };
    const run: Run = {
      info,
      proc,
      argv,
      stderrTail: [],
      logs: [],
      lastSeq: 0,
      secrets: secretDefineValues(body.dartDefines),
      appId: null,
      nextId: 0,
      pending: new Map(),
      stopping: false,
      finished: Promise.resolve(),
    };
    run.finished = this.watch(run);
    this.runs.set(info.id, run);
    this.prune();
    this.logger.info("host app run started", { id: info.id, project: project.id, dir, argv: maskFlutterArgv(argv) });
    return info;
  }

  async stop(id: string, signal: StopSignal = "SIGTERM"): Promise<HostAppRun> {
    const run = this.require(id);
    if (ONE_ACTIVE.has(run.info.state)) {
      run.stopping = true;
      await terminateGroup(run.proc.pid, run.proc.exited, signal === "SIGKILL" ? 0 : this.graceMs, signal);
      await run.finished;
    }
    return run.info;
  }

  async shutdown(): Promise<void> {
    await Promise.all([...this.runs.values()].filter((run) => ONE_ACTIVE.has(run.info.state)).map((run) => this.stop(run.info.id).catch(() => undefined)));
  }

  /** The kept output lines with `seq > after` (all kept lines when omitted); poll again with `after = next`. */
  logs(id: string, after = 0): HostAppRunLogs {
    const run = this.require(id);
    return { lines: run.logs.filter((line) => line.seq > after), next: run.lastSeq };
  }

  /** Hot reload or restart through the Flutter machine protocol (`app.restart`), once the app has started. */
  async action(id: string, action: HostAction): Promise<HostAppRun> {
    const run = this.require(id);
    if (!HOST_ACTIONS.includes(action)) throw badRequest(`Host runs support ${HOST_ACTIONS.join(" and ")} only`);
    if (run.info.state !== "ready") throw conflict("The app is not running");
    if (!run.appId) throw badGateway("The Flutter app id is not known yet");
    const fullRestart = action === "restart";
    run.nextId += 1;
    const requestId = run.nextId;
    const answered = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        run.pending.delete(requestId);
        reject(new Error(`Flutter did not answer app.restart within ${Math.round(this.requestTimeoutMs / 1000)} s`));
      }, this.requestTimeoutMs);
      run.pending.set(requestId, { resolve, reject, timer });
    });
    const request = [{ id: requestId, method: "app.restart", params: { appId: run.appId, fullRestart, pause: false } }];
    if (!run.proc.write(`${JSON.stringify(request)}\n`)) {
      const pending = run.pending.get(requestId);
      if (pending) clearTimeout(pending.timer);
      run.pending.delete(requestId);
      void answered.catch(() => undefined);
      throw badGateway("Could not write to the flutter process");
    }
    let result: unknown;
    try {
      result = await answered;
    } catch (error) {
      throw badGateway(`Flutter ${action} failed: ${errorMessage(error)}`);
    }
    const outcome = result as { code?: unknown; message?: unknown } | null;
    if (outcome && typeof outcome.code === "number" && outcome.code !== 0) {
      throw badGateway(`Flutter ${action} failed: ${typeof outcome.message === "string" ? outcome.message : `code ${outcome.code}`}`);
    }
    return run.info;
  }

  private log(run: Run, line: string, stream: HostAppRunLogLine["stream"] = "stdout"): void {
    let text = line;
    for (const secret of run.secrets) text = text.split(secret).join("***");
    run.lastSeq += 1;
    run.logs.push({ seq: run.lastSeq, stream, text });
    if (run.logs.length > LOG_LINES) run.logs.shift();
  }

  private onMessage(run: Run, message: DaemonMessage): void {
    if (typeof message.id === "number" && message.event === undefined) {
      const pending = run.pending.get(message.id);
      if (!pending) return;
      run.pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error !== undefined && message.error !== null) pending.reject(new Error(typeof message.error === "string" ? message.error : JSON.stringify(message.error)));
      else pending.resolve(message.result);
      return;
    }
    const appId = message.params?.appId;
    if ((message.event === "app.start" || message.event === "app.started") && typeof appId === "string") run.appId = appId;
    if (message.event === "app.started" && run.info.state === "starting") {
      run.info.state = "ready";
      run.info.readyAt = nowIso();
      run.info.viewer = { kind: "display" };
      run.info.actions = [...HOST_ACTIONS];
    }
    const text = flutterEventText(message);
    if (text !== null) this.log(run, text, "system");
  }

  private watch(run: Run): Promise<void> {
    const onStdout = (line: string) => {
      const messages = machineMessages(line);
      if (messages) for (const message of messages) this.onMessage(run, message);
      else if (line.trim()) this.log(run, line, "stdout");
    };
    const onStderr = (line: string) => {
      if (!line.trim()) return;
      this.log(run, line, "stderr");
      run.stderrTail.push(line);
      if (run.stderrTail.length > STDERR_LINES) run.stderrTail.shift();
    };
    return Promise.all([eachLine(run.proc.stdout, onStdout), eachLine(run.proc.stderr, onStderr), run.proc.exited]).then(([, , code]) => {
      run.info.endedAt = nowIso();
      run.info.viewer = null;
      run.info.actions = [];
      for (const pending of run.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error("The flutter process ended"));
      }
      run.pending.clear();
      if (run.stopping) run.info.state = "stopped";
      else if (run.info.state === "ready" && code === 0) run.info.state = "exited";
      else {
        run.info.state = run.info.state === "ready" ? "exited" : "failed";
        run.info.error = this.failure(run, code);
      }
    });
  }

  private failure(run: Run, code: number): string {
    const tail = run.stderrTail.join("\n").trim();
    return tail ? `flutter exited with code ${code}: ${tail}` : `flutter exited with code ${code}`;
  }

  private prune(): void {
    const ended = [...this.runs.values()].filter((run) => !ONE_ACTIVE.has(run.info.state));
    for (const run of ended.slice(0, Math.max(0, ended.length - MAX_RUNS_KEPT))) this.runs.delete(run.info.id);
  }

  private require(id: string): Run {
    const run = this.runs.get(id);
    if (!run) throw notFound(`App run ${id.slice(0, 80)} not found`);
    return run;
  }
}
