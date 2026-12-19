import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HostDisplayStatus } from "@tesseract/protocol";
import { errorMessage, unavailable } from "../core/errors";
import type { Env } from "../core/exec";
import type { Logger } from "../core/logger";
import { terminateGroup } from "../core/process-group";
import { VncBridge } from "../services/vnc-bridge";
import { hostToolPath } from "./config";

const LOOPBACK = "127.0.0.1";
const FIRST_DISPLAY = 77;
const DISPLAY_TRIES = 20;
const FIRST_VNC_PORT = 5977;
const READY_TIMEOUT_MS = 10_000;
const READY_POLL_MS = 100;
const STOP_GRACE_MS = 2_000;
const DEFAULT_GEOMETRY = { width: 1280, height: 800 };
const X_SOCKET_DIR = "/tmp/.X11-unix";

/** What the host display answered `status()` with, plus what the page needs to open it. */
export type HostDisplayInfo = HostDisplayStatus & {
  /** Why it cannot run; null when it can. */
  reason: string | null;
  /** The VncAuth password the viewer page gives noVNC (null when the server takes none). */
  password: string | null;
  webPath: "/ui/vnc";
};

type Backend = "xvnc" | "xvfb";

export type HostDisplayOptions = {
  env?: Env;
  platform?: NodeJS.Platform;
  geometry?: { width: number; height: number };
  /** Resolves a program on the host PATH (tests fake it). */
  which?: (bin: string) => string | null;
  /** Starts a detached program (tests fake it). */
  spawn?: (argv: string[], env: Env) => HostProcess;
  /** Runs a short program to completion with `stdin` and returns its stdout bytes (the `vncpasswd` helpers). */
  runFilter?: (argv: string[], stdin: string) => Promise<Uint8Array | null>;
  /** Display numbers whose X server is taken. */
  displayTaken?: (n: number) => boolean;
  /** A free loopback TCP port at or above `from`. */
  freePort?: (from: number) => Promise<number>;
  /** True once the display and its VNC server answer. */
  probe?: (display: string, port: number) => Promise<boolean>;
  readyTimeoutMs?: number;
  runtimeDir?: () => string;
};

export type HostProcess = { pid: number; exited: Promise<unknown>; kill: (signal?: NodeJS.Signals) => void };

function defaultSpawn(argv: string[], env: Env): HostProcess {
  const proc = Bun.spawn(argv, { env, stdin: "ignore", stdout: "ignore", stderr: "ignore", detached: true });
  return { pid: proc.pid, exited: proc.exited, kill: (signal) => proc.kill(signal) };
}

async function defaultRunFilter(argv: string[], stdin: string): Promise<Uint8Array | null> {
  try {
    const proc = Bun.spawn(argv, { stdin: new TextEncoder().encode(stdin), stdout: "pipe", stderr: "ignore" });
    const [out, code] = await Promise.all([new Response(proc.stdout).bytes(), proc.exited]);
    return code === 0 ? out : null;
  } catch {
    return null;
  }
}

function defaultDisplayTaken(n: number): boolean {
  return existsSync(`${X_SOCKET_DIR}/X${n}`) || existsSync(`/tmp/.X${n}-lock`);
}

async function defaultFreePort(from: number): Promise<number> {
  for (let port = from; port < from + 200; port++) {
    try {
      const server = Bun.listen({ hostname: LOOPBACK, port, socket: { data() {} } });
      server.stop(true);
      return port;
    } catch {
      // taken
    }
  }
  throw unavailable("No free port for the host display's VNC server");
}

async function defaultProbe(_display: string, port: number): Promise<boolean> {
  try {
    const bridge = await VncBridge.open(LOOPBACK, port, 500);
    bridge.clientClosed();
    return true;
  } catch {
    return false;
  }
}

/**
 * A private virtual X display on the host (Xvnc, or Xvfb with x11vnc) for the apps the host daemon runs
 * itself. Its VNC server listens on loopback only with a random password; the daemon's `/v1/host/display/vnc`
 * bridge is the one way in. It starts on first use and stops with the daemon.
 */
