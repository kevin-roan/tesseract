import { mkdir } from "node:fs/promises";
import { hostname as osHostname } from "node:os";
import { join } from "node:path";
import { app, net, shell } from "electron";
import { effectiveEnv } from "../../core/docker";
import {
  HOST_TAILNET,
  HostTailnetSupervisor,
  hostTailnetEnabled,
  hostTailnetEnv,
  hostTailnetHostname,
  listReceivedFiles,
  loadAvatar,
  nodeLogin,
  tailnetBinaryPath,
  tailnetRoute,
  whoisSocketPath,
  type SupervisorState,
} from "../../core/host-tailnet";
import { FILES_LABELS } from "../../core/files";
import { createLogger } from "../../core/log";
import { runCommand } from "../../core/process";
import { tailscaleIpv4 } from "../../core/sandbox";
import type { HostTailnetControl, HostTailnetMode, HostTailnetState, ReceivedFile } from "../../shared/contracts/tailnet";
import { IpcError } from "../../shared/ipc-types";
import { externalUrl } from "../app/security";
import { broadcast } from "../ipc/_framework/events";
import { accountService } from "./account";
import { repoRoot } from "./resources";
import { currentSettings, updateSettings } from "./settings";
import { applyTailnetRoute } from "./tailnet-route";

const log = createLogger("host-tailnet");

let supervisor: HostTailnetSupervisor | null = null;
let tailscaleDetected = false;
/** The user clicked Sign in this session; `auto` mode starts the node only after that or with saved state. */
let signInRequested = false;
let lastUrls: string | null = null;
let syncing: Promise<HostTailnetState> | null = null;
const urlListeners = new Set<() => void>();
const routeListeners = new Set<() => void>();
const stateListeners = new Set<(state: HostTailnetState) => void>();

function binary(): string | null {
  return tailnetBinaryPath({
    packaged: app.isPackaged,
    resourcesPath: app.isPackaged ? process.resourcesPath : null,
    repoRoot: repoRoot(),
    platform: process.platform,
    arch: process.arch,
  });
}

function whoisSocket(): string | null {
  return whoisSocketPath(app.getPath("userData"), process.platform);
}

function taildropDir(): string {
  return join(app.getPath("downloads"), HOST_TAILNET.taildropDir);
}

/** ADR 0017: Tailscale sign-in by default; a signed-in, explicitly configured Tesseract account uses its Headscale. */
export function hostTailnetControl(): HostTailnetControl {
  return accountService().signedIn() ? "account" : "tailscale";
}

function node(): HostTailnetSupervisor {
  supervisor ??= new HostTailnetSupervisor({
    binary,
    stateDir: join(app.getPath("userData"), HOST_TAILNET.stateDir),
    metaFile: join(app.getPath("userData"), HOST_TAILNET.metaFile),
    account: () => hostTailnetControl() === "account",
    deviceKey: (hostname) => accountService().deviceKey("desktop", hostname),
    whoisSocket: whoisSocket(),
    taildropDir: taildropDir(),
    onChange: (state) => publish(state),
  });
  return supervisor;
}

function wanted(): boolean {
  return signInRequested || hostTailnetControl() === "account" || node().hasSavedState();
}

function enabled(): boolean {
  return hostTailnetEnabled(currentSettings().hostTailnet, tailscaleDetected, wanted());
}

export function hostTailnetState(): HostTailnetState {
  const state = node().state();
  const on = enabled();
  const control = hostTailnetControl();
  return {
    mode: currentSettings().hostTailnet,
    enabled: on,
    status: state.status,
    control,
    tailscaleDetected,
    hostname: state.hostname ?? (on ? hostTailnetHostname(osHostname()) : null),
    shellUrl: state.urls?.shell ?? null,
    workspaceUrl: state.urls?.workspace ?? null,
    ...nodeLogin(state.node),
    taildropDir: on ? taildropDir() : null,
    received: state.received,
    node: state.node,
    error: state.error,
    binary: binary(),
  };
}

function publish(state: SupervisorState): void {
  const next = hostTailnetState();
  broadcast("tailnet", "state", next);
  for (const listener of stateListeners) listener(next);
  void applyTailnetRoute(state.node?.state === "running" ? tailnetRoute(state.node.magicDnsSuffix, state.proxy) : null).then((changed) => {
    if (changed) for (const listener of routeListeners) listener();
  });
  const urls = state.urls ? `${state.urls.shell} ${state.urls.workspace}` : null;
  if (urls === lastUrls) return;
  lastUrls = urls;
  notifyHostDaemonEnvChanged();
}

/**
 * Env for the host shell and host workspace daemons: loopback binds + Tesseract Network URLs while the node is wanted,
 * plus the signed-in account's claim settings (ADR 0016 §2g).
 */
export function hostTailnetDaemonEnv(): Record<string, string | undefined> {
  const account = hostTailnetControl() === "account" ? accountService().claim() : null;
  return hostTailnetEnv(supervisor?.urls() ?? null, account, whoisSocket(), taildropDir());
}

