import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { userInfo } from "node:os";
import { dirname, join } from "node:path";
import { HOST_SHELL_PORT, HOST_WORKSPACE_PORT } from "@tesseract/protocol";
import { isDockerReady, phaseFromReport, probeDocker } from "../../src/core/docker";
import { CONTROLLER_BINARY } from "../../src/core/host";
import { LEGACY_LABELS, migrateEnvFile, migrateLegacyStack } from "../../src/core/legacy";
import { pairingToken, readPairing, workspaceBusy, workspaceHealthy, type WorkspaceRunner } from "../../src/core/host-workspace";
import { isLoopbackUrl } from "../../src/core/master-host";
import { runCommand, commandError, type CommandResult } from "../../src/core/process";
import {
  composeDown,
  composeStatus,
  defaultChoices,
  readEnvValues,
  renderEnvFile,
  savedChoices,
  stackEndpoint,
  tailscaleVolumeExists,
  validateChoices,
  writeStack,
  type SandboxContext,
} from "../../src/core/sandbox";
import { firstHealthy } from "../../src/core/sandbox/health";
import { MODES } from "../../src/core/sandbox/constants";
import type { DockerReport } from "../../src/shared/contracts/docker";
import type { PairingInfo, SandboxStackStatus } from "../../src/shared/contracts/sandbox";
import { IpcError } from "../../src/shared/ipc-types";
import { ENV } from "../../src/shared/runtime";
import { positiveInt } from "../args";
import { REDACTED_VALUE, SERVER, SERVER_ENV } from "../constants";
import { table } from "../format";
import { emit, guarded, log, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { renderQr } from "../qr";
import {
  controllerCommand,
  directServeArgs,
  hostShellBind,
  imageMode,
  nextServerState,
  installChoices,
  parseServerState,
  planHostService,
  resolveTailscale,
  serveEntry,
  servicePath,
  tailscaleServeArgs,
  tailscaleServeOffArgs,
  type HostServiceId,
  type HostServicePlan,
  type ServerOptions,
  type ServerState,
  type ServiceCommand,
} from "../server/plan";
import { defineCommand, EXIT, type CliContext } from "../types";
import { describePairing, resolveSandboxPairing } from "./pair";
import { workspaceLogFile } from "./unsafe-repo";
import { describeServices, hostResources, parseComponents, runStackBuild } from "./sandbox";

const LABELS = CLI_LABELS.server;
const MAX_PORT = 65535;
/** Options that only mean something for the sandbox stack, so they ask for it. */
const SANDBOX_FLAGS = ["build", "reset-tailscale"] as const;
const SANDBOX_VALUES = ["mode", "hostname", "tailnet-domain", "authkey", "with", "image", "claude-token"] as const;

export interface HostPairing {
  link: string;
  url: string;
  name: string;
  pinSet: boolean;
}

function optionValue(context: CliContext, flag: string, envKey?: string): string | null {
  const value = context.values.get(flag) ?? (envKey ? context.env[envKey] : undefined);
  return value?.trim() ? value.trim() : null;
}

export function serverOptions(context: CliContext): ServerOptions {
  const rawMode = context.values.get("mode") ?? SERVER.defaultMode;
  const mode = MODES.find((candidate) => candidate === rawMode);
  if (!mode) usageError(LABELS.invalidMode(rawMode, MODES.join(", ")));
  const rawPort = context.values.get("host-https-port") ?? String(SERVER.defaultHttpsPort);
  const httpsPort = positiveInt(rawPort);
  if (httpsPort === null || httpsPort > MAX_PORT) usageError(LABELS.invalidPort(rawPort));
  const rawDirectPort = context.values.get("direct-https-port") ?? String(SERVER.defaultDirectHttpsPort);
  const directHttpsPort = positiveInt(rawDirectPort);
  if (directHttpsPort === null || directHttpsPort > MAX_PORT || directHttpsPort === httpsPort) usageError(LABELS.invalidDirectPort(rawDirectPort));
  const withValue = context.values.get("with");
  const selection = withValue === undefined ? null : parseComponents(withValue);
  selection?.notes.forEach((note) => log(context, note));
  const ios = context.flags.has("ios");
  if (ios && context.runtime.platform !== "darwin") usageError(LABELS.iosOnlyMac);
  return {
    sandbox: context.flags.has("sandbox") || SANDBOX_FLAGS.some((flag) => context.flags.has(flag)) || SANDBOX_VALUES.some((flag) => context.values.has(flag)),
    mode,
    hostname: optionValue(context, "hostname"),
    tailnetDomain: optionValue(context, "tailnet-domain", SERVER_ENV.tailnetDomain),
    authKey: optionValue(context, "authkey", SERVER_ENV.authKey),
    components: selection?.components ?? null,
    image: optionValue(context, "image"),
    build: context.flags.has("build"),
    claudeToken: optionValue(context, "claude-token", SERVER_ENV.claudeToken),
    hostShell: !context.flags.has("no-host-shell"),
    ios,
    httpsPort,
    directHttpsPort,
    resetTailscale: context.flags.has("reset-tailscale"),
    force: context.flags.has("force"),
    dryRun: context.flags.has("dry-run"),
  };
}

function commandLine(command: ServiceCommand): string {
  return [command.file, ...command.args].map((part) => (/^[\w@%+=:,./-]+$/.test(part) ? part : `'${part.replace(/'/g, "'\\''")}'`)).join(" ");
}

function run(context: CliContext, file: string, args: readonly string[], env: NodeJS.ProcessEnv = context.env): Promise<CommandResult> {
  return runCommand(file, args, { env, timeoutMs: SERVER.commandTimeoutMs, signal: context.signal });
}

async function runRequired(context: CliContext, command: ServiceCommand, env?: NodeJS.ProcessEnv): Promise<CommandResult> {
  let result = await run(context, command.file, command.args, env);
  for (let attempt = 0; result.code !== 0 && attempt < (command.retries ?? 0) && !context.signal.aborted; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, SERVER.retryDelayMs));
    result = await run(context, command.file, command.args, env);
  }
  if (result.code !== 0 && !command.optional) {
    throw new IpcError("unavailable", LABELS.commandFailed(commandLine(command), commandError(command.file, command.args, result)));
  }
  return result;
}

