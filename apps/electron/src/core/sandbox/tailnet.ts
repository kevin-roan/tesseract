import type { SandboxTailnetState } from "../../shared/contracts/sandbox";
import { DEFAULT_PROJECT, TAILSCALE_SIDECAR } from "./constants";
import type { EnvValues } from "./env-file";
import { SANDBOX_LABELS } from "./labels";
import type { SandboxDeps } from "./types";

export const SANDBOX_TAILNET_OFF: SandboxTailnetState = {
  status: "off",
  authUrl: null,
  dnsName: null,
  magicDnsSuffix: null,
  user: null,
  error: null,
};

interface TailscaleStatusJson {
  BackendState?: string;
  AuthURL?: string;
  MagicDNSSuffix?: string;
  CurrentTailnet?: { MagicDNSSuffix?: string } | null;
  Self?: { DNSName?: string; UserID?: number } | null;
  User?: Record<string, { LoginName?: string; DisplayName?: string }> | null;
}

/** `<project>-tailscale-1`: the sandbox's tailscale sidecar container. */
export function sidecarContainer(project: string): string {
  return `${project}-${TAILSCALE_SIDECAR.service}-1`;
}

/** `tailscale status --json` inside the sidecar, on containerboot's socket (TS_SOCKET when the LocalAPI is shared). */
export function sidecarStatusArgs(container: string): string[] {
  return ["exec", container, "sh", "-c", `exec tailscale --socket="\${TS_SOCKET:-${TAILSCALE_SIDECAR.defaultSocket}}" status --json`];
}

function trimDot(value: string | undefined): string | null {
  const trimmed = value?.replace(/\.$/, "");
  return trimmed || null;
}

/** The sidecar's login state from `tailscale status --json` (BackendState, AuthURL, Self, User). */
export function parseSidecarStatus(stdout: string): SandboxTailnetState {
  let data: TailscaleStatusJson;
  try {
    data = JSON.parse(stdout) as TailscaleStatusJson;
  } catch {
    return { ...SANDBOX_TAILNET_OFF, status: "error", error: SANDBOX_LABELS.tailnet.unreadable };
  }
  const authUrl = data.AuthURL || null;
  const magicDnsSuffix = trimDot(data.CurrentTailnet?.MagicDNSSuffix ?? data.MagicDNSSuffix);
  const owner = data.Self?.UserID !== undefined ? data.User?.[String(data.Self.UserID)] : undefined;
  const user = owner?.LoginName ? { loginName: owner.LoginName, displayName: owner.DisplayName ?? owner.LoginName } : null;
  switch (data.BackendState) {
    case "Running":
      return { status: "running", authUrl: null, dnsName: trimDot(data.Self?.DNSName), magicDnsSuffix, user, error: null };
    case "NeedsLogin":
      return { ...SANDBOX_TAILNET_OFF, status: authUrl ? "needs_login" : "starting", authUrl };
    case "NeedsMachineAuth":
      return { ...SANDBOX_TAILNET_OFF, status: "needs_approval", user, error: SANDBOX_LABELS.tailnet.needsApproval };
    case "Stopped":
      return { ...SANDBOX_TAILNET_OFF, status: "error", error: SANDBOX_LABELS.tailnet.stopped };
    default:
      return { ...SANDBOX_TAILNET_OFF, status: "starting" };
  }
}

/** The tailscale-mode sidecar's login state; `off` when the sandbox isn't in that mode or the sidecar isn't running. */
export async function sidecarTailnetState(
  deps: Pick<SandboxDeps, "run">,
  env: NodeJS.ProcessEnv,
  values: EnvValues | null,
): Promise<SandboxTailnetState> {
  if (values?.TESSERACT_MODE !== "tailscale") return SANDBOX_TAILNET_OFF;
  const container = sidecarContainer(values.TESSERACT_COMPOSE_PROJECT || DEFAULT_PROJECT);
  const result = await deps.run("docker", sidecarStatusArgs(container), { timeoutMs: TAILSCALE_SIDECAR.timeoutMs, env });
  if (result.stdout.trim().startsWith("{")) return parseSidecarStatus(result.stdout);
  return SANDBOX_TAILNET_OFF;
}

/** The tailnet domain to save after the first login: the sidecar's MagicDNS suffix while TS_TAILNET_DOMAIN is empty. */
export function learnedTailnetDomain(values: EnvValues | null, state: SandboxTailnetState): string | null {
  if (values?.TESSERACT_MODE !== "tailscale" || values.TS_TAILNET_DOMAIN) return null;
  return state.status === "running" ? state.magicDnsSuffix : null;
}
