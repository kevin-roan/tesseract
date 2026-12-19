import type { HostWorkspaceTarget } from "../../shared/contracts/hostShell";
import { IpcError } from "../../shared/ipc-types";
import { workspaceAccountIds } from "./accounts";
import { HOST_WORKSPACE } from "./constants";
import { ensureWorkspace, type EnsuredWorkspace } from "./ensure";
import { HOST_WORKSPACE_LABELS } from "./labels";
import {
  linkRepo,
  pairingToken,
  readPairing,
  runningAccountIds,
  stopUnmanaged,
  stopWorkspace,
  workspaceBusy,
  workspaceHealthy,
  workspaceOutdated,
  controllerBuiltAt,
  type LinkedRepo,
  type RunningWorkspace,
  type WorkspacePairing,
  type WorkspaceRunner,
} from "./runner";

export interface WorkspaceLink {
  projectId: string;
  hostPath: string;
  /** Marks the linked project confidential in the host workspace controller (one-way). */
  confidential?: boolean;
}

export interface HostWorkspaceDeps {
  runner(): Promise<WorkspaceRunner> | WorkspaceRunner;
  links(): Promise<readonly WorkspaceLink[]>;
  /** Whether this computer has a tailnet address. */
  tailnetUp?(): Promise<boolean>;
  warn?(message: string): void;
}

function isLoopback(url: string): boolean {
  return new URL(url).hostname === HOST_WORKSPACE.loopback;
}

/** Whether the live controller has the bind and public URL of `env`; without a URL only the one this app had set is stale. */
function servesEnv(running: RunningWorkspace | undefined, env: NodeJS.ProcessEnv, previousUrl: string | null): boolean {
  const bind = env[HOST_WORKSPACE.bindEnv];
  const publicUrl = env[HOST_WORKSPACE.publicUrlEnv];
  if (!running) return !bind && !publicUrl && previousUrl === null;
  if (bind && running.bind !== bind) return false;
  return publicUrl ? running.publicUrl === publicUrl : running.publicUrl !== previousUrl;
}

/**
 * Keeps every synced project's host copy linked into the host workspace controller under the sandbox
 * project's id, so the desktop and the phone work on this computer's files directly (ADR 0015).
 */
