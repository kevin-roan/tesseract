import { cpus, homedir, totalmem } from "node:os";
import { shell } from "electron";
import { NETNS_WATCHDOG, NetnsWatchdog } from "@tesseract/protocol/netns";
import { effectiveEnv, probeDocker } from "../../core/docker";
import { createLogger, LogRing } from "../../core/log";
import { runCommand } from "../../core/process";
import {
  adoptExisting,
  composeDown,
  composeLogs,
  composeStatus,
  composeUp,
  currentStack,
  defaultChoices,
  defaultMode,
  findExisting,
  learnedTailnetDomain,
  readEnvValues,
  readPairing,
  runBuild,
  saveTailnetDomain,
  savedChoices,
  sidecarTailnetState,
  syncAccountEnv,
  tailscaleIpv4,
  tailscaleVolumeExists,
  validateChoices,
  withoutSecrets,
  writeStack,
  DEFAULT_IMAGE,
  DEFAULT_PROJECT,
  SANDBOX_LABELS,
  SANDBOX_TAILNET_OFF,
  TAILSCALE_SIDECAR,
  type HostResources,
  type SandboxContext,
  type ValidationContext,
} from "../../core/sandbox";
import type { DockerReport } from "../../shared/contracts/docker";
import type { BuildFailurePhase, BuildMode, BuildPhase, SandboxStackStatus, SandboxTailnetState, SetupChoices } from "../../shared/contracts/sandbox";
import { IpcError } from "../../shared/ipc-types";
import { externalUrl } from "../app/security";
import { mainContext } from "../context";
import { accountService, onAccountClaimChanged } from "../services/account";
import { sandboxContext } from "../services/resources";
import { saveConnection } from "./connection";
import { defineService } from "./_framework/define";
import { serviceEmitter } from "./_framework/events";

const RESUMABLE: BuildFailurePhase[] = ["up", "health", "pair"];

const events = serviceEmitter("sandbox");
const log = new LogRing();
let phase: BuildPhase = { kind: "idle" };
let build: AbortController | null = null;
let lastMode: BuildMode | null = null;
let tailnet: SandboxTailnetState = SANDBOX_TAILNET_OFF;
let tailnetKey = JSON.stringify(SANDBOX_TAILNET_OFF);

function context(): SandboxContext {
  return {
    ...sandboxContext(),
    env: effectiveEnv(),
    configFile: mainContext().configFile,
    saveConnection: async (connection) => {
      await saveConnection(connection);
    },
    tesseractNetKey: (hostname) => accountService().deviceKey("sandbox", hostname),
    accountClaim: () => accountService().claim(),
  };
}

const logger = createLogger("sandbox");

/** Signed in, another account or rotated keys: rewrite the tesseract-net env and recreate a running sandbox with it. */
async function applyAccountClaim(): Promise<void> {
  if (build) return;
  const ctx = context();
  if (!(await syncAccountEnv(ctx))) return;
  const status = await composeStatus(ctx).catch(() => null);
  if (!status?.services.some((service) => service.state === "running")) return;
  pushLog(SANDBOX_LABELS.stack.accountChanged);
  await emitStatus(await composeUp(ctx, { onLog: pushLog }));
}

function setPhase(next: BuildPhase): BuildPhase {
  phase = next;
  events.emit("phase", phase);
  return phase;
}

function pushLog(text: string): void {
  for (const line of log.push(text)) events.emit("log", line);
}

