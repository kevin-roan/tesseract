import { join } from "node:path";
import { TailnetStatusSchema, type AccountKeys, type TailnetStatus, type TailnetUser } from "@tesseract/protocol";
import type { HostTailnetMode } from "../../shared/contracts/tailnet";
import { BUILDER_OS, HOST_TAILNET, HOST_TAILNET_ENV, PROXY_LISTENING, TAILDROP_RECEIVED } from "./constants";

export interface TailnetBinaryOptions {
  packaged: boolean;
  resourcesPath: string | null;
  repoRoot: string | null;
  platform: NodeJS.Platform;
  arch: string;
}

function executable(platform: NodeJS.Platform): string {
  return platform === "win32" ? `${HOST_TAILNET.binary}.exe` : HOST_TAILNET.binary;
}

/** `<resources>/bin/tesseract-tailnet` when packaged, `apps/electron/resources/bin/<os>-<arch>/tesseract-tailnet` in a checkout. */
export function tailnetBinaryPath(options: TailnetBinaryOptions): string | null {
  const name = executable(options.platform);
  if (options.packaged && options.resourcesPath) return join(options.resourcesPath, HOST_TAILNET.bundledDir, name);
  if (!options.repoRoot) return null;
  const os = BUILDER_OS[options.platform] ?? options.platform;
  return join(options.repoRoot, ...HOST_TAILNET.devDir, `${os}-${options.arch}`, name);
}

/** `<computer>-host`, reduced to a valid Tesseract Network hostname (protocol `TailnetHostnameSchema`). */
export function hostTailnetHostname(machine: string): string {
  const base = machine
    .toLowerCase()
    .split(".")[0]!
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, HOST_TAILNET.maxHostnameLength - HOST_TAILNET.hostSuffix.length)
    .replace(/-+$/, "");
  return `${base || HOST_TAILNET.fallbackHost}${HOST_TAILNET.hostSuffix}`;
}

export interface TailnetUpOptions {
  stateDir: string;
  /** Null = Tailscale's control plane with an interactive login (ADR 0017). */
  loginServer: string | null;
  authKey: string | null;
  hostname: string;
  whoisSocket?: string | null;
  taildropDir?: string | null;
  proxy?: boolean;
}

/** `tesseract-tailnet up …` serving the host shell (7701) and host workspace (7702) from loopback (ADR 0014 §3). */
export function tailnetUpArgs(options: TailnetUpOptions): string[] {
  const { shell, workspace } = HOST_TAILNET.ports;
  return [
    "up",
    "--state-dir",
    options.stateDir,
    ...(options.loginServer ? ["--login-server", options.loginServer] : []),
    ...(options.authKey ? ["--auth-key", options.authKey] : []),
    "--hostname",
    options.hostname,
    "--serve",
    `${shell}=${HOST_TAILNET.loopback}:${shell}`,
    "--serve",
    `${workspace}=${HOST_TAILNET.loopback}:${workspace}`,
    ...(options.whoisSocket ? ["--whois-socket", options.whoisSocket] : []),
    ...(options.taildropDir ? ["--taildrop-dir", options.taildropDir] : []),
    ...(options.proxy ? ["--proxy"] : []),
  ];
}

/** `<userData>/tailnet-whois.sock`; null on Windows, where the daemons don't read a unix socket. */
export function whoisSocketPath(userData: string, platform: NodeJS.Platform): string | null {
  return platform === "win32" ? null : join(userData, HOST_TAILNET.whoisSocket);
}

/** The file a `taildrop: received <path>` stderr line names, else null. */
export function parseReceivedLine(line: string): string | null {
  return TAILDROP_RECEIVED.exec(line.trim())?.groups?.path ?? null;
}

export function parseProxyLine(line: string): number | null {
  const port = PROXY_LISTENING.exec(line.trim())?.groups?.port;
  return port ? Number(port) : null;
}

/** One stdout line of the CLI: a `TailnetStatus` JSON object, else null (log noise). */
export function parseStatusLine(line: string): TailnetStatus | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = TailnetStatusSchema.safeParse(JSON.parse(trimmed));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function backoffMs(attempt: number): number {
  const steps = HOST_TAILNET.backoffMs;
  return steps[Math.min(Math.max(attempt, 0), steps.length - 1)]!;
}

