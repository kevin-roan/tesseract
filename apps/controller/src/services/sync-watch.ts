import { watch, type FSWatcher } from "node:fs";

import type { EventHub } from "../core/events";
import type { Logger } from "../core/logger";
import type { Config } from "../config";
import type { SyncBackService } from "./sync-back";

export type SyncWatchOptions = { debounceMs?: number; enabled?: boolean };

const DEBOUNCE_MS = 1_500;
const IGNORED_SEGMENTS = new Set([".git", "node_modules"]);

/**
 * Publishes `sync.changed` when a pushed project's files drift from (or return to) its baseline, so clients
 * refetch `SyncChanges` on events instead of polling. Sandbox runtime only; one recursive watch on the projects dir.
 */
export class SyncWatcher {
  private watcher: FSWatcher | null = null;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly signatures = new Map<string, string>();
  private readonly debounceMs: number;
  private readonly enabled: boolean;

  constructor(
    private readonly config: Config,
    private readonly syncBack: SyncBackService,
    private readonly hub: EventHub,
    private readonly logger: Logger,
    options: SyncWatchOptions = {},
  ) {
    this.debounceMs = options.debounceMs ?? DEBOUNCE_MS;
    this.enabled = options.enabled ?? config.runtime === "sandbox";
  }

  start(): void {
    if (!this.enabled || this.watcher) return;
    try {
      this.watcher = watch(this.config.projectsDir, { recursive: true }, (_event, filename) => {
        if (filename) this.touched(String(filename));
      });
      this.watcher.on("error", (error) => {
        this.logger.warn("project watch stopped", { error });
        this.stop();
      });
    } catch (error) {
      this.logger.warn("project watch unavailable", { error });
    }
  }

  stop(): void {
    this.watcher?.close();
    this.watcher = null;
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private touched(filename: string): void {
    const segments = filename.split(/[\\/]/).filter(Boolean);
    const projectId = segments[0];
    if (!projectId || segments.length < 2 || segments.some((segment) => IGNORED_SEGMENTS.has(segment))) return;
    clearTimeout(this.timers.get(projectId));
    const timer = setTimeout(() => {
      this.timers.delete(projectId);
      void this.check(projectId);
    }, this.debounceMs);
    timer.unref?.();
    this.timers.set(projectId, timer);
  }

  private async check(projectId: string): Promise<void> {
    try {
      const { baselineAt, changes } = await this.syncBack.changes(projectId);
      if (baselineAt === null) return;
      const signature = changes.map((change) => `${change.kind}:${change.path}:${change.sha256 ?? ""}`).join("\n");
      if (this.signatures.get(projectId) === signature) return;
      this.signatures.set(projectId, signature);
      this.hub.publish({ type: "sync.changed", projectId });
    } catch {
      this.signatures.delete(projectId);
    }
  }
}