function statePath(context: CliContext): string {
  return join(context.runtime.userDataDir, SERVER.stateFile);
}

async function readState(context: CliContext): Promise<ServerState> {
  return parseServerState(await readFile(statePath(context), "utf8").catch(() => null));
}

async function writeState(context: CliContext, state: ServerState): Promise<void> {
  await mkdir(dirname(statePath(context)), { recursive: true });
  await writeFile(statePath(context), `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
}

function currentUid(): number {
  return process.getuid?.() ?? 0;
}

function servicePlan(context: CliContext, command: readonly string[], bind: string, tailscale: string | null, ios = false, service: HostServiceId = "host-shell"): HostServicePlan {
  return planHostService({
    service,
    platform: context.runtime.platform,
    home: context.runtime.paths.home,
    uid: currentUid(),
    command,
    bind,
    tailscale,
    env: context.env,
    ios,
  });
}

function toolEnv(context: CliContext, tailscale: string | null): NodeJS.ProcessEnv {
  return { ...context.env, PATH: [servicePath(tailscale), context.env.PATH].filter(Boolean).join(":") };
}

async function tailscaleIp(context: CliContext, tailscale: string): Promise<string | null> {
  const result = await run(context, tailscale, ["ip", "-4"]);
  return result.code === 0 ? (result.stdout.split(/\r?\n/)[0]?.trim() || null) : null;
}

async function probeUrl(url: string, signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch(`${url}/v1/health`, { signal: AbortSignal.any([signal, AbortSignal.timeout(SERVER.hostShellPollMs * 4)]) });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitService(context: CliContext, url: string): Promise<boolean> {
  const deadline = Date.now() + SERVER.hostShellReadyMs;
  while (Date.now() < deadline && !context.signal.aborted) {
    if (await probeUrl(url, context.signal)) return true;
    await new Promise((resolve) => setTimeout(resolve, SERVER.hostShellPollMs));
  }
  return false;
}

async function imagePresent(context: CliContext, image: string): Promise<boolean> {
  return (await run(context, "docker", ["image", "inspect", "--format", "{{.Id}}", image])).code === 0;
}

function dockerProblem(report: DockerReport | null, platform: NodeJS.Platform): string | null {
  if (!report) return LABELS.unknown;
  if (isDockerReady(report, platform)) return null;
  const phase = phaseFromReport(report, platform);
  return phase.kind === "blocked" ? phase.reason : (report.daemonError ?? LABELS.unknown);
}

function previewEnv(envText: string): string[] {
  return envText
    .split("\n")
    .filter((line) => line && !/^DEV_(UID|GID)=/.test(line))
    .map((line) => {
      const [key] = line.split("=", 1);
      const secret = key === "TESSERACT_TOKEN" || key === "TS_AUTHKEY" || key === SERVER_ENV.claudeToken;
      return `  ${secret && !line.endsWith("=") ? `${key}=${REDACTED_VALUE}` : line}`;
    });
}

async function hostPairing(context: CliContext, command: readonly string[], tailscale: string | null): Promise<HostPairing> {
  const [file, ...args] = command;
  const result = await run(context, file as string, [...args, "host", "pair", "--json"], toolEnv(context, tailscale));
  if (result.code !== 0) throw new IpcError("unavailable", LABELS.hostPairFailed(commandError(file as string, args, result)));
  const line = result.stdout.split(/\r?\n/).find((text) => text.trim().startsWith("{"));
  if (!line) throw new IpcError("unavailable", LABELS.hostPairFailed(result.stdout.trim()));
  return JSON.parse(line) as HostPairing;
}

function describeHost(host: HostPairing, qr: boolean, color: boolean, controller: string): string[] {
  return [
    `${LABELS.hostHeading}: ${host.name} · ${host.url}`,
    "",
    host.link,
    ...(qr ? ["", ...renderQr(host.link, color), ""] : [""]),
    LABELS.hostScan,
    ...(host.pinSet ? [] : [LABELS.pinMissing(controller)]),
  ];
}

function requireController(context: CliContext): string[] {
  const command = controllerCommand(context.runtime.execPath, context.env, context.runtime.platform);
  if (!command) throw new IpcError("not_found", LABELS.noController(dirname(context.runtime.execPath), ENV.controllerCommand));
  return command;
}

interface TailscaleAccess {
  bin: string | null;
  ip: string | null;
}

interface ServicePlans {
  shell: HostServicePlan | null;
  direct: HostServicePlan | null;
}

async function tailscaleAccess(context: CliContext, options: ServerOptions): Promise<TailscaleAccess> {
  const required = !options.sandbox || options.hostShell || options.mode === "host-tailscale";
  const bin = resolveTailscale(context.env, context.runtime.platform);
  if (required && !bin && !options.dryRun) throw new IpcError("not_found", LABELS.noTailscale);
  const ip = bin ? await tailscaleIp(context, bin) : null;
  if (required && !ip && !options.dryRun) throw new IpcError("unavailable", LABELS.noTailscaleIp);
  return { bin, ip };
}

function planServices(context: CliContext, options: ServerOptions, access: TailscaleAccess): ServicePlans {
  const { platform, execPath } = context.runtime;
  const command = controllerCommand(execPath, context.env, platform) ?? [join(dirname(execPath), CONTROLLER_BINARY)];
  const bind = hostShellBind(platform, access.ip ?? "<tailscale-ip>");
  return {
    shell: options.hostShell ? servicePlan(context, command, bind, access.bin, options.ios) : null,
    direct: options.sandbox && !access.ip ? null : servicePlan(context, command, bind, access.bin, false, "direct"),
  };
}

function describeService(context: CliContext, plan: HostServicePlan, name: string, serve: readonly string[], access: TailscaleAccess): string[] {
  return [
    LABELS.plannedService(name, plan.kind, plan.file),
    ...plan.text.trimEnd().split("\n").map((line) => `    ${line}`),
    ...[...plan.install, ...plan.takeover].map((step) => LABELS.plannedCommand(commandLine(step))),
    LABELS.plannedCommand(commandLine({ file: access.bin ?? SERVER.tailscaleBinary, args: [...serve] })),
  ];
}

function describeServicePlans(context: CliContext, options: ServerOptions, plans: ServicePlans, access: TailscaleAccess): string[] {
  const { platform, execPath } = context.runtime;
  const bind = hostShellBind(platform, access.ip ?? "<tailscale-ip>");
  return [
    ...(plans.direct ? describeService(context, plans.direct, LABELS.directHeading, directServeArgs(options.directHttpsPort, bind), access) : [LABELS.skippedDirect]),
    ...(plans.shell ? describeService(context, plans.shell, LABELS.hostHeading, tailscaleServeArgs(options.httpsPort, bind), access) : [LABELS.skippedHostShell]),
    ...(controllerCommand(execPath, context.env, platform) ? [] : [LABELS.noController(dirname(execPath), ENV.controllerCommand)]),
    ...(access.bin ? [] : [LABELS.noTailscale]),
  ];
}

async function startService(context: CliContext, plan: HostServicePlan, name: string, serve: readonly string[], tailscale: string, url: string, beforeTakeover?: () => Promise<void>): Promise<void> {
  log(context, LABELS.writing(plan.file));
  await mkdir(dirname(plan.file), { recursive: true });
  if (plan.logDir) await mkdir(plan.logDir, { recursive: true });
  await writeFile(plan.file, plan.text, { mode: 0o644 });
  for (const step of plan.install) await runRequired(context, step);
  await beforeTakeover?.();
  for (const step of plan.takeover) await runRequired(context, step);
  log(context, LABELS.serviceStarted(name, plan.kind));
  await runRequired(context, { file: tailscale, args: [...serve] });
  log(context, LABELS.serveAdded(name, serve.find((arg) => arg.startsWith("--https="))?.slice("--https=".length) ?? ""));
  if (await waitService(context, url)) log(context, LABELS.serviceReady(name, url));
  else log(context, LABELS.serviceNotReady(name, url, plan.logDir ?? "journalctl --user"));
}

async function install(context: CliContext): Promise<number> {
  const options = serverOptions(context);
  const { platform } = context.runtime;
  const sandbox = await context.runtime.sandboxContext();
  const access = await tailscaleAccess(context, options);
  const plans = planServices(context, options, access);
  if (plans.direct && !options.dryRun) await assertDirectIdle(context, options.force, requireController(context), access.bin);
  const kept = !options.sandbox && (await readEnvValues(sandbox.envFile)) !== null;

  const stack = options.sandbox ? await installSandbox(context, options, sandbox, access) : { code: EXIT.ok, lines: [kept ? LABELS.sandboxKept : LABELS.sandboxSkipped] };
  if (options.dryRun) {
    const lines = [LABELS.dryRun, ...stack.lines, ...describeServicePlans(context, options, plans, access)];
    emit(context, { dryRun: true, sandbox: options.sandbox, mode: options.mode, envFile: sandbox.envFile, service: plans.shell, direct: plans.direct }, () => lines);
    return EXIT.ok;
  }
  if (stack.code !== EXIT.ok) return stack.code;
  for (const line of options.sandbox ? [] : stack.lines) log(context, line);

  const previous = await readState(context);
  if ((!plans.shell && !plans.direct) || !access.bin || !access.ip) {
    await writeState(context, nextServerState(previous, { tailscale: access.bin, direct: null, shell: null }));
    return printPairing(context, null, null);
  }
  const controller = requireController(context);
  const bind = hostShellBind(platform, access.ip);
  if (plans.direct) await assertDirectIdle(context, options.force, controller, access.bin);
  await writeState(
    context,
    nextServerState(previous, {
      tailscale: access.bin,
      direct: plans.direct ? { httpsPort: options.directHttpsPort, bind, serviceFile: plans.direct.file } : null,
      shell: plans.shell ? { httpsPort: options.httpsPort, bind, serviceFile: plans.shell.file, ios: plans.shell.ios } : null,
    }),
  );
  if (plans.direct) {
    const [file = "", ...args] = controller;
    // The service already owns the controller here, so the app does not start another one in between.
    const stop = async () => {
      await runRequired(context, { file, args: [...args, "host", "workspace", "stop"], optional: true });
    };
    await startService(context, plans.direct, LABELS.directHeading, directServeArgs(options.directHttpsPort, bind), access.bin, `http://${bind}:${HOST_WORKSPACE_PORT}`, stop);
  }
  if (plans.shell) {
    await startService(context, plans.shell, LABELS.hostHeading, tailscaleServeArgs(options.httpsPort, bind), access.bin, `http://${bind}:${HOST_SHELL_PORT}`);
  }
  log(context, LABELS.noIsolation);
  log(context, platform === "darwin" ? LABELS.autoLogin : LABELS.linger(context.env.USER || userInfo().username));
  return printPairing(context, controller, access.bin, plans.shell !== null);
}

