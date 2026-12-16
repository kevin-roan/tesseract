import type { Project } from "@tesseract/protocol";

import { otherMode, type RuntimeMode } from "./runtime-mode";

export type ProjectSides = Record<RuntimeMode, boolean>;

/** The remembered side when the project is there, else the active side, else the side that has it. */
export function projectSide(preferred: RuntimeMode | undefined, active: RuntimeMode, sides: ProjectSides): RuntimeMode {
  if (preferred && sides[preferred]) return preferred;
  return sides[active] ? active : otherMode(active);
}

/** Every project of the computer once, in the active side's order then the other side's, each from its own side. */
export function mergedProjects(
  active: readonly Project[],
  other: readonly Project[],
  sideOf: (projectId: string) => RuntimeMode,
  activeMode: RuntimeMode,
): Project[] {
  const activeById = new Map(active.map((project) => [project.id, project]));
  const otherById = new Map(other.map((project) => [project.id, project]));
  const ids = [...activeById.keys(), ...[...otherById.keys()].filter((id) => !activeById.has(id))];
  return ids.flatMap((id) => {
    const project = sideOf(id) === activeMode ? (activeById.get(id) ?? otherById.get(id)) : (otherById.get(id) ?? activeById.get(id));
    return project ? [project] : [];
  });
}
