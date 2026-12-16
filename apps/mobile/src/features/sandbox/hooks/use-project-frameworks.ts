import { useMemo } from "react";

import { knownFramework } from "../utils/labels";
import { useProjects } from "./use-sandbox-queries";

/** Project id → its detected framework; projects without one (or `unknown`) are left out. */
export function useProjectFrameworks(): ReadonlyMap<string, string> {
  const projects = useProjects();
  return useMemo(() => {
    const frameworks = new Map<string, string>();
    for (const project of projects.data ?? []) {
      const framework = knownFramework((project as { framework?: unknown }).framework);
      if (framework) frameworks.set(project.id, framework);
    }
    return frameworks;
  }, [projects.data]);
}
