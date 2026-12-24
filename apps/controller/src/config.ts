import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { homedir, hostname as osHostname, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import {
  AccountKeysSchema,
  CLAUDE_ACCOUNT_NAME_PATTERN,
  CLAUDE_PRIMARY_ACCOUNT_ID,
  DEFAULT_ADB_TUNNEL_PORT,
  DEFAULT_PORT,
  isValidToken,
  parseBaseUrl,
  PROJECT_RUNTIMES,
  PROVIDER_DRIVERS,
  STT_PROFILES,
  TAILDROP_DIR_NAME,
  TAILNET_ENV,
  type AccountKeys,
  type ProjectRuntime,
  type SttProfile,
} from "@tesseract/protocol";
import { isLogLevel, type LogLevel } from "./core/logger";
import { adoptLegacyPath } from "./core/paths";
import { discoverClaudeAccountNames } from "./host/claude-accounts";
import { localSandboxEnvFile } from "./host/local-sandbox";
import { systemTailscaleCli } from "./core/tailscale-cli";
import type { Env } from "./core/exec";

export type Config = {
  /** `host`: projects are symlinks to host repositories (`tesseract --unsafe-repo`) and run without a sandbox. */
  runtime: ProjectRuntime;
  host: string;
  port: number;
  workspace: string;
  projectsDir: string;
  /** Home of the user the controller runs as. */
  home: string;
  /** `host` runtime: the env file of this computer's sandbox stack, reported as `localSandbox` on `Health`. */
  localSandboxEnvFile: string | null;
  /** `TESSERACT_PROJECTS_ROOT`: where the host runtime creates and clones projects (else `~/Projects` when it exists, else `~/tesseract`). */
  projectsRoot: string;
  /**
   * `TESSERACT_AUTO_PROJECTS` (default on): the host runtime links the folders Claude Code chats ran in as projects
   * (ADR 0018). Always off on the sandbox runtime.
   */
  autoProjects: boolean;
  /** `TESSERACT_TAILDROP_DIR` (default `~/Downloads/Tesseract`): files sent to this computer, listed by the host runtime only. */
  taildropDir: string | null;
  artifactsDir: string;
  uploadsDir: string;
  agentDir: string;
  dataDir: string;
  /** Where `DELETE /v1/projects/:id` moves projects. */
  trashDir: string;
  logsDir: string;
  dbPath: string;
  tokenFromEnv: string | null;
  tokenFile: string;
  publicUrl: string;
  display: string;
  vncHost: string;
  vncPort: number;
  vncPassword: string | null;
  chromiumDebugPort: number;
  claudeBin: string;
  /** The other agents' executables; a name is also looked up where their installers put them. */
  codexBin: string;
  opencodeBin: string;
  antigravityBin: string;
  cursorBin: string;
  claudePermissionMode: string;
  claudeConfigDir: string;
  /** Claude Code's global config: `$CLAUDE_CONFIG_DIR/.claude.json` when the variable is set, else `$HOME/.claude.json`. */
  claudeGlobalConfig: string;
  claudeEnvAuth: { oauthToken: boolean; apiKey: boolean };
  /** The primary account (`claudeConfigDir`) first, then one per `TESSERACT_CLAUDE_ACCOUNTS` name (on the host runtime without it, every signed-in `~/.claude-<name>`, found again on access). */
  claudeAccounts: ClaudeAccountDir[];
  /** The LocalAPI socket: `TESSERACT_TAILNET_WHOIS_SOCKET` (the embedded tailnet node), else `TESSERACT_TAILSCALE_SOCKET`. */
  tailscaleSocket: string;
  /**
   * `TESSERACT_TAILNET_WHOIS_SOCKET`: set when the desktop's embedded tailnet node (`tesseract-tailnet --whois-socket`)
   * fronts this daemon. Its `--serve` proxies hand every peer connection over from loopback, so serve headers are not trusted.
   */
  tailnetWhoisSocket: string | null;
  /** Tailnet auto-pairing (ADR 0017) through `tailscaleSocket`. */
  tailnet: TailnetClaimConfig;
  /**
   * `TESSERACT_NET_DOMAIN`: MagicDNS base domain of the Tesseract Network (ADR 0014), set by the `tesseract-net`
   * compose mode only. Non-null means this sandbox is a Headscale node: no serve, no HTTPS, no Taildrop, and
   * `<sandboxId>.<netDomain>` names it when the LocalAPI is not shared.
   */
  netDomain: string | null;
  sandboxId: string;
  hostname: string;
  logLevel: LogLevel;
  corsOrigins: string[];
  shell: string[];
  ffmpegBin: string;
  /** adb client for `adb connect`/`disconnect` of the tunnel to the host emulator. */
  adbBin: string;
  /** Loopback port tunnelled to the host emulator's adbd; the adb serial is `127.0.0.1:<port>`. */
  adbTunnelPort: number;
  /**
   * `TESSERACT_EMULATOR_ALLOW_UNISOLATED` (default on): `*-android` runs may use a host emulator that is not network
   * isolated (always so on macOS). Off restores the old refusal; the host still refuses to link one when it isolates.
   */
  emulatorAllowUnisolated: boolean;
  /** Flutter SDK entry point used by the `flutter-*` and Flutter `test` run targets. */
  flutterBin: string;
  stt: SttConfig;
  push: PushConfig;
  apns: ApnsConfig;
  account: AccountClaimConfig;
};

/**
 * Claim flow (ADR 0016): `TESSERACT_ACCOUNT_ID` owns this daemon, `TESSERACT_ACCOUNT_URL` is the expected issuer,
 * `TESSERACT_ACCOUNT_KEYS` pins its keys (else they are fetched from the URL), `hostname` is the expected audience.
 */
export type AccountClaimConfig = {
  accountId: string | null;
  accountUrl: string | null;
  keys: AccountKeys | null;
  hostname: string | null;
};

/**
 * Tailnet auto-pairing (ADR 0017): `socket` is a tailscaled-compatible LocalAPI; `cli`, when set, is the system
 * Tailscale CLI to ask instead (macOS app, Windows: no socket we can open); `autopair` false
 * (`TESSERACT_TAILNET_AUTOPAIR=0`) turns it off.
 */
export type TailnetClaimConfig = { socket: string; autopair: boolean; cli: string | null };

/** A Claude Code config dir; `env` is what children need to use it (empty for the primary, which they inherit). */
export type ClaudeAccountDir = {
  id: string;
  configDir: string;
  globalConfig: string;
  env: Record<string, string>;
};

export const APNS_ENVIRONMENTS = ["production", "sandbox"] as const;
export type ApnsEnvironment = (typeof APNS_ENVIRONMENTS)[number];

/** ActivityKit pushes go straight to APNs; `enabled` needs the key file, key id and team id. */
export type ApnsConfig = {
  enabled: boolean;
  keyFile: string | null;
  keyId: string | null;
  teamId: string | null;
  bundleId: string;
  environment: ApnsEnvironment;
};

export type PushConfig = {
  url: string | null;
  accessToken: string | null;
};

export const STT_ENGINES = ["auto", "whisper.cpp", "openai-compatible", "none"] as const;
export type SttEngineSetting = (typeof STT_ENGINES)[number];

export type SttConfig = {
  engine: SttEngineSetting;
  /** Profile used until one is chosen through `PUT /v1/stt` (then the stored choice wins). */
  profile: SttProfile;
  whisperBin: string;
  whisperModelsDir: string;
  whisperModel: string | null;
  url: string | null;
  apiKey: string | null;
  model: string;
  geminiModel: string;
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const DISPLAY_PATTERN = /^[A-Za-z0-9.-]*:\d+(?:\.\d+)?$/;
const PERMISSION_MODE_PATTERN = /^[A-Za-z]{1,32}$/;
const HOST_PATTERN = /^[A-Za-z0-9.:[\]-]+$/;
export const DEFAULT_GEMINI_STT_MODEL = "gemini-3.5-flash-lite";
const STT_MODEL_PATTERN = /^[\w.:/-]{1,128}$/;
const APNS_ID_PATTERN = /^[A-Za-z0-9]{1,64}$/;
const BUNDLE_ID_PATTERN = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const DNS_DOMAIN_PATTERN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const DEFAULT_APNS_BUNDLE_ID = "com.kevinroan.tesseract";

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

function parsePort(env: Env, name: string, fallback: number, allowEphemeral: boolean): number {
  const raw = read(env, name);
  if (raw === undefined) return fallback;
  const port = Number(raw);
  const min = allowEphemeral ? 0 : 1;
  if (!/^\d+$/.test(raw) || port < min || port > 65535) {
    throw new ConfigError(`${name} must be an integer between ${min} and 65535 (got "${raw}")`);
  }
  return port;
}

function absolutePath(env: Env, name: string, fallback: string): string {
  const value = read(env, name) ?? fallback;
  if (!isAbsolute(value)) throw new ConfigError(`${name} must be an absolute path (got "${value}")`);
  return resolve(value);
}

function httpUrl(env: Env, name: string): string | null {
  const raw = read(env, name);
  if (raw === undefined) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError(`${name} must be an http(s) URL (got "${raw}")`);
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password || url.search || url.hash) {
    throw new ConfigError(`${name} must be an http(s) URL without credentials, query or fragment (got "${raw}")`);
  }
  return url.href.replace(/\/+$/, "");
}

function sttConfig(env: Env): SttConfig {
  const engine = read(env, "TESSERACT_STT_ENGINE") ?? "whisper.cpp";
  if (!STT_ENGINES.includes(engine as SttEngineSetting)) {
    throw new ConfigError(`TESSERACT_STT_ENGINE must be ${STT_ENGINES.join(", ")} (got "${engine}")`);
  }
  const profile = read(env, "TESSERACT_STT_PROFILE") ?? "eco";
  if (!STT_PROFILES.includes(profile as SttProfile)) {
    throw new ConfigError(`TESSERACT_STT_PROFILE must be ${STT_PROFILES.join(", ")} (got "${profile}")`);
  }
  const model = read(env, "TESSERACT_STT_MODEL") ?? "whisper-1";
  if (!STT_MODEL_PATTERN.test(model)) throw new ConfigError(`TESSERACT_STT_MODEL is not a valid model name (got "${model}")`);
  const geminiModel = read(env, "TESSERACT_GEMINI_STT_MODEL") ?? DEFAULT_GEMINI_STT_MODEL;
  if (!STT_MODEL_PATTERN.test(geminiModel)) throw new ConfigError(`TESSERACT_GEMINI_STT_MODEL is not a valid model name (got "${geminiModel}")`);
  const whisperModel = read(env, "TESSERACT_WHISPER_MODEL");
  return {
    engine: engine as SttEngineSetting,
    profile: profile as SttProfile,
    whisperBin: read(env, "TESSERACT_WHISPER_BIN") ?? "whisper-cli",
    whisperModelsDir: absolutePath(env, "TESSERACT_WHISPER_MODELS_DIR", "/opt/whisper/models"),
    whisperModel: whisperModel === undefined ? null : absolutePath(env, "TESSERACT_WHISPER_MODEL", whisperModel),
    url: httpUrl(env, "TESSERACT_STT_URL"),
    apiKey: read(env, "TESSERACT_STT_API_KEY") ?? null,
    model,
    geminiModel,
  };
}

const DEFAULT_PUSH_URL = "https://exp.host/--/api/v2/push/send";

function pushConfig(env: Env): PushConfig {
  return {
    url: read(env, "TESSERACT_PUSH_URL") === "off" ? null : (httpUrl(env, "TESSERACT_PUSH_URL") ?? DEFAULT_PUSH_URL),
    accessToken: read(env, "TESSERACT_EXPO_ACCESS_TOKEN") ?? null,
  };
}

function apnsConfig(env: Env): ApnsConfig {
  const keyFileRaw = read(env, "TESSERACT_APNS_KEY_FILE");
  const keyFile = keyFileRaw === undefined ? null : absolutePath(env, "TESSERACT_APNS_KEY_FILE", keyFileRaw);
  const ids = { TESSERACT_APNS_KEY_ID: read(env, "TESSERACT_APNS_KEY_ID") ?? null, TESSERACT_APNS_TEAM_ID: read(env, "TESSERACT_APNS_TEAM_ID") ?? null };
  for (const [name, value] of Object.entries(ids)) {
    if (value !== null && !APNS_ID_PATTERN.test(value)) throw new ConfigError(`${name} must be 1-64 letters or digits (got "${value}")`);
  }
  const bundleId = read(env, "TESSERACT_APNS_BUNDLE_ID") ?? DEFAULT_APNS_BUNDLE_ID;
  if (!BUNDLE_ID_PATTERN.test(bundleId)) throw new ConfigError(`TESSERACT_APNS_BUNDLE_ID is not a valid bundle id (got "${bundleId}")`);
  const environment = read(env, "TESSERACT_APNS_ENV") ?? "production";
  if (!APNS_ENVIRONMENTS.includes(environment as ApnsEnvironment)) {
    throw new ConfigError(`TESSERACT_APNS_ENV must be ${APNS_ENVIRONMENTS.join(" or ")} (got "${environment}")`);
  }
  const values = { TESSERACT_APNS_KEY_FILE: keyFile, ...ids };
  const set = Object.entries(values).filter(([, value]) => value !== null).map(([name]) => name);
  if (set.length > 0 && set.length < 3) {
    const missing = Object.keys(values).filter((name) => !set.includes(name));
    throw new ConfigError(`${set.join(", ")} need ${missing.join(" and ")} as well (Live Activity pushes)`);
  }
  return { enabled: set.length === 3, keyFile, keyId: ids.TESSERACT_APNS_KEY_ID, teamId: ids.TESSERACT_APNS_TEAM_ID, bundleId, environment: environment as ApnsEnvironment };
}

/** How long a discovered account list is reused before `$HOME` is scanned again. */
const CLAUDE_ACCOUNT_DISCOVERY_TTL_MS = 2_000;

const isAutoAccounts = (listed: string | undefined): boolean => listed === undefined || listed.trim().toLowerCase() === "auto";

function claudeAccountEntries(entries: string[], home: string, primary: ClaudeAccountDir): ClaudeAccountDir[] {
  const accounts = [primary];
  const seen = new Set<string>();
  for (const entry of entries) {
    const separator = entry.indexOf("=");
    const name = separator === -1 ? entry : entry.slice(0, separator);
    if (!CLAUDE_ACCOUNT_NAME_PATTERN.test(name)) throw new ConfigError(`TESSERACT_CLAUDE_ACCOUNTS has an invalid account name (got "${name}")`);
    if (seen.has(name)) continue;
    seen.add(name);
    const configDir = separator === -1 ? join(home, `.claude-${name}`) : entry.slice(separator + 1);
    if (!isAbsolute(configDir)) throw new ConfigError(`TESSERACT_CLAUDE_ACCOUNTS: ${name}=${configDir} is not an absolute path`);
    accounts.push({ id: `${CLAUDE_PRIMARY_ACCOUNT_ID}-${name}`, configDir, globalConfig: join(configDir, ".claude.json"), env: { CLAUDE_CONFIG_DIR: configDir } });
  }
  return accounts;
}

/**
 * The Claude accounts, read on every access. With `TESSERACT_CLAUDE_ACCOUNTS` unset or `auto`, the host runtime finds
 * every signed-in `~/.claude-<name>` again (at most every 2 s), so a new `claude-<name>` login shows up without a restart.
 */
function claudeAccountDirs(env: Env, home: string, primary: ClaudeAccountDir, runtime: ProjectRuntime): () => ClaudeAccountDir[] {
  const listed = read(env, "TESSERACT_CLAUDE_ACCOUNTS");
  if (!isAutoAccounts(listed)) {
    const fixed = claudeAccountEntries(listed!.split(/[\s,]+/).filter(Boolean), home, primary);
    return () => fixed;
  }
  if (runtime !== "host") return () => [primary];
  let cached: { at: number; accounts: ClaudeAccountDir[] } | null = null;
  return () => {
    const now = Date.now();
    if (cached === null || now - cached.at >= CLAUDE_ACCOUNT_DISCOVERY_TTL_MS) {
      cached = { at: now, accounts: claudeAccountEntries(discoverClaudeAccountNames(home), home, primary) };
    }
    return cached.accounts;
  };
}

const ACCOUNT_ID_PATTERN = /^[\x21-\x7e]{1,128}$/;

function accountKeys(env: Env): AccountKeys | null {
  const raw = read(env, "TESSERACT_ACCOUNT_KEYS");
  if (raw === undefined) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ConfigError("TESSERACT_ACCOUNT_KEYS must be AccountKeys JSON ({ keys: [...] })");
  }
  const parsed = AccountKeysSchema.safeParse(value);
  if (!parsed.success) throw new ConfigError(`TESSERACT_ACCOUNT_KEYS is not valid AccountKeys JSON: ${parsed.error.issues[0]?.message ?? "invalid"}`);
  return parsed.data;
}

