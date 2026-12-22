import type { EventSubscription } from "expo-modules-core";
import { TAILNET_DEFAULT_CONTROL_URL, type DeviceKey, type TailnetStatus } from "@tesseract/protocol";

import * as Tailnet from "@/modules/tesseract-tailnet";
import { createLogger } from "@/lib/logger";

import { tailnetConfigStorage, type TailnetConfig } from "../store/tailnet-config-storage";
import { useTailnetStore } from "../store/tailnet-store";
import {
  TAILNET_LOGIN_TIMEOUT_MS,
  TAILNET_READY_TIMEOUT_MS,
  TAILNET_START_TIMEOUT_MS,
  TAILNET_STATUS_POLL_MS,
  TAILNET_STATUS_TIMEOUT_MS,
  TAILNET_STOP_TIMEOUT_MS,
} from "../utils/constants";
import { TailnetUnavailableError } from "../utils/errors";
import { isTailscaleConfig } from "../utils/mode";
import { withTimeout } from "../utils/timeout";
import { forwardKey, loopbackUrl, normalizeSuffix, tailnetTargetOf, type TailnetTarget } from "../utils/url";

const log = createLogger("tailnet");

let lastSummary: string | null = null;

function summarize(status: TailnetStatus | null): string {
  if (!status) return "none";
  const online = status.peers.filter((peer) => peer.online).map((peer) => peer.hostName);
  return JSON.stringify({ state: status.state, error: status.error ?? null, ips: status.ips, online });
}

let subscription: EventSubscription | null = null;
let starting: Promise<void> | null = null;
let generation = 0;
const forwards = new Map<string, Promise<number>>();
const ports = new Map<string, number>();
const targets = new Map<string, TailnetTarget>();

function clearForwards(): void {
  if (forwards.size > 0) log.info("forwards cleared", { count: forwards.size });
  generation += 1;
  forwards.clear();
  ports.clear();
  targets.clear();
}

function applyStatus(status: TailnetStatus | null): void {
  const store = useTailnetStore.getState();
  const summary = summarize(status);
  if (summary !== lastSummary) {
    lastSummary = summary;
    log.info("status", summary);
  }
  if (status?.state !== "running") clearForwards();
  store.setStatus(status);
  const suffix = normalizeSuffix(status?.magicDnsSuffix);
  const config = store.config;
  if (suffix && config && config.magicDnsSuffix !== suffix) {
    const next = { ...config, magicDnsSuffix: suffix };
    store.setConfig(next);
    void tailnetConfigStorage.write(next).catch(() => undefined);
  }
}

function ensureListening(): void {
  subscription ??= Tailnet.addStatusListener(applyStatus);
}

async function refreshStatus(): Promise<void> {
  applyStatus(await withTimeout(Tailnet.status(), TAILNET_STATUS_TIMEOUT_MS, "Reading the status"));
}

function startNode(config: TailnetConfig, authKey?: string): Promise<void> {
  ensureListening();
  clearForwards();
  log.info("start node", { hostname: config.hostname, withKey: Boolean(authKey) });
  let run: Promise<void> | null = null;
  run = (async () => {
    try {
      await withTimeout(
        Tailnet.start({ controlUrl: config.loginServer, authKey, hostname: config.hostname }),
        TAILNET_START_TIMEOUT_MS,
        "Starting the node",
      );
    } catch (error) {
      log.error("start node failed", error);
      throw error;
    } finally {
      if (starting === run) starting = null;
      await refreshStatus().catch(() => undefined);
    }
  })();
  starting = run;
  return run;
}

async function storedConfig(): Promise<TailnetConfig | null> {
  const store = useTailnetStore.getState();
  if (store.config) return store.config;
  const config = await tailnetConfigStorage.read();
  if (config) store.setConfig(config);
  return config;
}

export const isTailnetAvailable = Tailnet.isTailnetAvailable;

/** The app kept running through its last time in the background, so its connections are still good. */
export const survivedBackground = (): boolean => Tailnet.survivedBackground();

export async function connectTailnet(key: DeviceKey): Promise<void> {
  const config: TailnetConfig = {
    loginServer: key.loginServer,
    hostname: key.hostname,
    magicDnsSuffix: normalizeSuffix(key.magicDnsSuffix),
  };
  await tailnetConfigStorage.write(config);
  useTailnetStore.getState().setConfig(config);
  if (!Tailnet.isTailnetAvailable()) throw new TailnetUnavailableError();
  await startNode(config, key.authKey);
}

