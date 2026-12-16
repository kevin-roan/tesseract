import { existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { renderANSI } from "uqr";
import { buildPairingLink, HOST_WORKSPACE_PORT, isValidProjectId, projectIdFromName, type HostWorkspaceAccess } from "@tesseract/protocol";
import { resolveToken } from "../auth/token";
import { CliError } from "../cli/local-api";
import { ConfigError, ensureDirectories, loadConfig, localApiUrl, type Config } from "../config";
import type { Env } from "../core/exec";
import { acquireInstanceLock, instanceLockHeld, type InstanceLock } from "../core/instance-lock";
import { isInside } from "../core/paths";
import { entryKind, linkTarget, projectLinks, type ProjectLink } from "../core/project-links";
import { forgetRemoved, wasRemoved } from "../core/removed-projects";
import { openDatabase } from "../db/database";
import { Repositories } from "../db/repositories";
import { startController } from "../server";
import { nowIso } from "../core/time";
import { HostConfigError, hostToolPath, tailscaleIpv4, tailscaleServeUrl, validateBind, validatePort } from "./config";
import type { HostCliIo } from "./cli";
import { savedToolchainEnv } from "./toolchain";

/** Exit code of `serve` when another one already serves this workspace. */
export const ALREADY_RUNNING_EXIT = 3;

export const HOST_WORKSPACE_USAGE = `  tesseract-controller host workspace serve [--bind <ipv4>] [--port <n>]
                                     run the host workspace controller (on the host, no sandbox) on the host's
                                     Tailscale IPv4 (loopback without Tailscale), port ${HOST_WORKSPACE_PORT}; its projects are links to host
                                     repositories and Claude edits them in place; exits ${ALREADY_RUNNING_EXIT} when one is already running (TESSERACT_HOST_WORKSPACE,
                                     TESSERACT_HOST_WORKSPACE_BIND, TESSERACT_HOST_WORKSPACE_PORT, TESSERACT_HOST_WORKSPACE_PUBLIC_URL)
  tesseract-controller host workspace add [<path>] [--name <name> | --id <id> [--restore]] [--confidential] [--json]
                                     link a host repository (default: the current directory) into the host workspace;
                                     --id links it as <id>, or <id>-2, <id>-3, … when <id> links another existing folder
                                     (the desktop app links each synced project's host copy under the sandbox project's
                                     id); it skips a project the user removed unless --restore is given;
                                     --confidential marks the linked project confidential (one-way);
                                     --json prints { id, path, created, skipped?: "removed" }
  tesseract-controller host workspace stop [--json]
                                     stop the running host workspace controller (pid file in its data dir);
                                     --json prints { stopped }
  tesseract-controller host workspace pair [--json]
                                     print the pairing link (tesseract://pair) of the host workspace controller;
                                     --json prints { link, url, localUrl, name, running: { bind, port, publicUrl } | null }`;

/** Controller env that is only meant for the sandbox controller (or the CLI talking to it). */
const SANDBOX_ONLY_ENV = ["TESSERACT_TOKEN", "TESSERACT_TOKEN_FILE", "TESSERACT_DATA_DIR", "TESSERACT_HOST", "TESSERACT_PORT", "TESSERACT_PUBLIC_URL"];
const MAX_ID_SUFFIX = 99;
const USER_BIN_DIRS = [".local/bin", ".bun/bin", ".claude/local"];
const LOOPBACK = "127.0.0.1";
const PS_BIN = "/bin/ps";
const SERVE_COMMAND = /\bhost workspace serve\b/;
const STOP_WAIT_MS = 15_000;
const STOP_POLL_MS = 100;

type Overrides = { bind?: string; port?: string };

const dataBase = (env: Env) => env.XDG_DATA_HOME || join(env.HOME || homedir(), ".local", "share");

export function hostWorkspaceDir(env: Env): string {
  return env.TESSERACT_HOST_WORKSPACE || join(dataBase(env), "tesseract", "host-workspace");
}

/** whisper.cpp for voice notes on the host: the sandbox image's `/opt/whisper` layout under the user's data dir. */
export function hostWhisperDir(env: Env): string {
  return join(dataBase(env), "tesseract", "whisper");
}

/** Speech-to-text defaults of the host workspace: `/opt/whisper` only exists in the sandbox image. */
function hostWhisperEnv(env: Env): Env {
  const dir = hostWhisperDir(env);
  const bin = join(dir, "bin", "whisper-cli");
  const models = env.TESSERACT_WHISPER_MODELS_DIR || join(dir, "models");
  return {
    TESSERACT_WHISPER_MODELS_DIR: models,
    TESSERACT_WHISPER_MODEL: env.TESSERACT_WHISPER_MODEL || join(models, "ggml-model.bin"),
    ...(env.TESSERACT_WHISPER_BIN || !existsSync(bin) ? {} : { TESSERACT_WHISPER_BIN: bin }),
  };
}

function bindAddress(env: Env, requested: string | undefined, resolveBind: boolean): string {
  if (requested !== undefined) {
    if (!requested.trim() || requested.trim() === "::") throw new HostConfigError("Refusing to listen on every interface; bind the host's Tailscale IPv4");
    return validateBind(requested);
  }
  if (!resolveBind) return LOOPBACK;
  try {
    return validateBind(tailscaleIpv4(env));
  } catch (error) {
    if (error instanceof HostConfigError) return LOOPBACK;
    throw error;
  }
}

const bindFile = (config: Config) => join(config.dataDir, "serve.bind");
const pidFile = (config: Config) => join(config.dataDir, "serve.pid");
const lockFile = (config: Config) => join(config.dataDir, "serve.lock");

function readPid(config: Config): number | null {
  try {
    const pid = Number.parseInt(readFileSync(pidFile(config), "utf8").trim(), 10);
    return Number.isInteger(pid) && pid > 1 ? pid : null;
  } catch {
    return null;
  }
}

/** A `serve` from before the lock existed, recognised by its command line. */
function isLegacyServe(pid: number): boolean {
  try {
    const result = Bun.spawnSync([PS_BIN, "-ww", "-o", "command=", "-p", String(pid)], { stdout: "pipe", stderr: "ignore" });
    return result.success && SERVE_COMMAND.test(result.stdout.toString());
  } catch {
    return false;
  }
}

/** Pid of the running `serve`. The pid file counts only while its writer holds the lock, so a reused pid is never trusted. */
function runningPid(config: Config): number | null {
  const pid = readPid(config);
  if (pid === null) return null;
  return (existsSync(lockFile(config)) && instanceLockHeld(lockFile(config))) || isLegacyServe(pid) ? pid : null;
}

export interface RunningWorkspace {
  bind: string;
  port: number;
  publicUrl: string;
}

/** Where the running `serve` listens: Tailscale may have come up or gone since it resolved its bind. */
function runningWorkspace(config: Config): RunningWorkspace | null {
  if (runningPid(config) === null) return null;
  try {
    const saved = JSON.parse(readFileSync(bindFile(config), "utf8")) as Partial<RunningWorkspace>;
    const bind = validateBind(String(saved.bind));
    const port = validatePort(String(saved.port));
    return { bind, port, publicUrl: typeof saved.publicUrl === "string" ? saved.publicUrl : `http://${bind}:${port}` };
  } catch {
    return null;
  }
}

/** One `serve` per data dir. A `serve` that is shutting down (its pid file is gone) is waited for. */
function lockWorkspace(config: Config): InstanceLock {
  const deadline = Date.now() + STOP_WAIT_MS;
  for (;;) {
    const lock = acquireInstanceLock(lockFile(config));
    const pid = readPid(config);
    if (lock && (pid === null || !isLegacyServe(pid))) return lock;
    lock?.release();
    if (pid !== null || Date.now() >= deadline) {
      throw new CliError(`The host workspace ${config.workspace} is already running${pid === null ? "" : ` (pid ${pid})`}; stop it with "host workspace stop"`, ALREADY_RUNNING_EXIT);
    }
    Bun.sleepSync(STOP_POLL_MS);
  }
}

/** The controller config of the host workspace: `host` runtime, bound like the host shell daemon (Tailscale or loopback only). */
export function loadHostWorkspaceConfig(env: Env, overrides: Overrides = {}, resolveBind = true): Config {
  try {
    const port = validatePort(overrides.port ?? env.TESSERACT_HOST_WORKSPACE_PORT ?? String(HOST_WORKSPACE_PORT));
    const bind = bindAddress(env, overrides.bind ?? env.TESSERACT_HOST_WORKSPACE_BIND, resolveBind);
    const base: Env = Object.fromEntries(Object.entries(env).filter(([name]) => !SANDBOX_ONLY_ENV.includes(name)));
    return loadConfig({
      ...base,
      ...hostWhisperEnv(env),
      TESSERACT_RUNTIME: "host",
      TESSERACT_WORKSPACE: hostWorkspaceDir(env),
      TESSERACT_HOST: bind,
      TESSERACT_PORT: String(port),
      TESSERACT_PUBLIC_URL: env.TESSERACT_HOST_WORKSPACE_PUBLIC_URL || `http://${bind}:${port}`,
      TESSERACT_SANDBOX_ID: env.TESSERACT_SANDBOX_ID || hostname(),
    });
  } catch (error) {
    if (error instanceof HostConfigError || error instanceof ConfigError) throw new CliError(error.message, 2);
    throw error;
  }
}

function resolveRepository(config: Config, repo: string): string {
  let path: string;
  try {
    path = realpathSync(repo);
  } catch {
    throw new CliError(`${repo} does not exist`, 2);
  }
  if (!statSync(path).isDirectory()) throw new CliError(`${path} is not a directory`, 2);
  if (isInside(realpathSync(config.workspace), path)) throw new CliError(`${path} is inside the host workspace ${config.workspace}`, 2);
  return path;
}

export interface LinkedRepository {
  id: string;
  path: string;
  created: boolean;
  /** Set when nothing was linked because the user removed this project. */
  skipped?: "removed";
}

/** Links `path` under the first of `base`, `base-2`, … that links it already or is free. */
function linkUnder(config: Config, path: string, base: string, reuse: (entry: string) => boolean): LinkedRepository {
  for (let attempt = 1; attempt <= MAX_ID_SUFFIX; attempt += 1) {
    const id = attempt === 1 ? base : `${base}-${attempt}`;
    if (!isValidProjectId(id)) break;
    const entry = join(config.projectsDir, id);
    if (linkTarget(entry) === path) return { id, path, created: false };
    const kind = entryKind(entry);
    if (kind === "missing") symlinkSync(path, entry, "dir");
    else if (kind === "link" && reuse(entry)) {
      const temp = `${entry}.${process.pid}.tmp`;
      symlinkSync(path, temp, "dir");
      renameSync(temp, entry);
    } else continue;
    return { id, path, created: true };
  }
  throw new CliError(`Too many host projects named ${base}`, 2);
}

/** Links `repo` as `<projectsDir>/<id>`; the same repository keeps its id, another one with the same name gets `-2`, `-3`, … */
export function linkRepository(config: Config, repo: string, name?: string): LinkedRepository {
  const path = resolveRepository(config, repo);
  const base = projectIdFromName(name ?? basename(path));
  if (!base) throw new CliError(`Cannot derive a project id from "${name ?? basename(path)}"; pass --name`, 2);
  mkdirSync(config.projectsDir, { recursive: true });
  const linked = linkUnder(config, path, base, () => false);
  forgetRemoved(config.dataDir, linked);
  return linked;
}

/**
 * Links `repo` as `<id>` for the desktop's sync. A link of that id is re-pointed only when its folder is gone; a live one
 * keeps its folder and `repo` gets `-2`, `-3`, … Skips a project the user removed unless `restore`.
 */
export function linkRepositoryAs(config: Config, repo: string, id: string, restore = false): LinkedRepository {
  if (!isValidProjectId(id)) throw new CliError(`"${id}" is not a valid project id`, 2);
  const path = resolveRepository(config, repo);
  if (!restore && wasRemoved(config.dataDir, { id, path })) return { id, path, created: false, skipped: "removed" };
  mkdirSync(config.projectsDir, { recursive: true });
  const linked = linkUnder(config, path, id, (entry) => linkTarget(entry) === null);
  if (restore) forgetRemoved(config.dataDir, { id, path });
  return linked;
}

/** The repositories linked into the host workspace, as `{ id, path }` (dangling links are skipped). */
export const linkedRepositories = (config: Config): ProjectLink[] => projectLinks(config.projectsDir);

export interface WorkspacePairing {
  link: string;
  url: string;
  localUrl: string;
  name: string;
  token: string;
  running: RunningWorkspace | null;
}

/** Pairing details of the host workspace controller; `null` when it has no token yet and `create` is false. */
export function workspacePairing(env: Env, create: boolean): WorkspacePairing | null {
  const running = runningWorkspace(loadHostWorkspaceConfig(env, {}, false));
  const config = loadHostWorkspaceConfig(env, running ? { bind: running.bind, port: String(running.port) } : {});
  if (create) ensureDirectories(config);
  const resolved = resolveToken(config, { create });
  if (!resolved) {
    if (create) throw new CliError("Could not load or create the host workspace token");
    return null;
  }
  const url = env.TESSERACT_HOST_WORKSPACE_PUBLIC_URL ? config.publicUrl : (tailscaleServeUrl(config.host, config.port, env) ?? config.publicUrl);
  const name = `${config.sandboxId} (host)`;
  return { link: buildPairingLink({ url, token: resolved.token, name }), url, localUrl: localApiUrl(config), name, token: resolved.token, running };
}

/** `GET /v1/host/workspace` of the host shell daemon: how a PIN-unlocked device reaches the host workspace controller. */
export function hostWorkspaceAccess(env: Env): HostWorkspaceAccess | null {
  const pairing = workspacePairing(env, false);
  if (!pairing) return null;
  const config = loadHostWorkspaceConfig(env, {}, false);
  return { url: pairing.url, token: pairing.token, name: pairing.name, projects: linkedRepositories(config) };
}

/**
 * The running host workspace controller as the host daemon links its emulator and Simulator to it: its own listen
 * address (loopback unless it is bound to the Tailscale IPv4) and token; null while none runs.
 */
export function localWorkspaceLink(env: Env): { sandboxUrl: string; token: string } | null {
  const running = runningWorkspace(loadHostWorkspaceConfig(env, {}, false));
  if (!running) return null;
  const config = loadHostWorkspaceConfig(env, { bind: running.bind, port: String(running.port) });
  const resolved = resolveToken(config, { create: false });
  return resolved ? { sandboxUrl: localApiUrl(config), token: resolved.token } : null;
}

/** A service manager or the desktop app starts us with a short PATH: add where Claude Code and Homebrew install their commands. */
function servePath(env: Env): string {
  const home = env.HOME || homedir();
  const parts = hostToolPath(env).split(":").filter(Boolean);
  const extra = USER_BIN_DIRS.map((dir) => join(home, dir)).filter((dir) => !parts.includes(dir) && existsSync(dir));
  return [...parts, ...extra].join(":");
}

function serve(args: string[], io: HostCliIo): null {
  const { values } = parseArgs({ args, options: { bind: { type: "string" }, port: { type: "string" } }, strict: true });
  const config = loadHostWorkspaceConfig(io.env, values);
  // Claude Code and its commands inherit this process's env: give them the SDK and JDK chosen for the host shell.
  Object.assign(process.env, savedToolchainEnv(io.env));
  process.env.PATH = servePath(process.env);
  if (config.host === LOOPBACK) io.output.err(`Listening on ${LOOPBACK} only: phones and other computers need Tailscale (or --bind <its IPv4>)`);
  ensureDirectories(config);
  const lock = lockWorkspace(config);
  for (const file of [pidFile(config), bindFile(config)]) rmSync(file, { force: true });
  let controller: ReturnType<typeof startController>;
  try {
    controller = startController(config);
  } catch (error) {
    lock.release();
    throw error;
  }
  const running: RunningWorkspace = { bind: config.host, port: config.port, publicUrl: config.publicUrl };
  writeFileSync(bindFile(config), JSON.stringify(running), { mode: 0o600 });
  writeFileSync(pidFile(config), `${process.pid}\n`, { mode: 0o600 });
  const shutdown = () => {
    if (readPid(config) === process.pid) rmSync(pidFile(config), { force: true });
    void controller.stop().finally(() => {
      lock.release();
      process.exit(0);
    });
  };
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  return null;
}

/**
 * A Linux `serve` of this workspace with no usable pid file (a build from before the pid file, or one whose file a
 * later `serve` replaced), found by the database it holds open. Without it an outdated controller could never be
 * replaced: it keeps answering on the port, so a new `serve` is never started.
 */
export function unrecordedServePid(config: Pick<Config, "dbPath">, procRoot = "/proc"): number | null {
  if (process.platform !== "linux" && procRoot === "/proc") return null;
  let entries: string[];
  try {
    entries = readdirSync(procRoot);
  } catch {
    return null;
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry) || Number(entry) === process.pid) continue;
    try {
      const command = readFileSync(join(procRoot, entry, "cmdline"), "utf8").replaceAll("\0", " ");
      if (!SERVE_COMMAND.test(command)) continue;
      const fdDir = join(procRoot, entry, "fd");
      if (readdirSync(fdDir).some((fd) => readlinkSync(join(fdDir, fd)) === config.dbPath)) return Number(entry);
    } catch {
      continue;
    }
  }
  return null;
}

