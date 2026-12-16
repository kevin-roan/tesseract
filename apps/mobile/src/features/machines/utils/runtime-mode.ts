import type { Health } from "@tesseract/protocol";

export type RuntimeMode = "sandbox" | "host";

export type RuntimePair = { mode: RuntimeMode; sandboxId: string; hostId: string };

/** One computer: its host workspace and the sandbox running on it, or a single paired controller. */
export type MachineGroup = { id: string; sandboxId: string | null; hostId: string | null; memberIds: string[] };

/** The active machine and its paired counterpart: a sandbox and the host workspace controller linked to it. */
export function runtimePair(activeId: string | null, workspaces: Readonly<Record<string, string>>, pairedIds: readonly string[]): RuntimePair | null {
  if (!activeId) return null;
  const paired = new Set(pairedIds);
  const hostId = workspaces[activeId];
  if (hostId && hostId !== activeId && paired.has(hostId)) return { mode: "sandbox", sandboxId: activeId, hostId };
  const sandboxId = Object.keys(workspaces).find((id) => workspaces[id] === activeId && id !== activeId && paired.has(id));
  return sandboxId ? { mode: "host", sandboxId, hostId: activeId } : null;
}

export const runtimeTarget = (pair: RuntimePair, mode: RuntimeMode): string => (mode === "sandbox" ? pair.sandboxId : pair.hostId);

export const otherMode = (mode: RuntimeMode): RuntimeMode => (mode === "sandbox" ? "host" : "sandbox");

/** Paired controllers folded into computers, in pairing order; a linked pair is named by its host workspace. */
export function machineGroups(pairedIds: readonly string[], workspaces: Readonly<Record<string, string>>): MachineGroup[] {
  const seen = new Set<string>();
  const groups: MachineGroup[] = [];
  for (const id of pairedIds) {
    if (seen.has(id)) continue;
    const pair = runtimePair(id, workspaces, pairedIds);
    if (pair && !seen.has(pair.sandboxId) && !seen.has(pair.hostId)) {
      seen.add(pair.sandboxId).add(pair.hostId);
      groups.push({ id: pair.hostId, sandboxId: pair.sandboxId, hostId: pair.hostId, memberIds: [pair.hostId, pair.sandboxId] });
    } else {
      seen.add(id);
      groups.push({ id, sandboxId: null, hostId: null, memberIds: [id] });
    }
  }
  return groups;
}

export const groupOf = (groups: readonly MachineGroup[], id: string | null): MachineGroup | null =>
  (id ? groups.find(({ memberIds }) => memberIds.includes(id)) : undefined) ?? null;

export type MachineHealth = { id: string; machineKey?: string; health: Health | null };

const SANDBOX_KEY = "sandbox:";

function sandboxIdOf({ machineKey, health }: MachineHealth): string | null {
  if (health) return health.runtime === "sandbox" ? health.sandboxId : null;
  return machineKey?.startsWith(SANDBOX_KEY) ? machineKey.slice(SANDBOX_KEY.length) : null;
}

/** `[sandbox entry, host workspace entry]` for every host workspace that names a paired sandbox as its `localSandbox`. */
export function localSandboxLinks(machines: readonly MachineHealth[]): [string, string][] {
  const links: [string, string][] = [];
  for (const host of machines) {
    const local = host.health?.runtime === "host" ? host.health.localSandbox : undefined;
    if (!local) continue;
    const sandbox = machines.find((entry) => entry.id !== host.id && sandboxIdOf(entry) === local);
    if (sandbox) links.push([sandbox.id, host.id]);
  }
  return links;
}
