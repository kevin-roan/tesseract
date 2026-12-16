import type { FetchLike } from "@tesseract/client";
import { CLAIM_SERVICE_PORTS, CLAIM_SERVICES, describeServiceHealth, restPaths, type ServiceHello, type TailnetPeer } from "@tesseract/protocol";

import { closeTailnetForward, peerHost, tailnetTransport } from "@/features/tailnet";

import { baseUrlOf, type PeerProbe } from "../utils/computers";
import { PROBE_CONCURRENCY, PROBE_TIMEOUT_MS } from "../utils/constants";

export type ProbeOptions = {
  fetch?: FetchLike;
  timeoutMs?: number;
  concurrency?: number;
  /** The tailnet's MagicDNS suffix, so peers are reached by name. */
  suffix?: string | null;
  release?: (url: string) => Promise<void>;
};

/** Unauthenticated `GET /v1/health`: which Tesseract controller answers at `baseUrl`, or null when none does. */
export async function probeService(baseUrl: string, { fetch = tailnetTransport.fetch, timeoutMs = PROBE_TIMEOUT_MS }: ProbeOptions = {}): Promise<ServiceHello | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}${restPaths.health()}`, { method: "GET", headers: { Accept: "application/json" }, signal: controller.signal });
    if (!response.ok) return null;
    return describeServiceHealth(JSON.parse(await response.text()));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Runs `work` over `items` with at most `limit` in flight, keeping the input order. */
export async function mapLimited<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, lane));
  return results;
}

/** Probes the controller ports (7700 sandbox, 7701 host shell, 7702 host workspace) of each peer; peers with none are left out. */
export async function probePeers(peers: readonly TailnetPeer[], options: ProbeOptions = {}): Promise<PeerProbe[]> {
  const release = options.release ?? closeTailnetForward;
  const jobs = peers.flatMap((peer) => {
    const host = peerHost(peer, options.suffix ?? null);
    return host ? CLAIM_SERVICES.map((service) => ({ peer, host, service, url: baseUrlOf(host, CLAIM_SERVICE_PORTS[service]) as string })) : [];
  });
  const answers = await mapLimited(jobs, options.concurrency ?? PROBE_CONCURRENCY, async (job) => {
    const answer = await probeService(job.url, options);
    const hello = answer?.service === job.service ? answer : null;
    if (!hello) await release(job.url).catch(() => undefined);
    return hello;
  });
  const probes = new Map<TailnetPeer, PeerProbe>();
  jobs.forEach((job, index) => {
    const hello = answers[index];
    if (!hello) return;
    const probe = probes.get(job.peer) ?? { peer: job.peer, host: job.host, services: [] };
    probes.set(job.peer, { ...probe, services: [...probe.services, hello] });
  });
  return [...probes.values()];
}
