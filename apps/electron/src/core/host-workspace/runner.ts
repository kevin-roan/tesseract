import { spawn } from "node:child_process";
import { mkdirSync, openSync, statSync } from "node:fs";
import { dirname, isAbsolute } from "node:path";
import { parsePairingLink } from "@tesseract/protocol";
import { IpcError } from "../../shared/ipc-types";
import { abortableSleep } from "../docker/system";
import { runCommand } from "../process";
import { HOST_WORKSPACE } from "./constants";
import { HOST_WORKSPACE_LABELS as L } from "./labels";

export interface WorkspaceRunner {
  /** `tesseract-controller` argv, e.g. `["bun", "apps/controller/src/index.ts"]`. */
  command: readonly string[];
  env: NodeJS.ProcessEnv;
  cwd?: string;
  logFile: string;
  signal?: AbortSignal;
  /** A login service owns the controller (`serviceManaged`). */
  managed?(): Promise<boolean>;
}

export interface LinkedRepo {
  id: string;
  path: string;
  created: boolean;
  /** The user removed this project; it is not linked again. */
  skipped?: "removed";
}

export interface RunningWorkspace {
  bind: string;
  /** Older controllers omit it. */
  port?: number;
  publicUrl: string;
}

export interface WorkspacePairing {
  /** The live controller; `null` when none runs, missing from older controllers. */
  running?: RunningWorkspace | null;
  link: string;
  url: string;
  localUrl: string;
  name: string;
}

export async function workspaceCommand<T>(runner: WorkspaceRunner, args: readonly string[]): Promise<T> {
  const [file = "", ...prefix] = runner.command;
  const result = await runCommand(file, [...prefix, ...HOST_WORKSPACE.workspaceArgs, ...args, "--json"], {
    env: runner.env,
    cwd: runner.cwd,
    timeoutMs: HOST_WORKSPACE.cliTimeoutMs,
    signal: runner.signal,
  });
  if (result.code !== 0) throw new IpcError("unavailable", L.failed(result.stderr.trim().replace(/^error:\s*/i, "") || `exit ${result.code}`));
  return JSON.parse(result.stdout.trim().split("\n").at(-1) ?? "") as T;
}

export function linkRepo(
  runner: WorkspaceRunner,
  path: string,
  naming: { name?: string; id?: string; restore?: boolean; confidential?: boolean } = {},
): Promise<LinkedRepo> {
  const flags = naming.id ? ["--id", naming.id, ...(naming.restore ? ["--restore"] : [])] : naming.name ? ["--name", naming.name] : [];
  return workspaceCommand<LinkedRepo>(runner, ["add", path, ...flags, ...(naming.confidential ? ["--confidential"] : [])]);
}

export function readPairing(runner: WorkspaceRunner): Promise<WorkspacePairing> {
  return workspaceCommand<WorkspacePairing>(runner, ["pair"]);
}

export function pairingToken(pairing: WorkspacePairing): string {
  const parsed = parsePairingLink(pairing.link);
  if (!parsed.ok) throw new IpcError("unavailable", L.badPairing);
  return parsed.value.token;
}

export async function workspaceHealthy(localUrl: string): Promise<boolean> {
  try {
    const response = await fetch(`${localUrl}${HOST_WORKSPACE.healthPath}`, { signal: AbortSignal.timeout(HOST_WORKSPACE.healthTimeoutMs) });
    return response.ok;
  } catch {
    return false;
  }
}

interface Launched {
  /** Another controller holds the workspace, so this one exited. */
  alreadyRunning: boolean;
}

function launch(runner: WorkspaceRunner): Launched {
  const launched: Launched = { alreadyRunning: false };
  const [file = "", ...prefix] = runner.command;
  mkdirSync(dirname(runner.logFile), { recursive: true });
  const log = openSync(runner.logFile, "a");
  const child = spawn(file, [...prefix, ...HOST_WORKSPACE.workspaceArgs, ...HOST_WORKSPACE.serveArgs], {
    detached: true,
    stdio: ["ignore", log, log],
    windowsHide: true,
    env: runner.env,
  });
  child.on("error", () => {});
  child.on("exit", (code) => {
    launched.alreadyRunning = code === HOST_WORKSPACE.alreadyRunningExit;
  });
  child.unref();
  return launched;
}

export async function stopWorkspace(runner: WorkspaceRunner, localUrl: string): Promise<void> {
  if (await runner.managed?.()) return;
  await stopUnmanaged(runner, localUrl);
}

/** Stops the recorded controller even when a login service owns it now. */
export async function stopUnmanaged(runner: WorkspaceRunner, localUrl: string): Promise<void> {
  await workspaceCommand<{ stopped: boolean }>(runner, ["stop"]);
  const deadline = Date.now() + HOST_WORKSPACE.startTimeoutMs;
  while (Date.now() < deadline && !runner.signal?.aborted && (await workspaceHealthy(localUrl))) {
    await abortableSleep(HOST_WORKSPACE.pollMs, runner.signal);
  }
}

