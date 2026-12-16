import { dirname, join } from "node:path";
import { HOST_SHELL_PORT, HOST_WORKSPACE_PORT } from "@tesseract/protocol";
import { CONTROLLER_BINARY, executableName, findExecutable, nodeFileProbe, splitCommand, type FileProbe } from "../../src/core/host";
import type { BuildMode, ReachabilityMode, SandboxComponent, SetupChoices } from "../../src/shared/contracts/sandbox";
import { ENV } from "../../src/shared/runtime";
import { SERVER } from "../constants";

export interface ServerOptions {
  /** Also set up the sandbox stack; direct access and the host shell need no Docker. */
  sandbox: boolean;
  mode: ReachabilityMode;
  hostname: string | null;
  tailnetDomain: string | null;
  authKey: string | null;
  components: SandboxComponent[] | null;
  image: string | null;
  build: boolean;
  claudeToken: string | null;
  hostShell: boolean;
  ios: boolean;
  httpsPort: number;
  directHttpsPort: number;
  resetTailscale: boolean;
  force: boolean;
  dryRun: boolean;
}

export interface ServiceCommand {
  file: string;
  args: string[];
  optional?: boolean;
  retries?: number;
}

export type HostServiceId = "host-shell" | "direct";

export interface HostServiceInput {
  service?: HostServiceId;
  platform: NodeJS.Platform;
  home: string;
  uid: number;
  command: readonly string[];
  bind: string;
  port?: number;
  tailscale: string | null;
  env: NodeJS.ProcessEnv;
  ios?: boolean;
}

export interface HostServicePlan {
  kind: "launchd" | "systemd";
  file: string;
  text: string;
  logDir: string | null;
  install: ServiceCommand[];
  /** Direct access only: run after the previous controller was stopped. */
  takeover: ServiceCommand[];
  uninstall: ServiceCommand[];
  status: ServiceCommand;
  /** Whether the service turns on iOS Simulator support; null where there is none (not macOS). */
  ios: boolean | null;
}

export interface DirectServiceState {
  httpsPort: number;
  bind: string;
  serviceFile: string;
}

export interface ServerState {
  direct: DirectServiceState | null;
  httpsPort: number | null;
  bind: string | null;
  serviceFile: string | null;
  tailscale: string | null;
  ios: boolean | null;
}

export function resolveTailscale(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  files: FileProbe = nodeFileProbe,
): string | null {
  // The macOS app's CLI crashes ("bundleIdentifier is unknown") when run through a symlink on PATH.
  if (platform === "darwin" && files.isExecutable(SERVER.tailscaleApp)) return SERVER.tailscaleApp;
  const onPath = findExecutable(SERVER.tailscaleBinary, env, platform, files);
  if (onPath) return onPath;
  const fallbacks: readonly string[] = platform === "darwin" || platform === "linux" ? SERVER.tailscaleFallbacks[platform] : [];
  return fallbacks.find((path) => files.isExecutable(path)) ?? null;
}

export function controllerCommand(
  execPath: string,
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  files: FileProbe = nodeFileProbe,
): string[] | null {
  const override = env[ENV.controllerCommand]?.trim();
  if (override) return splitCommand(override);
  const sibling = join(dirname(execPath), executableName(CONTROLLER_BINARY, platform));
  return files.isExecutable(sibling) ? [sibling] : null;
}

export function servicePath(tailscale: string | null): string {
  const dirs = [...(tailscale ? [dirname(tailscale)] : []), ...SERVER.servicePath];
  return [...new Set(dirs)].join(":");
}

export function serviceEnv(input: Pick<HostServiceInput, "env" | "home" | "tailscale" | "platform" | "ios">): Record<string, string> {
  const result: Record<string, string> = {};
  const keys = input.platform === "darwin" ? [...SERVER.serviceEnvKeys, ...SERVER.iosEnvKeys] : SERVER.serviceEnvKeys;
  for (const key of keys) {
    const value = input.env[key];
    if (value) result[key] = value;
  }
  if (input.ios && input.platform === "darwin") result[SERVER.iosSwitch] = "1";
  result.HOME = input.home;
  result.PATH = servicePath(input.tailscale);
  return result;
}

