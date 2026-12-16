import type { ConnectionConfig } from "../../shared/contracts/connection";
import { CONNECTION_ENV, initialConnection, readConfig } from "../config";
import { discoverDocker, findMachine, hasSealedToken, listMachines } from "../connection";
import { configFilePath, currentPathEnvironment } from "../paths";
import { HttpSyncApi, type SyncApi } from "./api";
import { SANDBOX_DEVICE } from "./constants";
import { SyncBackError, errorMessage } from "./errors";
import { CLI_SYNC_LABELS } from "./labels";

export interface CliIo {
  stdout(line: string): void;
  stderr(line: string): void;
  /** A line rewritten in place on a terminal (null clears it); absent when stderr is not a TTY. */
  progress?(line: string | null): void;
}

export interface SyncConnection {
  api: SyncApi;
  label: string;
}

export interface SyncEnvironment {
  stateDir: string;
  cwd: string;
  env?: NodeJS.ProcessEnv;
  configFile?: string;
  /** `--device`: a saved machine's name or URL, or `sandbox` for the local one; unset uses the link's or the active one. */
  device?: string | null;
  connect?: (io: CliIo, device: string | null) => Promise<SyncConnection | null>;
}

export function connectionFor(config: ConnectionConfig): SyncConnection {
  return { api: new HttpSyncApi({ apiUrl: config.apiUrl, token: config.token }), label: config.name || config.apiUrl };
}

async function discovered(env: NodeJS.ProcessEnv, io: CliIo, sealed: boolean): Promise<ConnectionConfig | null | false> {
  const report = (error: string) =>
    io.stderr(sealed ? CLI_SYNC_LABELS.sealedToken(error, CONNECTION_ENV.url, CONNECTION_ENV.token) : CLI_SYNC_LABELS.noSandbox(error));
  try {
    const result = await discoverDocker({ env });
    if (result.ok) return result.config;
    report(result.error);
  } catch (error) {
    report(errorMessage(error));
  }
  return false;
}

/** The paired sandbox from the config file, else Docker discovery; null (reason on io) when none. */
export async function resolveConnection(environment: Omit<SyncEnvironment, "stateDir" | "cwd">, io: CliIo): Promise<ConnectionConfig | null> {
  const env = environment.env ?? process.env;
  const file = environment.configFile ?? configFilePath(currentPathEnvironment());
  const data = await readConfig(file);
  let config: ConnectionConfig | null | false = initialConnection(data, env);
  if (!config) config = await discovered(env, io, hasSealedToken(data));
  if (config === false) return null;
  if (!config) {
    io.stderr(CLI_SYNC_LABELS.notConnected);
    return null;
  }
  return config;
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** The saved machine called `device` (name, URL or host, case-insensitive); `sandbox` is the local Docker sandbox. */
export async function resolveDevice(device: string, environment: Omit<SyncEnvironment, "stateDir" | "cwd">, io: CliIo): Promise<ConnectionConfig | null> {
  const env = environment.env ?? process.env;
  const data = await readConfig(environment.configFile ?? configFilePath(currentPathEnvironment()));
  const active = initialConnection(data, env);
  const wanted = device.trim().toLowerCase();
  const machines = listMachines(data, active);
  const byName = machines.filter((machine) => machine.name?.toLowerCase() === wanted);
  const matches = byName.length ? byName : machines.filter((machine) => machine.apiUrl.toLowerCase() === wanted || hostOf(machine.apiUrl) === wanted);
  if (matches.length > 1) throw new SyncBackError(CLI_SYNC_LABELS.deviceAmbiguous(device, matches.map((machine) => machine.apiUrl)));
  const machine = matches[0];
  if (!machine) {
    if (wanted === SANDBOX_DEVICE) return (await discovered(env, io, false)) || null;
    const names = machines.filter((item) => !item.direct).map((item) => item.name ?? item.apiUrl);
    throw new SyncBackError(CLI_SYNC_LABELS.unknownDevice(device, [...names, SANDBOX_DEVICE]));
  }
  if (machine.direct) throw new SyncBackError(CLI_SYNC_LABELS.deviceIsDirect(machine.name ?? machine.apiUrl));
  const config = findMachine(data, machine.id, null) ?? (active?.apiUrl === machine.id ? active : null);
  if (!config) throw new SyncBackError(CLI_SYNC_LABELS.deviceSealed(machine.name ?? machine.apiUrl, CONNECTION_ENV.url, CONNECTION_ENV.token));
  return { ...config, name: config.name ?? machine.name };
}

/** `device` (else `environment.device`) by name, else the paired sandbox; null (reason on io) when none. */
export async function connectSandbox(environment: SyncEnvironment, io: CliIo, device: string | null = null): Promise<SyncConnection | null> {
  const wanted = device ?? environment.device ?? null;
  if (environment.connect) return environment.connect(io, wanted);
  const config = wanted ? await resolveDevice(wanted, environment, io) : await resolveConnection(environment, io);
  return config ? connectionFor(config) : null;
}