/** Fires on every node state change (onboarding follows the sign-in with it). */
export function onHostTailnetState(listener: (state: HostTailnetState) => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

/** Fires when machines on the node's tailnet became reachable from this app, or stopped being so. */
export function onTailnetRouteChanged(listener: () => void): () => void {
  routeListeners.add(listener);
  return () => {
    routeListeners.delete(listener);
  };
}

function notifyHostDaemonEnvChanged(): void {
  for (const listener of urlListeners) listener();
}

/** The account or its keys changed: daemons restart with the new claim env (only set while the node has URLs). */
export function onHostClaimChanged(): void {
  if (supervisor?.urls()) notifyHostDaemonEnvChanged();
}

/** Fires when the daemons' public URLs or claim env appear, change or go away (they then restart with the new env). */
export function onHostTailnetUrlsChanged(listener: () => void): () => void {
  urlListeners.add(listener);
  return () => {
    urlListeners.delete(listener);
  };
}

async function detectTailscale(): Promise<void> {
  tailscaleDetected = Boolean(await tailscaleIpv4({ run: runCommand }, effectiveEnv()).catch(() => ""));
}

/** Starts or stops the node to match the setting and whether Tailscale runs. */
export function syncHostTailnet(options: { redetect?: boolean } = {}): Promise<HostTailnetState> {
  const run = async () => {
    if (options.redetect) await detectTailscale();
    if (enabled()) await node().start((await node().joinedHostname()) ?? hostTailnetHostname(osHostname()));
    else await node().stop();
    const state = hostTailnetState();
    broadcast("tailnet", "state", state);
    return state;
  };
  const next = (syncing ?? Promise.resolve()).catch(() => undefined).then(run);
  syncing = next.finally(() => {
    if (syncing === next) syncing = null;
  });
  return next;
}

export async function setHostTailnetMode(mode: HostTailnetMode): Promise<HostTailnetState> {
  await updateSettings({ hostTailnet: mode });
  return syncHostTailnet();
}

export async function restartHostTailnet(): Promise<HostTailnetState> {
  await detectTailscale();
  if (!enabled()) return syncHostTailnet();
  await node().restart();
  return syncHostTailnet();
}

function waitForAuthUrl(timeoutMs: number): Promise<string | null> {
  const current = hostTailnetState();
  if (current.authUrl || current.status === "running") return Promise.resolve(current.authUrl);
  return new Promise((resolve) => {
    const timer = setTimeout(() => finish(null), timeoutMs);
    const stop = onHostTailnetState((state) => {
      if (state.authUrl) finish(state.authUrl);
      else if (state.status === "running" || state.status === "missing") finish(null);
    });
    function finish(url: string | null) {
      clearTimeout(timer);
      stop();
      resolve(url);
    }
  });
}

/**
 * Sign in with Tailscale (ADR 0017): starts the node (forcing it on when Tailscale runs here too), asks it for a
 * login URL when it has none and opens Tailscale's login page in the browser.
 */
export async function signInHostTailnet(): Promise<HostTailnetState> {
  signInRequested = true;
  if (!enabled()) await updateSettings({ hostTailnet: "on" });
  await syncHostTailnet();
  if (!hostTailnetState().authUrl) node().login();
  const url = await waitForAuthUrl(HOST_TAILNET.authUrlWaitMs);
  const target = url ? externalUrl(url) : null;
  if (target) await shell.openExternal(target);
  return hostTailnetState();
}

/** Signs this computer out of Tailscale: the node is removed there and waits for a new sign-in. */
export async function signOutHostTailnet(): Promise<HostTailnetState> {
  signInRequested = false;
  await node().logout();
  return syncHostTailnet();
}

export function hostTailnetAvatar(): Promise<string | null> {
  return loadAvatar(hostTailnetState().user?.profilePicUrl, (url, init) => net.fetch(url, { ...init, credentials: "omit" }));
}

export async function openTaildropFolder(): Promise<void> {
  const dir = taildropDir();
  await mkdir(dir, { recursive: true });
  const error = await shell.openPath(dir);
  if (error) throw new Error(error);
}

export function receivedFiles(): Promise<ReceivedFile[]> {
  return listReceivedFiles(taildropDir());
}

export async function openReceivedFile(name: unknown): Promise<void> {
  const file = (await receivedFiles()).find((item) => item.name === name);
  if (!file) throw new IpcError("not_found", FILES_LABELS.receivedMissing);
  const error = await shell.openPath(file.path);
  if (error) throw new IpcError("unavailable", FILES_LABELS.openFailed(error));
}

/** The account went away (sign-out, deletion, other server): drop the node's identity too. */
export async function resetHostTailnet(): Promise<void> {
  signInRequested = false;
  await node().reset();
  broadcast("tailnet", "state", hostTailnetState());
}

export async function initHostTailnet(): Promise<void> {
  await syncHostTailnet({ redetect: true }).catch((error: unknown) => {
    log.warn(`tesseract-tailnet startup failed: ${error instanceof Error ? error.message : String(error)}`);
  });
}

export function stopHostTailnet(): Promise<void> {
  return supervisor?.stop() ?? Promise.resolve();
}
