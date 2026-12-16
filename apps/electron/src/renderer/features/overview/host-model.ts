import type { ControllerDevice, Framework, Project } from "@tesseract/protocol";
import type { HostClaudeState } from "../../../shared/contracts/claude";
import type { HostTailnetState } from "../../../shared/contracts/tailnet";
import type { DirectTarget } from "../../components/PairDialog";
import type { KeyValueEntry } from "../../components/KeyValueList";
import type { SidebarProjectItem } from "../../components/Sidebar";
import { formatRelativeTime } from "../agents/format";
import { FRAMEWORK_LABELS } from "../projects/labels";
import type { ActivityItem } from "./model";
import { HOST_OVERVIEW_LABELS as L } from "./labels";

export const RECENT_LIMIT = 6;

function tailscaleValue(tailnet: HostTailnetState | null): string {
  if (!tailnet) return L.unknown;
  if (tailnet.status === "running") return tailnet.user ? L.tailscaleSignedIn(tailnet.user.loginName || tailnet.user.displayName) : L.tailscaleStarting;
  if (tailnet.status === "starting") return L.tailscaleStarting;
  return L.tailscaleOff;
}

function addressValue(direct: DirectTarget | null, tailnet: HostTailnetState | null): string {
  if (direct?.pairing.kind === "ready") return direct.pairing.local ? L.localOnly : direct.pairing.url;
  return tailnet?.workspaceUrl ?? L.unknown;
}

export function controllerRows(status: string, direct: DirectTarget | null, tailnet: HostTailnetState | null): KeyValueEntry[] {
  return [
    [L.status, status],
    [L.address, addressValue(direct, tailnet)],
    [L.tailscale, tailscaleValue(tailnet), true],
  ];
}

export function deviceRows(devices: readonly ControllerDevice[], now: number): KeyValueEntry[] {
  return [...devices]
    .sort((a, b) => Date.parse(b.lastUsedAt ?? b.createdAt) - Date.parse(a.lastUsedAt ?? a.createdAt))
    .map((device) => [
      device.name || device.id,
      device.lastUsedAt ? L.lastUsed(formatRelativeTime(device.lastUsedAt, now)) : L.pairedAt(formatRelativeTime(device.createdAt, now)),
    ]);
}

function claudeName(account: HostClaudeState): string {
  return account.email ?? account.displayName ?? account.configDir;
}

export function claudeRows(accounts: readonly HostClaudeState[]): KeyValueEntry[] {
  return accounts.map((account) => [claudeName(account), [L.login[account.login], account.subscriptionType].filter(Boolean).join(" · ")]);
}

/** `Project.framework` is optional while controllers that predate it are around. */
export function frameworkLabel(project: Pick<Project, "id"> & { framework?: Framework | null }): string | null {
  const framework = project.framework;
  return framework && framework !== "unknown" ? (FRAMEWORK_LABELS[framework] ?? null) : null;
}

export function recentItems(items: readonly SidebarProjectItem[], projects: readonly Project[]): ActivityItem[] {
  const byId = new Map(projects.map((project) => [project.id, project]));
  return items.slice(0, RECENT_LIMIT).map((item) => {
    const project = item.id ? byId.get(item.id) : undefined;
    const framework = project ? frameworkLabel(project) : null;
    const latest = item.runs[0]?.time ?? "";
    return {
      id: item.id ?? "none",
      icon: "projects",
      label: [item.id ? item.name : L.noProject, framework].filter(Boolean).join(" · "),
      value: item.running > 0 ? L.running(item.running) : latest,
      target: item.id ? { page: "projects", params: { projectId: item.id } } : { page: "agents" },
    };
  });
}