/** `fallbackHostname` is used when neither TESSERACT_TAILNET_HOSTNAME nor TESSERACT_HOSTNAME is set. */
export function accountClaimConfig(env: Env, fallbackHostname: string | null): AccountClaimConfig {
  const accountId = read(env, "TESSERACT_ACCOUNT_ID") ?? null;
  if (accountId !== null && !ACCOUNT_ID_PATTERN.test(accountId)) throw new ConfigError("TESSERACT_ACCOUNT_ID must be 1-128 printable ASCII characters without spaces");
  const isDnsName = (value: string) => DNS_DOMAIN_PATTERN.test(value.toLowerCase().replace(/\.$/, ""));
  const configured = read(env, "TESSERACT_TAILNET_HOSTNAME") ?? read(env, "TESSERACT_HOSTNAME");
  if (configured !== undefined && !isDnsName(configured)) throw new ConfigError(`TESSERACT_TAILNET_HOSTNAME is not a DNS name (got "${configured}")`);
  const hostname = configured ?? (fallbackHostname !== null && isDnsName(fallbackHostname) ? fallbackHostname : null);
  return { accountId, accountUrl: httpUrl(env, "TESSERACT_ACCOUNT_URL"), keys: accountKeys(env), hostname };
}

const OFF_VALUES = ["0", "false", "off", "no"];

