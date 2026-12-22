import { hostToken, isServing } from "../../core/host/model";
import type { MachineHost } from "../../shared/contracts/connection";
import type { HostShellState } from "../../shared/contracts/hostShell";

let current: MachineHost | null = null;
const listeners = new Set<(host: MachineHost | null) => void>();

/** The local host shell's URL and host token (main process only: the token never goes to a renderer). */
export interface LocalHostAccess {
  url: string;
  token: string;
}

let access: LocalHostAccess | null = null;
const accessListeners = new Set<(access: LocalHostAccess | null) => void>();

export function localHost(): MachineHost | null {
  return current;
}

function accessOf(state: HostShellState): LocalHostAccess | null {
  if (!isServing(state) || !state.pairing) return null;
  try {
    return { url: state.pairing.url, token: hostToken(state.pairing.link) };
  } catch {
    return null;
  }
}

function publishAccess(next: LocalHostAccess | null): void {
  if (next?.url === access?.url && next?.token === access?.token) return;
  access = next;
  for (const listener of accessListeners) listener(next);
}

export function localHostAccess(): LocalHostAccess | null {
  return access;
}

export function onLocalHostAccessChanged(listener: (access: LocalHostAccess | null) => void): () => void {
  accessListeners.add(listener);
  return () => {
    accessListeners.delete(listener);
  };
}

export function publishLocalHost(state: HostShellState): void {
  publishAccess(accessOf(state));
  const next = isServing(state) && state.pairing ? { url: state.pairing.url, name: state.pairing.name || null } : null;
  if (next?.url === current?.url && next?.name === current?.name) return;
  current = next;
  for (const listener of listeners) listener(next);
}

export function onLocalHostChanged(listener: (host: MachineHost | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