export function iosEnabled(env: Record<string, string>): boolean {
  const value = (env[SERVER.iosSwitch] ?? "").trim().toLowerCase();
  return (SERVER.switchOn as readonly string[]).includes(value);
}

export function serveArgs(input: Pick<HostServiceInput, "command" | "bind" | "port" | "service">): string[] {
  const target = input.service === "direct" ? ["host", "workspace", "serve"] : ["host", "serve"];
  return [...input.command, ...target, "--bind", input.bind, ...(input.port ? ["--port", String(input.port)] : [])];
}

function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function launchdPlist(label: string, args: readonly string[], env: Record<string, string>, logDir: string, logs: { out: string; err: string } = SERVER.logFiles): string {
  const strings = (values: readonly string[], indent: string) => values.map((value) => `${indent}<string>${xml(value)}</string>`);
  const envLines = Object.entries(env).flatMap(([key, value]) => [`    <key>${xml(key)}</key>`, `    <string>${xml(value)}</string>`]);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    "<dict>",
    "  <key>Label</key>",
    `  <string>${xml(label)}</string>`,
    "  <key>ProgramArguments</key>",
    "  <array>",
    ...strings(args, "    "),
    "  </array>",
    "  <key>EnvironmentVariables</key>",
    "  <dict>",
    ...envLines,
    "  </dict>",
    "  <key>RunAtLoad</key>",
    "  <true/>",
    "  <key>KeepAlive</key>",
    "  <true/>",
    "  <key>ThrottleInterval</key>",
    "  <integer>10</integer>",
    "  <key>ProcessType</key>",
    "  <string>Interactive</string>",
    "  <key>StandardOutPath</key>",
    `  <string>${xml(join(logDir, logs.out))}</string>`,
    "  <key>StandardErrorPath</key>",
    `  <string>${xml(join(logDir, logs.err))}</string>`,
    "</dict>",
    "</plist>",
    "",
  ].join("\n");
}

function systemdQuote(value: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value;
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function systemdUnit(args: readonly string[], env: Record<string, string>, description = "Tesseract host shell (tesseract-controller host serve)"): string {
  return [
    "[Unit]",
    `Description=${description}`,
    "After=network-online.target tailscaled.service",
    "Wants=network-online.target",
    "",
    "[Service]",
    "Type=simple",
    `ExecStart=${args.map(systemdQuote).join(" ")}`,
    ...Object.entries(env).map(([key, value]) => `Environment=${systemdQuote(`${key}=${value}`)}`),
    "Restart=always",
    "RestartSec=5",
    "",
    "[Install]",
    "WantedBy=default.target",
    "",
  ].join("\n");
}

export function planHostService(input: HostServiceInput): HostServicePlan {
  const direct = input.service === "direct";
  const args = serveArgs(input);
  const env = serviceEnv(input);
  if (input.platform === "darwin") {
    const label = direct ? SERVER.directLabel : SERVER.serviceLabel;
    const file = join(input.home, ...SERVER.launchAgentDir, `${label}.plist`);
    const logDir = join(input.home, ...SERVER.logDir);
    const domain = `gui/${input.uid}`;
    return {
      kind: "launchd",
      file,
      text: launchdPlist(label, args, env, logDir, direct ? SERVER.directLogFiles : SERVER.logFiles),
      logDir,
      install: [
        { file: "launchctl", args: ["bootout", `${domain}/${label}`], optional: true },
        { file: "launchctl", args: ["bootstrap", domain, file], retries: SERVER.bootstrapRetries },
        { file: "launchctl", args: ["enable", `${domain}/${label}`], optional: true },
      ],
      takeover: direct ? [{ file: "launchctl", args: ["kickstart", `${domain}/${label}`], retries: SERVER.bootstrapRetries }] : [],
      uninstall: [{ file: "launchctl", args: ["bootout", `${domain}/${label}`], optional: true }],
      status: { file: "launchctl", args: ["print", `${domain}/${label}`] },
      ios: iosEnabled(env),
    };
  }
  const unit = direct ? SERVER.directUnit : SERVER.systemdUnit;
  const restart: ServiceCommand = { file: "systemctl", args: ["--user", "restart", unit] };
  return {
    kind: "systemd",
    file: join(input.home, ...SERVER.systemdUserDir, unit),
    text: systemdUnit(args, env, direct ? "Tesseract direct access (tesseract-controller host workspace serve)" : undefined),
    logDir: null,
    install: [
      { file: "systemctl", args: ["--user", "daemon-reload"] },
      { file: "systemctl", args: ["--user", "enable", unit] },
      ...(direct ? [] : [restart]),
    ],
    takeover: direct ? [restart] : [],
    uninstall: [
      { file: "systemctl", args: ["--user", "disable", "--now", unit], optional: true },
      { file: "systemctl", args: ["--user", "daemon-reload"], optional: true },
    ],
    status: { file: "systemctl", args: ["--user", "is-active", unit] },
    ios: null,
  };
}

/**
 * The address the host shell daemon listens on. The macOS Tailscale app's serve proxy cannot reach
 * the Mac's own tailnet IP (requests hang), so on macOS the daemon listens on loopback and only the
 * HTTPS front is reachable from the tailnet.
 */
export function hostShellBind(platform: NodeJS.Platform, tailscaleIp: string): string {
  return platform === "darwin" ? SERVER.loopbackBind : tailscaleIp;
}

export function tailscaleServeArgs(httpsPort: number, bind: string, port: number = HOST_SHELL_PORT): string[] {
  return ["serve", "--bg", `--https=${httpsPort}`, `http://${bind}:${port}`];
}

export function directServeArgs(httpsPort: number, bind: string): string[] {
  return tailscaleServeArgs(httpsPort, bind, HOST_WORKSPACE_PORT);
}

export function tailscaleServeOffArgs(httpsPort: number): string[] {
  return ["serve", `--https=${httpsPort}`, "off"];
}

export function serveEntry(statusJson: string, httpsPort: number): string | null {
  try {
    const status = JSON.parse(statusJson) as { Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }> };
    for (const [host, web] of Object.entries(status.Web ?? {})) {
      if (!host.endsWith(`:${httpsPort}`)) continue;
      const proxy = Object.values(web.Handlers ?? {})[0]?.Proxy ?? "";
      return `https://${host.replace(/:443$/, "")} → ${proxy}`;
    }
  } catch {
    return null;
  }
  return null;
}

