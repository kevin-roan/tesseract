import { access, readdir, realpath, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { HostFolder, HostFolders } from "@tesseract/protocol";
import type { Config } from "../config";
import { badRequest, forbidden, HttpError, notFound } from "../core/errors";
import { isInside, realpathOrNull } from "../core/paths";
import { projectLinks } from "../core/project-links";

const MAX_FOLDERS = 500;

const FOLDER_TIMEOUT_MS = 3_000;
const MAX_PENDING = 3;
/** Folders macOS guards with a consent prompt: opening one blocks the calling thread until someone answers it. */
const MACOS_GUARDED = new Set(["Desktop", "Documents", "Downloads", "Library", "Movies", "Music", "Pictures", "Public"]);

let pending = 0;

/**
 * Runs file system work that may block on a macOS consent prompt: off the main thread, bounded in time and in how many
 * stuck calls may hold a thread pool worker.
 */
export async function withFolderTimeout<T>(work: () => Promise<T>, timeoutMs = FOLDER_TIMEOUT_MS): Promise<T> {
  const blocked = () => new HttpError("unavailable", "The computer did not answer for this folder. Approve the permission prompt on its screen, then try again.");
  if (pending >= MAX_PENDING) throw blocked();
  let timer: ReturnType<typeof setTimeout> | undefined;
  pending += 1;
  const running = work().finally(() => {
    pending -= 1;
  });
  running.catch(() => {});
  try {
    return await Promise.race([running, new Promise<never>((_, reject) => (timer = setTimeout(() => reject(blocked()), timeoutMs)))]);
  } finally {
    clearTimeout(timer);
  }
}

async function directoryPath(path: string): Promise<string | null> {
  try {
    const real = await realpath(path);
    return (await stat(real)).isDirectory() ? real : null;
  } catch {
    return null;
  }
}

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

type FolderRoots = Pick<Config, "home" | "projectsRoot">;

/** Real paths of the folders a client may browse and open: the home, then the projects root (often on another drive). */
export function allowedRoots(config: FolderRoots): string[] {
  const home = realpathOrNull(config.home) ?? config.home;
  const projects = realpathOrNull(config.projectsRoot);
  return projects && projects !== home ? [home, projects] : [home];
}

/** The real path of an existing directory inside an allowed root. */
export async function requireAllowedDirectory(config: FolderRoots, path: string): Promise<string> {
  const real = await withFolderTimeout(() => realpath(path).catch(() => null));
  if (!real) throw notFound("Folder not found");
  if (!allowedRoots(config).some((root) => isInside(root, real))) throw forbidden("Only folders inside the home or the projects folder are available");
  const isDirectory = await withFolderTimeout(async () => {
    if (!(await stat(real)).isDirectory()) return false;
    await readdir(real).catch(() => {
      throw forbidden("Folder is not readable");
    });
    return true;
  });
  if (!isDirectory) throw badRequest("Not a folder");
  return real;
}

/** Folder browser of the host runtime (`GET /v1/host/folders`). */
export class HostFolderService {
  constructor(
    private readonly config: Config,
    private readonly platform: NodeJS.Platform = process.platform,
  ) {}

  async list(path?: string): Promise<HostFolders> {
    if (this.config.runtime !== "host") throw badRequest("Only a direct access controller lists host folders");
    const home = realpathOrNull(this.config.home) ?? this.config.home;
    const roots = allowedRoots(this.config);
    const folder = await requireAllowedDirectory(this.config, path ?? home);
    const root = roots.find((candidate) => isInside(candidate, folder)) ?? home;
    const links = new Map(projectLinks(this.config.projectsDir).map((link) => [link.path, link.id]));
    let found;
    try {
      found = await readdir(folder, { withFileTypes: true });
    } catch {
      throw forbidden("Folder is not readable");
    }
    const guarded = (name: string) => this.platform === "darwin" && folder === home && MACOS_GUARDED.has(name);
    const entryOf = async (name: string, real: string): Promise<HostFolder> => ({
      name,
      path: real,
      git: !guarded(name) && (await exists(join(real, ".git"))),
      projectId: links.get(real) ?? null,
    });
    const entries: HostFolder[] = [];
    const candidates = found.filter((entry) => !entry.name.startsWith(".") && (entry.isDirectory() || entry.isSymbolicLink()));
    await withFolderTimeout(async () => {
      for (const entry of candidates.sort((a, b) => a.name.localeCompare(b.name))) {
        const real = entry.isDirectory() ? join(folder, entry.name) : await directoryPath(join(folder, entry.name));
        if (!real || !roots.some((candidate) => isInside(candidate, real))) continue;
        entries.push(await entryOf(entry.name, real));
        if (entries.length === MAX_FOLDERS) break;
      }
    });
    const projects = roots[1];
    if (folder === home && projects && !isInside(home, projects) && !entries.some((entry) => entry.path === projects)) {
      entries.push(await entryOf(basename(this.config.projectsRoot), projects));
      entries.sort((a, b) => a.name.localeCompare(b.name));
      if (entries.length > MAX_FOLDERS) entries.splice(entries.findLastIndex((entry) => entry.path !== projects), 1);
    }
    const parent = folder === home ? null : folder === root ? home : dirname(folder);
    return { path: folder, parent, home, root, entries };
  }
}
