/**
 * The sandbox shares the tailscale sidecar's network namespace (`network_mode: service:tailscale`). When only the
 * sidecar restarts, Docker gives it a new namespace while the sandbox keeps the old one, so `tailscale serve` gets
 * "connection refused" on 127.0.0.1:7700. Restarting the sandbox alone makes it join the sidecar's current namespace.
 */

export const NETNS_WATCHDOG = {
  sandboxService: "sandbox",
  sidecarService: "tailscale",
  projectLabel: "com.docker.compose.project",
  serviceLabel: "com.docker.compose.service",
  /** Compose starts the sidecar first; a sidecar started this much after the sandbox restarted on its own. */
  toleranceMs: 5_000,
  cooldownMs: 2 * 60_000,
  intervalMs: 30_000,
  inspectTimeoutMs: 15_000,
  restartTimeoutMs: 60_000,
} as const;

export type NetnsContainer = {
  id: string;
  name: string;
  project: string;
  service: string;
  networkMode: string;
  startedAt: string;
  running: boolean;
};

export type DockerRunner = (args: string[], timeoutMs: number) => Promise<{ code: number | null; stdout: string }>;

export type NetnsRepair = { project: string; container: string; sidecar: string; at: number; ok: boolean };

export type NetnsWatchdogOptions = {
  docker: DockerRunner;
  /** Only this compose project; every project with a `sandbox` + `tailscale` pair when null. */
  project?: () => string | null | Promise<string | null>;
  now?: () => number;
  log?: (message: string, repair: NetnsRepair) => void;
  cooldownMs?: number;
  toleranceMs?: number;
};

/** True when the sandbox joined the sidecar's namespace by container id and the sidecar has restarted since. */
export function sandboxNetnsStale(sandbox: NetnsContainer, sidecar: NetnsContainer, toleranceMs: number = NETNS_WATCHDOG.toleranceMs): boolean {
  if (!sandbox.running || !sidecar.running) return false;
  if (sandbox.networkMode !== `container:${sidecar.id}`) return false;
  if (sidecar.service !== NETNS_WATCHDOG.sidecarService || sidecar.project !== sandbox.project) return false;
  const sandboxStarted = Date.parse(sandbox.startedAt);
  const sidecarStarted = Date.parse(sidecar.startedAt);
  if (Number.isNaN(sandboxStarted) || Number.isNaN(sidecarStarted)) return false;
  return sidecarStarted - sandboxStarted > toleranceMs;
}

type RawInspect = {
  Id?: string;
  Name?: string;
  State?: { Running?: boolean; StartedAt?: string };
  HostConfig?: { NetworkMode?: string };
  Config?: { Labels?: Record<string, string> | null };
};

export function parseNetnsInspect(stdout: string): NetnsContainer[] {
  let raw: unknown;
  try {
    raw = JSON.parse(stdout);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return (raw as RawInspect[]).flatMap((item) => {
    if (!item?.Id) return [];
    const labels = item.Config?.Labels ?? {};
    return [
      {
        id: item.Id,
        name: (item.Name ?? "").replace(/^\//, ""),
        project: labels[NETNS_WATCHDOG.projectLabel] ?? "",
        service: labels[NETNS_WATCHDOG.serviceLabel] ?? "",
        networkMode: item.HostConfig?.NetworkMode ?? "",
        startedAt: item.State?.StartedAt ?? "",
        running: item.State?.Running === true,
      },
    ];
  });
}

/** Finds sandboxes left in a sidecar's old network namespace and restarts them, at most once per cooldown each. */
export class NetnsWatchdog {
  private readonly repaired = new Map<string, number>();
  private running: Promise<NetnsRepair[]> | null = null;
  last: NetnsRepair | null = null;

  constructor(private readonly options: NetnsWatchdogOptions) {}

  check(): Promise<NetnsRepair[]> {
    this.running ??= this.scan().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async inspect(ids: string[]): Promise<NetnsContainer[]> {
    if (ids.length === 0) return [];
    const result = await this.options.docker(["inspect", ...ids], NETNS_WATCHDOG.inspectTimeoutMs);
    return result.code === 0 ? parseNetnsInspect(result.stdout) : [];
  }

  private async scan(): Promise<NetnsRepair[]> {
    const project = (await this.options.project?.()) ?? null;
    const filters = [`label=${NETNS_WATCHDOG.serviceLabel}=${NETNS_WATCHDOG.sandboxService}`, ...(project ? [`label=${NETNS_WATCHDOG.projectLabel}=${project}`] : [])];
    const listed = await this.options.docker(["ps", "-q", "--no-trunc", ...filters.flatMap((filter) => ["--filter", filter])], NETNS_WATCHDOG.inspectTimeoutMs);
    if (listed.code !== 0) return [];
    const sandboxes = await this.inspect(listed.stdout.split(/\s+/).filter(Boolean));
    const sidecarIds = [...new Set(sandboxes.flatMap((sandbox) => (sandbox.networkMode.startsWith("container:") ? [sandbox.networkMode.slice("container:".length)] : [])))];
    const sidecars = new Map((await this.inspect(sidecarIds)).map((sidecar) => [sidecar.id, sidecar]));
    const repairs: NetnsRepair[] = [];
    for (const sandbox of sandboxes) {
      const sidecar = sidecars.get(sandbox.networkMode.slice("container:".length));
      if (!sidecar || !sandboxNetnsStale(sandbox, sidecar, this.options.toleranceMs)) continue;
      const repair = await this.repair(sandbox, sidecar);
      if (repair) repairs.push(repair);
    }
    return repairs;
  }

  private async repair(sandbox: NetnsContainer, sidecar: NetnsContainer): Promise<NetnsRepair | null> {
    const now = this.options.now ?? Date.now;
    const previous = this.repaired.get(sandbox.id);
    if (previous !== undefined && now() - previous < (this.options.cooldownMs ?? NETNS_WATCHDOG.cooldownMs)) return null;
    this.repaired.set(sandbox.id, now());
    const result = await this.options.docker(["restart", sandbox.id], NETNS_WATCHDOG.restartTimeoutMs);
    const repair: NetnsRepair = { project: sandbox.project, container: sandbox.name || sandbox.id, sidecar: sidecar.name || sidecar.id, at: now(), ok: result.code === 0 };
    this.last = repair;
    this.options.log?.(
      repair.ok
        ? `restarted ${repair.container}: ${repair.sidecar} restarted after it and the sandbox kept the old network namespace`
        : `could not restart ${repair.container} after ${repair.sidecar} restarted (exit ${result.code})`,
      repair,
    );
    return repair;
  }
}
