import type { TailnetStatus } from "@tesseract/protocol";

import type { AboutInfo } from "./about";

export type LogContext = {
  computer: string | null;
  link: string;
  tailnet: TailnetStatus | null;
  now: Date;
};

export function logFileName(platform: string, now: Date): string {
  const stamp = now.toISOString().replace(/\.\d+Z$/, "").replace(/[:T]/g, "-");
  return `tesseract-${platform.split(" ")[0] || "mobile"}-${stamp}.log`;
}

function tailnetSummary(status: TailnetStatus | null): string {
  if (!status) return "none";
  const peers = status.peers.map((peer) => `${peer.hostName}${peer.online ? "" : " (offline)"}`).join(", ");
  return `${status.state}${status.error ? ` · ${status.error}` : ""} · ips ${status.ips.join(", ") || "none"} · peers ${peers || "none"}`;
}

export function logReportHeader(info: AboutInfo, context: LogContext): string[] {
  return [
    "Tesseract device log",
    `Written: ${context.now.toISOString()}`,
    `App: ${info.version ?? "?"} (${info.build ?? "?"}) · ${info.platform} · ${info.isDev ? "development" : "release"}`,
    `Update: ${info.updateId ?? "embedded"} · channel ${info.channel ?? "none"} · runtime ${info.runtimeVersion ?? "?"}`,
    `Computer: ${context.computer ?? "none"} · link ${context.link}`,
    `Tailnet: ${tailnetSummary(context.tailnet)}`,
  ];
}
