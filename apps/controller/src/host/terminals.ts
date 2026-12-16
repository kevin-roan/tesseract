import { statSync } from "node:fs";
import { hostname } from "node:os";
import { basename, isAbsolute } from "node:path";
import { createId, LIMITS, type CreateHostTerminal, type TerminalInfo } from "@tesseract/protocol";
import { hostToolPath } from "./config";
import { badRequest, errorMessage, notFound, unavailable } from "../core/errors";
import type { Env } from "../core/exec";
import type { Logger } from "../core/logger";
import { reapGroup, terminateGroup } from "../core/process-group";
import { nowIso } from "../core/time";
import { guardHookSettings } from "../services/claude-hook-settings";
import { CONFIDENTIAL_CLAUDE_ENV, confidentialPrompt } from "../services/confidential";
import { trimScrollback, type TerminalClient } from "../services/terminals";

type Session = {
  info: TerminalInfo;
  proc: Bun.Subprocess;
  terminal: Bun.Terminal;
  clients: Set<TerminalClient>;
  chunks: string[];
  size: number;
  closing: boolean;
  finished: Promise<TerminalInfo>;
};

const EOF_GRACE_MS = 300;
const MAX_EXITED_SESSIONS = 20;
const HOST_SECRET_ENV = /^TESSERACT_HOST_SHELL_/;
const POSIX_SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "mksh", "ash"]);
const FALLBACK_SHELL = "/bin/sh";

export const HOST_CLAUDE = {
  bin: "claude",
  prompt: "You are running directly in the user's real repository on their own computer, not in a Tesseract sandbox, so every change affects their actual files.",
  missing: "Claude Code isn't installed on this computer, or `claude` isn't on your login shell's PATH. Install it from https://claude.com/claude-code and open this terminal again.",
  script: 'command -v "$1" >/dev/null 2>&1 || { printf \'%s\\n\' "$2"; exit 127; }; bin=$1; shift 2; exec "$bin" "$@"',
} as const;

/** Claude's args on the host; `confidential` (the project's pseudonym) adds the confidential prompt, no MCP servers and the guard hook. */
export function hostClaudeArgs(confidential: string | null = null): string[] {
  if (confidential === null) return ["--append-system-prompt", HOST_CLAUDE.prompt];
  return [
    "--append-system-prompt",
    `${HOST_CLAUDE.prompt}\n\n${confidentialPrompt(confidential)}`,
    "--strict-mcp-config",
    "--settings",
    JSON.stringify({ hooks: guardHookSettings(confidential) }),
  ];
}

/** Claude Code through the user's interactive login shell, so PATH (nvm, ~/.local/bin, bun) and ~/.claude match their own terminal. */
export function hostClaudeArgv(shell: string, claudeBin: string = HOST_CLAUDE.bin, confidential: string | null = null): string[] {
  const login = POSIX_SHELLS.has(basename(shell)) ? shell : FALLBACK_SHELL;
  return [login, "-ilc", HOST_CLAUDE.script, HOST_CLAUDE.bin, claudeBin, HOST_CLAUDE.missing, ...hostClaudeArgs(confidential)];
}

/** `docker exec` into a server container (`tesseract-ct-<name>`), matching the desktop app's local container shells. */
export const CONTAINER_SHELL = {
  prefix: "tesseract-ct-",
  user: "root",
  workdir: "/root",
  env: ["TERM=xterm-256color", "COLORTERM=truecolor", "LANG=C.UTF-8"],
  command: ["/bin/bash", "-l"],
} as const;

export function containerShellArgv(name: string, docker = "docker"): string[] {
  const env = CONTAINER_SHELL.env.flatMap((entry) => ["-e", entry]);
  return [docker, "exec", "-it", "-u", CONTAINER_SHELL.user, "-w", CONTAINER_SHELL.workdir, ...env, `${CONTAINER_SHELL.prefix}${name}`, ...CONTAINER_SHELL.command];
}

export function hostShellEnv(source: Env = process.env): Env {
  const env: Env = {};
  for (const [name, value] of Object.entries(source)) if (!HOST_SECRET_ENV.test(name)) env[name] = value;
  return env;
}

function requireFolder(path: string): string {
  if (!isAbsolute(path)) throw badRequest("The terminal folder must be an absolute path");
  let folder = false;
  try {
    folder = statSync(path).isDirectory();
  } catch {}
  if (!folder) throw notFound(`Folder ${path.slice(0, 200)} not found on this host`);
  return path;
}

export class HostTerminals {
  private readonly sessions = new Map<string, Session>();

  constructor(
    private readonly shell: string[],
    private readonly cwd: string,
    private readonly logger: Logger,
    private readonly scrollbackLimit: number = LIMITS.terminalScrollbackBytes,
    private readonly stopGraceMs: number = LIMITS.processStopGraceMs,
    private readonly claudeBin: string = HOST_CLAUDE.bin,
    /** Android SDK and JDK variables (`HostToolchainSettings.terminalEnv`), read for each new terminal. */
    private readonly toolEnv: () => Env = () => ({}),
  ) {}