/**
 * Joins the user's own tailnet on Tailscale's control plane (ADR 0017): no auth key, so a fresh node waits in
 * `needs_login` with an `authUrl`. A node signed in before keeps its hostname and state.
 */
export async function startTailscale(hostname: string): Promise<void> {
  const current = await storedConfig();
  const config: TailnetConfig = isTailscaleConfig(current)
    ? current
    : { loginServer: TAILNET_DEFAULT_CONTROL_URL, hostname, magicDnsSuffix: null };
  if (config !== current) {
    await tailnetConfigStorage.write(config);
    useTailnetStore.getState().setConfig(config);
  }
  if (!Tailnet.isTailnetAvailable()) throw new TailnetUnavailableError();
  await startNode(config);
}

/** Asks the node for a fresh login URL (after the key expired, or the previous URL was used up). */
export async function loginTailnet(): Promise<void> {
  if (!Tailnet.isTailnetAvailable()) throw new TailnetUnavailableError();
  ensureListening();
  await Tailnet.login();
  await refreshStatus();
}

export type LoginStep = { state: "needs_login"; authUrl: string } | { state: "running" };

/** Settles on the first status that either needs the user (a login URL) or is already signed in. */
export function waitForLoginStep(timeoutMs = TAILNET_LOGIN_TIMEOUT_MS): Promise<LoginStep> {
  const stepOf = (status: TailnetStatus | null): LoginStep | Error | null => {
    if (status?.state === "running") return { state: "running" };
    if (status?.state === "needs_login" && status.authUrl) return { state: "needs_login", authUrl: status.authUrl };
    if (status?.state === "error") return new Error(status.error ?? "The Tesseract Network failed to start");
    return null;
  };
  return new Promise((resolve, reject) => {
    const settle = (step: LoginStep | Error) => {
      clearTimeout(timer);
      unsubscribe();
      if (step instanceof Error) reject(step);
      else resolve(step);
    };
    const timer = setTimeout(() => settle(new Error("Tailscale didn't answer. Check your connection and try again.")), timeoutMs);
    const unsubscribe = useTailnetStore.subscribe(({ status }) => {
      const step = stepOf(status);
      if (step) settle(step);
    });
    const initial = stepOf(useTailnetStore.getState().status);
    if (initial) settle(initial);
  });
}

export async function resumeTailnet(): Promise<void> {
  if (starting) return starting;
  const config = await storedConfig();
  if (!config || !Tailnet.isTailnetAvailable()) return;
  ensureListening();
  const current = await Tailnet.status();
  log.info("resume", { state: current?.state ?? null });
  if (current?.state === "running" || current?.state === "starting") {
    applyStatus(current);
    return;
  }
  if (starting) return starting;
  await startNode(config);
}

let recovering: { restart: boolean; run: Promise<void> } | null = null;

async function runRecovery(restart: boolean): Promise<void> {
  if (starting) return starting;
  log.info("recover", { restart, forwards: targets.size });
  const stale = [...targets.values()];
  clearForwards();
  const closing = stale.map((target) => Tailnet.closeForward(target.host, target.port).catch(() => undefined));
  await withTimeout(Promise.all(closing), TAILNET_STATUS_TIMEOUT_MS, "Closing forwards").catch(() => undefined);
  const config = await storedConfig();
  if (!config) return;
  if (starting) return starting;
  if (restart) {
    await withTimeout(Tailnet.stop(), TAILNET_STOP_TIMEOUT_MS, "Stopping the node").catch((error: unknown) =>
      log.warn("stop node failed", error),
    );
  }
  await startNode(config);
}

/**
 * What an app restart used to fix after the network dropped: every loopback forward is closed (they can outlive the
 * path behind them and hang), and the node is started again. Starting a node that still claims to be running makes it
 * replace its sockets, which iOS kills while the app is suspended. `restart` cycles the node completely.
 * Callers at the same time share one recovery. The next request opens fresh forwards.
 */
export function recoverTailnet(options?: { restart?: boolean }): Promise<void> {
  if (!Tailnet.isTailnetAvailable()) return Promise.resolve();
  const restart = options?.restart === true;
  const current = recovering;
  if (current && (current.restart || !restart)) return current.run;
  const run = (current ? current.run.catch(() => undefined) : Promise.resolve())
    .then(() => runRecovery(restart))
    .finally(() => {
      if (recovering?.run === run) recovering = null;
    });
  recovering = { restart, run };
  return run;
}