interface SandboxInstall {
  code: number;
  lines: string[];
}

async function installSandbox(context: CliContext, options: ServerOptions, sandbox: SandboxContext, access: TailscaleAccess): Promise<SandboxInstall> {
  const { platform } = context.runtime;
  if (!options.dryRun) {
    const backup = migrateEnvFile(sandbox.envFile);
    if (backup) log(context, LEGACY_LABELS.envMigrated(sandbox.envFile, backup));
  }
  const report = await probeDocker({ env: context.env, signal: context.signal }).catch(() => null);
  const problem = dockerProblem(report, platform);
  if (problem && !options.dryRun) throw new IpcError("unavailable", LABELS.dockerNotReady(problem));

  const base = await savedChoices(sandbox, defaultChoices(hostResources(), report));
  const choices = installChoices(base, options, access.ip);
  const existing = await readEnvValues(sandbox.envFile);
  const volumePrefix = existing?.TESSERACT_VOLUME_PREFIX || choices.project;
  if (!options.dryRun) {
    const target = { project: choices.project, volumePrefix, image: choices.image, env: context.env, hostEnv: context.env };
    await migrateLegacyStack({ run: runCommand }, target, (line) => log(context, line));
  }
  const tailscaleVolume = `${volumePrefix}-tailscale`;
  if (options.resetTailscale && choices.mode !== "tailscale") usageError(LABELS.resetNeedsMode);
  if (options.resetTailscale && !options.authKey) usageError(LABELS.resetNeedsKey);
  const volumeExists =
    choices.mode === "tailscale" && (await tailscaleVolumeExists({ run: runCommand }, context.env, volumePrefix));
  const resetVolume = options.resetTailscale && volumeExists;
  const issues = validateChoices(choices, { savedAuthKey: Boolean(existing?.TS_AUTHKEY), tailscaleVolumeExists: volumeExists });
  if (issues.length > 0) usageError(issues.map((issue) => `${issue.field}: ${issue.message}`).join("\n"));

  const present = await imagePresent(context, choices.image);
  const mode = imageMode(options, present);

  if (options.dryRun) {
    const redacted = { ...choices, tsAuthKey: choices.tsAuthKey ? REDACTED_VALUE : "" };
    const envText = renderEnvFile(redacted, { uid: 0, gid: 0 }, { token: REDACTED_VALUE, claudeOAuthToken: options.claudeToken ? REDACTED_VALUE : undefined });
    return {
      code: EXIT.ok,
      lines: [
        ...(problem ? [LABELS.dockerNotReady(problem)] : []),
        LABELS.plannedEnv(sandbox.envFile),
        ...previewEnv(envText),
        LABELS.plannedImage(mode, choices.image),
        ...(resetVolume ? [LABELS.resettingTailscale(tailscaleVolume)] : []),
      ],
    };
  }

  if (resetVolume) {
    log(context, LABELS.resettingTailscale(tailscaleVolume));
    await composeDown(sandbox, false, { onLog: (line) => log(context, line) });
    await runRequired(context, { file: "docker", args: ["volume", "rm", tailscaleVolume] });
  } else if (options.authKey && volumeExists) {
    log(context, LABELS.authKeyIgnored(tailscaleVolume));
  }
  const validation = {
    maxCpus: report?.server?.ncpu || undefined,
    memBytes: report?.server?.memBytes || undefined,
    tailscaleVolumeExists: volumeExists && !resetVolume,
  };
  await writeStack(sandbox, choices, validation, { claudeOAuthToken: options.claudeToken ?? undefined });
  log(context, CLI_LABELS.sandbox.configured(sandbox.envFile));
  return { code: await runStackBuild(context, sandbox, mode), lines: [] };
}

