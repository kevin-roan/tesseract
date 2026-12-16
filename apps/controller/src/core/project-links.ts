import { existsSync, lstatSync, readdirSync, readlinkSync, realpathSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { isValidProjectId } from "@tesseract/protocol";
import { isInside, realpathOrNull } from "./paths";

export type ProjectLink = { id: string; path: string };

type ProjectRoots = { projectsDir: string; runtime: string };

const CACHE_MS = 1_000;
const cache = new Map<string, { at: number; links: ProjectLink[] }>();

export function linkTarget(path: string): string | null {
  try {
    return lstatSync(path).isSymbolicLink() ? realpathSync(resolve(path, "..", readlinkSync(path))) : null;
  } catch {
    return null;
  }
}

export function entryKind(path: string): "missing" | "link" | "directory" {
  try {
    return lstatSync(path).isSymbolicLink() ? "link" : "directory";
  } catch {
    return "missing";
  }
}

/** Links directly under `projectsDir` as `{ id, real path }`; dangling ones are skipped. */
export function projectLinks(projectsDir: string): ProjectLink[] {
  let names: string[];
  try {
    names = readdirSync(projectsDir);
  } catch {
    return [];
  }
  return names
    .filter(isValidProjectId)
    .flatMap((id) => {
      const path = linkTarget(join(projectsDir, id));
      return path ? [{ id, path }] : [];
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

function cachedLinks(projectsDir: string): ProjectLink[] {
  const hit = cache.get(projectsDir);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.links;
  const links = projectLinks(projectsDir);
  cache.set(projectsDir, { at: Date.now(), links });
  return links;
}

export function forgetProjectLinks(projectsDir: string): void {
  cache.delete(projectsDir);
}

/** The project directory directly under `projectsDir` that contains `path`. */
export function projectForCwd(projectsDir: string, path: string | null): string | null {
  if (path === null || !isInside(projectsDir, path)) return null;
  const id = relative(projectsDir, path).split(sep)[0] ?? "";
  return isValidProjectId(id) ? id : null;
}

/** The project containing `path`: under `projectsDir`, or on the host runtime the innermost linked repository around it. */
export function projectOfPath(config: ProjectRoots, path: string | null): string | null {
  if (path === null) return null;
  const root = realpathOrNull(config.projectsDir) ?? config.projectsDir;
  const direct = projectForCwd(root, path) ?? projectForCwd(config.projectsDir, path);
  if (direct !== null || config.runtime !== "host") return direct;
  const real = realpathOrNull(path) ?? path;
  let best: ProjectLink | null = null;
  for (const link of cachedLinks(config.projectsDir)) {
    if (isInside(link.path, real) && link.path.length > (best?.path.length ?? 0)) best = link;
  }
  if (best) return best.id;
  // A chat started at the root of the repository that holds a linked package (a monorepo project linked at apps/mobile) belongs to that one project.
  if (!existsSync(join(real, ".git"))) return null;
  const inside = cachedLinks(config.projectsDir).filter((link) => isInside(real, link.path));
  return inside.length === 1 ? (inside[0]?.id ?? null) : null;
}