/** `TESSERACT_TAILNET_WHOIS_SOCKET` (embedded node) wins over `TESSERACT_TAILSCALE_SOCKET`, then `defaultSocket`. */
/** `systemCli` (see `systemTailscaleCli`) is used only when neither the embedded node's socket nor an explicit socket is set. */
export function tailnetClaimConfig(env: Env, defaultSocket: string, systemCli: string | null = null): TailnetClaimConfig & { whoisSocket: string | null } {
  const whoisSocket = read(env, TAILNET_ENV.whoisSocket) === undefined ? null : absolutePath(env, TAILNET_ENV.whoisSocket, "");
  const explicitSocket = read(env, "TESSERACT_TAILSCALE_SOCKET") !== undefined;
  const socket = whoisSocket ?? absolutePath(env, "TESSERACT_TAILSCALE_SOCKET", defaultSocket);
  const autopair = !OFF_VALUES.includes((read(env, TAILNET_ENV.autopair) ?? "").trim().toLowerCase());
  const cli = whoisSocket === null && !explicitSocket ? systemCli : null;
  return { socket, autopair, cli, whoisSocket };
}

function shellCommand(env: Env): string[] {
  const shell = read(env, "SHELL");
  return [shell ?? (process.platform === "darwin" ? "/bin/zsh" : "bash"), "-l"];
}

