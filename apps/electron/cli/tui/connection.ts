import { realpathSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { TesseractClient } from "@tesseract/client";
import { buildPairingLink, type Project } from "@tesseract/protocol";
import { connectionFromEnv, readConfig, updateConfig } from "../../src/core/config";
import { DISCOVERY, hasSealedToken, isDirectConnection, readStoredConnection, storeConnection } from "../../src/core/connection";
import { resolveControllerCommand } from "../../src/core/host";
import { ensureWorkspace, HOST_WORKSPACE, pairingToken, readPairing, serviceManaged, type WorkspaceRunner } from "../../src/core/host-workspace";
import { resolveDevice, type CliIo as SyncCliIo } from "../../src/core/syncback/connect";
import { IpcError } from "../../src/shared/ipc-types";
import type { CliRuntime } from "../runtime";
import { TUI_LABELS } from "./labels";
import { readMachineEntries } from "./settings";
import type { ConnectionSource, MachineEntry, TuiConnection } from "./types";

export interface ConnectOptions {
  runtime: CliRuntime;
  env: NodeJS.ProcessEnv;
  cwd: string;
  signal?: AbortSignal;
  device?: string;
  onStatus?: (msg: string) => void;
}

export interface ResolveProjectOptions {
  cwd: string;
  path?: string;
  project?: string;
  autoLink?: boolean;
  runnerFactory?: () => WorkspaceRunner;
}

const silentSyncIo: SyncCliIo = { stdout: () => {}, stderr: () => {} };

function safeRealpath(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

function repoRoot(runtime: CliRuntime): string | null {
  try {
    return runtime.sandboxContextDir();
  } catch {
    return null;
  }
}

function buildWorkspaceRunner(runtime: CliRuntime, env: NodeJS.ProcessEnv, cwd: string, signal?: AbortSignal): WorkspaceRunner {
  const resources = runtime.resourcesDir;
  return {
    command: resolveControllerCommand({
      env,
      resourcesPath: resources,
      packaged: resources !== null,
      repoRoot: resources ? null : repoRoot(runtime),
      platform: runtime.platform,
    }),
    env,
    cwd,
    logFile: join(runtime.userDataDir, ...HOST_WORKSPACE.logFile),
    signal,
    managed: () => serviceManaged(env, runtime.platform),
  };
}

function isSameOrInside(target: string, parent: string): boolean {
  const rel = relative(parent, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function matchMachineEntry(entries: readonly MachineEntry[], device: string): MachineEntry | null {
  const wanted = device.trim().toLowerCase();
  const byName = entries.filter((entry) => entry.name?.toLowerCase() === wanted);
  const matches = byName.length ? byName : entries.filter((entry) => entry.url.toLowerCase() === wanted || hostOf(entry.url) === wanted);
  if (matches.length > 1) throw new IpcError("invalid_argument", `Multiple saved machines match "${device}"`);
  return matches[0] ?? null;
}

async function verifiedClient(
  baseUrl: string,
  token: string,
  name: string,
  source: ConnectionSource,
  fallbackRuntime: "host" | "sandbox",
  options: { signal?: AbortSignal; timeoutMs?: number; localUrl?: string; started?: boolean } = {},
): Promise<{ connection: TuiConnection; client: TesseractClient }> {
  const client = new TesseractClient({ baseUrl, token });
  const health = await client.health({ signal: options.signal, timeoutMs: options.timeoutMs });
  return {
    connection: {
      baseUrl,
      token,
      name,
      runtime: health.runtime ?? fallbackRuntime,
      source,
      ...(options.localUrl ? { localUrl: options.localUrl } : {}),
      ...(options.started !== undefined ? { started: options.started } : {}),
      version: health.version,
    },
    client,
  };
}

export async function connectController(options: ConnectOptions): Promise<{ connection: TuiConnection; client: TesseractClient }> {
  const { runtime, env, cwd, signal, device, onStatus } = options;
  const data = await readConfig(runtime.configFile);

  if (device?.trim()) {
    onStatus?.(TUI_LABELS.connecting);
    const localMatch = matchMachineEntry(readMachineEntries(data), device);
    if (localMatch?.direct) {
      if (!localMatch.token) throw new IpcError("unavailable", TUI_LABELS.status.sealedToken);
      return verifiedClient(localMatch.url, localMatch.token, localMatch.name ?? localMatch.url, "device", "host", { signal });
    }
    const resolved = await resolveDevice(device, { env, configFile: runtime.configFile }, silentSyncIo);
    if (!resolved) throw new IpcError("unavailable", TUI_LABELS.status.noConnection);
    return verifiedClient(resolved.apiUrl, resolved.token, resolved.name ?? resolved.apiUrl, "device", "sandbox", { signal });
  }

  const fromEnv = connectionFromEnv(env);
  if (fromEnv) {
    onStatus?.(TUI_LABELS.connecting);
    return verifiedClient(fromEnv.apiUrl, fromEnv.token, fromEnv.name ?? fromEnv.apiUrl, "env", "sandbox", { signal });
  }

  const stored = readStoredConnection(data, env, null);
  let storedTriedUrl: string | null = null;
  if (stored && !isDirectConnection(data, stored)) {
    storedTriedUrl = stored.apiUrl;
    onStatus?.(TUI_LABELS.connecting);
    try {
      return await verifiedClient(stored.apiUrl, stored.token, stored.name ?? stored.apiUrl, "config", "sandbox", {
        signal,
        timeoutMs: DISCOVERY.healthTimeoutMs,
      });
    } catch {
      void 0;
    }
  }

  let hostError: unknown = null;
  try {
    onStatus?.(TUI_LABELS.startingHost);
    const runner = buildWorkspaceRunner(runtime, env, cwd, signal);
    const initialPairing = await readPairing(runner);
    const { pairing, started } = await ensureWorkspace(runner, initialPairing);
    const token = pairingToken(pairing);
    return await verifiedClient(pairing.localUrl, token, pairing.name, "direct", "host", {
      signal,
      localUrl: pairing.localUrl,
      started,
    });
  } catch (error) {
    hostError = error;
  }

  if (stored && stored.apiUrl !== storedTriedUrl) {
    onStatus?.(TUI_LABELS.connecting);
    const direct = isDirectConnection(data, stored);
    try {
      return await verifiedClient(
        stored.apiUrl,
        stored.token,
        stored.name ?? stored.apiUrl,
        direct ? "direct" : "config",
        direct ? "host" : "sandbox",
        { signal },
      );
    } catch {
      void 0;
    }
  }

  if (hasSealedToken(data)) throw new IpcError("unavailable", TUI_LABELS.status.sealedToken);
  const detail = hostError instanceof Error ? hostError.message : undefined;
  throw new IpcError("unavailable", TUI_LABELS.status.noConnection, detail);
}

export async function resolveOrLinkProject(
  client: TesseractClient,
  connection: TuiConnection,
  options: ResolveProjectOptions,
): Promise<{ projects: Project[]; project: Project | null }> {
  const projects = await client.listProjects();
  if (options.project?.trim()) {
    const wanted = options.project.trim();
    const byId = projects.find((entry) => entry.id === wanted);
    if (byId) return { projects, project: byId };
    const lower = wanted.toLowerCase();
    const byName = projects.find((entry) => entry.name.toLowerCase() === lower);
    return { projects, project: byName ?? null };
  }

  const targetPath = safeRealpath(options.path ? resolve(options.cwd, options.path) : options.cwd);
  let best: { project: Project; pathLength: number } | null = null;
  for (const project of projects) {
    const projectPath = safeRealpath(project.path);
    if (!isSameOrInside(targetPath, projectPath)) continue;
    if (!best || projectPath.length > best.pathLength) best = { project, pathLength: projectPath.length };
  }
  if (best) return { projects, project: best.project };

  if (connection.runtime === "host" && (options.path !== undefined || options.autoLink === true)) {
    try {
      const name = basename(targetPath) || "project";
      const created = await client.createProject({ name, path: targetPath });
      return { projects: [...projects, created.project], project: created.project };
    } catch {
      return { projects, project: null };
    }
  }

  return { projects, project: null };
}

export async function linkHostFolder(client: TesseractClient, folderPath: string, name?: string): Promise<Project> {
  const resolved = safeRealpath(resolve(folderPath));
  const projectName = name?.trim() || basename(resolved);
  const { project } = await client.createProject({ name: projectName, path: resolved });
  return project;
}

export async function switchToMachine(
  configFile: string,
  machine: MachineEntry,
): Promise<{ connection: TuiConnection; client: TesseractClient }> {
  if (!machine.token) throw new IpcError("unavailable", TUI_LABELS.status.sealedToken);
  const verified = await verifiedClient(
    machine.url,
    machine.token,
    machine.name ?? machine.url,
    machine.direct ? "direct" : "config",
    machine.direct ? "host" : "sandbox",
  );
  await updateConfig(configFile, (data) => {
    const existing = Array.isArray(data.machines)
      ? (data.machines as Array<Record<string, unknown>>).find((entry) => typeof entry?.url === "string" && entry.url.trim() === machine.url)
      : undefined;
    const pairingUrl = typeof existing?.pairingUrl === "string" ? existing.pairingUrl : null;
    return storeConnection(data, { apiUrl: machine.url, token: machine.token, name: machine.name, pairingUrl }, null);
  });
  return verified;
}

export async function pairFromConnection(
  connection: TuiConnection,
  runtime: CliRuntime,
  env: NodeJS.ProcessEnv,
  cwd: string = process.cwd(),
): Promise<{ link: string; url: string; name: string }> {
  if (connection.runtime === "host") {
    try {
      const pairing = await readPairing(buildWorkspaceRunner(runtime, env, cwd));
      return { link: pairing.link, url: pairing.url, name: pairing.name };
    } catch {
      void 0;
    }
  }
  return {
    link: buildPairingLink({ url: connection.baseUrl, token: connection.token, name: connection.name }),
    url: connection.baseUrl,
    name: connection.name,
  };
}