export class HostWorkspaceService {
  private pairing: WorkspacePairing | null = null;
  private checkedAt = 0;
  private linked = new Map<string, LinkedRepo & { confidential?: boolean }>();
  private envChanged = false;
  private publicUrl: string | null = null;
  private launched = false;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: HostWorkspaceDeps) {}

  /** Links `hostPath` as `projectId`, starts the controller when needed and returns how to reach it. */
  open(link: WorkspaceLink): Promise<HostWorkspaceTarget> {
    return this.serialized(async () => {
      const runner = await this.deps.runner();
      return this.target(runner, await this.link(runner, link, true));
    });
  }

  /** Keeps the controller running, linked projects or not, and returns how to reach it. */
  ensure(): Promise<WorkspacePairing> {
    return this.serialized(async () => {
      const runner = await this.deps.runner();
      await this.applyEnv(runner);
      await this.joinTailnet(runner);
      const pairing = await this.readPairing(runner);
      await this.handOver(runner, pairing);
      return this.ensureCurrent(runner, pairing);
    });
  }

  /** Links every synced project and starts the controller. Failures are logged, not thrown. */
  syncAll(): Promise<void> {
    return this.serialized(async () => {
      try {
        const runner = await this.deps.runner();
        await this.linkAll(runner, await this.deps.links());
        await this.ensureCurrent(runner, await this.readPairing(runner));
      } catch (error) {
        this.deps.warn?.(`host workspace sync failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }

  /** The daemon env changed (bind, public URL): move the controller to it now when idle, else on a later check. */
  restart(): Promise<void> {
    return this.serialized(async () => {
      try {
        const runner = await this.deps.runner();
        this.envChanged = true;
        await this.applyEnv(runner);
        await this.linkAll(runner, await this.deps.links());
        await this.ensureCurrent(runner, await this.readPairing(runner));
      } catch (error) {
        this.deps.warn?.(`host workspace restart failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }

  /** Stops the controller now, even when it is busy. Nothing restarts it until `ensure` or `restart` runs. */
  stop(): Promise<void> {
    return this.serialized(async () => {
      const runner = await this.deps.runner();
      const pairing = await this.readPairing(runner);
      await stopWorkspace(runner, pairing.localUrl);
      this.pairing = null;
      this.launched = false;
    });
  }

  private async applyEnv(runner: WorkspaceRunner): Promise<void> {
    if (!this.envChanged) return;
    this.pairing = null;
    const pairing = await this.readPairing(runner);
    const previousUrl = this.publicUrl;
    if (pairing.running !== null && !servesEnv(pairing.running, runner.env, previousUrl) && !(await runner.managed?.())) {
      if (await workspaceBusy(pairing.localUrl, pairingToken(pairing))) return;
      await stopWorkspace(runner, pairing.localUrl);
      this.pairing = null;
    }
    this.publicUrl = runner.env[HOST_WORKSPACE.publicUrlEnv] ?? null;
    this.envChanged = false;
  }

  private async link(runner: WorkspaceRunner, { projectId, hostPath, confidential }: WorkspaceLink, restore = false): Promise<string> {
    const known = this.linked.get(projectId);
    const result =
      known?.path === hostPath && !restore && (known.confidential || !confidential)
        ? known
        : await linkRepo(runner, hostPath, { id: projectId, ...(restore ? { restore } : {}), ...(confidential ? { confidential } : {}) });
    if (result.skipped) throw new IpcError("not_found", HOST_WORKSPACE_LABELS.removed(projectId));
    this.linked.set(projectId, { ...result, path: hostPath, confidential: confidential === true || known?.confidential === true });
    return result.id;
  }

  private async linkAll(runner: WorkspaceRunner, links: readonly WorkspaceLink[]): Promise<void> {
    for (const link of links) {
      await this.link(runner, link).catch((error: unknown) => {
        if (error instanceof IpcError && error.code === "not_found") return;
        this.deps.warn?.(`host workspace could not link ${link.projectId}: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
  }

  /** A login service took over after this app had started the controller: free the address for it once idle. */
  private async handOver(runner: WorkspaceRunner, pairing: WorkspacePairing): Promise<void> {
    if (!this.launched || !(await runner.managed?.())) return;
    if (await workspaceBusy(pairing.localUrl, pairingToken(pairing))) return;
    await stopUnmanaged(runner, pairing.localUrl);
    this.launched = false;
  }

  /** `serve` keeps the bind it started with: restart an idle loopback controller once Tailscale is up. */
  private async joinTailnet(runner: WorkspaceRunner): Promise<void> {
    if (!this.deps.tailnetUp || runner.env[HOST_WORKSPACE.bindEnv]) return;
    if (Date.now() - this.checkedAt < HOST_WORKSPACE.tailnetRetryMs) return;
    const pairing = await this.readPairing(runner);
    this.checkedAt = Date.now();
    if (await runner.managed?.()) return;
    if (!isLoopback(pairing.url) || !(await this.deps.tailnetUp())) return;
    if (await workspaceHealthy(pairing.localUrl)) {
      if (await workspaceBusy(pairing.localUrl, pairingToken(pairing))) return;
      await stopWorkspace(runner, pairing.localUrl);
    }
    this.pairing = null;
  }

  private async readPairing(runner: WorkspaceRunner): Promise<WorkspacePairing> {
    this.pairing ??= await readPairing(runner);
    return this.pairing;
  }

  private async target(runner: WorkspaceRunner, projectId: string): Promise<HostWorkspaceTarget> {
    const pairing = await this.ensureCurrent(runner, await this.readPairing(runner));
    return { projectId, apiUrl: pairing.localUrl, token: pairingToken(pairing), name: pairing.name };
  }

  /** Starts the controller, or restarts it when it runs with other Claude accounts than the sandbox has now. */
  private async ensureCurrent(runner: WorkspaceRunner, expectedPairing: WorkspacePairing): Promise<WorkspacePairing> {
    const { pairing, started } = await this.start(runner, expectedPairing);
    if (started) return pairing;
    const token = pairingToken(pairing);
    const expected = workspaceAccountIds(runner.env[HOST_WORKSPACE.accountsEnv] ?? "");
    const running = await runningAccountIds(pairing.localUrl, token);
    const sameAccounts = running === null || expected === null || [...running].sort().join() === [...expected].sort().join();
    if (sameAccounts && !(await workspaceOutdated(pairing.localUrl, token, controllerBuiltAt(runner.command)))) return pairing;
    if (await workspaceBusy(pairing.localUrl, token)) return pairing;
    await stopWorkspace(runner, pairing.localUrl);
    return (await this.start(runner, pairing)).pairing;
  }

  /** A controller that does not answer may have moved (Tailscale came or went): read its address again next time. */
  private async start(runner: WorkspaceRunner, pairing: WorkspacePairing): Promise<EnsuredWorkspace> {
    try {
      const ensured = await ensureWorkspace(runner, pairing);
      if (ensured.started) this.launched = true;
      this.pairing = ensured.pairing;
      return ensured;
    } catch (error) {
      this.pairing = null;
      throw error;
    }
  }

  private serialized<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