function runtime(env: Env): ProjectRuntime {
  const value = read(env, "TESSERACT_RUNTIME") ?? "sandbox";
  if (!PROJECT_RUNTIMES.includes(value as ProjectRuntime)) {
    throw new ConfigError(`TESSERACT_RUNTIME must be ${PROJECT_RUNTIMES.join(" or ")} (got "${value}")`);
  }
  return value as ProjectRuntime;
}

function netDomain(env: Env): string | null {
  const value = read(env, "TESSERACT_NET_DOMAIN")?.toLowerCase().replace(/\.$/, "");
  if (value === undefined) return null;
  if (!DNS_DOMAIN_PATTERN.test(value)) throw new ConfigError(`TESSERACT_NET_DOMAIN is not a DNS domain (got "${value}")`);
  return value;
}

export function loadConfig(env: Env = process.env): Config {
  const host = read(env, "TESSERACT_HOST") ?? "0.0.0.0";
  if (!HOST_PATTERN.test(host)) throw new ConfigError(`TESSERACT_HOST is not a valid bind address (got "${host}")`);
  const port = parsePort(env, "TESSERACT_PORT", DEFAULT_PORT, true);
  const workspace = absolutePath(env, "TESSERACT_WORKSPACE", "/workspace");
  const agentDir = join(workspace, ".agent");
  const dataDir = absolutePath(env, "TESSERACT_DATA_DIR", join(agentDir, "controller"));
  const tokenFile = absolutePath(env, "TESSERACT_TOKEN_FILE", join(dataDir, "token"));

  const tokenFromEnv = read(env, "TESSERACT_TOKEN") ?? null;
  if (tokenFromEnv !== null && !isValidToken(tokenFromEnv)) {
    throw new ConfigError("TESSERACT_TOKEN must be 1-1024 printable ASCII characters without spaces");
  }

  const publicUrlInput = read(env, "TESSERACT_PUBLIC_URL") ?? `http://127.0.0.1:${port || DEFAULT_PORT}`;
  const publicUrl = parseBaseUrl(publicUrlInput);
  if (!publicUrl.ok) throw new ConfigError(`TESSERACT_PUBLIC_URL is invalid: ${publicUrl.error.message}`);

  const display = read(env, "TESSERACT_DISPLAY") ?? ":1";
  if (!DISPLAY_PATTERN.test(display)) throw new ConfigError(`TESSERACT_DISPLAY must look like ":1" (got "${display}")`);

  const claudePermissionMode = read(env, "TESSERACT_CLAUDE_PERMISSION_MODE") ?? "bypassPermissions";
  if (!PERMISSION_MODE_PATTERN.test(claudePermissionMode)) {
    throw new ConfigError(`TESSERACT_CLAUDE_PERMISSION_MODE is not a valid mode name (got "${claudePermissionMode}")`);
  }

  const logLevel = read(env, "TESSERACT_LOG_LEVEL") ?? "info";
  if (!isLogLevel(logLevel)) throw new ConfigError(`TESSERACT_LOG_LEVEL must be debug, info, warn or error (got "${logLevel}")`);

  const corsOrigins = (read(env, "TESSERACT_CORS_ORIGINS") ?? "*")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  const home = read(env, "HOME") ?? homedir();
  const claudeConfigDir = absolutePath(env, "CLAUDE_CONFIG_DIR", join(home, ".claude"));
  const claudeGlobalConfig = read(env, "CLAUDE_CONFIG_DIR") ? join(claudeConfigDir, ".claude.json") : join(home, ".claude.json");
  const hostname = osHostname();
  const projectRuntime = runtime(env);
  const sandboxId = read(env, "TESSERACT_SANDBOX_ID") ?? hostname;
  // The host workspace runs on the user's computer: on macOS/Windows its system Tailscale answers through the CLI.
  const { whoisSocket, ...tailnet } = tailnetClaimConfig(env, "/run/tailscale/tailscaled.sock", projectRuntime === "host" ? systemTailscaleCli(env) : null);
  const claudeAccounts = claudeAccountDirs(env, home, { id: CLAUDE_PRIMARY_ACCOUNT_ID, configDir: claudeConfigDir, globalConfig: claudeGlobalConfig, env: {} }, projectRuntime);
  /** Set by tests (and anything else that assigns the list) to fix it. */
  let pinnedClaudeAccounts: ClaudeAccountDir[] | null = null;
  return {
    runtime: projectRuntime,
    host,
    port,
    workspace,
    projectsDir: join(workspace, "projects"),
    home,
    localSandboxEnvFile: projectRuntime === "host" ? localSandboxEnvFile(env, home) : null,
    projectsRoot: absolutePath(env, "TESSERACT_PROJECTS_ROOT", existsSync(join(home, "Projects")) ? join(home, "Projects") : join(home, "tesseract")),
    autoProjects: projectRuntime === "host" && !OFF_VALUES.includes((read(env, "TESSERACT_AUTO_PROJECTS") ?? "").trim().toLowerCase()),
    taildropDir: projectRuntime === "host" ? absolutePath(env, TAILNET_ENV.taildropDir, join(home, "Downloads", TAILDROP_DIR_NAME)) : null,
    artifactsDir: join(workspace, "artifacts"),
    uploadsDir: join(workspace, ".tesseract", "uploads"),
    agentDir,
    dataDir,
    trashDir: join(tmpdir(), "tesseract-deleted-projects"),
    logsDir: join(dataDir, "logs"),
    dbPath: join(dataDir, "state.db"),
    tokenFromEnv,
    tokenFile,
    publicUrl: publicUrl.value,
    display,
    vncHost: read(env, "TESSERACT_VNC_HOST") ?? "127.0.0.1",
    vncPort: parsePort(env, "TESSERACT_VNC_PORT", 5901, false),
    vncPassword: read(env, "TESSERACT_VNC_PASSWORD") ?? null,
    chromiumDebugPort: parsePort(env, "TESSERACT_CHROMIUM_DEBUG_PORT", 9222, false),
    claudeBin: read(env, "TESSERACT_CLAUDE_BIN") ?? "claude",
    codexBin: read(env, "TESSERACT_CODEX_BIN") ?? PROVIDER_DRIVERS.codex.command,
    opencodeBin: read(env, "TESSERACT_OPENCODE_BIN") ?? PROVIDER_DRIVERS.opencode.command,
    antigravityBin: read(env, "TESSERACT_ANTIGRAVITY_BIN") ?? PROVIDER_DRIVERS.antigravity.command,
    cursorBin: read(env, "TESSERACT_CURSOR_BIN") ?? PROVIDER_DRIVERS.cursor.command,
    claudePermissionMode,
    claudeConfigDir,
    claudeGlobalConfig,
    claudeEnvAuth: { oauthToken: read(env, "CLAUDE_CODE_OAUTH_TOKEN") !== undefined, apiKey: read(env, "ANTHROPIC_API_KEY") !== undefined },
    get claudeAccounts() {
      return pinnedClaudeAccounts ?? claudeAccounts();
    },
    set claudeAccounts(accounts: ClaudeAccountDir[]) {
      pinnedClaudeAccounts = accounts;
    },
    tailscaleSocket: tailnet.socket,
    tailnetWhoisSocket: whoisSocket,
    tailnet,
    netDomain: netDomain(env),
    sandboxId,
    hostname,
    logLevel,
    corsOrigins: corsOrigins.length ? corsOrigins : ["*"],
    shell: shellCommand(env),
    ffmpegBin: read(env, "TESSERACT_FFMPEG_BIN") ?? "ffmpeg",
    adbBin: read(env, "TESSERACT_ADB") ?? "adb",
    adbTunnelPort: parsePort(env, "TESSERACT_ADB_TUNNEL_PORT", DEFAULT_ADB_TUNNEL_PORT, false),
    emulatorAllowUnisolated: !["0", "false", "off", "no"].includes((read(env, "TESSERACT_EMULATOR_ALLOW_UNISOLATED") ?? "").trim().toLowerCase()),
    flutterBin: read(env, "TESSERACT_FLUTTER") ?? "flutter",
    stt: sttConfig(env),
    push: pushConfig(env),
    apns: apnsConfig(env),
    account: accountClaimConfig(env, projectRuntime === "sandbox" ? sandboxId : null),
  };
}

export function ensureDirectories(config: Config): void {
  adoptLegacyPath(join(config.workspace, ".theone"), dirname(config.uploadsDir));
  for (const dir of [config.workspace, config.projectsDir, config.artifactsDir, config.agentDir]) {
    mkdirSync(dir, { recursive: true });
  }
  mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });
  chmodSync(config.dataDir, 0o700);
  mkdirSync(config.logsDir, { recursive: true, mode: 0o700 });
}

const WILDCARD_HOSTS = new Set(["0.0.0.0", "::", "[::]"]);

/** Where the CLI reaches the local daemon: the bind address unless it is a wildcard. */
export function localApiUrl(config: Config): string {
  let host = WILDCARD_HOSTS.has(config.host) ? "127.0.0.1" : config.host;
  if (host.includes(":") && !host.startsWith("[")) host = `[${host}]`;
  return `http://${host}:${config.port || DEFAULT_PORT}`;
}