/** ADR 0017: `auto` runs the node when Tailscale isn't running on this computer, `on` always; no account needed. */
/**
 * Whether the node should run. `auto` only runs it once the user asked for it (`wanted`: a Sign in click, a saved
 * sign-in, or a Tesseract account), so a computer that never signs in never contacts the control server.
 */
export function hostTailnetEnabled(mode: HostTailnetMode, tailscaleDetected: boolean, wanted = true): boolean {
  if (mode === "off") return false;
  return mode === "on" || (!tailscaleDetected && wanted);
}

/** The node's MagicDNS name: the reported one (the control server may rename on a clash), else `<hostname>.<suffix>`. */
export function nodeDnsName(hostname: string, suffix: string | null, node: TailnetStatus | null): string | null {
  const reported = node?.state === "running" ? node.dnsName?.replace(/\.$/, "") : null;
  if (reported) return reported;
  const domain = suffix?.replace(/^\.|\.$/g, "");
  return domain ? `${hostname}.${domain}` : null;
}

/** The status fields the UI shows: Tailscale's login page only while a sign-in is needed. */
export function nodeLogin(node: TailnetStatus | null): { authUrl: string | null; user: TailnetUser | null; keyExpiry: string | null } {
  return {
    authUrl: node?.state === "needs_login" ? (node.authUrl ?? null) : null,
    user: node?.selfUser ?? null,
    keyExpiry: node?.keyExpiry ?? null,
  };
}

export function tailnetUrls(dnsName: string | null): { shell: string; workspace: string } | null {
  if (!dnsName) return null;
  const { shell, workspace } = HOST_TAILNET.ports;
  return { shell: `http://${dnsName}:${shell}`, workspace: `http://${dnsName}:${workspace}` };
}

/** The account the daemons accept claims from (core/account `AccountClaim`). */
export interface HostClaimAccount {
  accountId: string;
  accountUrl: string;
  keys: AccountKeys | null;
}

/** First DNS label of a tailnet URL's host, lowercase: the Headscale node's given name, i.e. the claim `aud`. */
export function tailnetHostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.split(".")[0]?.toLowerCase() || null;
  } catch {
    return null;
  }
}

/**
 * Daemon env for loopback binds behind the node's `--serve`, so pairing links carry the Tesseract Network name, plus
 * the node's own name and whois socket so phones of the same Tailscale user can claim a device token (ADR 0017); with
 * an account, also the owner, issuer and pinned keys for assertion claims (ADR 0016 §2f).
 */
export function hostTailnetEnv(
  urls: { shell: string; workspace: string } | null,
  account: HostClaimAccount | null = null,
  whoisSocket: string | null = null,
  taildropDir: string | null = null,
): Record<string, string | undefined> {
  if (!urls) return {};
  const hostname = tailnetHostnameOf(urls.shell);
  return {
    [HOST_TAILNET_ENV.shellBind]: HOST_TAILNET.loopback,
    [HOST_TAILNET_ENV.shellPublicUrl]: urls.shell,
    [HOST_TAILNET_ENV.workspaceBind]: HOST_TAILNET.loopback,
    [HOST_TAILNET_ENV.workspacePublicUrl]: urls.workspace,
    ...(hostname ? { [HOST_TAILNET_ENV.tailnetHostname]: hostname } : {}),
    ...(whoisSocket ? { [HOST_TAILNET_ENV.whoisSocket]: whoisSocket } : {}),
    ...(taildropDir ? { [HOST_TAILNET_ENV.taildropDir]: taildropDir } : {}),
    ...(account && hostname
      ? {
          [HOST_TAILNET_ENV.accountId]: account.accountId,
          [HOST_TAILNET_ENV.accountUrl]: account.accountUrl,
          [HOST_TAILNET_ENV.accountKeys]: account.keys ? JSON.stringify(account.keys) : undefined,
        }
      : {}),
  };
}
