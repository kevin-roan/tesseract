import type { HostWorkspaceAccess } from "@tesseract/protocol";

import type { PairedSandbox } from "@/features/sandbox/types";

export const folderName = (path: string): string => path.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1) || path;

export function gitSummary(output: string, fallback: string): string {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.at(-1) ?? fallback;
}

const trimSlash = (url: string): string => url.replace(/\/+$/, "").toLowerCase();

type PairedMachines = { sandboxes: readonly PairedSandbox[]; tokens: Readonly<Record<string, string>>; activeId: string | null };

/**
 * Paired entries that are this workspace controller, the one to keep first. Its token is generated for it alone, so an
 * entry with the same token is the same computer under another address (tailnet IP, MagicDNS name, `tailscale serve`).
 */
export function workspaceEntries({ sandboxes, tokens, activeId }: PairedMachines, access: HostWorkspaceAccess, linkedId: string | null): PairedSandbox[] {
  const rank = ({ id }: PairedSandbox) => (id === activeId ? 0 : id === linkedId ? 1 : 2);
  return sandboxes
    .filter(({ id, baseUrl }) => tokens[id] === access.token || trimSlash(baseUrl) === trimSlash(access.url))
    .sort((a, b) => rank(a) - rank(b));
}