/** SIGTERMs the running `serve` (the pid file's, else an unrecorded one); `false` when none is running. */
export function stopWorkspace(config: Config): boolean {
  const pid = runningPid(config) ?? unrecordedServePid(config);
  if (pid === null) return false;
  rmSync(pidFile(config), { force: true });
  try {
    process.kill(pid, "SIGTERM");
    return true;
  } catch {
    return false;
  }
}

function stop(args: string[], io: HostCliIo): number {
  const { values } = parseArgs({ args, options: { json: { type: "boolean", default: false } }, strict: true });
  const stopped = stopWorkspace(loadHostWorkspaceConfig(io.env, {}, false));
  io.output.out(values.json ? JSON.stringify({ stopped }) : stopped ? "Stopped the host workspace" : "The host workspace is not running");
  return 0;
}

function markConfidential(config: Config, projectId: string): void {
  const db = openDatabase(config.dbPath);
  try {
    new Repositories(db).markConfidential(projectId, nowIso());
  } finally {
    db.close();
  }
}

function add(args: string[], io: HostCliIo): number {
  const { values, positionals } = parseArgs({
    args,
    options: {
      name: { type: "string" },
      id: { type: "string" },
      restore: { type: "boolean", default: false },
      confidential: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
    },
    allowPositionals: true,
    strict: true,
  });
  if (positionals.length > 1) throw new CliError("host workspace add takes at most one path", 2);
  if (values.name !== undefined && values.id !== undefined) throw new CliError("Pass either --name or --id, not both", 2);
  const config = loadHostWorkspaceConfig(io.env, {}, false);
  ensureDirectories(config);
  const repo = resolve(io.cwd ?? process.cwd(), positionals[0] ?? ".");
  const linked = values.id !== undefined ? linkRepositoryAs(config, repo, values.id, values.restore) : linkRepository(config, repo, values.name);
  if (values.confidential && !linked.skipped) markConfidential(config, linked.id);
  if (values.json) io.output.out(JSON.stringify(linked));
  else if (linked.skipped) io.output.out(`Skipped ${linked.path}: you removed this project (--restore links it again)`);
  else io.output.out(`${linked.created ? "Linked" : "Already linked"} ${linked.path} as host project ${linked.id}`);
  return 0;
}

function pair(args: string[], io: HostCliIo): number {
  const { values } = parseArgs({ args, options: { json: { type: "boolean", default: false } }, strict: true });
  const pairing = workspacePairing(io.env, true);
  if (!pairing) throw new CliError("Could not load or create the host workspace token");
  const { link, url, localUrl, name, running } = pairing;
  if (values.json) {
    io.output.out(JSON.stringify({ link, url, localUrl, name, running }));
    return 0;
  }
  io.output.out(renderANSI(link, { ecc: "L", border: 2 }));
  io.output.out(`Scan with the Tesseract app, or open this link on the phone:\n\n  ${link}\n`);
  io.output.out(`Host workspace ${name} · ${url}`);
  io.output.err("The link contains the host workspace token: share it only with your own devices.");
  return 0;
}

export function hostWorkspaceCli(args: string[], io: HostCliIo): number | null {
  const [command, ...rest] = args;
  switch (command) {
    case "serve":
      return serve(rest, io);
    case "add":
      return add(rest, io);
    case "pair":
      return pair(rest, io);
    case "stop":
      return stop(rest, io);
    default:
      throw new CliError(`Unknown host workspace command "${command ?? ""}"; expected serve, add, stop or pair`, 2);
  }
}