  create(input: CreateHostTerminal): TerminalInfo {
    if (input.projectId !== undefined) throw badRequest("Host terminals have no project");
    if (input.kind === "claude" && input.cwd === undefined) throw badRequest("A Claude Code terminal on the host needs the project's folder (cwd)");
    if (input.container !== undefined && (input.kind !== "shell" || input.cwd !== undefined)) throw badRequest("A container terminal is a shell without a folder");
    if (input.confidential !== undefined && input.kind !== "claude") throw badRequest("Only a Claude Code terminal takes a confidential pseudonym");
    const confidential = input.confidential ?? null;
    const cwd = input.cwd === undefined ? this.cwd : requireFolder(input.cwd);
    const host = input.cwd === undefined ? `Host · ${hostname()}` : `Host · ${hostname()} · ${basename(cwd)}`;
    const argv =
      input.container !== undefined
        ? containerShellArgv(input.container, this.dockerBin())
        : input.kind === "claude"
          ? hostClaudeArgv(this.shell[0] ?? FALLBACK_SHELL, this.claudeBin, confidential)
          : this.shell;
    const title = input.container !== undefined ? `Container · ${input.container}` : input.kind === "claude" ? `Claude · ${host}` : host;
    const info: TerminalInfo = {
      id: createId("terminal"),
      kind: input.kind,
      projectId: null,
      title,
      cwd,
      pid: null,
      cols: input.cols,
      rows: input.rows,
      state: "running",
      exitCode: null,
      createdAt: nowIso(),
    };

    const decoder = new TextDecoder();
    let session: Session | undefined;
    let reachedEof: () => void = () => {};
    const eof = new Promise<void>((resolve) => {
      reachedEof = resolve;
    });
    let proc: Bun.Subprocess;
    try {
      proc = Bun.spawn(argv, {
        cwd,
        env: { ...hostShellEnv(), ...this.toolEnv(), ...(confidential ? CONFIDENTIAL_CLAUDE_ENV : {}), TERM: "xterm-256color", COLORTERM: "truecolor", LANG: process.env.LANG ?? "C.UTF-8" },
        terminal: {
          cols: input.cols,
          rows: input.rows,
          name: "xterm-256color",
          data: (_terminal, bytes) => {
            if (session) this.output(session, decoder.decode(bytes, { stream: true }));
          },
          exit: () => reachedEof(),
        },
      });
    } catch (error) {
      throw unavailable(`Could not start ${argv[0]}: ${errorMessage(error)}`);
    }
    const terminal = proc.terminal;
    if (!terminal) {
      proc.kill("SIGKILL");
      throw unavailable("PTY support is not available in this Bun runtime");
    }

    info.pid = proc.pid;
    session = { info, proc, terminal, clients: new Set(), chunks: [], size: 0, closing: false, finished: Promise.resolve(info) };
    const live = session;
    live.finished = proc.exited.then(async () => {
      if (!live.closing) await reapGroup(proc.pid, this.stopGraceMs, () => {});
      await Promise.race([eof, Bun.sleep(EOF_GRACE_MS)]);
      const tail = decoder.decode();
      if (tail) this.output(live, tail);
      return this.finish(live);
    });
    this.sessions.set(info.id, session);
    this.logger.info("host terminal started", { id: info.id, kind: info.kind, pid: proc.pid });
    return { ...info };
  }

  private dockerBin(): string {
    return Bun.which("docker", { PATH: hostToolPath(process.env) }) ?? "docker";
  }

  private output(session: Session, data: string): void {
    if (!data) return;
    session.chunks.push(data);
    session.size = trimScrollback(session.chunks, session.size + Buffer.byteLength(data, "utf8"), this.scrollbackLimit);
    for (const client of session.clients) client.send({ type: "output", data });
  }

  private finish(session: Session): TerminalInfo {
    const { info, proc, terminal } = session;
    info.state = "exited";
    info.exitCode = proc.exitCode;
    try {
      terminal.close();
    } catch {}
    for (const client of session.clients) {
      client.send({ type: "exit", code: info.exitCode });
      client.close();
    }
    session.clients.clear();
    const exited = [...this.sessions.values()].filter((entry) => entry.info.state === "exited");
    for (const entry of exited.slice(0, Math.max(0, exited.length - MAX_EXITED_SESSIONS))) this.sessions.delete(entry.info.id);
    this.logger.info("host terminal exited", { id: info.id, code: info.exitCode });
    return { ...info };
  }

  attach(id: string, client: TerminalClient): () => void {
    const session = this.sessions.get(id);
    if (!session) throw notFound(`Terminal ${id} not found`);
    const replay = session.chunks.join("");
    if (replay) client.send({ type: "output", data: replay });
    if (session.info.state === "exited") {
      client.send({ type: "exit", code: session.info.exitCode });
      client.close();
      return () => {};
    }
    session.clients.add(client);
    return () => session.clients.delete(client);
  }

  get(id: string): TerminalInfo {
    const session = this.sessions.get(id);
    if (!session) throw notFound(`Terminal ${id.slice(0, 80)} not found`);
    return { ...session.info };
  }

  has(id: string): boolean {
    return this.sessions.has(id);
  }

  write(id: string, data: string): void {
    const session = this.sessions.get(id);
    if (session && session.info.state === "running") session.terminal.write(data);
  }

  resize(id: string, cols: number, rows: number): void {
    const session = this.sessions.get(id);
    if (!session || session.info.state !== "running") return;
    session.terminal.resize(cols, rows);
    session.info.cols = cols;
    session.info.rows = rows;
  }

  async close(id: string): Promise<TerminalInfo> {
    const session = this.sessions.get(id);
    if (!session) throw notFound(`Terminal ${id} not found`);
    if (session.info.state === "running") {
      session.closing = true;
      await terminateGroup(session.proc.pid, session.proc.exited, this.stopGraceMs, "SIGHUP");
    }
    const info = await session.finished;
    this.sessions.delete(id);
    return info;
  }

  list(): TerminalInfo[] {
    return [...this.sessions.values()].map((session) => ({ ...session.info })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async shutdown(): Promise<void> {
    await Promise.all(
      [...this.sessions.values()]
        .filter((session) => session.info.state === "running")
        .map((session) => {
          session.closing = true;
          return terminateGroup(session.proc.pid, session.proc.exited, 1_000, "SIGHUP");
        }),
    );
  }
}
