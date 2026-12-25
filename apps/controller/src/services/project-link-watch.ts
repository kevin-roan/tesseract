import { watch, type FSWatcher } from "node:fs";
import type { Config } from "../config";
import type { Logger } from "../core/logger";
import { forgetProjectLinks, projectLinks } from "../core/project-links";
import type { ProjectService } from "./projects";

/** Lets `host workspace add --confidential` mark the project before it is described. */
const DEBOUNCE_MS = 200;

/**
 * Host runtime: `tesseract add` and `tesseract --sync` link a project from another process, which publishes nothing.
 * Watches `projectsDir` and publishes `project.updated` for every new or re-pointed link, so clients list it at once.
 */
export class ProjectLinkWatcher {
  private watcher: FSWatcher | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private known = new Map<string, string>();

  constructor(
    private readonly config: Config,
    private readonly projects: ProjectService,
    private readonly logger: Logger,
  ) {}

  start(): void {
    if (this.config.runtime !== "host" || this.watcher) return;
    try {
      this.watcher = watch(this.config.projectsDir, () => this.schedule());
      this.watcher.on("error", (error) => {
        this.logger.warn("project link watch stopped", { error });
        this.stop();
      });
    } catch (error) {
      this.logger.warn("project link watch unavailable", { error });
      return;
    }
    this.known = this.links();
  }

  stop(): void {
    this.watcher?.close();
    this.watcher = null;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.check(), DEBOUNCE_MS);
    this.timer.unref?.();
  }

  private links(): Map<string, string> {
    return new Map(projectLinks(this.config.projectsDir).map((link) => [link.id, link.path]));
  }

  private async check(): Promise<void> {
    const previous = this.known;
    this.known = this.links();
    forgetProjectLinks(this.config.projectsDir);
    for (const [id, path] of this.known) {
      if (previous.get(id) !== path) await this.projects.publish(id);
    }
  }
}
