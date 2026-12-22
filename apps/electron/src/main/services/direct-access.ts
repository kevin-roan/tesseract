import { join } from "node:path";
import { app } from "electron";
import { discoveryDisabled } from "../../core/connection";
import { resolveControllerCommand } from "../../core/host";
import { HOST_WORKSPACE, HostWorkspaceService, pairingToken, serviceManaged, workspaceAccounts, type WorkspacePairing } from "../../core/host-workspace";
import { effectiveEnv } from "../../core/docker";
import { apnsEnv } from "../../core/host-workspace/apns";
import { runCommand } from "../../core/process";
import { createLogger } from "../../core/log";
import { isLoopbackUrl } from "../../core/master-host";
import { readEnvValues, tailscaleIpv4 } from "../../core/sandbox";
import { stateDir } from "../../core/paths";
import { syncState } from "../../core/syncback";
import type { PairingInfo } from "../../shared/contracts/sandbox";
import { isQuitting } from "../app/lifecycle";
import { mainContext } from "../context";
import { adoptDirectMachine, provideDirectAccess } from "../ipc/connection";
import { hostTailnetDaemonEnv } from "./host-tailnet";
import { currentSettings } from "./settings";
import { repoRoot, sandboxContext } from "./resources";

const log = createLogger("direct-access");

let workspace: HostWorkspaceService | null = null;
let adopted: string | null = null;
let failure: string | null = null;
let paused = false;

export function controllerCommand(): string[] {
  return resolveControllerCommand({
    env: process.env,
    resourcesPath: app.isPackaged ? process.resourcesPath : null,
    packaged: app.isPackaged,
    repoRoot: repoRoot(),
    platform: process.platform,
  });
}

export function syncLinks() {
  return syncState({ stateDir: stateDir(mainContext().paths) });
}

async function workspaceEnv(): Promise<NodeJS.ProcessEnv> {
  const values = await readEnvValues(sandboxContext().envFile).catch(() => null);
  const accounts = workspaceAccounts(values?.TESSERACT_HOST_CLAUDE_ACCOUNTS, process.env.HOME || app.getPath("home"));
  return { ...process.env, ...hostTailnetDaemonEnv(), ...apnsEnv(currentSettings()), [HOST_WORKSPACE.accountsEnv]: accounts };
}

export function hostWorkspace(): HostWorkspaceService {
  workspace ??= new HostWorkspaceService({
    runner: async () => ({
      command: controllerCommand(),
      env: await workspaceEnv(),
      logFile: join(app.getPath("userData"), ...HOST_WORKSPACE.logFile),
      managed: () => serviceManaged(process.env),
    }),
    links: async () =>
      [...(await syncLinks().links()).values()].map(({ projectId, hostPath, confidential }) => ({ projectId, hostPath, ...(confidential ? { confidential } : {}) })),
    tailnetUp: async () => Boolean(await tailscaleIpv4({ run: runCommand }, effectiveEnv()).catch(() => "")),
    warn: (message) => log.warn(message),
  });
  return workspace;
}

export function directAccessEnabled(): boolean {
  const { fixtures, isTest } = mainContext();
  return !fixtures && !isTest && !discoveryDisabled(process.env) && process.platform !== "win32";
}

function pairingKey(pairing: WorkspacePairing): string {
  return `${pairing.localUrl} ${pairing.link}`;
}

async function ensureDirect(force = false): Promise<WorkspacePairing> {
  const pairing = await hostWorkspace().ensure();
  if (force || adopted !== pairingKey(pairing)) {
    await adoptDirectMachine({ apiUrl: pairing.localUrl, token: pairingToken(pairing), name: null, pairingUrl: pairing.url });
    adopted = pairingKey(pairing);
  }
  failure = null;
  return pairing;
}

async function check(force = false): Promise<void> {
  if (!directAccessEnabled() || paused) return;
  try {
    await ensureDirect(force);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message !== failure) log.warn(`direct access is not running: ${message}`);
    failure = message;
  }
}

export function syncDirectLinks(): void {
  if (directAccessEnabled()) void hostWorkspace().syncAll();
}

/** The bind address or public URL changed: move the controller and the saved machine to it. */
export async function restartDirectAccess(): Promise<void> {
  if (!directAccessEnabled() || isQuitting()) return;
  await hostWorkspace().restart();
  await check();
}

/** Takes the controller down until `resumeController` runs; the health check leaves it alone meanwhile. */
export async function stopController(): Promise<void> {
  if (!directAccessEnabled()) return;
  paused = true;
  await hostWorkspace().stop();
}

export async function resumeController(): Promise<void> {
  if (!directAccessEnabled()) return;
  paused = false;
  await hostWorkspace().stop();
  adopted = null;
  await check(true);
  await hostWorkspace().syncAll();
}

export async function directPairing(): Promise<PairingInfo> {
  const pairing = directAccessEnabled() ? await ensureDirect() : await hostWorkspace().ensure();
  return { link: pairing.link, url: pairing.url, name: pairing.name, local: isLoopbackUrl(pairing.url), direct: true };
}

export function startDirectAccess(): () => void {
  if (!directAccessEnabled()) return () => undefined;
  provideDirectAccess(() => check(true));
  void check().then(() => hostWorkspace().syncAll());
  const timer = setInterval(() => void check(), HOST_WORKSPACE.healthIntervalMs);
  return () => {
    clearInterval(timer);
    provideDirectAccess(null);
  };
}