async function sandboxInstalled(context: CliContext): Promise<boolean> {
  return (await readEnvValues((await context.runtime.sandboxContext()).envFile)) !== null;
}

function directRunner(context: CliContext, command: readonly string[], tailscale: string | null): WorkspaceRunner {
  return { command, env: toolEnv(context, tailscale), logFile: workspaceLogFile(context), signal: context.signal };
}

/** Replacing the direct controller ends its Claude runs, builds, processes and terminals. */
async function assertDirectIdle(context: CliContext, force: boolean, command: readonly string[], tailscale: string | null): Promise<void> {
  if (force) return;
  const pairing = await readPairing(directRunner(context, command, tailscale));
  if (!(await workspaceHealthy(pairing.localUrl))) return;
  if (await workspaceBusy(pairing.localUrl, pairingToken(pairing))) throw new IpcError("unavailable", LABELS.directBusy(pairing.localUrl));
}

async function directPairing(context: CliContext, command: readonly string[], tailscale: string | null): Promise<PairingInfo> {
  const { link, url, name } = await readPairing(directRunner(context, command, tailscale));
  return { link, url, name, local: isLoopbackUrl(url), direct: true };
}

async function printPairing(context: CliContext, controller: readonly string[] | null, tailscale: string | null, shell = true): Promise<number> {
  let sandbox: PairingInfo | null = null;
  let direct: PairingInfo | null = null;
  let host: HostPairing | null = null;
  const errors: string[] = [];
  const failed = (error: unknown) => errors.push(error instanceof Error ? error.message : String(error));
  if (controller) direct = await directPairing(context, controller, tailscale).catch((error: unknown) => (failed(error), null));
  if (await sandboxInstalled(context)) sandbox = await resolveSandboxPairing(context).catch((error: unknown) => (failed(error), null));
  if (controller && shell) {
    try {
      host = await hostPairing(context, controller, tailscale);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  const qr = !context.flags.has("no-qr");
  const color = Boolean(context.io.color);
  const controllerName = controller ? controller.join(" ") : "tesseract-controller";
  emit(context, { direct, sandbox, host, errors }, () => [
    ...(host && !host.pinSet ? [LABELS.nextSteps, LABELS.setPin(controllerName), ""] : []),
    ...(direct ? [`${LABELS.directHeading}:`, ...describePairing(direct, { qr, color }), ""] : []),
    ...(sandbox ? [`${LABELS.sandboxHeading}:`, ...describePairing(sandbox, { qr, color }), ""] : []),
    ...(host ? describeHost(host, qr, color, controllerName) : []),
    ...errors,
  ]);
  return errors.length > 0 && !direct && !sandbox && !host ? EXIT.error : EXIT.ok;
}

async function pair(context: CliContext): Promise<number> {
  const state = await readState(context);
  const tailscale = state.tailscale ?? resolveTailscale(context.env, context.runtime.platform);
  const controller = controllerCommand(context.runtime.execPath, context.env, context.runtime.platform);
  return printPairing(context, controller, tailscale);
}

async function stackStatus(sandbox: SandboxContext): Promise<SandboxStackStatus | null> {
  return composeStatus(sandbox).catch(() => null);
}

async function status(context: CliContext): Promise<number> {
  const state = await readState(context);
  const sandbox = await context.runtime.sandboxContext();
  const stack = await stackStatus(sandbox);
  const tailscale = state.tailscale ?? resolveTailscale(context.env, context.runtime.platform);
  const plan = servicePlan(context, [], state.bind ?? "", tailscale);
  const service = state.serviceFile ? (await run(context, plan.status.file, plan.status.args)).code === 0 : null;
  const directPlan = servicePlan(context, [], state.direct?.bind ?? "", tailscale, false, "direct");
  const directRunning = state.direct ? (await run(context, directPlan.status.file, directPlan.status.args)).code === 0 : null;
  const directUrl = state.direct ? `http://${state.direct.bind}:${HOST_WORKSPACE_PORT}` : null;
  const directHealthy = directUrl ? await probeUrl(directUrl, context.signal) : null;
  const httpsPort = state.httpsPort ?? SERVER.defaultHttpsPort;
  const serveJson = tailscale ? await run(context, tailscale, ["serve", "status", "--json"]) : null;
  const serve = serveJson && serveJson.code === 0 ? serveEntry(serveJson.stdout, httpsPort) : null;
  const values = await readEnvValues(sandbox.envFile);
  const endpoint = values ? stackEndpoint(values, context.env) : null;
  const sandboxUrl = endpoint ? await firstHealthy({ fetch }, endpoint.candidates, context.signal) : null;
  const hostUrl = state.bind ? `http://${state.bind}:${HOST_SHELL_PORT}` : null;
  const hostHealthy = hostUrl ? await probeUrl(hostUrl, context.signal) : null;
  const value = {
    stack,
    service: { kind: plan.kind, file: state.serviceFile, running: service, ios: state.ios },
    serve,
    sandbox: { url: sandboxUrl ?? endpoint?.candidates[0] ?? null, healthy: sandboxUrl !== null },
    host: { url: hostUrl, healthy: hostHealthy },
    direct: { url: directUrl, healthy: directHealthy, running: directRunning, file: state.direct?.serviceFile ?? null },
  };
  const rows = LABELS.statusRows;
  emit(context, value, () => [
    ...table([
      [`${rows.direct}:`, directRunning === null ? LABELS.notInstalled : directRunning ? LABELS.running : LABELS.stopped],
      [`${rows.directHealth}:`, directUrl ? (directHealthy ? LABELS.healthy(directUrl) : LABELS.unhealthy(directUrl)) : LABELS.notInstalled],
      [`${rows.stack}:`, stack ? `${stack.project} · ${stack.services.length} container(s)` : LABELS.notInstalled],
      [`${rows.service}:`, service === null ? LABELS.notInstalled : service ? LABELS.running : LABELS.stopped],
      ...(state.ios === null ? [] : [[`${rows.ios}:`, state.ios ? LABELS.iosOn : LABELS.iosOff]]),
      [`${rows.serve}:`, serve ?? LABELS.notInstalled],
      [`${rows.sandboxHealth}:`, value.sandbox.url ? (value.sandbox.healthy ? LABELS.healthy(value.sandbox.url) : LABELS.unhealthy(value.sandbox.url)) : LABELS.notInstalled],
      [`${rows.hostHealth}:`, hostUrl ? (hostHealthy ? LABELS.healthy(hostUrl) : LABELS.unhealthy(hostUrl)) : LABELS.notInstalled],
    ]),
    ...(stack && stack.services.length > 0 ? ["", ...describeServices(stack)] : []),
  ]);
  return EXIT.ok;
}

async function assertUninstallable(context: CliContext, state: ServerState, tailscale: string | null): Promise<void> {
  const force = context.flags.has("force");
  const controller = controllerCommand(context.runtime.execPath, context.env, context.runtime.platform);
  if (controller) return assertDirectIdle(context, force, controller, tailscale);
  const url = state.direct ? `http://${state.direct.bind}:${HOST_WORKSPACE_PORT}` : null;
  if (!force && url && (await workspaceHealthy(url))) throw new IpcError("unavailable", LABELS.directBusy(url));
}

async function uninstall(context: CliContext): Promise<number> {
  const state = await readState(context);
  const tailscale = state.tailscale ?? resolveTailscale(context.env, context.runtime.platform);
  await assertUninstallable(context, state, tailscale);
  const plan = servicePlan(context, [], state.bind ?? "", tailscale);
  for (const step of plan.uninstall) await runRequired(context, step);
  const serviceFile = state.serviceFile ?? plan.file;
  await rm(serviceFile, { force: true });
  log(context, LABELS.serviceRemoved(serviceFile));
  if (tailscale) {
    const port = state.httpsPort ?? SERVER.defaultHttpsPort;
    const off = await run(context, tailscale, tailscaleServeOffArgs(port));
    if (off.code === 0) log(context, LABELS.serveRemoved(port));
  }
  const direct = servicePlan(context, [], state.direct?.bind ?? "", tailscale, false, "direct");
  for (const step of direct.uninstall) await runRequired(context, step);
  const directFile = state.direct?.serviceFile ?? direct.file;
  await rm(directFile, { force: true });
  log(context, LABELS.serviceRemoved(directFile));
  if (tailscale && state.direct && (await run(context, tailscale, tailscaleServeOffArgs(state.direct.httpsPort))).code === 0) log(context, LABELS.serveRemoved(state.direct.httpsPort));
  const sandbox = await context.runtime.sandboxContext();
  log(context, CLI_LABELS.sandbox.down);
  const stack = (await readEnvValues(sandbox.envFile))
    ? await composeDown(sandbox, context.flags.has("volumes"), { onLog: (line) => log(context, line) })
    : null;
  await rm(statePath(context), { force: true });
  emit(context, { stack, serviceFile }, () => (stack ? describeServices(stack) : []));
  return EXIT.ok;
}

type Action = (context: CliContext) => Promise<number>;

export const SERVER_ACTIONS: Record<string, Action> = { install, uninstall, status, pair };

export default defineCommand({
  name: "server",
  trigger: { subcommand: "server" },
  summary: CLI_LABELS.summary.server,
  usage: CLI_LABELS.usageLines.server,
  flags: ["sandbox", "force", "build", "no-host-shell", "ios", "dry-run", "volumes", "no-qr", "reset-tailscale"],
  valueFlags: ["mode", "hostname", "tailnet-domain", "authkey", "with", "image", "claude-token", "host-https-port", "direct-https-port"],
  run: (context) =>
    guarded(context, async () => {
      const name = context.args[0] ?? "status";
      const action = SERVER_ACTIONS[name];
      if (!action) usageError(CLI_LABELS.unknownSubcommand("server", name));
      return action(context);
    }),
});