function hostResources(): HostResources {
  return {
    cpus: cpus().length,
    memBytes: totalmem(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    homeDir: homedir(),
  };
}

async function dockerReport(): Promise<DockerReport | null> {
  return probeDocker({ env: effectiveEnv() }).catch(() => null);
}

async function emitStatus(status: SandboxStackStatus): Promise<SandboxStackStatus> {
  events.emit("status", status);
  return status;
}

async function refreshStatus(): Promise<void> {
  await composeStatus(context())
    .then(emitStatus)
    .catch(() => undefined);
}

/** Restarts a sandbox left in the old network namespace of a tailscale sidecar that restarted on its own. */
function startNetnsWatchdog(): () => void {
  const watchdog = new NetnsWatchdog({
    docker: (args, timeoutMs) => runCommand("docker", args, { timeoutMs, env: effectiveEnv() }),
    project: async () => (await readEnvValues(sandboxContext().envFile))?.TESSERACT_COMPOSE_PROJECT || DEFAULT_PROJECT,
    log: (message, repair) => {
      if (repair.ok) logger.info(message);
      else logger.warn(message);
      pushLog(message);
    },
  });
  const timer = setInterval(() => {
    if (build) return;
    void watchdog
      .check()
      .then((repairs) => (repairs.length > 0 ? refreshStatus() : undefined))
      .catch((error: unknown) => logger.warn(`sandbox network check failed: ${error instanceof Error ? error.message : String(error)}`));
  }, NETNS_WATCHDOG.intervalMs);
  return () => clearInterval(timer);
}

async function validationContext(choices: SetupChoices): Promise<ValidationContext> {
  const ctx = context();
  const [report, saved] = await Promise.all([dockerReport(), readEnvValues(ctx.envFile)]);
  const host = hostResources();
  const needsVolume = choices.mode === "tailscale" && !choices.tsAuthKey.trim() && !saved?.TS_AUTHKEY;
  // A sandbox that already joined the Tesseract Network keeps working signed out; only the first start needs a key.
  const joined =
    choices.mode === "tesseract-net" && !accountService().signedIn() && Boolean(saved?.TESSERACT_LOGIN_SERVER)
      ? await tailscaleVolumeExists({ run: runCommand }, ctx.env, choices.project)
      : false;
  return {
    accountSignedIn: accountService().signedIn() || joined,
    maxCpus: report?.server?.ncpu || host.cpus,
    memBytes: report?.server?.memBytes || host.memBytes,
    savedAuthKey: Boolean(saved?.TS_AUTHKEY),
    tailscaleVolumeExists: needsVolume ? await tailscaleVolumeExists({ run: runCommand }, ctx.env, choices.project) : false,
  };
}

/**
 * ADR 0017: reads the tailscale-mode sidecar's login state; after the first login saves the tailnet domain and
 * recreates the sandbox so its public URL carries the MagicDNS name.
 */
async function refreshTailnet(): Promise<SandboxTailnetState> {
  const ctx = context();
  const values = await readEnvValues(ctx.envFile);
  const next = await sidecarTailnetState({ run: runCommand }, ctx.env, values).catch(() => SANDBOX_TAILNET_OFF);
  const key = JSON.stringify(next);
  if (key !== tailnetKey) {
    tailnet = next;
    tailnetKey = key;
    events.emit("tailnet", next);
  }
  const domain = learnedTailnetDomain(values, next);
  if (domain && !build) {
    await saveTailnetDomain(ctx.envFile, domain);
    pushLog(SANDBOX_LABELS.tailnet.domainLearned(domain));
    await emitStatus(await composeUp(ctx, { onLog: pushLog }));
  }
  return tailnet;
}

function startTailnetPoll(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const tick = () => {
    void refreshTailnet()
      .catch((error: unknown) => logger.warn(`sandbox tailnet check failed: ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => {
        if (stopped) return;
        timer = setTimeout(tick, tailnet.status === "running" || tailnet.status === "off" ? TAILSCALE_SIDECAR.idlePollMs : TAILSCALE_SIDECAR.pollMs);
      });
  };
  tick();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}

async function approveTailnet(): Promise<SandboxTailnetState> {
  const state = await refreshTailnet();
  const target = state.authUrl ? externalUrl(state.authUrl) : null;
  if (target) await shell.openExternal(target);
  return state;
}

export async function sandboxDefaults(): Promise<SetupChoices> {
  const ctx = context();
  const [report, tailscaleIp] = await Promise.all([dockerReport(), tailscaleIpv4({ run: runCommand }, ctx.env).catch(() => "")]);
  const choices = await savedChoices(ctx, { ...defaultChoices(hostResources(), report), mode: defaultMode(tailscaleIp) });
  return withoutSecrets(choices.bindAddr ? choices : { ...choices, bindAddr: tailscaleIp });
}

export function startSandboxBuild(mode: BuildMode): BuildPhase {
  if (build) throw new IpcError("unavailable", SANDBOX_LABELS.build.alreadyRunning);
  const resumeFrom =
    phase.kind === "failed" && lastMode === mode && RESUMABLE.includes(phase.phase) ? phase.phase : undefined;
  if (!resumeFrom) log.clear();
  lastMode = mode;
  const controller = new AbortController();
  build = controller;
  setPhase({ kind: "preflight" });
  void runBuild(context(), mode, { onLog: pushLog, onPhase: setPhase }, controller.signal, { resumeFrom })
    .then((final) => {
      if (final !== phase) setPhase(final);
    })
    .catch((error: unknown) =>
      setPhase({ kind: "failed", phase: "build", message: error instanceof Error ? error.message : String(error) }),
    )
    .finally(() => {
      if (build === controller) build = null;
      void refreshStatus();
      void refreshTailnet().catch(() => undefined);
    });
  return phase;
}

export async function adoptSandbox(): Promise<BuildPhase> {
  if (build) throw new IpcError("unavailable", SANDBOX_LABELS.build.alreadyRunning);
  const controller = new AbortController();
  build = controller;
  lastMode = null;
  log.clear();
  setPhase({ kind: "preflight" });
  const stack = await currentStack(context()).catch(() => null);
  const target = { project: stack?.project ?? DEFAULT_PROJECT, image: stack?.image ?? DEFAULT_IMAGE };
  void adoptExisting(context(), target, { onLog: pushLog, onPhase: setPhase }, controller.signal)
    .then((final) => {
      if (final !== phase) setPhase(final);
    })
    .catch((error: unknown) =>
      setPhase({ kind: "failed", phase: "pair", message: error instanceof Error ? error.message : String(error) }),
    )
    .finally(() => {
      if (build === controller) build = null;
      void refreshStatus();
    });
  return phase;
}

export function cancelSandboxBuild(): BuildPhase {
  build?.abort();
  return phase;
}

export function sandboxBuildPhase(): BuildPhase {
  return phase;
}

export function sandboxBuildLog(): string[] {
  return log.snapshot();
}

export async function saveSandboxStack(choices: SetupChoices) {
  return writeStack(context(), choices, await validationContext(choices));
}

export function sandboxPairing() {
  return readPairing(context());
}

export default defineService(
  "sandbox",
  {
    defaults: () => sandboxDefaults(),
    validate: async (_context, choices) => validateChoices(choices, await validationContext(choices)),
    save: (_context, choices) => saveSandboxStack(choices),
    stack: () => currentStack(context()),
    existing: async () => {
      const stack = await currentStack(context());
      return findExisting(context(), stack?.project ?? DEFAULT_PROJECT, stack?.image ?? DEFAULT_IMAGE);
    },
    build: (_context, mode) => startSandboxBuild(mode),
    cancel: () => cancelSandboxBuild(),
    phase: () => phase,
    up: async () => emitStatus(await composeUp(context(), { onLog: pushLog })),
    down: async (_context, removeVolumes) => emitStatus(await composeDown(context(), removeVolumes, { onLog: pushLog })),
    status: () => composeStatus(context()),
    logs: (_context, tail) => composeLogs(context(), tail),
    pairing: () => sandboxPairing(),
    tailnet: () => refreshTailnet(),
    approveTailnet: () => approveTailnet(),
  },
  {
    start: () => {
      const stopWatchdog = mainContext().fixtures || mainContext().isTest ? () => undefined : startNetnsWatchdog();
      const stopTailnet = mainContext().fixtures || mainContext().isTest ? () => undefined : startTailnetPoll();
      const stopClaim = mainContext().fixtures
        ? () => undefined
        : onAccountClaimChanged(() => {
            void applyAccountClaim().catch((error: unknown) => {
              logger.warn(`sandbox account update failed: ${error instanceof Error ? error.message : String(error)}`);
            });
          });
      return () => {
        stopWatchdog();
        stopTailnet();
        stopClaim();
        build?.abort();
      };
    },
  },
);
