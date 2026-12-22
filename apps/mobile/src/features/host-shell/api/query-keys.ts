import type { PairedHost } from "../types";

/** `addedAt` changes when the host is paired again, so results of an old token are not reused. */
const scope = ({ baseUrl, addedAt }: PairedHost) => ["host", baseUrl, addedAt] as const;

export const hostKeys = {
  root: ["host"] as const,
  terminals: (host: PairedHost) => [...scope(host), "terminals"] as const,
  android: (host: PairedHost) => [...scope(host), "android"] as const,
  ios: (host: PairedHost) => [...scope(host), "ios"] as const,
  stream: (host: PairedHost) => [...scope(host), "stream"] as const,
  iosStream: (host: PairedHost) => [...scope(host), "ios-stream"] as const,
  devices: (host: PairedHost) => [...scope(host), "devices"] as const,
  workspace: (host: PairedHost) => [...scope(host), "workspace"] as const,
  workspaceProject: (workspaceId: string, projectId: string) => ["host-workspace", workspaceId, "project", projectId] as const,
  run: (host: PairedHost, id: string) => [...scope(host), "run", id] as const,
  runLogs: (host: PairedHost, id: string) => [...scope(host), "run-logs", id] as const,
  display: (host: PairedHost) => [...scope(host), "display"] as const,
  page: (host: PairedHost, id: string) => [...scope(host), "page", id] as const,
};
