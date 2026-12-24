import {
  CLAIM_SERVICE_PORTS,
  LIMITS,
  type AccountDevice,
  type AccountDeviceKind,
  type ClaimService,
  type ServiceHello,
  type TailnetPeer,
} from "@tesseract/protocol";

import { isFeatureEnabled } from "@/lib/features";

import { CLIENT_NAME_FALLBACK, TAILNET_OWNER_PREFIX } from "./constants";

/** `host`: where this step's service answers, when it is not the computer's own address (its sandbox's node). */
export type ClaimStep = { service: ClaimService; port: number; required: boolean; host?: string };

export type ComputerKind = "sandbox" | "desktop" | "server";

/**
 * A machine the phone can claim: a node from the account service (ADR 0016) or a probed same-owner tailnet peer
 * (ADR 0017). `id` keys claims and rows; `accountDeviceId` is what the account service signs assertions for.
 */
export type Computer = {
  id: string;
  hostname: string;
  host: string | null;
  kind: ComputerKind;
  online: boolean;
  steps: readonly ClaimStep[];
  accountDeviceId: string | null;
};

const step = (service: ClaimService, required: boolean): ClaimStep => ({ service, port: CLAIM_SERVICE_PORTS[service], required });

const SANDBOX_PLAN: readonly ClaimStep[] = [step("sandbox", true)];
const HOST_PLAN: readonly ClaimStep[] = [step("host-workspace", true), step("host-shell", false)];

/** What a phone claims on each kind of node: the sandbox controller, or the host workspace plus the host shell of a computer. */
const CLAIM_PLANS: Partial<Record<AccountDeviceKind, readonly ClaimStep[]>> = {
  sandbox: SANDBOX_PLAN,
  desktop: HOST_PLAN,
  server: HOST_PLAN,
};

export function claimPlan(kind: AccountDeviceKind | null): readonly ClaimStep[] {
  return (kind ? CLAIM_PLANS[kind] : undefined) ?? [];
}

const trimDot = (name: string): string => name.trim().replace(/\.+$/, "").toLowerCase();

/** The node's MagicDNS name, else its hostname under the network's suffix, else its first tailnet address. */
export function computerHost(device: Pick<AccountDevice, "dnsName" | "hostname" | "ips">, suffix: string | null): string | null {
  if (device.dnsName && trimDot(device.dnsName)) return trimDot(device.dnsName);
  if (suffix && device.hostname) return `${trimDot(device.hostname)}.${trimDot(suffix)}`;
  return device.ips.find((ip) => !ip.includes(":")) ?? null;
}

export function baseUrlOf(host: string | null, port: number): string | null {
  return host ? `http://${host}:${port}` : null;
}

export function computerFromDevice(device: AccountDevice, suffix: string | null): Computer | null {
  const steps = claimPlan(device.kind);
  if (steps.length === 0 || !device.kind || device.kind === "mobile") return null;
  return {
    id: device.id,
    hostname: device.hostname,
    host: computerHost(device, suffix),
    kind: device.kind,
    online: device.online,
    steps,
    accountDeviceId: device.id,
  };
}

const sandboxRank = (computer: Computer, preferSandbox: boolean) => Number((computer.kind === "sandbox") !== preferSandbox);

/** Online before offline; computers before sandboxes (sandboxes first with the sandbox feature on); then by name. */
export function sortComputers(computers: readonly Computer[], preferSandbox = isFeatureEnabled("sandbox")): Computer[] {
  const rank = (computer: Computer) => sandboxRank(computer, preferSandbox);
  return [...computers].sort(
    (a, b) => Number(b.online) - Number(a.online) || rank(a) - rank(b) || a.hostname.localeCompare(b.hostname),
  );
}

/** The account's sandboxes and computers (phones and unknown kinds left out). */
export function computersOf(devices: readonly AccountDevice[], suffix: string | null): Computer[] {
  return sortComputers(devices.map((device) => computerFromDevice(device, suffix)).filter((computer): computer is Computer => computer !== null));
}