/** Account ids the running controller offers; `null` when it can't be asked. */
export async function runningAccountIds(localUrl: string, token: string): Promise<string[] | null> {
  try {
    const response = await fetch(`${localUrl}${HOST_WORKSPACE.accountsPath}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(HOST_WORKSPACE.healthTimeoutMs),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { accounts?: { id?: unknown }[] };
    return (body.accounts ?? []).map((account) => String(account.id));
  } catch {
    return null;
  }
}

async function authorizedGet(url: string, token: string): Promise<Response | null> {
  try {
    return await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(HOST_WORKSPACE.healthTimeoutMs) });
  } catch {
    return null;
  }
}

/** When the controller executable `command` runs was last replaced; null when it is not a file path (e.g. `bun`). */
export function controllerBuiltAt(command: readonly string[]): number | null {
  const executable = command[0];
  if (!executable || !isAbsolute(executable)) return null;
  try {
    return statSync(executable).mtimeMs;
  } catch {
    return null;
  }
}

/**
 * A controller left running by an older app: it answers 404 for the folder browser, or it started before
 * the app's controller executable was replaced by an update (same version, new routes).
 */
export async function workspaceOutdated(localUrl: string, token: string, builtAt: number | null = null): Promise<boolean> {
  if ((await authorizedGet(`${localUrl}${HOST_WORKSPACE.foldersPath}`, token))?.status === 404) return true;
  if (builtAt === null) return false;
  const response = await authorizedGet(`${localUrl}${HOST_WORKSPACE.statusPath}`, token);
  if (!response?.ok) return false;
  const { startedAt } = (await response.json().catch(() => ({}))) as { startedAt?: unknown };
  const started = typeof startedAt === "string" ? Date.parse(startedAt) : Number.NaN;
  return Number.isFinite(started) && started < builtAt;
}

/** Whether anything would be lost by restarting the controller; unknown counts as busy. */
export async function workspaceBusy(localUrl: string, token: string): Promise<boolean> {
  const response = await authorizedGet(`${localUrl}${HOST_WORKSPACE.statusPath}`, token);
  if (!response?.ok) return true;
  const { counts } = (await response.json().catch(() => ({}))) as { counts?: Record<string, number> };
  if (!counts) return true;
  return ["runningProcesses", "activeBuilds", "terminals", "agentRuns"].some((key) => counts[key] !== 0);
}

async function unanswered(runner: WorkspaceRunner, localUrl: string): Promise<boolean> {
  for (let failures = 0; failures < HOST_WORKSPACE.launchAfterFailures; failures += 1) {
    if (failures > 0) await abortableSleep(HOST_WORKSPACE.pollMs, runner.signal);
    if (await workspaceHealthy(localUrl)) return false;
  }
  return true;
}

/** The live controller listens elsewhere than expected: read the pairing again and use its address. */
export class WorkspaceMovedError extends IpcError {
  constructor(localUrl: string) {
    super("unavailable", L.alreadyRunning(localUrl));
  }
}

async function assertNotMoved(runner: WorkspaceRunner, localUrl: string): Promise<WorkspacePairing> {
  const pairing = await readPairing(runner);
  if (pairing.running && pairing.localUrl !== localUrl) throw new WorkspaceMovedError(localUrl);
  return pairing;
}

/** Launches unless a login service owns the controller or the recorded one is still alive. */
async function launchUnowned(runner: WorkspaceRunner, localUrl: string): Promise<Launched | null> {
  if (await runner.managed?.()) return null;
  if ((await assertNotMoved(runner, localUrl)).running) throw new IpcError("unavailable", L.alreadyRunning(localUrl));
  if (await runner.managed?.()) return null;
  return launch(runner);
}

/** Starts `host workspace serve` detached once several health checks failed; `true` when it was started. */
export async function ensureWorkspaceRunning(runner: WorkspaceRunner, localUrl: string): Promise<boolean> {
  if (!(await unanswered(runner, localUrl))) return false;
  const launched = await launchUnowned(runner, localUrl);
  const deadline = Date.now() + HOST_WORKSPACE.startTimeoutMs;
  while (Date.now() < deadline && !runner.signal?.aborted) {
    await abortableSleep(HOST_WORKSPACE.pollMs, runner.signal);
    if (await workspaceHealthy(localUrl)) return launched !== null && !launched.alreadyRunning;
    if (launched?.alreadyRunning) await assertNotMoved(runner, localUrl);
  }
  throw new IpcError("unavailable", L.notStarted(localUrl, runner.logFile));
}
