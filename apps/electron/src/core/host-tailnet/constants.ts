import { HOST_SHELL_PORT, HOST_WORKSPACE_PORT, TAILDROP_DIR_NAME, TAILNET_ENV } from "@tesseract/protocol";

export const HOST_TAILNET = {
  binary: "tesseract-tailnet",
  /** Under `process.resourcesPath` in packaged builds (electron-builder extraResources `resources/bin/${os}-${arch}`). */
  bundledDir: "bin",
  /** In a checkout: written by native/tailnet/scripts/build-desktop.sh. */
  devDir: ["apps", "electron", "resources", "bin"],
  stateDir: "tailnet",
  metaFile: "tailnet.json",
  /** ADR 0017: the CLI's LocalAPI-compatible whois socket (`--whois-socket`), under userData; not on Windows. */
  whoisSocket: "tailnet-whois.sock",
  /** Under the Downloads folder: where Taildrop files sent to this computer land (`--taildrop-dir`). */
  taildropDir: TAILDROP_DIR_NAME,
  /** The secret `--proxy` wants in this header before it forwards a claim. */
  proxySecretHeader: "x-tesseract-proxy-secret",
  proxySecretEnv: "TESSERACT_TAILNET_PROXY_SECRET",
  receivedLimit: 5,
  /** How long Sign in with Tailscale waits for the node to report a login URL. */
  authUrlWaitMs: 15_000,
  /** How long sign-out waits for `logout` to remove the node from the control server. */
  logoutWaitMs: 10_000,
  hostSuffix: "-host",
  fallbackHost: "tesseract",
  maxHostnameLength: 63,
  loopback: "127.0.0.1",
  ports: { shell: HOST_SHELL_PORT, workspace: HOST_WORKSPACE_PORT },
  backoffMs: [1_000, 2_000, 5_000, 10_000, 30_000],
  /** A node that ran this long resets the backoff. */
  stableMs: 60_000,
  stopGraceMs: 3_000,
  logLimit: 200,
} as const;

export const HOST_TAILNET_AVATAR = { protocol: "https:", mimePrefix: "image/", maxBytes: 2 * 1024 * 1024, timeoutMs: 10_000 } as const;

/** electron-builder's `${os}` names. */
export const BUILDER_OS: Partial<Record<NodeJS.Platform, string>> = { darwin: "mac", linux: "linux", win32: "win" };

/** Env the host shell and host workspace daemons get while the node runs (apps/controller/src/host/{config,workspace}.ts). */
export const HOST_TAILNET_ENV = {
  shellBind: "TESSERACT_HOST_SHELL_BIND",
  shellPublicUrl: "TESSERACT_HOST_SHELL_PUBLIC_URL",
  workspaceBind: "TESSERACT_HOST_WORKSPACE_BIND",
  workspacePublicUrl: "TESSERACT_HOST_WORKSPACE_PUBLIC_URL",
  /** The node's own name: the claim `aud` (ADR 0016) and the name phones show (ADR 0017). */
  tailnetHostname: TAILNET_ENV.hostname,
  /** ADR 0017: `tesseract-tailnet --whois-socket`, so the daemons can pair phones of the same Tailscale user. */
  whoisSocket: TAILNET_ENV.whoisSocket,
  /** Where received Taildrop files land, so the host workspace can list them for phones. */
  taildropDir: TAILNET_ENV.taildropDir,
  accountId: "TESSERACT_ACCOUNT_ID",
  accountUrl: "TESSERACT_ACCOUNT_URL",
  accountKeys: "TESSERACT_ACCOUNT_KEYS",
} as const;

export const HOST_TAILNET_ENV_KEYS = Object.values(HOST_TAILNET_ENV);

export const HOST_TAILNET_STDIN = { login: "login\n", logout: "logout\n" } as const;
/** Hidden files and Taildrop's own `.partial` / `.deleted` leftovers. */
export const TAILDROP_IGNORED = /^\.|\.(partial|deleted)$/;
export const TAILDROP_RECEIVED = /^taildrop: received (?<path>.+)$/;

/** The stdout line of `--proxy`. */
export const PROXY_LISTENING = /^proxy: 127\.0\.0\.1:(?<port>\d+)$/;