export class HostDisplay {
  private readonly env: Env;
  private readonly platform: NodeJS.Platform;
  private readonly geometry: { width: number; height: number };
  private readonly which: (bin: string) => string | null;
  private readonly spawn: (argv: string[], env: Env) => HostProcess;
  private readonly runFilter: (argv: string[], stdin: string) => Promise<Uint8Array | null>;
  private readonly displayTaken: (n: number) => boolean;
  private readonly freePort: (from: number) => Promise<number>;
  private readonly probe: (display: string, port: number) => Promise<boolean>;
  private readonly readyTimeoutMs: number;
  private readonly runtimeDir: () => string;
  private procs: HostProcess[] = [];
  private starting: Promise<void> | null = null;
  private dir: string | null = null;
  private state: { display: string; port: number; password: string | null } | null = null;

  constructor(
    private readonly logger: Logger,
    options: HostDisplayOptions = {},
  ) {
    this.env = options.env ?? process.env;
    this.platform = options.platform ?? process.platform;
    this.geometry = options.geometry ?? DEFAULT_GEOMETRY;
    this.which = options.which ?? ((bin) => Bun.which(bin, { PATH: hostToolPath(this.env, this.platform) }));
    this.spawn = options.spawn ?? defaultSpawn;
    this.runFilter = options.runFilter ?? defaultRunFilter;
    this.displayTaken = options.displayTaken ?? defaultDisplayTaken;
    this.freePort = options.freePort ?? defaultFreePort;
    this.probe = options.probe ?? defaultProbe;
    this.readyTimeoutMs = options.readyTimeoutMs ?? READY_TIMEOUT_MS;
    this.runtimeDir = options.runtimeDir ?? (() => mkdtempSync(join(tmpdir(), "tesseract-host-display-")));
  }

  /** Why no display can run here, or null when the needed programs exist. */
  unavailableReason(): string | null {
    if (this.platform !== "linux") return "The host display is only available on Linux hosts";
    if (this.which("Xvnc")) return null;
    if (this.which("Xvfb") && this.which("x11vnc")) return null;
    return "Install TigerVNC (Xvnc), or Xvfb together with x11vnc, on this computer";
  }

  get display(): string | null {
    return this.state?.display ?? null;
  }

  get vncPort(): number | null {
    return this.state?.port ?? null;
  }

  running(): boolean {
    return this.state !== null;
  }

  async status(): Promise<HostDisplayInfo> {
    const reason = this.unavailableReason();
    const state = this.state;
    const alive = state !== null && (await this.probe(state.display, state.port));
    return {
      available: reason === null,
      width: this.geometry.width,
      height: this.geometry.height,
      vnc: { available: alive },
      reason,
      password: state?.password ?? null,
      webPath: "/ui/vnc",
    };
  }

  /** Starts the display when it is not running; resolves with its `DISPLAY` and VNC port. */
  async ensure(): Promise<{ display: string; port: number }> {
    if (this.state && (await this.probe(this.state.display, this.state.port))) return this.state;
    if (this.state) await this.teardown();
    this.starting ??= this.start().finally(() => {
      this.starting = null;
    });
    await this.starting;
    const state = this.state as { display: string; port: number } | null;
    if (!state) throw unavailable("The host display did not start");
    return state;
  }

  /** The environment GUI programs on the display need. */
  guiEnv(base: Env): Env {
    const display = this.state?.display;
    if (!display) throw unavailable("The host display is not running");
    const env: Env = { ...base, DISPLAY: display };
    delete env.WAYLAND_DISPLAY;
    env.GDK_BACKEND = "x11";
    return env;
  }

  async shutdown(): Promise<void> {
    await this.starting?.catch(() => undefined);
    await this.teardown();
  }

