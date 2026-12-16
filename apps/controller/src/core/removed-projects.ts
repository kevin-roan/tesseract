import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeFileAtomic } from "./files";

type RemovedProject = { id: string; path: string };

const fileOf = (dataDir: string) => join(dataDir, "removed-projects.json");

function read(dataDir: string): RemovedProject[] {
  try {
    const value: unknown = JSON.parse(readFileSync(fileOf(dataDir), "utf8"));
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is RemovedProject => typeof item?.id === "string" && typeof item?.path === "string");
  } catch {
    return [];
  }
}

const matches = (item: RemovedProject, project: RemovedProject) => item.id === project.id || item.path === project.path;
const write = (dataDir: string, items: RemovedProject[]) => writeFileAtomic(fileOf(dataDir), `${JSON.stringify(items, null, 2)}\n`, 0o600);

/** Projects the user removed, so the desktop's automatic `add --id` does not bring them back. */
export function wasRemoved(dataDir: string, project: RemovedProject): boolean {
  return read(dataDir).some((item) => matches(item, project));
}

/** The folders of every removed project. */
export function removedPaths(dataDir: string): Set<string> {
  return new Set(read(dataDir).map((item) => item.path));
}

export function rememberRemoved(dataDir: string, project: RemovedProject): void {
  const items = read(dataDir);
  if (!items.some((item) => item.id === project.id && item.path === project.path)) write(dataDir, [...items, project]);
}

export function forgetRemoved(dataDir: string, project: RemovedProject): void {
  const items = read(dataDir);
  const kept = items.filter((item) => !matches(item, project));
  if (kept.length !== items.length) write(dataDir, kept);
}