export function installChoices(base: SetupChoices, options: ServerOptions, bindAddr: string | null): SetupChoices {
  return {
    ...base,
    mode: options.mode,
    tsAuthKey: options.authKey ?? "",
    tailnetDomain: options.tailnetDomain ?? base.tailnetDomain,
    hostname: options.hostname ?? base.hostname,
    bindAddr: options.mode === "host-tailscale" ? (bindAddr ?? base.bindAddr) : base.bindAddr,
    components: options.components ?? base.components,
    image: options.image ?? base.image,
  };
}

export function imageMode(options: Pick<ServerOptions, "build" | "image">, imagePresent: boolean): BuildMode {
  if (options.build) return "build";
  return imagePresent && !options.image ? "existing" : "pull";
}

/** The state after an install: a service this install skips keeps its record. */
export function nextServerState(previous: ServerState, next: { tailscale: string | null; direct: DirectServiceState | null; shell: Pick<ServerState, "httpsPort" | "bind" | "serviceFile" | "ios"> | null }): ServerState {
  return { ...previous, ...next.shell, direct: next.direct ?? previous.direct, tailscale: next.tailscale ?? previous.tailscale };
}

export function parseServerState(text: string | null): ServerState {
  const empty: ServerState = { direct: null, httpsPort: null, bind: null, serviceFile: null, tailscale: null, ios: null };
  if (!text) return empty;
  try {
    const data = JSON.parse(text) as Partial<ServerState>;
    const direct = data.direct;
    return {
      direct:
        typeof direct?.httpsPort === "number" && typeof direct.bind === "string" && typeof direct.serviceFile === "string"
          ? { httpsPort: direct.httpsPort, bind: direct.bind, serviceFile: direct.serviceFile }
          : null,
      httpsPort: typeof data.httpsPort === "number" ? data.httpsPort : null,
      bind: typeof data.bind === "string" ? data.bind : null,
      serviceFile: typeof data.serviceFile === "string" ? data.serviceFile : null,
      tailscale: typeof data.tailscale === "string" ? data.tailscale : null,
      ios: typeof data.ios === "boolean" ? data.ios : null,
    };
  } catch {
    return empty;
  }
}