  private async start(): Promise<void> {
    const reason = this.unavailableReason();
    if (reason) throw unavailable(reason);
    const number = this.pickDisplay();
    const display = `:${number}`;
    const port = await this.freePort(FIRST_VNC_PORT);
    const dir = this.runtimeDir();
    this.dir = dir;
    try {
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const backend: Backend = this.which("Xvnc") ? "xvnc" : "xvfb";
      const password = randomBytes(6).toString("base64url").slice(0, 8);
      const passwordFile = join(dir, "passwd");
      const hashed = await this.passwordFile(backend, passwordFile, password);
      const base = this.baseEnv();
      const size = `${this.geometry.width}x${this.geometry.height}`;
      if (backend === "xvnc") {
        const security = hashed ? ["-SecurityTypes", "VncAuth", "-PasswordFile", passwordFile] : ["-SecurityTypes", "None"];
        this.procs.push(
          this.spawn(
            [this.which("Xvnc")!, display, "-geometry", size, "-depth", "24", "-rfbport", String(port), "-localhost", "yes", "-AlwaysShared", "-UseBlacklist=0", "-nolisten", "tcp", ...security],
            base,
          ),
        );
      } else {
        this.procs.push(this.spawn([this.which("Xvfb")!, display, "-screen", "0", `${size}x24`, "-nolisten", "tcp"], base));
        await this.waitFor(() => existsSync(`${X_SOCKET_DIR}/X${number}`), "the X server");
        const auth = hashed ? ["-rfbauth", passwordFile] : ["-nopw"];
        this.procs.push(this.spawn([this.which("x11vnc")!, "-display", display, "-localhost", "-rfbport", String(port), "-shared", "-forever", "-noxdamage", ...auth], base));
      }
      await this.waitFor(() => this.probe(display, port), "the VNC server");
      const wm = this.which("openbox");
      if (wm) this.procs.push(this.spawn([wm], { ...base, DISPLAY: display }));
      this.state = { display, port, password: hashed ? password : null };
      this.logger.info("host display started", { display, port, backend });
    } catch (error) {
      await this.teardown();
      throw error instanceof Error && "status" in error ? error : unavailable(`The host display failed to start: ${errorMessage(error)}`);
    }
  }

  /** Writes a VncAuth password file; false when no helper can hash it (then the loopback-only listener takes no password). */
  private async passwordFile(backend: Backend, file: string, password: string): Promise<boolean> {
    if (backend === "xvnc") {
      const bin = this.which("vncpasswd");
      const hash = bin ? await this.runFilter([bin, "-f"], `${password}\n`) : null;
      if (!hash) return false;
      writeFileSync(file, hash, { mode: 0o600 });
      return true;
    }
    const bin = this.which("x11vnc");
    if (!bin) return false;
    await this.runFilter([bin, "-storepasswd", password, file], "");
    return existsSync(file);
  }

  private pickDisplay(): number {
    for (let n = FIRST_DISPLAY; n < FIRST_DISPLAY + DISPLAY_TRIES; n++) if (!this.displayTaken(n)) return n;
    throw unavailable("No free X display number for the host display");
  }

  private baseEnv(): Env {
    const env: Env = { ...this.env, PATH: hostToolPath(this.env, this.platform) };
    for (const name of Object.keys(env)) if (name.startsWith("TESSERACT_HOST_SHELL_")) delete env[name];
    return env;
  }

  private async waitFor(done: () => boolean | Promise<boolean>, what: string): Promise<void> {
    const deadline = Date.now() + this.readyTimeoutMs;
    while (Date.now() < deadline) {
      if (await done()) return;
      await Bun.sleep(READY_POLL_MS);
    }
    throw unavailable(`Timed out waiting for ${what} of the host display`);
  }

  private async teardown(): Promise<void> {
    const procs = this.procs.splice(0).reverse();
    this.state = null;
    await Promise.all(procs.map((proc) => terminateGroup(proc.pid, proc.exited, STOP_GRACE_MS).catch(() => proc.kill("SIGKILL"))));
    if (this.dir) rmSync(this.dir, { recursive: true, force: true });
    this.dir = null;
  }
}

/** Opens the TCP side of one `/v1/host/display/vnc` WebSocket. */
export async function openDisplayBridge(display: HostDisplay): Promise<VncBridge> {
  const { port } = await display.ensure();
  return VncBridge.open(LOOPBACK, port);
}
