import { HostShellClient } from "@tesseract/client";

import { tailnetTransport } from "@/features/tailnet";

import { HOST_PROBE_TIMEOUT_MS } from "../utils/constants";

let cached: { baseUrl: string; token: string; client: HostShellClient } | null = null;

export function getHostClient(baseUrl: string, token: string): HostShellClient {
  if (cached && cached.baseUrl === baseUrl && cached.token === token) return cached.client;
  cached = { baseUrl, token, client: new HostShellClient({ baseUrl, token, ...tailnetTransport }) };
  return cached.client;
}

export function createHostProbeClient(baseUrl: string, token: string): HostShellClient {
  return new HostShellClient({ baseUrl, token, timeoutMs: HOST_PROBE_TIMEOUT_MS, ...tailnetTransport });
}