/** A same-owner peer and the Tesseract controllers that answered on it. */
export type PeerProbe = { peer: TailnetPeer; host: string; services: readonly ServiceHello[] };

type ProbedComputer = { computer: Computer; sandboxId?: string; localSandbox?: string };

/**
 * A host workspace naming a probed sandbox as its `localSandbox` absorbs it: one computer, claimed sandbox first.
 * The sandbox is optional there: one that refuses (an older image without the claim route) must not block the computer.
 */
function mergeLocalSandboxes(found: readonly ProbedComputer[]): Computer[] {
  const absorbed = new Set<ProbedComputer>();
  const merged = found.map((entry) => {
    const sandbox = entry.localSandbox
      ? found.find((other) => other !== entry && !absorbed.has(other) && other.sandboxId === entry.localSandbox)
      : undefined;
    if (!sandbox?.computer.host) return entry.computer;
    absorbed.add(sandbox);
    const sandboxSteps = sandbox.computer.steps.map((claim) => ({ ...claim, required: false, host: sandbox.computer.host ?? undefined }));
    return { ...entry.computer, steps: [...sandboxSteps, ...entry.computer.steps] };
  });
  return merged.filter((_computer, index) => !absorbed.has(found[index] as ProbedComputer));
}

/**
 * Computers on probed peers: a sandbox controller is one computer, a host workspace (plus its host shell when it
 * answered) is another. A node running both gets two rows, told apart by the id suffix. A host workspace that names
 * a sandbox as its `localSandbox` takes that sandbox into its own row.
 */
export function computersFromProbes(probes: readonly PeerProbe[]): Computer[] {
  const found: ProbedComputer[] = [];
  for (const { peer, host, services } of probes) {
    const nodeId = peer.id ?? host;
    const hello = (service: ClaimService) => services.find((entry) => entry.service === service);
    const nameOf = (entry: ServiceHello) => (entry.name && entry.name !== entry.service ? entry.name : peer.hostName);
    const sandbox = hello("sandbox");
    const workspace = hello("host-workspace");
    const both = Boolean(sandbox && workspace);
    if (sandbox) {
      found.push({
        sandboxId: sandbox.sandboxId,
        computer: {
          id: both ? `${nodeId}#sandbox` : nodeId,
          hostname: nameOf(sandbox),
          host,
          kind: "sandbox",
          online: true,
          steps: SANDBOX_PLAN,
          accountDeviceId: null,
        },
      });
    }
    if (workspace) {
      found.push({
        localSandbox: workspace.localSandbox,
        computer: {
          id: both ? `${nodeId}#host` : nodeId,
          hostname: nameOf(workspace),
          host,
          kind: "desktop",
          online: true,
          steps: hello("host-shell") ? HOST_PLAN : HOST_PLAN.filter((entry) => entry.required),
          accountDeviceId: null,
        },
      });
    }
  }
  return sortComputers(mergeLocalSandboxes(found));
}

export function claimClientName(deviceName: string | null | undefined): string {
  const name = (deviceName ?? "").trim().slice(0, LIMITS.maxClaimClientNameLength).trim();
  return name || CLIENT_NAME_FALLBACK;
}

/** Claims made through the tailnet identity are kept per Tailscale login, next to account ids. */
export function tailnetOwnerId(loginName: string): string {
  return `${TAILNET_OWNER_PREFIX}${loginName.toLowerCase()}`;
}

export const isTailnetOwner = (ownerId: string): boolean => ownerId.startsWith(TAILNET_OWNER_PREFIX);

export type ComputerStatus = "saved" | "claiming" | "error" | "available" | "offline";

/** The computer auto-connected after sign-in: the first online computer (sandbox first with the sandbox feature on). */
export function autoConnectTarget(computers: readonly Computer[], preferSandbox = isFeatureEnabled("sandbox")): Computer | null {
  const online = computers.filter((computer) => computer.online);
  return online.find((computer) => sandboxRank(computer, preferSandbox) === 0) ?? online[0] ?? null;
}