export async function disconnectTailnet(options?: { logout?: boolean }): Promise<void> {
  log.info("disconnect", { logout: options?.logout === true });
  clearForwards();
  if (Tailnet.isTailnetAvailable()) {
    await (options?.logout ? Tailnet.logout() : Tailnet.stop());
  }
  if (options?.logout) {
    await tailnetConfigStorage.remove();
    useTailnetStore.getState().setConfig(null);
  }
  if (Tailnet.isTailnetAvailable()) await refreshStatus();
  else applyStatus(null);
}

function currentSuffix(): string | null {
  const { status, config } = useTailnetStore.getState();
  return normalizeSuffix(status?.magicDnsSuffix) ?? config?.magicDnsSuffix ?? null;
}

function isPending(): boolean {
  const { status } = useTailnetStore.getState();
  return starting !== null || status?.state === "starting";
}

const isRunning = (): boolean => useTailnetStore.getState().status?.state === "running";

async function waitForRunning(timeoutMs = TAILNET_READY_TIMEOUT_MS): Promise<boolean> {
  if (isRunning()) return true;
  await refreshStatus().catch(() => undefined);
  if (isRunning()) return true;
  if (!isPending()) return false;
  return new Promise((resolve) => {
    const finish = (value: boolean) => {
      clearTimeout(timer);
      clearInterval(poll);
      unsubscribe();
      resolve(value);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    const poll = setInterval(() => void refreshStatus().catch(() => undefined), TAILNET_STATUS_POLL_MS);
    const unsubscribe = useTailnetStore.subscribe(({ status }) => {
      if (status?.state === "running") finish(true);
      else if (!isPending()) finish(false);
    });
  });
}

function forwardPort(target: TailnetTarget): Promise<number> {
  const key = forwardKey(target);
  const existing = forwards.get(key);
  if (existing) return existing;
  const owner = generation;
  const pending = Tailnet.forward(target.host, target.port).then(
    (port) => {
      log.info("forward opened", { target: key, port });
      if (owner === generation) ports.set(key, port);
      return port;
    },
    (error: unknown) => {
      log.warn("forward failed", { target: key, error });
      if (owner === generation) forwards.delete(key);
      throw error;
    },
  );
  forwards.set(key, pending);
  targets.set(key, target);
  return pending;
}

/** Local forward to a node's port; unlike `resolveTailnetUrl` it fails instead of falling back to the plain URL. */
export async function forwardTailnetUrl(url: string): Promise<string> {
  if (!Tailnet.isTailnetAvailable()) throw new TailnetUnavailableError();
  const target = tailnetTargetOf(url, currentSuffix());
  if (!target) return url;
  if (!(await waitForRunning())) throw new Error("The Tesseract Network is not connected");
  return loopbackUrl(target, await forwardPort(target));
}

/** Drops the local forward of a tailnet URL (a probe that found nothing there), so it does not linger. */
export async function closeTailnetForward(url: string): Promise<void> {
  const target = tailnetTargetOf(url, currentSuffix());
  if (!target || !Tailnet.isTailnetAvailable()) return;
  const key = forwardKey(target);
  if (!forwards.has(key)) return;
  log.info("forward closed", { target: key });
  forwards.delete(key);
  ports.delete(key);
  targets.delete(key);
  await Tailnet.closeForward(target.host, target.port).catch(() => undefined);
}

/**
 * Sends the tailnet claim (`POST /v1/auth/claim`, ADR 0017) for a tailnet URL from the node itself, never through a
 * loopback forward: those are open to every app on the phone, and the controller would hand it a token as us.
 */
export async function claimOverTailnet(url: string): Promise<Tailnet.TailnetClaimReply> {
  if (!Tailnet.isTailnetAvailable()) throw new TailnetUnavailableError();
  const target = tailnetTargetOf(url, currentSuffix());
  if (!target) throw new Error("This computer is not on the Tesseract Network");
  if (!(await waitForRunning())) throw new Error("The Tesseract Network is not connected");
  return Tailnet.claim(target.host, target.port);
}

export function peekTailnetUrl(url: string): string | null {
  if (!Tailnet.isTailnetAvailable()) return url;
  const target = tailnetTargetOf(url, currentSuffix());
  if (!target) return url;
  const port = ports.get(forwardKey(target));
  return port ? loopbackUrl(target, port) : null;
}

export async function resolveTailnetUrl(url: string): Promise<string> {
  if (!Tailnet.isTailnetAvailable()) return url;
  const target = tailnetTargetOf(url, currentSuffix());
  if (!target) return url;
  if (!(await waitForRunning())) {
    log.warn("node not running, using the plain URL", { target: forwardKey(target) });
    return url;
  }
  return loopbackUrl(target, await forwardPort(target));
}
